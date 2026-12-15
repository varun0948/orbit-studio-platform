import {randomUUID} from 'node:crypto';
import {accountEmailMessage, pendingSignupMessage} from './accountEmail.js';
import pool, {transaction} from './db.js';
import {deliver, DeliveryError, publicUrl} from './delivery.js';
import {audit} from './queries.js';

const maxAttempts = 5;
const providerRetention = 24 * 60 * 60 * 1000;

async function claim(limit, accountOnly) {
    const {rows} = await pool.query(`
        WITH batch AS (SELECT o.id
                       FROM public.notification_outbox o
                       WHERE ((o.status = 'pending' AND o.next_attempt_at <= CURRENT_TIMESTAMP)
                           OR (o.status = 'sending' AND o.lease_until <= CURRENT_TIMESTAMP))
                         AND (NOT $3::boolean OR EXISTS (
                    SELECT 1 FROM public.audit_events e WHERE e.id = o.event_id AND e.resource_type = 'account_email'
                ))
                       ORDER BY next_attempt_at, id FOR UPDATE SKIP LOCKED LIMIT $1
            )
        UPDATE public.notification_outbox o
        SET status      = 'sending',
            lease_token = $2,
            lease_until = clock_timestamp() + interval '2 minutes', attempts = o.attempts + 1
        FROM batch
        WHERE o.id = batch.id RETURNING o.*
    `, [limit, randomUUID(), accountOnly]);
    return rows;
}

async function finish(job, {status, reference = null, code = null, delay = 0}) {
    return transaction(async (client) => {
        const {rowCount} = await client.query(`
            UPDATE public.notification_outbox
            SET status             = $3,
                provider_reference = $4,
                last_error         = $5,
                lease_token        = NULL,
                lease_until        = NULL,
                next_attempt_at    = CASE WHEN $3 = 'pending' THEN clock_timestamp() + $6 * interval '1 second' ELSE next_attempt_at END, finished_at = CASE WHEN $3 = 'pending' THEN NULL ELSE clock_timestamp()
            END
            WHERE id =
            $1
            AND
            status
            =
            'sending'
            AND
            lease_token
            =
            $2
        `, [job.id, job.lease_token, status, reference, code, delay]);
        if (!rowCount) return 'lease_lost';
        await audit(client, {
            resource: 'notification', id: job.id, event: `alert.${status === 'pending' ? 'retry_scheduled' : status}`,
            metadata: {channel: job.channel, eventId: job.event_id, ...(code ? {code} : {})},
        });
        return status;
    });
}

const subjectByEvent = {
    'booking.confirmed': 'Booking confirmed',
    'booking.rejected': 'Booking request declined',
    'booking.cancelled': 'Booking cancelled',
    'booking.expired': 'Booking request expired',
    'booking.completed': 'Booking completed',
    'owner_application.submitted': 'Owner application ready for review',
    'owner_application.approved': 'Your owner application was approved',
    'owner_application.rejected': 'Decision on your owner application',
    'workspace.pending_review': 'Workspace listing ready for review',
    'workspace.published': 'Your workspace listing is published',
    'workspace.rejected': 'Decision on your workspace listing',
    'workspace.paused': 'Your workspace listing was paused',
    'support_ticket.opened': 'New support ticket',
    'support_ticket.member_reply': 'New reply on a support ticket',
    'support_ticket.admin_reply': 'Orbit Studio replied to your support ticket',
};

