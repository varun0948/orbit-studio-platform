export const styles = {quiet: 'Quiet & focused', collaborative: 'Collaborative', client_facing: 'Client-facing', hybrid: 'Hybrid'};
export const types = {shared_desk: 'Shared desk', private_cabin: 'Private cabin', meeting_room: 'Meeting room'};
export const minimumListingPhotos = 2;

export function isSampleWorkspace(workspace) {
    return Boolean(workspace.isDemo || workspace.name.startsWith('Sample · '));
}

export function workspaceDisplayName(workspace) {
    return isSampleWorkspace(workspace) ? workspace.name.replace(/^Sample · /, '') : workspace.name;
}

export function distinctListingPhotos(images = []) {
    const byUrl = new Map();
    for (const image of images) {
        const url = image.url?.split('#', 1)[0];
        if (url && !byUrl.has(url)) byUrl.set(url, image);
    }
    return [...byUrl.values()];
}
export function money(minor, currency = 'INR') {
    return new Intl.NumberFormat('en-IN', {style: 'currency', currency, maximumFractionDigits: 2}).format(Number(minor) / 100);
}
export function when(instant, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
    return new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeStyle: 'short', timeZone}).format(new Date(instant));
}
export function localInput(instant, timeZone) {
    if (!instant) return '';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(instant)).map(part => [part.type, part.value]));
    return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute;
}
export function zonedInstant(value, timeZone) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Choose a complete date and time.');
    const [year, month, day, hour, minute] = value.match(/\d+/g).map(Number);
    const wall = Date.UTC(year, month - 1, day, hour, minute);
    if (new Date(wall).toISOString().slice(0,16) !== value) throw new Error('Choose a valid calendar date and time.');
    const offsets = new Set();
    for (const hours of [-36, -24, -12, 0, 12, 24, 36]) {
        const instant = wall + hours * 3600000;
        const local = localInput(instant, timeZone);
        offsets.add(Date.parse(local + ':00Z') - instant);
    }
    const candidates = [...offsets].map(offset => wall - offset).filter(candidate => localInput(candidate, timeZone) === value);
    if (candidates.length !== 1) throw new Error(candidates.length ? 'This local time occurs twice during the clock change. Choose a different time.' : 'This local time does not exist during the clock change. Choose a different time.');
    return new Date(candidates[0]).toISOString();
}
export function intervalInputs(startLocal, endLocal, timeZone, now = Date.now()) {
    const startAt = zonedInstant(startLocal, timeZone);
    const endAt = zonedInstant(endLocal, timeZone);
    const start = Date.parse(startAt), end = Date.parse(endAt);
    if (start <= now) throw new Error('Choose a future start time.');
    if (end <= start || end - start > 8 * 3600000) throw new Error('Choose an interval longer than zero and no more than eight hours.');
    if (end > now + 90 * 86400000) throw new Error('Bookings can end up to 90 days from now.');
    if (Number(startLocal.slice(-2)) % 30 || Number(endLocal.slice(-2)) % 30) throw new Error('Choose times on the hour or half-hour.');
    return {startAt, endAt};
}
export function safeDraft(key, ownerId, initial) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(key));
        return saved?.version === 1 && (saved.ownerId == null || String(saved.ownerId) === ownerId) ? {...initial, ...saved.values} : initial;
    } catch {return initial;}
}
export function saveDraft(key, ownerId, values) {
    try {sessionStorage.setItem(key, JSON.stringify({version: 1, ownerId, values}));} catch { /* Keep the current in-memory draft. */ }
}

export function restoreBookingSelection(initial, saved, urlSelection, sourceQuery) {
    const sameContext = saved.workspaceId === initial.workspaceId && saved.sourceQuery === sourceQuery;
    const values = {...initial,...urlSelection,...(sameContext?saved:{})};
    return {...values,workspaceId:initial.workspaceId,sourceQuery,notes:String(values.notes||'').slice(0,2000)};
}
