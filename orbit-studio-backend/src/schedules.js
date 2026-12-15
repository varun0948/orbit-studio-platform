import { invalid } from './http.js';
import { interval } from './time.js';
import { integer, only, text } from './validation.js';

export const workspaceWeeklyHours = `COALESCE((
    SELECT jsonb_agg(jsonb_build_object('weekday', weekday, 'start_minute', start_minute,
        'end_minute', end_minute) ORDER BY weekday, start_minute)
    FROM public.workspace_weekly_hours WHERE workspace_id = w.id
), '[]'::jsonb) AS weekly`;

// New drafts start with editable weekday opening hours in the workspace's local time.
export const defaultWeeklyHours = Array.from({ length: 5 }, (_, day) => ({
    weekday: day + 1, start_minute: 9 * 60, end_minute: 18 * 60,
}));

function localMinute(value, field, end = false) {
    if (end && value === '24:00') return 1440;
    if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):(?:00|30)$/.test(value)) {
        throw invalid(field, 'Use local HH:mm time on a 30-minute boundary.');
    }
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
}

function formatMinute(value) {
    return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function parseSchedule(body) {
    only(body, ['version', 'weeklyHours', 'blocks']);
    if (!Array.isArray(body.weeklyHours) || body.weeklyHours.length > 336) {
        throw invalid('weeklyHours', 'Enter up to 336 weekly opening windows.');
    }
    if (!Array.isArray(body.blocks) || body.blocks.length > 200) {
        throw invalid('blocks', 'Enter up to 200 dated blocks.');
    }
    const rows = body.weeklyHours.map((window) => {
        only(window, ['weekday', 'startLocalTime', 'endLocalTime']);
        const weekday = integer(window.weekday, 'weekday', 1, 7);
        const start = localMinute(window.startLocalTime, 'startLocalTime');
        const end = localMinute(window.endLocalTime, 'endLocalTime', true);
        if (end <= start) throw invalid('endLocalTime', 'End after the start and split overnight hours at midnight.');
        return { weekday, start_minute: start, end_minute: end };
    }).sort((a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute);
    const weekly = [];
    for (const window of rows) {
        const previous = weekly.at(-1);
        if (previous?.weekday === window.weekday && window.start_minute <= previous.end_minute) {
            previous.end_minute = Math.max(previous.end_minute, window.end_minute);
        } else {
            weekly.push(window);
        }
    }
    const blocks = body.blocks.map((block) => {
        only(block, ['startAt', 'endAt', 'reason']);
        const { start, end } = interval(block);
        return { start_at: start, end_at: end, reason: text(block.reason, 'reason', 1000, { optional: true }) };
    });
    return { weekly, blocks };
}

export async function loadSchedule(client, id) {
    const { rows: [result] } = await client.query(`
        SELECT w.schedule_version, ${workspaceWeeklyHours},
            COALESCE((SELECT jsonb_agg(jsonb_build_object('start_at', start_at, 'end_at', end_at, 'reason', reason)
                ORDER BY start_at, end_at, id)
                FROM public.workspace_blocks WHERE workspace_id = w.id), '[]') AS blocks
        FROM public.workspaces w WHERE w.id = $1
    `, [id]);
    return result;
}

export function weeklyHoursData(weekly) {
    return weekly.map((row) => ({
        weekday: row.weekday,
        startLocalTime: formatMinute(row.start_minute),
        endLocalTime: formatMinute(row.end_minute),
    }));
}

export function scheduleData(schedule) {
    return {
        version: schedule.schedule_version,
        weeklyHours: weeklyHoursData(schedule.weekly),
        blocks: schedule.blocks.map((row) => ({
            startAt: new Date(row.start_at).toISOString(),
            endAt: new Date(row.end_at).toISOString(),
            reason: row.reason,
        })),
    };
}

export async function insertWeeklyHours(client, id, weekly) {
    await client.query(`
        INSERT INTO public.workspace_weekly_hours (workspace_id, weekday, start_minute, end_minute)
        SELECT $1, weekday, start_minute, end_minute
        FROM jsonb_to_recordset($2::jsonb) AS windows(weekday smallint, start_minute smallint, end_minute smallint)
    `, [id, JSON.stringify(weekly)]);
}

export async function saveSchedule(client, id, { weekly, blocks }) {
    await client.query('DELETE FROM public.workspace_weekly_hours WHERE workspace_id = $1', [id]);
    await client.query('DELETE FROM public.workspace_blocks WHERE workspace_id = $1', [id]);
    await insertWeeklyHours(client, id, weekly);
    await client.query(`
        INSERT INTO public.workspace_blocks (workspace_id, start_at, end_at, reason)
        SELECT $1, start_at, end_at, reason
        FROM jsonb_to_recordset($2::jsonb) AS blocks(start_at timestamptz, end_at timestamptz, reason text)
    `, [id, JSON.stringify(blocks)]);
    await client.query(`
        UPDATE public.workspaces SET schedule_version = schedule_version + 1,
            version = version + 1, updated_at = clock_timestamp() WHERE id = $1
    `, [id]);
}
