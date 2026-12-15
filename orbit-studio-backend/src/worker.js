import { pathToFileURL } from 'node:url';
import { expirePending } from './bookings.js';
import pool from './db.js';
import { dispatchOutbox } from './outbox.js';

export async function runMaintenance() {
    const expiredBookings = await expirePending(12);
    const delivery = await dispatchOutbox();
    for (const [table, condition] of [
        ['idempotency_keys', 'expires_at <= CURRENT_TIMESTAMP'],
        ['sessions', 'expires_at <= CURRENT_TIMESTAMP'],
        ['rate_limits', 'expires_at <= CURRENT_TIMESTAMP'],
        ['account_email_challenges', 'expires_at <= CURRENT_TIMESTAMP'],
        ['pending_signups', 'expires_at <= CURRENT_TIMESTAMP'],
        ['phone_challenges', 'expires_at <= CURRENT_TIMESTAMP'],
        ['notification_captures', "created_at <= CURRENT_TIMESTAMP - interval '24 hours'"],
    ]) {
        await pool.query(`
            DELETE FROM public.${table} WHERE ctid IN (
                SELECT ctid FROM public.${table} WHERE ${condition} LIMIT 250 FOR UPDATE SKIP LOCKED
            )
        `);
    }
    const { rows: [queue] } = await pool.query(`
        SELECT count(*) FILTER (WHERE status = 'pending' AND next_attempt_at <= CURRENT_TIMESTAMP)::integer AS "dueAlerts",
            count(*) FILTER (WHERE status = 'sending' AND lease_until <= CURRENT_TIMESTAMP)::integer AS "expiredLeases"
        FROM public.notification_outbox WHERE status IN ('pending', 'sending')
    `);
    const summary = { expiredBookings, delivery, ...queue };
    console.log(JSON.stringify({ event: 'maintenance_run', ...summary }));
    return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await runMaintenance();
    } catch (error) {
        console.error(JSON.stringify({ event: 'maintenance_error', code: error.code ?? error.name }));
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}
