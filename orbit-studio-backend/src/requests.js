import { createHash } from 'node:crypto';
import { transaction } from './db.js';
import { ApiError, invalid } from './http.js';
import { audit } from './queries.js';

export async function createOnce(req, operation, create, { scope } = {}) {
    const key = req.get('Idempotency-Key');
    if (typeof key !== 'string' || !/^[!-~]{1,128}$/.test(key)) {
        throw invalid('Idempotency-Key', 'Send a retry key of 1–128 visible characters.');
    }
    const normalized = Object.fromEntries(Object.keys(req.body).sort().map((field) => [field, req.body[field]]));
    const request = scope === undefined ? normalized : [scope, normalized];
    const fingerprint = createHash('sha256').update(JSON.stringify(request)).digest('hex');
    const identity = [req.account.id, operation, key];
    return transaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(identity)]);
        await client.query(`
            DELETE FROM public.idempotency_keys WHERE actor_id = $1 AND operation = $2 AND request_key = $3
                AND expires_at <= clock_timestamp()
        `, identity);
        const { rows: [existing] } = await client.query(`
            SELECT fingerprint, response_status, response_body FROM public.idempotency_keys
            WHERE actor_id = $1 AND operation = $2 AND request_key = $3 FOR UPDATE
        `, identity);
        if (existing) {
            if (existing.fingerprint !== fingerprint) {
                throw new ApiError(409, 'IDEMPOTENCY_KEY_REUSED', 'This retry key belongs to a different request.');
            }
            return { status: existing.response_status, body: existing.response_body };
        }
        const result = { status: 201, body: JSON.stringify({ data: await create(client) }) };
        await client.query(`
            INSERT INTO public.idempotency_keys (actor_id, operation, request_key, fingerprint, response_status, response_body)
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [...identity, fingerprint, result.status, result.body]);
        return result;
    });
}

export async function notifyEvent(client, event, { recipients = [], administrators = false } = {}) {
    const id = await audit(client, event);
    await client.query(`
        INSERT INTO public.notification_outbox (event_id, recipient_id, channel, deduplication_key)
        SELECT $1::bigint, u.id, 'email', concat('flexo-', $1::bigint, '-', u.id, '-email')
        FROM public.users u
        WHERE (u.id = ANY($2::bigint[]) OR ($3::boolean AND u.role = 'admin'))
            AND u.account_status = 'active' AND u.email_notifications
            AND (u.role = 'admin' OR NOT u.email_verification_required OR u.email_verified_at IS NOT NULL)
    `, [id, recipients, administrators]);
    return id;
}
