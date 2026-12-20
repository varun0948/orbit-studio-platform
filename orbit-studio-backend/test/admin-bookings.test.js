import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { publishWorkspace, slot, testApi } from './support.js';

const { pool, request, register } = await testApi();

test('admin reviews bookings and can cancel with a recorded reason', async () => {
    const [admin, owner, member] = await Promise.all([register('admin'), register('owner'), register()]);
    const workspace = await publishWorkspace(request, owner, admin, { inventoryMode: 'exclusive' });
    const schedule = slot();
    const body = { workspaceId: workspace.id, ...schedule, partySize: 2, quotedTotalMinor: 35000 };
    const create = (cookie) => request('/bookings', {
        method: 'POST', cookie, body, headers: { 'Idempotency-Key': randomUUID() },
    });
    assert.equal((await create(owner.cookie)).status, 401);
    assert.equal((await create(admin.cookie)).status, 401);
    assert.equal((await create(owner.memberCookie)).body.error.code, 'BOOKING_ROLE_REQUIRED');
    const created = await create(member.cookie);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const booking = created.body.data;

    const listPath = '/admin/bookings?status=pending&workspaceId=' + workspace.id;
    const detailPath = '/admin/bookings/' + booking.id;
    const adminGet = (path) => request(path, { cookie: admin.cookie });
    assert.equal((await request(listPath, { cookie: owner.cookie })).status, 401);
    assert.equal((await request(detailPath, { cookie: member.cookie })).status, 401);
    assert.deepEqual((await adminGet(listPath)).body.data.map(item => item.id), [booking.id]);
    const detail = (await adminGet(detailPath)).body.data;
    assert.equal(detail.status, 'pending');
    assert.equal(detail.booker.email, member.email);
    assert.deepEqual(detail.history.map(item => item.status), ['pending']);

    const cancel = (cookie, body) => request(detailPath + '/cancel', { method: 'PATCH', cookie, body });
    assert.equal((await cancel(owner.cookie, { reason: 'Unrelated portal' })).status, 401);
    assert.equal((await cancel(admin.cookie, {})).status, 400);
    const approved = await request('/owner/bookings/' + booking.id + '/decision', {
        method: 'PATCH', cookie: owner.cookie, body: { decision: 'approve' },
    });
    assert.equal(approved.status, 200);

    const reason = 'Workspace closed for urgent maintenance.';
    const cancelled = await cancel(admin.cookie, { reason });
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.equal(cancelled.body.data.status, 'cancelled');
    assert.equal(cancelled.body.data.history.at(-1).reason, reason);
    assert.equal((await cancel(admin.cookie, { reason })).status, 409);
    assert.equal((await adminGet(listPath)).body.total, 0);
    const availabilityPath = '/workspaces/' + workspace.id + '/availability?' + new URLSearchParams({
        ...schedule, partySize: '2',
    });
    assert.equal((await request(availabilityPath)).body.data.status, 'available');
    const { rows } = await pool.query(`
        SELECT a.actor_id, o.recipient_id
        FROM public.audit_events a JOIN public.notification_outbox o ON o.event_id = a.id
        WHERE a.resource_type = 'booking' AND a.event_type = 'booking.cancelled' AND a.resource_id = $1
    `, [booking.id]);
    assert.deepEqual(rows.map(row => row.actor_id), [admin.id, admin.id]);
    assert.deepEqual(rows.map(row => row.recipient_id).sort(), [owner.id, member.id].sort());
});
