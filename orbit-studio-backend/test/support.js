import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { before, after } from 'node:test';
import argon2 from 'argon2';

export const origin = 'http://localhost:5173';
export const alwaysOpen = Array.from({ length: 7 }, (_, day) => ({
    weekday: day + 1, startLocalTime: '00:00', endLocalTime: '24:00',
}));

export function slot(hours = 1) {
    const start = Math.ceil(Date.now() / 1_800_000) * 1_800_000 + 86_400_000;
    return { startAt: new Date(start).toISOString(), endAt: new Date(start + hours * 3_600_000).toISOString() };
}

export async function publishWorkspace(request, owner, admin, overrides = {}, schedule = {}) {
    const make = await request('/owner/workspaces', {
        method: 'POST', cookie: owner.cookie, body: {
            name: 'Test Workspace', description: 'A fixture for integration tests.', type: 'shared_desk', inventoryMode: 'shared',
            capacity: 8, areaSqFt: 480, city: 'Fixture City', locality: 'Garden', addressLine: '8 Fixture Street',
            timeZone: 'Asia/Kolkata', priceMinor: 35000,
            images: [
                { url: '/catalog/shared-desks.webp', alt: 'Workspace fixture' },
                { url: '/catalog/private-cabin.webp', alt: 'Second workspace photo' },
            ],
            ...overrides,
        },
    });
    assert.equal(make.status, 201, JSON.stringify(make.body));
    const { id } = make.body.data;
    const scheduleEdit = await request(`/owner/workspaces/${id}/schedule`, {
        method: 'PUT', cookie: owner.cookie, body: { version: 1, weeklyHours: alwaysOpen, blocks: [], ...schedule },
    });
    assert.equal(scheduleEdit.status, 200, JSON.stringify(scheduleEdit.body));
    const listing = await request(`/owner/workspaces/${id}`, { cookie: owner.cookie });
    const submit = await request(`/owner/workspaces/${id}/status`, {
        method: 'PATCH', cookie: owner.cookie, body: { version: listing.body.data.version, action: 'submit' },
    });
    assert.equal(submit.status, 200, JSON.stringify(submit.body));
    const publish = await request(`/admin/workspaces/${id}/status`, {
        method: 'PATCH', cookie: admin.cookie, body: { version: submit.body.data.version, action: 'publish' },
    });
    assert.equal(publish.status, 200, JSON.stringify(publish.body));
    return publish.body.data;
}

export async function testApi() {
    const url = process.env.TEST_DATABASE_URL;
    const name = url ? decodeURIComponent(new URL(url).pathname.slice(1)) : process.env.TEST_PGDATABASE;
    if (!/^flexo_(?:test|verify)_[a-z0-9_]+$/.test(name ?? '')) {
        throw new Error('Set TEST_PGDATABASE or TEST_DATABASE_URL to an isolated flexo_test_* database.');
    }
    if (url) process.env.DATABASE_URL = url;
    else {
        delete process.env.DATABASE_URL;
        process.env.PGDATABASE = name;
    }
    process.env.PHONE_CODE_SECRET ??= randomUUID() + randomUUID();
    process.env.NOTIFICATION_MODE = 'capture';
    process.env.TRUST_PROXY_HOPS = '1';
    process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
    const [network, host] = randomBytes(2);
    const forwardedFor = `198.18.${network}.${host}`;
    const { default: pool } = await import('../src/db.js');
    const { migrate } = await import('../src/migrate.js');
    const { default: app } = await import('../src/app.js');
    let server;
    let base;
    before(async () => {
        const { rows: [db] } = await pool.query('SELECT current_database() AS name');
        assert.equal(db.name, name);
        await migrate();
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        base = `http://127.0.0.1:${server.address().port}`;
    });
    after(async () => {
        if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        await pool.end();
    });

    async function request(path, { method = 'GET', body, cookie, headers = {} } = {}) {
        const response = await fetch(base + '/api' + path, {
            method,
            headers: {
                'X-Forwarded-For': forwardedFor,
                ...(body === undefined ? {} : { 'Content-Type': 'application/json', Origin: origin }),
                ...(cookie ? { Cookie: cookie } : {}),
                ...headers,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const setCookie = response.headers.get('set-cookie');
        return {
            status: response.status, headers: response.headers, body: await response.json(),
            cookie: setCookie?.split(';')[0],
        };
    }

    async function register(role = 'user') {
        const email = `${randomUUID()}@example.test`;
        const password = `Integration ${randomUUID()}`;
        const {rows: [{id}]} = await pool.query(`
            INSERT INTO public.users (full_name, email, password_hash, role, email_verified_at)
            VALUES ('Fixture Member', $1, $2, 'user', clock_timestamp()) RETURNING id
        `, [email, await argon2.hash(password)]);
        const [fixtureNetwork, fixtureHost] = randomBytes(2);
        const credentials = {
            method: 'POST',
            body: {email, password},
            headers: {'X-Forwarded-For': `198.20.${fixtureNetwork}.${fixtureHost}`},
        };
        const account = await request('/auth/login', credentials);
        assert.equal(account.status, 200, JSON.stringify(account.body));
        assert.equal(account.body.user.role, 'user');
        if (role !== 'user') {
            await pool.query('UPDATE public.users SET role = $2, self_registered = false WHERE id = $1', [
                id, role === 'owner' ? 'space_owner' : 'admin',
            ]);
            const portal = await request('/auth/' + role + '/login', credentials);
            assert.equal(portal.status, 200, JSON.stringify(portal.body));
            return { ...portal, id, email, password, memberCookie: account.cookie };
        }
        return { ...account, id, email, password };
    }

    return { pool, request, register };
}
