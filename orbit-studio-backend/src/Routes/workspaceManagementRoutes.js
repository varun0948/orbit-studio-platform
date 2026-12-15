import { Router } from 'express';
import pool, { transaction } from '../db.js';
import { protectListingBookings, protectScheduleBookings } from '../availability.js';
import { ApiError, invalid } from '../http.js';
import { audit, pageRows } from '../queries.js';
import { notifyEvent } from '../requests.js';
import { defaultWeeklyHours, insertWeeklyHours, loadSchedule, parseSchedule, saveSchedule, scheduleData } from '../schedules.js';
import { choice, only, text } from '../validation.js';
import {
    assertComplete, checkVersion, listingChanges, listingValues, lockWorkspace, managedWorkspaceData,
    readWorkspace, replaceAmenities, workspaceAmenities, workspaceStatuses,
} from '../workspaces.js';

export const ownerWorkspaceRoutes = Router();
export const adminWorkspaceRoutes = Router();

function statusFilter(query) {
    only(query, ['status', 'page', 'pageSize']);
    return query.status === undefined ? null : choice(query.status, 'status', workspaceStatuses);
}

ownerWorkspaceRoutes.get('/', async (req, res) => {
    const status = statusFilter(req.query);
    res.json(await pageRows(pool, req.query, {
        columns: `w.*, ${workspaceAmenities}`,
        from: 'FROM public.workspaces w WHERE w.owner_id = $1 AND ($2::text IS NULL OR w.status = $2)',
        order: 'w.updated_at DESC, w.id DESC',
        values: [req.account.id, status],
    }, managedWorkspaceData));
});

ownerWorkspaceRoutes.post('/', async (req, res) => {
    const changes = listingChanges(req.body, { create: true });
    const data = await transaction(async (client) => {
        const columns = ['owner_id', ...Object.keys(changes)];
        const { rows: [row] } = await client.query(`
            INSERT INTO public.workspaces (${columns.join(', ')})
            VALUES (${columns.map((_, index) => '$' + (index + 1)).join(', ')}) RETURNING id
        `, [req.account.id, ...listingValues(changes)]);
        await insertWeeklyHours(client, row.id, defaultWeeklyHours);
        if ('amenityIds' in req.body) await replaceAmenities(client, row.id, req.body.amenityIds);
        await audit(client, { actor: req.account, resource: 'workspace', id: row.id, event: 'workspace.created' });
        return managedWorkspaceData(await readWorkspace(client, row.id));
    });
    res.status(201).json({ data });
});

ownerWorkspaceRoutes.get('/:id', async (req, res) => {
    res.json({ data: managedWorkspaceData(await readWorkspace(pool, req.params.id, { ownerId: req.account.id })) });
});

ownerWorkspaceRoutes.patch('/:id', async (req, res) => {
    const changes = listingChanges(req.body);
    const data = await transaction(async (client) => {
        const current = await lockWorkspace(client, req.params.id, req.account.id);
        checkVersion(req.body.version, current.version);
        await protectListingBookings(client, current, changes);
        if (['published', 'pending_review'].includes(current.status)) {
            await assertComplete(client, { ...current, ...changes }, { previousImages: current.images });
        }
        if ('amenityIds' in req.body) await replaceAmenities(client, current.id, req.body.amenityIds);
        const assignments = Object.keys(changes).map((column, index) => `${column} = $${index + 2}`);
        assignments.push('version = version + 1', 'updated_at = clock_timestamp()');
        await client.query(`
            UPDATE public.workspaces SET ${assignments.join(', ')} WHERE id = $1
        `, [current.id, ...listingValues(changes)]);
        await audit(client, { actor: req.account, resource: 'workspace', id: current.id, event: 'workspace.updated' });
        return managedWorkspaceData(await readWorkspace(client, current.id));
    });
    res.json({ data });
});

