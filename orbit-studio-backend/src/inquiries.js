import pool, { transaction } from './db.js';
import { ApiError, invalid, notFound } from './http.js';
import { notifyEvent } from './requests.js';
import { instant } from './time.js';
import { choice, isId, only, styleTags, text } from './validation.js';
import { lockWorkspace } from './workspaces.js';

export const inquiryTypes = ['general', 'tour', 'manager_meeting', 'team_intro'];
export const inquiryStatuses = ['open', 'responded', 'closed'];
export const inquiryJoin = `
    FROM public.inquiries i JOIN public.workspaces w ON w.id = i.workspace_id
    LEFT JOIN public.inquiry_proposals p ON p.inquiry_id = i.id
`;
export const inquiryColumns = `i.*, w.name AS workspace_name, w.owner_id,
    p.kind, p.target_user_id, p.proposed_start_at, p.status AS proposal_status,
    p.requester_decision, p.target_decision, p.created_at AS proposed_at, p.updated_at AS proposal_updated_at`;

function canMeet(type) {
    return type === 'tour' || type === 'manager_meeting';
}

export function inquirySummary(row, actor) {
    const data = {
        id: row.id, workspaceId: row.workspace_id, workspaceName: row.workspace_name, type: row.type,
        status: row.status, createdAt: row.created_at, updatedAt: row.updated_at, proposal: null,
    };
    if (row.kind) {
        data.proposal = {
            kind: row.kind, status: row.proposal_status, proposedAt: row.proposed_at,
            updatedAt: row.proposal_updated_at, proposedStartAt: row.proposed_start_at,
        };
        if (row.requester_id === actor.id) data.proposal.myDecision = row.requester_decision;
        else if (row.target_user_id === actor.id) data.proposal.myDecision = row.target_decision;
        else if (row.owner_id === actor.id && row.kind === 'team_intro') data.proposal.targetUserId = row.target_user_id;
    }
    return data;
}

async function scopedInquiry(client, id, actor, scope, { lock = false } = {}) {
    if (!isId(id)) throw notFound('Inquiry not found.');
    const owner = 'w.owner_id = $2';
    const participant = '(i.requester_id = $2 OR p.target_user_id = $2)';
    const scopes = {
        owner,
        participant,
        close: actor.role === 'space_owner' ? `(i.requester_id = $2 OR ${owner})` : 'i.requester_id = $2',
        read: actor.role === 'space_owner' ? `(${participant} OR ${owner})` : participant,
    };
    // The proposal can change while waiting on the inquiry row. Read it again once locked.
    if (lock) {
        const { rowCount } = await client.query(`
            SELECT i.id ${inquiryJoin} WHERE i.id = $1 AND ${scopes[scope]} FOR UPDATE OF i
        `, [id, actor.id]);
        if (!rowCount) throw notFound('Inquiry not found.');
    }
    const { rows: [row] } = await client.query(`
        SELECT ${inquiryColumns} ${inquiryJoin} WHERE i.id = $1 AND ${scopes[scope]}
    `, [id, actor.id]);
    if (!row) throw notFound('Inquiry not found.');
    return row;
}

async function profiles(client, ids, lock = false) {
    const { rows } = await client.query(`
        SELECT id, email, role, account_status, team_name, work_styles, intro_opt_in
        FROM public.users WHERE id = ANY($1::bigint[]) ORDER BY id ${lock ? 'FOR NO KEY UPDATE' : ''}
    `, [ids]);
    return new Map(rows.map((row) => [row.id, row]));
}

function optedIn(profile) {
    return profile?.account_status === 'active' && profile.intro_opt_in && profile.role !== 'admin';
}

async function inquiryDetails(client, row, actor) {
    const data = inquirySummary(row, actor);
    const isRequester = row.requester_id === actor.id;
    const isTarget = row.target_user_id === actor.id;
    if (!isTarget || isRequester) {
        const { rows: messages } = await client.query(`
            SELECT id, author_id AS "authorId", message, created_at AS "createdAt"
            FROM public.inquiry_messages WHERE inquiry_id = $1 ORDER BY created_at, id
        `, [row.id]);
        const { rows: history } = await client.query(`
            SELECT status, event, created_at AS at FROM public.inquiry_history WHERE inquiry_id = $1 ORDER BY created_at, id
        `, [row.id]);
        Object.assign(data, {
            requesterId: row.requester_id, message: row.message, requestedStartAt: row.requested_start_at,
            workStyles: row.work_styles, messages, history,
        });
    }
    if (row.kind === 'team_intro' && (isRequester || isTarget)) {
        const participants = await profiles(client, [row.requester_id, row.target_user_id]);
        const requester = participants.get(row.requester_id);
        const target = participants.get(row.target_user_id);
        const other = isRequester ? target : requester;
        if (optedIn(other)) {
            data.proposal.counterparty = { teamName: other.team_name, workStyles: other.work_styles };
            if (row.status !== 'closed' && row.proposal_status === 'accepted' && optedIn(requester) && optedIn(target)) {
                data.proposal.counterparty.email = other.email;
            }
        }
    }
    return data;
}

