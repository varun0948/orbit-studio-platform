import {intervalInputs, localInput, zonedInstant} from './workspace.js';

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

export const bookingDurations = Array.from({length: 16}, (_, index) => (index + 1) * 30);
export const bookingStartTimes = Array.from({length: (21 - 9) * 2 + 1}, (_, index) =>
    String(9 + Math.floor(index / 2)).padStart(2, '0') + (index % 2 ? ':30' : ':00'));

export function durationLabel(minutes) {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return [hours && hours + ' hr', remainder && remainder + ' min'].filter(Boolean).join(' ');
}

export function savedBookingDuration(startLocal, endLocal, savedDuration, zone) {
    if (bookingDurations.includes(savedDuration)) return savedDuration;
    try {
        const elapsed = (Date.parse(zonedInstant(endLocal, zone)) - Date.parse(zonedInstant(startLocal, zone))) / minuteMs;
        return bookingDurations.includes(elapsed) ? elapsed : 60;
    } catch {
        return 60;
    }
}

export function bookingWindow(startLocal, duration, zone, now = Date.now()) {
    if (!bookingDurations.includes(duration)) throw new Error('Choose a duration from 30 minutes to 8 hours.');
    const start = Date.parse(zonedInstant(startLocal, zone));
    const endLocal = localInput(start + duration * minuteMs, zone);
    return {...intervalInputs(startLocal, endLocal, zone, now), endLocal};
}

export function availabilityPath(workspaceId, {startAt, endAt}, partySize) {
    return '/api/workspaces/' + encodeURIComponent(workspaceId) + '/availability?' +
        new URLSearchParams({startAt, endAt, partySize});
}

export function nextAvailabilityPath(workspaceId, startAt, duration, partySize) {
    return '/api/workspaces/' + encodeURIComponent(workspaceId) + '/next-availability?' +
        new URLSearchParams({startAt, duration, partySize});
}

export function nearbyBookingWindows(startAt, duration, zone, now = Date.now()) {
    const start = Date.parse(startAt);
    const current = localInput(start, zone);
    const currentDay = Date.parse(current.slice(0, 10) + 'T00:00:00Z');
    const clock = current.slice(11);
    const candidates = new Set([-30, 30, -60, 60, -duration, duration]
        .map(offset => localInput(start + offset * minuteMs, zone)));

    for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
        const day = new Date(currentDay + dayOffset * dayMs).toISOString().slice(0, 10);
        candidates.add(day + 'T' + clock);
        candidates.add(day + 'T09:00');
    }
    candidates.delete(current);

    const valid = [];
    for (const startLocal of candidates) {
        if (!bookingStartTimes.includes(startLocal.slice(11))) continue;
        try {
            valid.push({startLocal, ...bookingWindow(startLocal, duration, zone, now)});
        } catch {
            // Past times and invalid local times cannot be offered.
        }
    }
    return valid.sort((a, b) => Math.abs(Date.parse(a.startAt) - start) - Math.abs(Date.parse(b.startAt) - start));
}

export function bookingDate(instant, zone) {
    return new Intl.DateTimeFormat('en-IN', {weekday: 'short', day: 'numeric', month: 'short', timeZone: zone})
        .format(new Date(instant));
}

export function bookingTime(instant, zone) {
    return new Intl.DateTimeFormat('en-IN', {hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zone})
        .format(new Date(instant));
}

export function bookingZoneName(instant, zone) {
    return new Intl.DateTimeFormat('en-IN', {timeZone: zone, timeZoneName: 'long'})
        .formatToParts(new Date(instant)).find(part => part.type === 'timeZoneName')?.value ?? zone;
}
