import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monitorOverview, monitorQuery, monitorRow, monitorTimeline, workspaceDay } from '../src/monitor.js';

const now = new Date('2026-12-07T06:30:00.000Z');
const workspace = {
    id: '10', name: 'Desk Hall', city: 'Ahmedabad', locality: 'Bodakdev', type: 'shared_desk',
    time_zone: 'Asia/Kolkata', inventory_mode: 'shared', capacity: 6,
};
const weekly = [{ weekday: 1, start_minute: 540, end_minute: 1080 }];
const booking = {
    id: '52', start_at: new Date('2026-12-07T06:00:00.000Z'), end_at: new Date('2026-12-07T07:00:00.000Z'), party_size: 4,
};

test('live status respects opening hours, date blocks, and exact booking boundaries', () => {
    assert.equal(monitorRow(workspace, {}, now).status, 'unscheduled');
    assert.equal(monitorRow(workspace, { weekly }, new Date('2026-12-07T02:00:00.000Z')).status, 'closed');
    assert.equal(monitorRow(workspace, { weekly, blocks: [booking] }, now).status, 'blocked');
    const row = monitorRow(workspace, { weekly, bookings: [booking] }, now, 3);
    assert.equal(row.status, 'available');
    assert.equal(row.remainingCapacity, 2);
    assert.equal(row.pendingCount, 3);
    assert.equal(monitorRow(workspace, { weekly, bookings: [booking] }, booking.end_at).remainingCapacity, 6);
    const exclusive = monitorRow({ ...workspace, inventory_mode: 'exclusive' }, { weekly, bookings: [booking] }, now);
    assert.equal(exclusive.status, 'booked');
    assert.equal(exclusive.remainingCapacity, 0);
});

test('the timeline follows the workspace-local day and retains overnight bookings', () => {
    const day = workspaceDay(now, workspace.time_zone);
    assert.equal(day.date, '2026-12-07');
    assert.equal(day.startAt.toISOString(), '2026-12-06T18:30:00.000Z');
    assert.equal(day.endAt.toISOString(), '2026-12-07T18:30:00.000Z');
    const spring = workspaceDay(now, 'America/New_York', '2026-03-08');
    const fall = workspaceDay(now, 'America/New_York', '2026-11-01');
    assert.equal((spring.endAt - spring.startAt) / 3_600_000, 23);
    assert.equal((fall.endAt - fall.startAt) / 3_600_000, 25);
    assert.throws(() => workspaceDay(now, workspace.time_zone, '2026-02-30'));
    const overlapping = { ...booking, start_at: new Date('2026-12-06T18:00:00.000Z') };
    const timeline = monitorTimeline(day, { weekly, bookings: [overlapping], blocks: [] }, [booking]);
    assert.deepEqual(timeline.weeklyHours, [{ startMinute: 540, endMinute: 1080 }]);
    assert.equal(timeline.confirmed[0].startAt, overlapping.start_at);
    assert.equal(timeline.pending[0].id, '52');
});

test('overview counts and missing schedules cover the whole filtered set before pagination', () => {
    const query = monitorQuery({ city: ' Ahmedabad ', type: 'shared_desk', page: '2', pageSize: '1' });
    const workspaces = [monitorRow(workspace, { weekly }, now), monitorRow({ ...workspace, id: '11' }, {}, now)];
    const report = monitorOverview({ now, workspaces, locations: [], query, pending: [], notifications: [] });
    assert.equal(query.city, 'ahmedabad');
    assert.equal(report.total, 2);
    assert.equal(report.data.workspaces[0].id, '11');
    assert.deepEqual(report.data.counts, { available: 1, booked: 0, blocked: 0, closed: 0, unscheduled: 1 });
    assert.equal(report.data.attention.unscheduled[0].workspaceId, '11');
    assert.throws(() => monitorQuery({ type: 'unsupported' }));
});