export function readInquiry(id, actor, scope) {
    return transaction(async (client) => {
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
        return inquiryDetails(client, await scopedInquiry(client, id, actor, scope), actor);
    });
}

async function inquiryEvent(client, row, actor, event, recipients) {
    await client.query(`
        INSERT INTO public.inquiry_history (inquiry_id, actor_id, status, event) VALUES ($1, $2, $3, $4)
    `, [row.id, actor.id, row.status, event]);
    await notifyEvent(client, { actor, resource: 'inquiry', id: row.id, event, metadata: { workspaceId: row.workspace_id } }, { recipients });
}

export async function createInquiry(client, body, actor) {
    only(body, ['workspaceId', 'type', 'message', 'requestedStartAt', 'workStyles']);
    if (!isId(body.workspaceId)) throw invalid('workspaceId', 'Choose a workspace.');
    const type = choice(body.type, 'type', inquiryTypes);
    const message = text(body.message, 'message', 3000);
    const requested = body.requestedStartAt === undefined ? null : instant(body.requestedStartAt, 'requestedStartAt');
    if (requested && (!canMeet(type) || requested <= new Date())) {
        throw invalid('requestedStartAt', 'Choose a future time for a tour or manager meeting.');
    }
    let styles = [];
    if (type === 'team_intro') {
        const account = (await profiles(client, [actor.id], true)).get(actor.id);
        if (!optedIn(account)) throw invalid('type', 'Opt in from your profile to request an introduction.');
        styles = body.workStyles === undefined ? account.work_styles : styleTags(body.workStyles);
        if (!styles.length) throw invalid('workStyles', 'Choose at least one work style for this introduction.');
    } else if (body.workStyles !== undefined) {
        throw invalid('workStyles', 'Choose work styles when requesting a team introduction.');
    }
    const workspace = await lockWorkspace(client, body.workspaceId);
    if (workspace.status !== 'published') throw notFound('Workspace not found.');
    const { rows: [row] } = await client.query(`
        INSERT INTO public.inquiries (workspace_id, requester_id, type, message, requested_start_at, work_styles)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
    `, [workspace.id, actor.id, type, message, requested, styles]);
    await inquiryEvent(client, row, actor, 'inquiry.opened', [workspace.owner_id]);
    return inquiryDetails(client, { ...row, workspace_name: workspace.name, owner_id: workspace.owner_id }, actor);
}

async function eligibleTeams(client, row, target = null) {
    const { rows } = await client.query(`
        SELECT u.id AS "userId", u.team_name AS "teamName", u.work_styles AS "workStyles"
        FROM public.users u WHERE u.intro_opt_in AND u.account_status = 'active' AND u.role IN ('user', 'space_owner')
            AND u.id <> $1 AND u.work_styles && $2::text[] AND ($4::bigint IS NULL OR u.id = $4)
            AND EXISTS (
                SELECT 1 FROM public.bookings b WHERE b.workspace_id = $3 AND b.customer_id = u.id
                    AND b.status IN ('confirmed', 'completed')
            )
        ORDER BY u.team_name, u.id
    `, [row.requester_id, row.work_styles, row.workspace_id, target]);
    return rows;
}

export async function teamCandidates(id, actor) {
    const row = await scopedInquiry(pool, id, actor, 'owner');
    if (row.type !== 'team_intro' || row.status === 'closed') throw invalid('type', 'Choose an active team-intro inquiry.');
    const requester = (await profiles(pool, [row.requester_id])).get(row.requester_id);
    if (!optedIn(requester)) return [];
    return eligibleTeams(pool, row);
}

function invalidTransition(message = 'This inquiry can no longer take that action.') {
    return new ApiError(409, 'INVALID_TRANSITION', message);
}

