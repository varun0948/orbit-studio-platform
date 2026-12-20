import { availabilityFor, inventoryFor } from './availability.js';
import pool, { transaction } from './db.js';
import { ApiError, invalid, notFound } from './http.js';
import { notifyEvent } from './requests.js';
import { interval } from './time.js';
import { integer, isId, only, text, uuidPattern } from './validation.js';
import { lockWorkspace, maxCapacity } from './workspaces.js';

export const bookingStatuses = ['pending', 'confirmed', 'rejected', 'cancelled', 'expired', 'completed'];
export const effectiveBookingStatus = `CASE WHEN b.status = 'pending' AND b.start_at <= CURRENT_TIMESTAMP
    THEN 'expired' ELSE b.status END`;

export function bookingData(booking) {
    return {
        id: booking.id,
        workspaceId: booking.workspace_id,
        workspaceName: booking.workspace_name,
        timeZone: booking.time_zone,
        startAt: booking.start_at,
        endAt: booking.end_at,
        partySize: booking.party_size,
        status: booking.effective_status ?? booking.status,
        quote: {
            currency: booking.currency, priceMinor: booking.price_minor, priceUnit: 'hour',
            pricePer: booking.price_per, totalMinor: Number(booking.total_minor),
        },
        createdAt: booking.created_at,
        updatedAt: booking.updated_at,
        confirmedAt: booking.confirmed_at,
        completedAt: booking.completed_at,
    };
}

export async function bookingDetail(client, booking, actor) {
    const { rows: history } = await client.query(`
        SELECT status, created_at AS at, reason FROM public.booking_history
        WHERE booking_id = $1 ORDER BY created_at, id
    `, [booking.id]);
    const detail = { ...bookingData(booking), notes: booking.notes, history };
    if (booking.customer_id === actor.id) {
        const { rowCount } = await client.query('SELECT 1 FROM public.booking_feedback WHERE booking_id = $1', [booking.id]);
        detail.feedbackSubmitted = rowCount > 0;
        detail.searchAttributed = booking.search_id !== null;
    } else {
        detail.customerId = booking.customer_id;
    }
    return detail;
}

export async function scopedBooking(client, id, actor, scope, { lock = false } = {}) {
    if (!isId(id)) throw notFound('Booking not found.');
    const permission = {
        requester: 'b.customer_id = $2',
        owner: 'w.owner_id = $2',
        admin: `EXISTS (SELECT 1 FROM public.users a WHERE a.id = $2
            AND a.role = 'admin' AND a.account_status = 'active')`,
        personal: actor.role === 'space_owner' ? '(b.customer_id = $2 OR w.owner_id = $2)' : 'b.customer_id = $2',
    };
    const { rows: [booking] } = await client.query(`
        SELECT b.*, w.owner_id, ${effectiveBookingStatus} AS effective_status
        FROM public.bookings b JOIN public.workspaces w ON w.id = b.workspace_id
        WHERE b.id = $1 AND ${permission[scope]} ${lock ? 'FOR UPDATE OF b' : ''}
    `, [id, actor.id]);
    if (!booking) throw notFound('Booking not found.');
    return booking;
}

async function appendBookingEvent(client, booking, ownerId, actor, reason) {
    await client.query(`
        INSERT INTO public.booking_history (booking_id, status, actor_id, reason) VALUES ($1, $2, $3, $4)
    `, [booking.id, booking.status, actor?.id ?? null, reason]);
    await notifyEvent(client, {
        actor, resource: 'booking', id: booking.id, event: `booking.${booking.status === 'pending' ? 'requested' : booking.status}`,
        metadata: { workspaceId: booking.workspace_id },
    }, { recipients: [booking.customer_id, ownerId] });
}

async function databaseClock(client) {
    const { rows: [{ now }] } = await client.query('SELECT clock_timestamp() AS now');
    return now;
}

function availabilityConflict() {
    return new ApiError(409, 'AVAILABILITY_CONFLICT', 'This interval is no longer available.');
}

async function requireInventory(client, workspace, search) {
    if (workspace.status !== 'published') throw availabilityConflict();
    const inventory = await inventoryFor(client, [workspace.id], search);
    const availability = availabilityFor(workspace, search, inventory.get(workspace.id));
    if (availability.status !== 'available') throw availabilityConflict();
    return availability;
}

