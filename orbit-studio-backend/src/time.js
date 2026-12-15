import { invalid } from './http.js';

const datePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3}0*)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i;
export const minuteMs = 60_000;
export const dayMs = 24 * 60 * minuteMs;

export function instant(value, field) {
    const parts = typeof value === 'string' && datePattern.exec(value);
    const date = parts ? new Date(value) : new Date(NaN);
    if (!parts || !Number.isFinite(date.getTime()) || value.startsWith('0000')) {
        throw invalid(field, 'Enter a valid timestamp with its UTC offset.');
    }
    const [, year, month, day, hour, minute, second] = parts.map(Number);
    // JavaScript normalizes impossible dates and 24:00, which the API rejects.
    const latestDay = new Date(Date.UTC(year < 100 ? year + 400 : year, month, 0)).getUTCDate();
    if (day > latestDay || hour > 23 || minute > 59 || second > 59) {
        throw invalid(field, 'Enter a valid timestamp with its UTC offset.');
    }
    return date;
}

export function interval(input, { now, booking = false } = {}) {
    const start = instant(input.startAt, 'startAt');
    const end = instant(input.endAt, 'endAt');
    if (end <= start) throw invalid('endAt', 'Choose an end time after the start.');
    if (booking && end - start > 8 * 60 * minuteMs) throw invalid('endAt', 'Choose a duration of up to eight hours.');
    if (booking && end.getTime() > now.getTime() + 90 * dayMs) {
        throw invalid('endAt', 'Choose an interval within the next 90 days.');
    }
    return { start, end };
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function localTimeReader() {
    const zones = new Map();
    return (date, zone) => {
        let cache = zones.get(zone);
        if (!cache) {
            cache = {
                formatter: new Intl.DateTimeFormat('en-GB', {
                    timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit',
                    second: '2-digit', hourCycle: 'h23',
                }),
                times: new Map(),
            };
            zones.set(zone, cache);
        }
        const time = Number(date);
        if (!cache.times.has(time)) {
            const parts = Object.fromEntries(cache.formatter.formatToParts(time).map(({ type, value }) => [type, value]));
            cache.times.set(time, {
                weekday: weekdays.indexOf(parts.weekday) + 1,
                minute: Number(parts.hour) * 60 + Number(parts.minute),
                onGrid: Number(parts.minute) % 30 === 0 && parts.second === '00' && time % 1000 === 0,
            });
        }
        return cache.times.get(time);
    };
}
