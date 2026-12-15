import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishWorkspace, testApi } from './support.js';

const { pool, request, register } = await testApi();

test('only admins can monitor published inventory, pending requests, and a workspace-local timeline', async () => {
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const workspace = await publishWorkspace(request, owner, admin, {
        name: 'Monitor shared workspace', city: 'Monitor City', locality: 'Central', capacity: 8,
    });
    const unscheduled = await publishWorkspace(request, owner, admin, {
        name: 'Monitor room', city: 'Monitor City', locality: 'Central', type: 'meeting_room', inventoryMode: 'exclusive',
    });
    const { rows: [{ now }] } = await pool.query('SELECT clock_timestamp() AS now');
    const minute = 60_000;
    const dates = offset => new Date(Number(now) + offset * minute);

    await pool.query('DELETE FROM public.workspace_weekly_hours WHERE workspace_id=$1', [unscheduled.id]);
    async function insertBooking(status, start, end, size) {
        const { rows: [record] } = await pool.query(`
            INSERT INTO public.bookings (workspace_id,customer_id,workspace_name,time_zone,start_at,end_at,party_size,
                price_minor,total_minor,currency,price_per,status,confirmed_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,35000,35000,'INR','seat',$8,$9) RETURNING id
        `, [workspace.id, member.id, workspace.name, workspace.timeZone, start, end, size, status, status === 'confirmed' ? now : null]);
        return record.id;
    }
    const active = await insertBooking('confirmed', dates(-15), dates(45), 3);
    const pending = await insertBooking('pending', dates(30), dates(90), 6);
    const next = await insertBooking('confirmed', dates(150), dates(210), 2);

    const { rows: [event] } = await pool.query(`
        INSERT INTO public.audit_events (actor_id,actor_role,event_type,resource_type,resource_id,metadata)
        VALUES ($1,'user','booking.requested','booking',$2,$3) RETURNING id
    `, [member.id, pending, { workspaceId: workspace.id }]);
    await pool.query(`
        INSERT INTO public.notification_outbox (event_id,recipient_id,channel,deduplication_key,status,finished_at)
        VALUES ($1,$2,'email',$3,'failed',$4)
    `, [event.id, member.id, 'monitor-booking-' + pending, now]);

    const path = '/admin/live-workspaces';
    assert.equal((await request(path)).status, 401);
    assert.equal((await request(path, { cookie: member.cookie })).status, 401);
    assert.equal((await request(path + '/' + workspace.id, { cookie: owner.cookie })).status, 401);
    const { status, body } = await request(path + '?city=monitor%20city&pageSize=1', { cookie: admin.cookie });
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.total, 2);
    assert.equal(body.data.workspaces.length, 1);
    assert.equal(body.data.counts.available, 1);
    assert.equal(body.data.counts.unscheduled, 1);
    assert.equal(body.data.attention.pending[0].id, pending);
    assert.equal(body.data.attention.unscheduled[0].workspaceId, unscheduled.id);
    assert.equal(body.data.attention.notifications[0].bookingId, pending);
    assert.equal(Object.hasOwn(body.data.attention.notifications[0], 'recipientId'), false);

    const filtered = await request(path + '?city=Monitor%20City&type=shared_desk', { cookie: admin.cookie });
    const row = filtered.body.data.workspaces[0];
    assert.equal(row.remainingCapacity, 5);
    assert.equal(row.pendingCount, 1);
    assert.equal(row.nextBooking.id, next);

    const timeline = await request(path + '/' + workspace.id, { cookie: admin.cookie });
    assert.equal(timeline.status, 200, JSON.stringify(timeline.body));
    assert.deepEqual(timeline.body.data.day.weeklyHours, [{ startMinute: 0, endMinute: 1440 }]);
    assert.ok(timeline.body.data.day.confirmed.some(booking => booking.id === active));
    assert.equal(Object.hasOwn(timeline.body.data.day.confirmed[0], 'customerId'), false);
    assert.equal((await request(path + '/' + workspace.id + '?date=2026-02-30', { cookie: admin.cookie })).status, 400);
});
