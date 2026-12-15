import validator from 'validator';
import pool from './db.js';
import {deliveryMode} from './delivery.js';
import {dispatchOutbox} from './outbox.js';

const recipient = process.argv[2]?.trim().toLowerCase();
try {
    const databaseHost = process.env.DATABASE_URL
        ? new URL(process.env.DATABASE_URL).hostname
        : process.env.PGHOST || 'localhost';
    if (process.env.NODE_ENV === 'production' || deliveryMode() !== 'capture'
        || !['localhost', '127.0.0.1', '[::1]', '::1'].includes(databaseHost)) {
        throw new Error('The local inbox requires capture mode and a loopback PostgreSQL database.');
    }
    if (!recipient || !validator.isEmail(recipient)) {
        throw new Error('Usage: npm run mail:local -- your-email@example.com');
    }

    await dispatchOutbox({limit: 40});
    const {rows} = await pool.query(`
        SELECT subject, body, created_at FROM public.notification_captures
        WHERE channel = 'email' AND recipient = $1 AND created_at > clock_timestamp() - interval '24 hours'
        ORDER BY created_at DESC LIMIT 10
    `, [recipient]);
    if (!rows.length) console.log('No captured email for this address yet.');
    for (const {subject, body, created_at} of rows) {
        console.log(`\n${subject} · ${created_at.toISOString()}\n${body}`);
    }
} catch (error) {
    process.exitCode = 1;
    console.error(error.code ? 'Local inbox failed: ' + error.code : error.message);
} finally {
    await pool.end();
}
