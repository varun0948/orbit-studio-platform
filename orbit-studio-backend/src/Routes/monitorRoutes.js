import { Router } from 'express';
import { inventoryFor } from '../availability.js';
import { transaction } from '../db.js';
import { notFound } from '../http.js';
import {
    monitorAttentionLimit, monitorBooking, monitorFailedWindowMs, monitorLocations, monitorOverview,
    monitorPendingWindowMs, monitorQuery, monitorRow, monitorTimeline, workspaceDay,
} from '../monitor.js';
import { localTimeReader } from '../time.js';
import { isId, only } from '../validation.js';

export const liveWorkspaceRoutes = Router();

const workspaceColumns = 'id, name, city, locality, type, time_zone, inventory_mode, capacity, demo_key';

async function readSnapshot(work) {
    return transaction(async client => {
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
        const { rows: [{ now }] } = await client.query('SELECT transaction_timestamp() AS now');
        return work(client, now);
    });
}

async function bookingStats(client, ids, now) {
    const { rows } = await client.query(`
        SELECT scoped.workspace_id, upcoming.id, upcoming.start_at, upcoming.end_at, upcoming.party_size,
            (SELECT count(*) FROM public.bookings b WHERE b.workspace_id = scoped.workspace_id
                AND b.status = 'pending' AND b.start_at > $2) AS pending_count
        FROM unnest($1::bigint[]) AS scoped(workspace_id)
        LEFT JOIN LATERAL (
            SELECT b.id, b.start_at, b.end_at, b.party_size FROM public.bookings b
            WHERE b.workspace_id = scoped.workspace_id AND b.status = 'confirmed' AND b.start_at > $2
            ORDER BY b.start_at, b.id LIMIT 1
        ) upcoming ON true
    `, [ids, now]);
    return new Map(rows.map(row => [row.workspace_id, row]));
}

async function failedNotifications(client, ids, now, limit = monitorAttentionLimit) {
    const { rows } = await client.query(`
        SELECT n.id, n.channel, n.finished_at AS at, b.id AS booking_id, b.workspace_id, w.name
        FROM public.notification_outbox n
        JOIN public.audit_events e ON e.id = n.event_id AND e.resource_type = 'booking'
        JOIN public.bookings b ON b.id::text = e.resource_id
        JOIN public.workspaces w ON w.id = b.workspace_id
        WHERE b.workspace_id = ANY($1::bigint[]) AND n.status = 'failed' AND n.finished_at >= $2
        ORDER BY n.finished_at DESC, n.id DESC LIMIT $3
    `, [ids, new Date(Number(now) - monitorFailedWindowMs), limit]);
    return rows.map(row => ({
        id: row.id, bookingId: row.booking_id, workspaceId: row.workspace_id, workspaceName: row.name,
        channel: row.channel, at: row.at,
    }));
}

liveWorkspaceRoutes.get('/', async (req, res) => {
    const query = monitorQuery(req.query);
    const snapshot = await readSnapshot(async (client, now) => {
        const { rows: workspaces } = await client.query(`
            SELECT ${workspaceColumns} FROM public.workspaces
            WHERE status = 'published' AND ($1::text IS NULL OR lower(city) = $1)
                AND ($2::text IS NULL OR lower(locality) = $2) AND ($3::text IS NULL OR type = $3)
            ORDER BY lower(city), lower(locality), lower(name), id
        `, [query.city, query.locality, query.type]);
        const { rows: pairs } = await client.query(`
            SELECT min(city) AS city, min(locality) AS locality FROM public.workspaces WHERE status = 'published'
            GROUP BY lower(city), lower(locality)
        `);
        const locations = monitorLocations(pairs);
        if (!workspaces.length) return monitorOverview({ now, workspaces, locations, query, pending: [], notifications: [] });
        const byId = new Map(workspaces.map(workspace => [workspace.id, workspace]));
        const ids = [...byId.keys()];
        const inventory = await inventoryFor(client, ids, { start: now, end: new Date(Number(now) + 1) });
        const stats = await bookingStats(client, ids, now);
        const { rows: imminent } = await client.query(`
            SELECT id, workspace_id, start_at, end_at, party_size FROM public.bookings
            WHERE workspace_id = ANY($1::bigint[]) AND status = 'pending' AND start_at > $2 AND start_at <= $3
            ORDER BY start_at, id LIMIT $4
        `, [ids, now, new Date(Number(now) + monitorPendingWindowMs), monitorAttentionLimit]);
        const notifications = await failedNotifications(client, ids, now);
        const localTime = localTimeReader();
        return monitorOverview({
            now, locations, query, notifications,
            workspaces: workspaces.map(workspace => {
                const info = stats.get(workspace.id);
                return monitorRow(workspace, inventory.get(workspace.id), now, info?.pending_count, info?.id ? info : null, localTime);
            }),
            pending: imminent.map(booking => {
                const workspace = byId.get(booking.workspace_id);
                return { ...monitorBooking(booking), workspaceId: workspace.id, workspaceName: workspace.name, timeZone: workspace.time_zone };
            }),
        });
    });
    res.json(snapshot);
});

liveWorkspaceRoutes.get('/:id', async (req, res) => {
    only(req.query, ['date']);
    if (!isId(req.params.id)) throw notFound('Published workspace not found.');
    const data = await readSnapshot(async (client, now) => {
        const { rows: [workspace] } = await client.query(`
            SELECT ${workspaceColumns} FROM public.workspaces WHERE id = $1 AND status = 'published'
        `, [req.params.id]);
        if (!workspace) throw notFound('Published workspace not found.');
        const day = workspaceDay(now, workspace.time_zone, req.query.date);
        const ids = [workspace.id];
        const current = (await inventoryFor(client, ids, { start: now, end: new Date(Number(now) + 1) })).get(workspace.id);
        const info = (await bookingStats(client, ids, now)).get(workspace.id);
        const { rows: dailyBookings } = await client.query(`
            SELECT id, status, start_at, end_at, party_size FROM public.bookings
            WHERE workspace_id = $1 AND start_at < $3 AND end_at > $2
                AND (status IN ('confirmed', 'completed') OR (status = 'pending' AND start_at > $4))
        `, [workspace.id, day.startAt, day.endAt, now]);
        const { rows: blocks } = await client.query(`
            SELECT id, start_at, end_at, reason FROM public.workspace_blocks
            WHERE workspace_id = $1 AND start_at < $3 AND end_at > $2
        `, [workspace.id, day.startAt, day.endAt]);
        const confirmed = dailyBookings.filter(booking => booking.status !== 'pending');
        const pending = dailyBookings.filter(booking => booking.status === 'pending');
        return {
            asOf: now,
            workspace: monitorRow(workspace, current, now, info?.pending_count, info?.id ? info : null),
            day: monitorTimeline(day, { weekly: current?.weekly ?? [], blocks, bookings: confirmed }, pending),
            notifications: await failedNotifications(client, ids, now),
        };
    });
    res.json({ data });
});
