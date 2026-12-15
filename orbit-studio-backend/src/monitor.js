import { peakSeats } from './availability.js';
import { invalid } from './http.js';
import { dayMs, localTimeReader } from './time.js';
import { choice, only, pagination, text } from './validation.js';

const workspaceTypes = ['shared_desk', 'private_cabin', 'meeting_room'];
const calendarDate = /^\d{4}-\d{2}-\d{2}$/;
export const monitorAttentionLimit = 5;
export const monitorPendingWindowMs = 2 * 60 * 60 * 1000;
export const monitorFailedWindowMs = 7 * dayMs;

export function monitorQuery(raw) {
    only(raw, ['city', 'locality', 'type', 'page', 'pageSize']);
    return {
        ...pagination(raw),
        city: text(raw.city, 'city', 120, { optional: true })?.toLowerCase() ?? null,
        locality: text(raw.locality, 'locality', 120, { optional: true })?.toLowerCase() ?? null,
        type: raw.type === undefined ? null : choice(raw.type, 'type', workspaceTypes),
    };
}

function dayFormatter(timeZone) {
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    return (time) => {
        const fields = Object.fromEntries(formatter.formatToParts(time).map(({ type, value }) => [type, value]));
        return fields.year.padStart(4, '0') + '-' + fields.month + '-' + fields.day;
    };
}

// Search for the first instant of the local date. This also handles days whose clock skips midnight.
function localDayBoundary(approximate, localDate) {
    const target = Number(new Date(approximate).toISOString().slice(0, 10).replaceAll('-', ''));
    let low = approximate - 2 * dayMs;
    let high = approximate + 2 * dayMs;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (Number(localDate(middle).replaceAll('-', '')) < target) low = middle + 1;
        else high = middle;
    }
    return new Date(low);
}

export function workspaceDay(now, timeZone, requestedDate) {
    const localDate = dayFormatter(timeZone);
    const date = requestedDate ?? localDate(Number(now));
    const midnight = typeof date === 'string' && calendarDate.test(date) ? Date.parse(date + 'T00:00:00.000Z') : NaN;
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) {
        throw invalid('date', 'Choose a valid calendar date.');
    }
    const startAt = localDayBoundary(midnight, localDate);
    if (localDate(Number(startAt)) !== date) throw invalid('date', 'This date is skipped in the workspace’s time zone.');
    const endAt = localDayBoundary(midnight + dayMs, localDate);
    const weekday = new Date(midnight).getUTCDay() || 7;
    return { date, startAt, endAt, weekday };
}

export function monitorBooking(booking) {
    if (!booking) return null;
    return { id: String(booking.id), startAt: booking.start_at, endAt: booking.end_at, partySize: booking.party_size };
}

function includesInstant(row, now) {
    return Number(new Date(row.start_at)) <= now && now < Number(new Date(row.end_at));
}

export function monitorRow(workspace, inventory, now, pendingCount, nextBooking, localTime = localTimeReader()) {
    const { weekly = [], blocks = [], bookings = [] } = inventory ?? {};
    const nowMs = Number(now);
    const { weekday, minute } = localTime(now, workspace.time_zone);
    let status;
    let remainingCapacity = 0;
    if (!weekly.length) {
        status = 'unscheduled';
    } else if (blocks.some(block => includesInstant(block, nowMs))) {
        status = 'blocked';
    } else if (!weekly.some(window => window.weekday === weekday && window.start_minute <= minute && minute < window.end_minute)) {
        status = 'closed';
    } else {
        const committed = workspace.inventory_mode === 'shared'
            ? peakSeats(bookings, nowMs, nowMs + 1)
            : bookings.some(booking => includesInstant(booking, nowMs)) ? workspace.capacity : 0;
        remainingCapacity = Math.max(0, workspace.capacity - committed);
        status = remainingCapacity === 0 ? 'booked' : 'available';
    }
    return {
        id: String(workspace.id), name: workspace.name, city: workspace.city, locality: workspace.locality,
        type: workspace.type, timeZone: workspace.time_zone, inventoryMode: workspace.inventory_mode,
        capacity: workspace.capacity, isDemo: Boolean(workspace.demo_key), status, remainingCapacity,
        pendingCount: Number(pendingCount ?? 0), nextBooking: monitorBooking(nextBooking),
    };
}

export function monitorLocations(pairs) {
    const cities = new Map();
    for (const { city, locality } of pairs) {
        const cityKey = city.toLowerCase();
        if (!cities.has(cityKey)) cities.set(cityKey, { city, localities: new Map() });
        const localities = cities.get(cityKey).localities;
        const localityKey = locality.toLowerCase();
        if (!localities.has(localityKey)) localities.set(localityKey, locality);
    }
    return [...cities.values()].map(({ city, localities }) => ({
        city, localities: [...localities.values()].sort((a, b) => a.localeCompare(b, 'en-IN')),
    })).sort((a, b) => a.city.localeCompare(b.city, 'en-IN'));
}

export function monitorOverview({ now, workspaces, locations, query, pending, notifications }) {
    const counts = { available: 0, booked: 0, blocked: 0, closed: 0, unscheduled: 0 };
    const unscheduled = [];
    for (const workspace of workspaces) {
        counts[workspace.status]++;
        if (workspace.status === 'unscheduled' && unscheduled.length < monitorAttentionLimit) {
            unscheduled.push({ workspaceId: workspace.id, workspaceName: workspace.name, city: workspace.city });
        }
    }
    const { page, pageSize, offset } = query;
    return {
        data: { asOf: now, counts, locations, workspaces: workspaces.slice(offset, offset + pageSize),
            attention: { pending: pending.slice(0, monitorAttentionLimit), unscheduled, notifications: notifications.slice(0, monitorAttentionLimit) } },
        page, pageSize, total: workspaces.length,
    };
}

const earlier = (a, b) => Number(new Date(a.start_at)) - Number(new Date(b.start_at)) || String(a.id).localeCompare(String(b.id));

export function monitorTimeline({ date, startAt, endAt, weekday }, inventory, pending) {
    const overlaps = row => new Date(row.start_at) < endAt && new Date(row.end_at) > startAt;
    return {
        date, startAt, endAt,
        weeklyHours: inventory.weekly.filter(window => window.weekday === weekday)
            .sort((a, b) => a.start_minute - b.start_minute)
            .map(window => ({ startMinute: window.start_minute, endMinute: window.end_minute })),
        confirmed: inventory.bookings.filter(overlaps).sort(earlier).map(monitorBooking),
        blocks: inventory.blocks.filter(overlaps).sort(earlier).map(block => ({
            id: String(block.id), startAt: block.start_at, endAt: block.end_at, reason: block.reason || '',
        })),
        pending: pending.filter(overlaps).sort(earlier).map(monitorBooking),
    };
}
