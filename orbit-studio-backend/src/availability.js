import { ApiError } from './http.js';
import { dayMs, localTimeReader, minuteMs } from './time.js';

const emptyInventory = Object.freeze({ weekly: [], blocks: [], bookings: [] });

export function quoteFor(workspace, partySize, duration) {
    const multiplier = workspace.inventory_mode === 'shared' ? partySize : 1;
    const hour = 3_600_000n;
    const amount = BigInt(workspace.price_minor) * BigInt(multiplier) * BigInt(duration);
    return {
        currency: workspace.currency,
        priceMinor: workspace.price_minor,
        priceUnit: 'hour',
        pricePer: workspace.inventory_mode === 'shared' ? 'seat' : 'workspace',
        totalMinor: Number((amount + hour / 2n) / hour),
    };
}

function intersects(row, start, end) {
    return new Date(row.start_at) < end && new Date(row.end_at) > start;
}

function openThroughout(weekly, start, end, zone, localTime) {
    for (let time = Number(start); time < Number(end); time += minuteMs) {
        const local = localTime(time, zone);
        if (!weekly.some((row) => row.weekday === local.weekday
            && row.start_minute <= local.minute && row.end_minute > local.minute)) return false;
    }
    return true;
}

export function peakSeats(bookings, start, end) {
    const boundaries = [];
    for (const booking of bookings) {
        const from = Math.max(start, new Date(booking.start_at));
        const to = Math.min(end, new Date(booking.end_at));
        if (from >= to) continue;
        boundaries.push({ time: from, seats: booking.party_size }, { time: to, seats: -booking.party_size });
    }
    boundaries.sort((a, b) => a.time - b.time || a.seats - b.seats);
    let count = 0;
    let peak = 0;
    for (const boundary of boundaries) {
        count += boundary.seats;
        peak = Math.max(peak, count);
    }
    return peak;
}

export function availabilityFor(workspace, search, inventory = emptyInventory, localTime = localTimeReader()) {
    const { start, end, partySize, now } = search;
    const data = {
        startAt: start ?? null, endAt: end ?? null, partySize,
        timeZone: workspace.time_zone, status: 'unchecked', reason: null,
        remainingCapacity: null, checkedAt: start ? now : null, quote: null,
    };
    if (!start) return data;

    const aligned = localTime(start, workspace.time_zone).onGrid && localTime(end, workspace.time_zone).onGrid;
    if (aligned && partySize <= workspace.capacity) data.quote = quoteFor(workspace, partySize, end - start);
    const unavailable = { ...data, status: 'unavailable', remainingCapacity: 0 };
    if (start <= now) return { ...unavailable, reason: 'time_passed' };
    if (!aligned) return { ...unavailable, reason: 'outside_slot_grid' };
    if (inventory.blocks.some((block) => intersects(block, start, end))) {
        return { ...unavailable, reason: 'blocked' };
    }
    if (!openThroughout(inventory.weekly, start, end, workspace.time_zone, localTime)) {
        return { ...unavailable, reason: 'outside_hours' };
    }

    const remainingCapacity = workspace.inventory_mode === 'exclusive'
        ? (inventory.bookings.some((booking) => intersects(booking, start, end)) ? 0 : workspace.capacity)
        : Math.max(0, workspace.capacity - peakSeats(inventory.bookings, start, end));
    if (partySize > workspace.capacity) {
        return { ...data, status: 'unavailable', reason: 'party_exceeds_capacity', remainingCapacity };
    }
    const fits = remainingCapacity >= partySize;
    return { ...data, status: fits ? 'available' : 'booked', reason: fits ? null : 'reserved', remainingCapacity };
}

// Repeated wall times cannot be selected by the local-time booking form.
function isUnambiguous(time, zone, localTime, offsetFormat) {
    function offset(at) {
        const name = offsetFormat.formatToParts(at).find(({ type }) => type === 'timeZoneName').value;
        return Date.parse('2000-01-01T00:00:00' + (name.slice(3) || 'Z'));
    }

    const currentOffset = offset(time);
    const current = localTime(time, zone);
    return [-dayMs, dayMs].every((day) => {
        const alternate = time + offset(time + day) - currentOffset;
        const wall = localTime(alternate, zone);
        return alternate === time || wall.weekday !== current.weekday || wall.minute !== current.minute;
    });
}