function noticeMessage(info, reference) {
    if (info.account_status !== 'active' || !info.email_notifications || info.awaiting_email_verification) return null;
    const {resource_type: resource, event_type: event, for_owner: forOwner, role} = info;
    const id = encodeURIComponent(info.resource_id);
    const portal = forOwner ? '/owner' : '/account';
    let path;
    let subject = subjectByEvent[event];
    switch (resource) {
        case 'booking':
            path = `${portal}/bookings/${id}`;
            if (event === 'booking.requested') subject = forOwner ? 'New booking request' : 'Booking request received';
            break;
        case 'inquiry':
            path = `${portal}/inquiries/${id}`;
            subject = 'Inquiry update';
            break;
        case 'owner_application':
            if (event === 'owner_application.submitted' && role !== 'admin') return null;
            path = event === 'owner_application.submitted' ? '/admin/owners' : '/become-an-owner';
            if (event === 'owner_application.approved') path = '/owner/login';
            break;
        case 'workspace':
            if (event === 'workspace.pending_review' && role !== 'admin') return null;
            path = event === 'workspace.pending_review' ? '/admin/workspaces' : `/owner/workspaces/${id}/edit`;
            break;
        case 'support_ticket':
            if (event !== 'support_ticket.admin_reply' && role !== 'admin') return null;
            path = `${event === 'support_ticket.admin_reply' ? '/account' : '/admin'}/support?ticket=${id}`;
            break;
        default:
            return null;
    }
    if (!subject) return null;
    return {
        channel: 'email', reference, to: info.email, subject: `${subject} | Orbit Studio`,
        body: `${subject}.\n\nOpen Orbit Studio to see the details.\n${publicUrl(path)}`,
    };
}

async function processJob(job, send) {
    if (job.channel !== 'email') return finish(job, {status: 'skipped'});
    const {rows: [info]} = await pool.query(`
        SELECT u.email,
               u.email_notifications,
               u.role,
               u.role <> 'admin' AND u.email_verification_required AND
               u.email_verified_at IS NULL                                                        AS awaiting_email_verification,
               u.account_status,
               e.resource_type,
               e.resource_id,
               e.event_type,
               e.created_at                                                                       AS event_at,
               u.role = 'space_owner' AND EXISTS (SELECT 1
                                                  FROM public.workspaces w
                                                  WHERE w.owner_id = u.id
                                                    AND w.id::text = e.metadata ->>'workspaceId') AS for_owner
        FROM public.audit_events e
                 LEFT JOIN public.users u ON u.id = $1
        WHERE e.id = $2
    `, [job.recipient_id, job.event_id]);
    if (!info) return finish(job, {status: 'skipped'});
    const signupCode = info.resource_type === 'account_email' && info.event_type === 'account_email.verify';
    if ((!signupCode && job.attempts > maxAttempts) || Date.now() - info.event_at >= providerRetention) {
        return finish(job, {status: 'failed', code: 'retry_window_elapsed'});
    }
    let result;
    try {
        const reference = job.deduplication_key;
        let message;
        if (job.pending_signup_id) {
            message = await pendingSignupMessage({
                id: info.resource_id,
                pendingSignupId: job.pending_signup_id,
                reference
            });
        } else if (info.resource_type === 'account_email') {
            message = await accountEmailMessage({id: info.resource_id, recipientId: job.recipient_id, reference});
        } else {
            message = noticeMessage(info, reference);
        }
        if (!message) return finish(job, {status: 'skipped'});
        result = await send(message);
    } catch (error) {
        const problem = error instanceof DeliveryError ? error : new DeliveryError('delivery_unavailable', {retry: true});
        const retryInterval = info.resource_type === 'account_email' ? 15 : 60;
        const backoff = retryInterval * 2 ** (job.attempts - 1);
        const delay = Math.max(problem.retryAfter, signupCode ? Math.min(backoff, 60) : backoff);
        return finish(job, {
            status: problem.retry && (signupCode || job.attempts < maxAttempts) ? 'pending' : 'failed',
            code: problem.code,
            delay,
        });
    }
    return finish(job, result);
}

export async function dispatchOutbox({limit = 8, send = deliver, scope = 'all'} = {}) {
    if (scope !== 'all' && scope !== 'account') throw new TypeError('Unknown notification scope.');
    const jobs = await claim(limit, scope === 'account');
    const results = await Promise.all(jobs.map((job) => processJob(job, send)));
    return results.reduce((counts, status) => {
        counts[status] = (counts[status] ?? 0) + 1;
        return counts;
    }, {});
}
