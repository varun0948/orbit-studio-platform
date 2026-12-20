import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { publishWorkspace, slot, testApi } from './support.js';

const { pool, request, register } = await testApi();

function submit(account, body, key = randomUUID()) {
    return request('/bookings', { method: 'POST', body, cookie: account.cookie, headers: { 'Idempotency-Key': key } });
}

function decide(owner, booking, decision = 'approve', reason) {
    return request(`/owner/bookings/${booking.id}/decision`, {
        method: 'PATCH', cookie: owner.cookie, body: { decision, reason },
    });
}

test('exclusive approvals serialize, cancellation reopens inventory, and price snapshots survive edits', async () => {
    const [owner, admin, customer, otherCustomer, unrelatedOwner] = await Promise.all([
        register('owner'), register('admin'), register(), register(), register('owner'),
    ]);
    const workspace = await publishWorkspace(request, owner, admin, { inventoryMode: 'exclusive' });
    const inputs = { workspaceId: workspace.id, ...slot(1.5), partySize: 3, quotedTotalMinor: 52500 };
    const key = randomUUID();
    const stale = await submit(customer, { ...inputs, quotedTotalMinor: 1 }, key);
    assert.equal(stale.body.error.code, 'PRICE_CHANGED');
    assert.equal(stale.body.error.quote.totalMinor, 52500);
    const [one, two] = await Promise.all([submit(customer, inputs, key), submit(otherCustomer, inputs)]);
    assert.equal(one.status, 201, JSON.stringify(one.body));
    assert.equal(two.status, 201, JSON.stringify(two.body));
    const bookings = [one.body.data, two.body.data];
    assert.equal((await decide(unrelatedOwner, bookings[0])).status, 404);
    assert.equal((await request(`/bookings/${bookings[0].id}`, { cookie: otherCustomer.cookie })).status, 404);
    assert.equal((await request('/owner/bookings?workspaceId=' + workspace.id, { cookie: owner.cookie })).body.total, 2);
    assert.equal((await request('/bookings', { cookie: owner.memberCookie })).body.total, 0);
    assert.equal((await request('/bookings', { cookie: owner.cookie })).status, 401);
    assert.equal((await request('/bookings', { cookie: admin.cookie })).status, 401);
    const edited = await request(`/owner/workspaces/${workspace.id}`, {
        method: 'PATCH', cookie: owner.cookie, body: { version: workspace.version, priceMinor: 40000 },
    });
    assert.equal(edited.status, 200);

    const decisions = await Promise.all(bookings.map((booking) => decide(owner, booking)));
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
    const [winning, losing] = decisions[0].status === 200 ? [0, 1] : [1, 0];
    assert.equal(decisions[losing].body.error.code, 'AVAILABILITY_CONFLICT');
    const query = new URLSearchParams({ startAt: inputs.startAt, endAt: inputs.endAt, partySize: '3' });
    const availability = '/workspaces/' + workspace.id + '/availability?' + query;
    assert.equal((await request(availability)).body.data.status, 'booked');
    const cancelPath = '/bookings/' + bookings[winning].id + '/cancel';
    const ownerPath = '/owner/bookings/' + bookings[winning].id;
    assert.equal((await request(ownerPath, { cookie: customer.cookie })).status, 401);
    assert.equal((await request(ownerPath, { cookie: unrelatedOwner.cookie })).status, 404);
    assert.equal((await request(ownerPath, { cookie: customer.cookie + '; ' + owner.cookie })).body.data.status, 'confirmed');
    assert.equal((await request(ownerPath + '/cancel', { method: 'PATCH', cookie: owner.cookie, body: {} })).status, 400);
    const removed = await request(cancelPath, {
        method: 'PATCH', cookie: [customer, otherCustomer][winning].cookie, body: {},
    });
    assert.equal(removed.body.data.status, 'cancelled');
    assert.deepEqual(removed.body.data.history.map(({ status }) => status), ['pending', 'confirmed', 'cancelled']);
    assert.equal((await request(availability)).body.data.status, 'available');
    const reapproved = await decide(owner, bookings[losing]);
    assert.equal(reapproved.body.data.status, 'confirmed');
    assert.equal(reapproved.body.data.quote.totalMinor, 52500);
    assert.equal((await decide(owner, bookings[losing])).body.error.code, 'INVALID_TRANSITION');
    const completePath = '/owner/bookings/' + bookings[losing].id + '/complete';
    assert.equal((await request(completePath, { method: 'PATCH', cookie: owner.cookie, body: {} })).status, 409);

    await pool.query(`
        UPDATE public.bookings SET start_at = clock_timestamp() - interval '2 hours',
            end_at = clock_timestamp() - interval '30 minutes' WHERE id = $1
    `, [bookings[losing].id]);
    const complete = await request(completePath, { method: 'PATCH', cookie: owner.cookie, body: {} });
    assert.equal(complete.body.data.status, 'completed');
    const member = [customer, otherCustomer][losing];
    const feedback = '/bookings/' + bookings[losing].id + '/feedback';
    assert.equal((await request(feedback, {
        method: 'POST', body: { satisfactionRating: 5, matchRating: 5 }, cookie: member.cookie,
    })).status, 400);
    assert.equal((await request(feedback, { method: 'POST', body: { satisfactionRating: 5 }, cookie: member.cookie })).status, 201);
    assert.equal((await request(feedback, { method: 'POST', body: { satisfactionRating: 5 }, cookie: member.cookie })).status, 409);
});

