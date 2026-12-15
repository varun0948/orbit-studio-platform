import assert from 'node:assert/strict';
import test from 'node:test';
import {
    availabilityPath, bookingStartTimes, bookingWindow, nearbyBookingWindows, savedBookingDuration,
} from '../src/lib/bookingSchedule.js';

test('a saved start and end restore the elapsed duration across a clock change', () => {
    const zone = 'America/New_York';
    const now = Date.parse('2026-03-01T00:00:00Z');
    const duration = savedBookingDuration('2026-03-08T01:30', '2026-03-08T03:30', undefined, zone);
    assert.equal(duration, 60);
    assert.equal(bookingWindow('2026-03-08T01:30', duration, zone, now).endLocal, '2026-03-08T03:30');
    assert.throws(() => bookingWindow('2026-03-08T02:30', 60, zone, now), /clock change/);
    assert.throws(() => bookingWindow('2026-03-08T01:30', 15, zone, now), /duration/);
});

test('nearby candidates preserve elapsed duration and include the same local time on the next day', () => {
    const zone = 'America/New_York';
    const now = Date.parse('2026-03-07T15:00:00Z');
    const start = bookingWindow('2026-03-07T10:30', 90, zone, now);
    const options = nearbyBookingWindows(start.startAt, 90, zone, now);
    assert.equal(new Set(options.map(option => option.startAt)).size, options.length);
    assert.ok(options.every(option => Date.parse(option.startAt) > now &&
        Date.parse(option.endAt) - Date.parse(option.startAt) === 90 * 60_000));
    const nextDay = options.find(option => option.startLocal === '2026-03-08T10:30');
    assert.equal(nextDay.startAt, '2026-03-08T14:30:00.000Z');
    assert.deepEqual([...new URL(availabilityPath('42', nextDay, '3'), 'http://localhost').searchParams], [
        ['startAt', nextDay.startAt], ['endAt', nextDay.endAt], ['partySize', '3'],
    ]);
});

test('a late evening selection can end the next day in the workspace time zone', () => {
    const now = Date.parse('2026-08-20T00:00:00Z');
    const window = bookingWindow('2026-08-21T23:30', 120, 'Asia/Kolkata', now);
    assert.equal(window.endLocal, '2026-08-22T01:30');
    assert.equal(window.startAt, '2026-08-21T18:00:00.000Z');
    assert.equal(window.endAt, '2026-08-21T20:00:00.000Z');
});

test('the booking picker and nearby suggestions offer starts from 9 AM through 9 PM only', () => {
    assert.equal(bookingStartTimes.length, 25);
    assert.equal(bookingStartTimes[0], '09:00');
    assert.equal(bookingStartTimes.at(-1), '21:00');
    const options = nearbyBookingWindows('2026-08-21T21:00:00Z', 60, 'UTC', Date.parse('2026-08-20T00:00:00Z'));
    assert.ok(options.length > 0);
    assert.ok(options.every(option => bookingStartTimes.includes(option.startLocal.slice(11))));
});