export async function nextAvailableSlot(client, workspace, { start, duration, partySize, now }) {
    const length = duration * minuteMs;
    const first = Math.ceil(Math.max(Number(start), Number(now) + 1) / minuteMs) * minuteMs;
    const horizon = Number(now) + 90 * dayMs;
    if (partySize > workspace.capacity || first + length > horizon) return null;

    const inventory = (await inventoryFor(client, [workspace.id], {
        start: new Date(first), end: new Date(horizon),
    })).get(workspace.id);
    if (!inventory?.weekly.length) return null;

    const zone = workspace.time_zone;
    const localTime = localTimeReader();
    const offsetFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'longOffset' });
    let time = first;
    while (time + length <= horizon) {
        const local = localTime(time, zone);
        if (local.onGrid && local.minute >= 9 * 60 && local.minute <= 21 * 60
            && inventory.weekly.some((window) => window.weekday === local.weekday
            && window.start_minute <= local.minute && local.minute < window.end_minute)) {
            const start = new Date(time);
            const end = new Date(time + length);
            const checked = availabilityFor(workspace, { start, end, partySize, now }, inventory, localTime);
            if (checked.status === 'available' && isUnambiguous(time, zone, localTime, offsetFormat)
                && isUnambiguous(Number(end), zone, localTime, offsetFormat)) {
                return { startAt: start.toISOString(), endAt: end.toISOString() };
            }
        }
        time += (30 - local.minute % 30) * minuteMs;
    }
    return null;
}

export async function inventoryFor(client, ids, { start, end }) {
    const byWorkspace = new Map();
    if (!ids.length) return byWorkspace;
    const { rows } = await client.query(`
        SELECT workspace_id, 'weekly' AS kind,
            jsonb_agg(jsonb_build_object('weekday', weekday, 'start_minute', start_minute, 'end_minute', end_minute)) AS entries
        FROM public.workspace_weekly_hours WHERE workspace_id = ANY($1::bigint[]) GROUP BY workspace_id
        UNION ALL
        SELECT workspace_id, 'blocks', jsonb_agg(jsonb_build_object('start_at', start_at, 'end_at', end_at))
        FROM public.workspace_blocks
        WHERE workspace_id = ANY($1::bigint[]) AND start_at < $3 AND end_at > $2 GROUP BY workspace_id
        UNION ALL
        SELECT workspace_id, 'bookings', jsonb_agg(jsonb_build_object('start_at', start_at, 'end_at', end_at, 'party_size', party_size))
        FROM public.bookings
        WHERE workspace_id = ANY($1::bigint[]) AND status = 'confirmed' AND start_at < $3 AND end_at > $2 GROUP BY workspace_id
    `, [ids, start, end]);
    for (const row of rows) {
        if (!byWorkspace.has(row.workspace_id)) byWorkspace.set(row.workspace_id, { ...emptyInventory });
        byWorkspace.get(row.workspace_id)[row.kind] = row.entries;
    }
    return byWorkspace;
}

async function futureConfirmations(client, id) {
    const { rows } = await client.query(`
        SELECT id, start_at, end_at, party_size
        FROM public.bookings WHERE workspace_id = $1 AND status = 'confirmed' AND end_at > clock_timestamp()
        ORDER BY start_at, id
    `, [id]);
    return rows;
}

function rejectConflicts(bookings) {
    if (bookings.length) {
        throw new ApiError(409, 'CONFIRMED_BOOKING_CONFLICT', 'This change conflicts with confirmed bookings.', {
            bookingIds: bookings.map(({ id }) => id),
        });
    }
}

export async function protectListingBookings(client, current, changes) {
    const moved = ['city', 'locality', 'address_line', 'time_zone', 'inventory_mode'].some((key) =>
        Object.hasOwn(changes, key) && changes[key] !== current[key]);
    const capacityReduced = 'capacity' in changes && changes.capacity < current.capacity;
    if (!moved && !capacityReduced) return;
    const bookings = await futureConfirmations(client, current.id);
    if (moved) rejectConflicts(bookings);
    if (capacityReduced) {
        const now = Date.now();
        const conflicts = bookings.filter((booking) => current.inventory_mode === 'exclusive'
            ? booking.party_size > changes.capacity
            : peakSeats(bookings, Math.max(now, Number(booking.start_at)), booking.end_at) > changes.capacity);
        rejectConflicts(conflicts);
    }
}

export async function protectScheduleBookings(client, workspace, schedule) {
    const bookings = await futureConfirmations(client, workspace.id);
    const localTime = localTimeReader();
    const conflicts = bookings.filter(({ start_at: start, end_at: end }) =>
        schedule.blocks.some((block) => intersects(block, start, end))
        || !openThroughout(schedule.weekly, start, end, workspace.time_zone, localTime));
    rejectConflicts(conflicts);
}