test('booker contact comes from the current profile and is limited to the workspace owner', async () => {
    const [owner, admin, customer, unrelatedOwner] = await Promise.all([
        register('owner'), register('admin'), register(), register('owner'),
    ]);
    const workspace = await publishWorkspace(request, owner, admin);
    const created = await submit(customer, {
        workspaceId: workspace.id, ...slot(), partySize: 1, quotedTotalMinor: workspace.priceMinor,
    });
    assert.equal(created.status, 201);
    assert.equal(Object.hasOwn(created.body.data, 'booker'), false);

    const fullName = 'Updated Booker Name';
    const profile = await request('/profile', {
        method: 'PATCH', cookie: customer.cookie, body: { full_name: fullName },
    });
    assert.equal(profile.status, 200);
    const expected = { fullName, email: customer.email };
    const personalPath = '/bookings/' + created.body.data.id;
    const ownerPath = '/owner' + personalPath;
    const ownerListPath = '/owner/bookings?status=pending&workspaceId=' + workspace.id;
    const list = await request(ownerListPath, { cookie: owner.cookie });
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 1);
    assert.deepEqual(list.body.data[0].booker, expected);
    const detail = await request(ownerPath, { cookie: owner.cookie });
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.body.data.booker, expected);

    assert.equal((await request(ownerListPath, { cookie: unrelatedOwner.cookie })).body.total, 0);
    assert.equal((await request(ownerPath, { cookie: unrelatedOwner.cookie })).status, 404);
    assert.equal((await request(ownerPath, { cookie: customer.cookie })).status, 401);
    const personalList = await request('/bookings', { cookie: customer.cookie });
    assert.equal(Object.hasOwn(personalList.body.data[0], 'booker'), false);
    const personalDetail = await request(personalPath, { cookie: customer.cookie });
    assert.equal(Object.hasOwn(personalDetail.body.data, 'booker'), false);
});

test('shared approvals respect peak capacity and overdue requests expire once', async () => {
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const workspace = await publishWorkspace(request, owner, admin);
    const inputs = { workspaceId: workspace.id, ...slot(), partySize: 3, quotedTotalMinor: 105000, searchId: 'ignored-invalid-id' };
    const created = await Promise.all([submit(member, inputs), submit(member, inputs), submit(member, inputs)]);
    assert.ok(created.every(({ status }) => status === 201));
    const bookings = created.map(({ body }) => body.data);
    assert.ok(bookings.every((booking) => booking.searchAttributed === false));
    const results = await Promise.all(bookings.map((booking) => decide(owner, booking)));
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 200, 409]);
    const { id } = bookings[results.findIndex(({ status }) => status === 409)];
    await pool.query(`
        UPDATE public.bookings SET start_at = clock_timestamp() - interval '1 minute',
            end_at = clock_timestamp() + interval '59 minutes' WHERE id = $1
    `, [id]);
    assert.equal((await decide(owner, { id })).body.error.code, 'INVALID_TRANSITION');
    assert.equal((await request('/bookings/' + id, { cookie: member.cookie })).body.data.status, 'expired');
    const { expirePending } = await import('../src/bookings.js');
    await Promise.all([expirePending(), expirePending()]);
    assert.equal(await expirePending(), 0);
    assert.deepEqual((await request('/bookings/' + id, { cookie: member.cookie })).body.data.history.map((row) => row.status),
        ['pending', 'expired']);
});

test('idempotency handles concurrent replays, payload mismatch and a rolled-back resource write', async () => {
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const workspace = await publishWorkspace(request, owner, admin);
    const key = randomUUID();
    const notes = 'Atomic ' + randomUUID();
    const body = { workspaceId: workspace.id, ...slot(), partySize: 1, quotedTotalMinor: 35000, notes };
    const { createOnce } = await import('../src/requests.js');
    const { createBooking } = await import('../src/bookings.js');
    const actor = { id: member.id, role: 'user' };
    await assert.rejects(createOnce({ get: () => key, account: actor, body }, 'booking', async (client) => {
        await createBooking(client, body, actor);
        throw new Error('forced rollback');
    }), /forced rollback/);
    assert.equal((await pool.query('SELECT id FROM public.bookings WHERE notes = $1', [notes])).rowCount, 0);

    const [a, b] = await Promise.all([submit(member, body, key), submit(member, body, key)]);
    assert.equal(a.status, 201, JSON.stringify(a.body));
    assert.equal(b.status, 201, JSON.stringify(b.body));
    assert.deepEqual(a.body, b.body);
    assert.equal((await submit(member, { ...body, notes: 'changed' }, key)).body.error.code, 'IDEMPOTENCY_KEY_REUSED');
    const { rows: [counts] } = await pool.query(`
        SELECT count(DISTINCT event.id)::integer AS audit, count(outbox.id)::integer AS queued
        FROM public.audit_events event JOIN public.notification_outbox outbox ON outbox.event_id = event.id
        WHERE event.resource_type = 'booking' AND event.resource_id = $1
    `, [a.body.data.id]);
    assert.deepEqual(counts, { audit: 1, queued: 2 });
    assert.equal((await pool.query('SELECT id FROM public.bookings WHERE notes = $1', [notes])).rowCount, 1);
});
