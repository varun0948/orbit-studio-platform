import argon2 from 'argon2';
import pool, { transaction } from './db.js';

const users = [
    ['Demo Member', 'member@flexo.example.test', 'user', true],
    ['Demo Bengaluru Owner', 'owner.bengaluru@flexo.example.test', 'space_owner', true],
    ['Demo Pune Owner', 'owner.pune@flexo.example.test', 'space_owner', true],
    ['Demo Administrator', 'admin@flexo.example.test', 'admin', false],
];

async function seed() {
    const password = process.env.SEED_PASSWORD;
    const listingCount = Number(process.env.SEED_LISTINGS || 4);
    const clock = process.env.SEED_CLOCK ? new Date(process.env.SEED_CLOCK) : new Date();
    const { rows: [database] } = await pool.query('SELECT current_database() AS name');
    if (process.env.NODE_ENV === 'production' || !/^flexo_(demo|test|verify)_[a-z0-9_]+$/.test(database.name)) {
        throw new Error('Choose a dedicated local database named flexo_demo_* or flexo_test_* for synthetic data.');
    }
    if (!password || [...password].length < 8 || [...password].length > 128) {
        throw new Error('Set SEED_PASSWORD to a fixture password of 8–128 characters.');
    }
    if (!Number.isInteger(listingCount) || listingCount < 2 || listingCount > 10000 || Number.isNaN(+clock)) {
        throw new Error('Choose 2–10000 demo listings and a valid seed clock.');
    }
    const start = new Date(clock);
    start.setUTCDate(start.getUTCDate() + 1);
    start.setUTCHours(4, 30, 0, 0);
    const end = new Date(start.getTime() + 3_600_000);
    const count = await transaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(201010818)');
        const { rowCount: previous } = await client.query('SELECT id FROM public.users WHERE email = $1', [users[0][1]]);
        if (previous) return 0;

        const ids = [];
        for (const [name, email, role, registered] of users) {
            const { rows: [{ id }] } = await client.query(`
                INSERT INTO public.users (full_name, email, password_hash, role, self_registered, created_at)
                VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
            `, [name, email, await argon2.hash(password), role, registered, clock]);
            ids.push(id);
        }
        const [memberId, bengaluruOwner, puneOwner] = ids;
        const { rows } = await client.query(`
            INSERT INTO public.workspaces (owner_id, name, description, type, inventory_mode, capacity,
                area_sq_ft, city, locality, address_line, time_zone, price_minor, work_styles, images, house_rules, status)
            SELECT CASE WHEN n % 2 = 1 THEN $2::bigint ELSE $3::bigint END,
                'Demo Studio ' || n, 'Fictional coworking inventory for local demos.',
                CASE n % 3 WHEN 0 THEN 'private_cabin' WHEN 1 THEN 'shared_desk' ELSE 'meeting_room' END,
                CASE WHEN n % 3 = 1 THEN 'shared' ELSE 'exclusive' END, 4 + n % 12,
                300 + n % 50 * 10, CASE WHEN n % 2 = 1 THEN 'Bengaluru' ELSE 'Pune' END,
                CASE WHEN n % 2 = 1 THEN 'Indiranagar' ELSE 'Baner' END,
                n || ' Sample Avenue', 'Asia/Kolkata', 15000 + n % 60 * 500,
                CASE WHEN n % 3 = 1 THEN ARRAY['quiet','hybrid'] ELSE ARRAY['collaborative'] END,
                '[{"url":"/demo-workspace.png","alt":"Orbit Studio demo illustration"}]'::jsonb,
                'Follow the host instructions.', 'published'
            FROM generate_series(1, $1::integer) AS n RETURNING id
        `, [listingCount, bengaluruOwner, puneOwner]);
        const workspaceIds = rows.map(({ id }) => id);
        await client.query(`
            INSERT INTO public.workspaces (owner_id, name)
            VALUES ($1, 'Bengaluru Draft'), ($2, 'Pune Draft')
        `, [bengaluruOwner, puneOwner]);
        await client.query(`
            INSERT INTO public.workspace_weekly_hours (workspace_id, weekday, start_minute, end_minute)
            SELECT id, day, 540, 1080 FROM unnest($1::bigint[]) AS id CROSS JOIN generate_series(1, 7) AS day
        `, [workspaceIds]);
        await client.query(`
            INSERT INTO public.workspace_amenities (workspace_id, amenity_id)
            SELECT w.id, a.id FROM unnest($1::bigint[]) AS w(id) CROSS JOIN public.amenities a
            WHERE a.slug = 'wifi' OR (a.slug = 'parking' AND w.id % 3 = 0)
                OR (a.slug = 'meeting-rooms' AND w.id % 5 = 0)
        `, [workspaceIds]);
        await client.query(`
            INSERT INTO public.workspace_blocks (workspace_id, start_at, end_at, reason)
            SELECT id, $2::timestamptz, $3::timestamptz, 'Fixture maintenance'
            FROM unnest($1::bigint[]) AS w(id) WHERE id % 5 = 0 AND id NOT IN (($1::bigint[])[1], ($1::bigint[])[2])
            UNION ALL
            SELECT ($1::bigint[])[2], $3, $3 + interval '1 hour', 'Fixture maintenance'
        `, [workspaceIds, start, end]);
        const { rows: bookings } = await client.query(`
            INSERT INTO public.bookings (workspace_id, customer_id, workspace_name, time_zone, start_at, end_at,
                party_size, status, price_minor, total_minor, currency, price_per, confirmed_at, created_at)
            SELECT id, $2, name, time_zone, $3, $4, 2, CASE WHEN id = ($1::bigint[])[1] THEN 'pending' ELSE 'confirmed' END,
                price_minor, CASE WHEN inventory_mode = 'shared' THEN price_minor * 2 ELSE price_minor END,
                currency, CASE WHEN inventory_mode = 'shared' THEN 'seat' ELSE 'workspace' END,
                CASE WHEN id <> ($1::bigint[])[1] THEN $5::timestamptz END, $5
            FROM public.workspaces WHERE id = ANY($1) AND (id % 7 = 0 OR id IN (($1::bigint[])[1], ($1::bigint[])[2]))
                AND NOT EXISTS (SELECT 1 FROM public.workspace_blocks WHERE workspace_id = workspaces.id
                    AND start_at < $4 AND end_at > $3)
            RETURNING id, status
        `, [workspaceIds, memberId, start, end, clock]);
        await client.query(`
            INSERT INTO public.booking_history (booking_id, status, actor_id, created_at)
            SELECT id, status, $2, $3 FROM jsonb_to_recordset($1::jsonb) AS x(id bigint, status text)
        `, [JSON.stringify(bookings), memberId, clock]);
        await client.query(`
            INSERT INTO public.inquiries (workspace_id, requester_id, type, message, requested_start_at, created_at)
            VALUES ($1, $3, 'general', 'Is there a quiet area for video calls?', NULL, $4),
                ($2, $3, 'tour', 'We would like to tour the studio.', $5, $4)
        `, [workspaceIds[0], workspaceIds[1], memberId, clock, start]);
        return rows.length;
    });
    console.log(count ? `Seeded ${count} published listings and demo accounts. Sample interval: ${start.toISOString()} to ${end.toISOString()}.`
        : 'Demo fixtures are already present.');
}

try {
    await seed();
} catch (error) {
    console.error('Demo seed failed', error.code ?? error.message);
    process.exitCode = 1;
} finally {
    await pool.end();
}