const ownerTransitions = {
    submit: { from: ['draft', 'rejected', 'paused'], to: 'pending_review' },
    pause: { from: ['published'], to: 'paused' },
};
const adminTransitions = {
    publish: { from: ['pending_review'], to: 'published' },
    reject: { from: ['pending_review'], to: 'rejected' },
    pause: { from: ['published'], to: 'paused' },
};

async function changeStatus(req, admin) {
    only(req.body, admin ? ['action', 'version', 'reason'] : ['action', 'version']);
    const transitions = admin ? adminTransitions : ownerTransitions;
    const action = choice(req.body.action, 'action', Object.keys(transitions));
    const change = transitions[action];
    const reason = text(req.body.reason, 'reason', 1000, { optional: !admin || action === 'publish' });
    return transaction(async (client) => {
        const workspace = await lockWorkspace(client, req.params.id, admin ? null : req.account.id);
        checkVersion(req.body.version, workspace.version);
        if (!change.from.includes(workspace.status)) {
            throw new ApiError(409, 'INVALID_TRANSITION', 'This listing cannot move to that status.');
        }
        if (action === 'submit' || action === 'publish') await assertComplete(client, workspace);
        await client.query(`
            UPDATE public.workspaces SET status = $2, version = version + 1,
                review_reason = CASE WHEN $3 THEN $4 ELSE review_reason END, updated_at = clock_timestamp()
            WHERE id = $1
        `, [workspace.id, change.to, admin, reason]);
        const event = { actor: req.account, resource: 'workspace', id: workspace.id, event: `workspace.${change.to}` };
        if (admin || action === 'submit') {
            await notifyEvent(client, event, admin ? { recipients: [workspace.owner_id] } : { administrators: true });
        } else {
            await audit(client, event);
        }
        return managedWorkspaceData(await readWorkspace(client, workspace.id));
    });
}

ownerWorkspaceRoutes.patch('/:id/status', async (req, res) => {
    res.json({ data: await changeStatus(req, false) });
});

adminWorkspaceRoutes.patch('/:id/status', async (req, res) => {
    res.json({ data: await changeStatus(req, true) });
});

ownerWorkspaceRoutes.get('/:id/schedule', async (req, res) => {
    const workspace = await readWorkspace(pool, req.params.id, { ownerId: req.account.id });
    res.json({ data: scheduleData(await loadSchedule(pool, workspace.id)) });
});

ownerWorkspaceRoutes.put('/:id/schedule', async (req, res) => {
    const schedule = parseSchedule(req.body);
    const data = await transaction(async (client) => {
        const current = await lockWorkspace(client, req.params.id, req.account.id);
        checkVersion(req.body.version, current.schedule_version);
        if (['published', 'pending_review'].includes(current.status) && !schedule.weekly.length) {
            throw invalid('weeklyHours', 'Keep at least one weekly opening window.');
        }
        await protectScheduleBookings(client, current, schedule);
        await saveSchedule(client, current.id, schedule);
        await audit(client, { actor: req.account, resource: 'workspace', id: current.id, event: 'workspace.schedule_updated' });
        return scheduleData(await loadSchedule(client, current.id));
    });
    res.json({ data });
});

adminWorkspaceRoutes.get('/', async (req, res) => {
    const status = statusFilter(req.query);
    const columns = `w.*, ${workspaceAmenities},
        (SELECT count(*) FROM public.workspace_weekly_hours WHERE workspace_id = w.id) AS weekly_windows,
        (SELECT count(*) FROM public.workspace_blocks WHERE workspace_id = w.id AND end_at > CURRENT_TIMESTAMP) AS upcoming_blocks`;
    res.json(await pageRows(pool, req.query, {
        columns,
        from: 'FROM public.workspaces w WHERE ($1::text IS NULL OR w.status = $1)',
        order: 'w.updated_at DESC, w.id DESC',
        values: [status],
    }, (row) => ({
        ...managedWorkspaceData(row),
        scheduleSummary: { weeklyWindows: Number(row.weekly_windows), upcomingBlocks: Number(row.upcoming_blocks) },
    })));
});