export function respondToInquiry(id, actor, body) {
    only(body, ['message', 'proposedStartAt', 'targetUserId']);
    const message = text(body.message, 'message', 3000);
    const meeting = body.proposedStartAt === undefined ? null : instant(body.proposedStartAt, 'proposedStartAt');
    const target = body.targetUserId;
    if (target !== undefined && !isId(target)) throw invalid('targetUserId', 'Choose an eligible team.');
    return transaction(async (client) => {
        let currentProfiles;
        if (target !== undefined) {
            const source = await scopedInquiry(client, id, actor, 'owner');
            currentProfiles = await profiles(client, [source.requester_id, target], true);
            // Serialize the booking eligibility check with reservation decisions.
            await lockWorkspace(client, source.workspace_id, actor.id);
        }
        const row = await scopedInquiry(client, id, actor, 'owner', { lock: true });
        if (row.status === 'closed') throw invalidTransition();
        let proposal = null;
        if (meeting && (!canMeet(row.type) || meeting <= new Date())) {
            throw invalid('proposedStartAt', 'Choose a future time for a tour or manager meeting.');
        }
        if (target !== undefined && row.type !== 'team_intro') throw invalid('targetUserId', 'Choose a team for an introduction.');
        if (meeting || target !== undefined) {
            if (row.kind) throw invalidTransition('This inquiry already has a proposal.');
            if (target !== undefined && (!optedIn(currentProfiles.get(row.requester_id)) || !(await eligibleTeams(client, row, target)).length)) {
                throw invalid('targetUserId', 'Choose a currently eligible, opted-in team.');
            }
            proposal = target === undefined ? 'meeting' : 'team_intro';
            await client.query(`
                INSERT INTO public.inquiry_proposals (inquiry_id, kind, proposed_start_at, target_user_id) VALUES ($1, $2, $3, $4)
            `, [row.id, proposal, meeting, target ?? null]);
        }
        await client.query(`
            INSERT INTO public.inquiry_messages (inquiry_id, author_id, message) VALUES ($1, $2, $3)
        `, [row.id, actor.id, message]);
        await client.query("UPDATE public.inquiries SET status = 'responded', updated_at = clock_timestamp() WHERE id = $1", [row.id]);
        const recipients = proposal === 'team_intro' ? [row.requester_id, target, row.owner_id] : [row.requester_id];
        const event = proposal ? `inquiry.${proposal}_proposed` : 'inquiry.answered';
        await inquiryEvent(client, { ...row, status: 'responded' }, actor, event, recipients);
        return inquiryDetails(client, await scopedInquiry(client, row.id, actor, 'owner'), actor);
    });
}

export function replyToInquiry(id, actor, decision) {
    return transaction(async (client) => {
        const source = await scopedInquiry(client, id, actor, 'participant');
        if (!source.kind) throw invalidTransition();
        let currentProfiles;
        if (source.kind === 'team_intro') {
            currentProfiles = await profiles(client, [source.requester_id, source.target_user_id], true);
            await lockWorkspace(client, source.workspace_id);
        }
        const row = await scopedInquiry(client, id, actor, 'participant', { lock: true });
        const requester = row.requester_id === actor.id;
        const own = requester ? row.requester_decision : row.target_decision;
        if (row.status === 'closed' || row.proposal_status !== 'proposed' || own) throw invalidTransition();
        if (decision === 'accepted' && row.kind === 'team_intro'
            && (!optedIn(currentProfiles.get(row.requester_id)) || !(await eligibleTeams(client, row, row.target_user_id)).length)) {
            throw invalidTransition('This team is no longer eligible for the introduction.');
        }
        const other = requester ? row.target_decision : row.requester_decision;
        let status = decision;
        if (decision === 'accepted' && row.kind === 'team_intro' && other !== 'accepted') status = 'proposed';
        const column = requester ? 'requester' : 'target';
        await client.query(`
            UPDATE public.inquiry_proposals SET status = $2, ${column}_decision = $3,
                ${column}_decided_at = clock_timestamp(), updated_at = clock_timestamp() WHERE inquiry_id = $1
        `, [row.id, status, decision]);
        await client.query('UPDATE public.inquiries SET updated_at = clock_timestamp() WHERE id = $1', [row.id]);
        const recipients = row.kind === 'meeting' ? [row.owner_id] : [row.requester_id, row.target_user_id, row.owner_id];
        await inquiryEvent(client, row, actor, `inquiry.${row.kind}_${status === 'proposed' ? 'replied' : status}`, recipients);
        return inquiryDetails(client, await scopedInquiry(client, row.id, actor, 'participant'), actor);
    });
}

export function closeInquiry(id, actor, scope) {
    return transaction(async (client) => {
        const row = await scopedInquiry(client, id, actor, scope, { lock: true });
        if (row.status === 'closed') throw invalidTransition();
        await client.query("UPDATE public.inquiries SET status = 'closed', updated_at = clock_timestamp() WHERE id = $1", [row.id]);
        await client.query(`
            UPDATE public.inquiry_proposals SET status = 'withdrawn', updated_at = clock_timestamp()
            WHERE inquiry_id = $1 AND status = 'proposed'
        `, [row.id]);
        const recipients = [row.owner_id, row.requester_id, row.target_user_id].filter((id) => id && id !== actor.id);
        await inquiryEvent(client, { ...row, status: 'closed' }, actor, 'inquiry.closed', recipients);
        return inquiryDetails(client, await scopedInquiry(client, row.id, actor, scope), actor);
    });
}

export async function withdrawIntroductions(client, actor) {
    const { rows } = await client.query(`
        UPDATE public.inquiry_proposals p SET status = 'withdrawn', updated_at = clock_timestamp()
        FROM public.inquiries i JOIN public.workspaces w ON w.id = i.workspace_id
        WHERE p.inquiry_id = i.id AND p.kind = 'team_intro' AND p.status IN ('proposed', 'accepted')
            AND (i.requester_id = $1 OR p.target_user_id = $1)
        RETURNING i.*, p.target_user_id, w.owner_id
    `, [actor.id]);
    for (const row of rows) {
        await inquiryEvent(client, row, actor, 'inquiry.team_intro_withdrawn',
            [row.requester_id, row.target_user_id, row.owner_id].filter((id) => id !== actor.id));
    }
}