export async function createBooking(client, body, actor) {
    only(body, ['workspaceId', 'startAt', 'endAt', 'partySize', 'quotedTotalMinor', 'notes', 'searchId']);
    const { rowCount } = await client.query(`
        SELECT id FROM public.users WHERE id = $1 AND role = 'user' AND account_status = 'active' FOR SHARE
    `, [actor.id]);
    if (!rowCount) throw new ApiError(403, 'BOOKING_ROLE_REQUIRED', 'Only active user accounts can book a workspace.');
    if (!isId(body.workspaceId)) throw invalid('workspaceId', 'Choose a workspace.');
    const partySize = integer(body.partySize, 'partySize', 1, maxCapacity);
    const expected = integer(body.quotedTotalMinor, 'quotedTotalMinor', 0, Number.MAX_SAFE_INTEGER);
    const notes = text(body.notes, 'notes', 2000, { optional: true });
    const workspace = await lockWorkspace(client, body.workspaceId);
    const now = await databaseClock(client);
    const { start, end } = interval(body, { booking: true, now });
    const { quote } = await requireInventory(client, workspace, { start, end, partySize, now });
    if (expected !== quote.totalMinor) {
        throw new ApiError(409, 'PRICE_CHANGED', 'The workspace price has changed. Review the updated quote.', { quote });
    }
    let searchId = null;
    if (typeof body.searchId === 'string' && uuidPattern.test(body.searchId)) {
        const { rows: [search] } = await client.query(`
            SELECT id FROM public.search_events WHERE id = $1
                AND created_at <= $2::timestamptz AND created_at >= $2::timestamptz - interval '7 days'
        `, [body.searchId, now]);
        searchId = search?.id ?? null;
    }
    const { rows: [record] } = await client.query(`
        INSERT INTO public.bookings (workspace_id, customer_id, workspace_name, time_zone, start_at, end_at,
            party_size, price_minor, total_minor, currency, price_per, notes, search_id)
        SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
        WHERE $5::timestamptz > clock_timestamp() RETURNING *
    `, [workspace.id, actor.id, workspace.name, workspace.time_zone, start, end, partySize,
        quote.priceMinor, quote.totalMinor, quote.currency, quote.pricePer, notes, searchId]);
    if (!record) throw availabilityConflict();
    await appendBookingEvent(client, record, workspace.owner_id, actor, null);
    return bookingDetail(client, record, actor);
}

function invalidTransition() {
    return new ApiError(409, 'INVALID_TRANSITION', 'This booking can no longer move to that status.');
}

async function setStatus(client, current, status, actor, reason) {
    const { rows: [record] } = await client.query(`
        WITH transition_time AS (SELECT clock_timestamp() AS at)
        UPDATE public.bookings b SET status = $2,
            confirmed_at = CASE WHEN $2 = 'confirmed' THEN transition_time.at ELSE b.confirmed_at END,
            completed_at = CASE WHEN $2 = 'completed' THEN transition_time.at ELSE b.completed_at END,
            updated_at = transition_time.at
        FROM transition_time WHERE b.id = $1 AND CASE $2
            WHEN 'completed' THEN b.end_at <= transition_time.at
            WHEN 'expired' THEN b.start_at <= transition_time.at
            ELSE b.start_at > transition_time.at
        END RETURNING b.*
    `, [current.id, status]);
    if (!record) throw invalidTransition();
    await appendBookingEvent(client, record, current.owner_id, actor, reason);
    return record;
}

export function changeBooking(id, actor, scope, transition, reason) {
    return transaction(async (client) => {
        const { workspace_id } = await scopedBooking(client, id, actor, scope);
        const workspace = await lockWorkspace(client, workspace_id);
        const current = await scopedBooking(client, id, actor, scope, { lock: true });
        const now = await databaseClock(client);
        if (transition === 'completed') {
            if (current.status !== 'confirmed' || now < current.end_at) throw invalidTransition();
        } else {
            const allowed = transition === 'cancelled' ? ['pending', 'confirmed'] : ['pending'];
            if (!allowed.includes(current.status) || now >= current.start_at) throw invalidTransition();
        }
        if (transition === 'cancelled' && current.customer_id !== actor.id && !reason) {
            throw invalid('reason', 'Enter a reason when cancelling a customer booking.');
        }
        if (transition === 'confirmed') {
            await requireInventory(client, workspace, {
                start: current.start_at, end: current.end_at, partySize: current.party_size, now,
            });
        }
        const updated = await setStatus(client, current, transition, actor, reason);
        return bookingDetail(client, updated, actor);
    });
}

export async function expirePending(limit = 25) {
    const { rows } = await pool.query(`
        SELECT id, workspace_id FROM public.bookings WHERE status = 'pending' AND start_at <= clock_timestamp()
        ORDER BY start_at, id LIMIT $1
    `, [limit]);
    let expired = 0;
    for (const candidate of rows) {
        expired += await transaction(async (client) => {
            const { rows: [workspace] } = await client.query(`
                SELECT owner_id FROM public.workspaces WHERE id = $1 FOR UPDATE SKIP LOCKED
            `, [candidate.workspace_id]);
            if (!workspace) return 0;
            const { rows: [booking] } = await client.query(`
                SELECT * FROM public.bookings WHERE id = $1 AND status = 'pending'
                    AND start_at <= clock_timestamp() FOR UPDATE
            `, [candidate.id]);
            if (!booking) return 0;
            await setStatus(client, { ...booking, owner_id: workspace.owner_id }, 'expired', null, null);
            return 1;
        });
    }
    return expired;
}
