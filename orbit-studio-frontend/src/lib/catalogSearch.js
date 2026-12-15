import {intervalInputs, localInput, money, styles, types, when} from './workspace.js';

const apiKeys = new Set([
    'city', 'locality', 'type', 'partySize', 'minAreaSqFt', 'maxAreaSqFt', 'maxBudgetMinor',
    'requiredAmenities', 'preferredAmenities', 'workStyle', 'startAt', 'endAt',
    'availableOnly', 'sort', 'page', 'pageSize', 'searchId',
]);
const controls = new Set(['sort', 'page', 'pageSize', 'searchId']);
const dateKeys = ['startAt', 'endAt', 'timeZone', 'availableOnly'];
const amenityKeys = ['requiredAmenities', 'preferredAmenities'];
const defaultPageSize = '9';
const timeSummary = new Intl.DateTimeFormat('en-IN', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
});

export const catalogWorkdays = {
    quiet: 'Focus quietly',
    collaborative: 'Work with a team',
    client_facing: 'Meet a client',
};

export const catalogSortOptions = {
    match: 'Best match',
    budget_asc: 'Lowest price',
    capacity_desc: 'Largest capacity',
    newest: 'Newest',
};

export const advancedCatalogDefaults = {
    type: '',
    minAreaSqFt: '',
    maxAreaSqFt: '',
    budget: '',
    requiredAmenities: [],
    preferredAmenities: [],
    workStyle: '',
};

export function catalogApiQuery(params) {
    const query = new URLSearchParams([...params].filter(([key]) => apiKeys.has(key)));
    if (!query.has('pageSize')) query.set('pageSize', defaultPageSize);
    return query.toString();
}

export function catalogLocationDefaults(params, preferredLocation) {
    if (params.size || !preferredLocation?.city) return params;
    const next = new URLSearchParams({city: preferredLocation.city});
    if (preferredLocation.locality) next.set('locality', preferredLocation.locality);
    return next;
}

export function catalogDraft(params, fallbackZone) {
    const timeZone = params.get('timeZone') || fallbackZone;
    let startLocal = '';
    let endLocal = '';
    try {
        startLocal = localInput(params.get('startAt'), timeZone);
        endLocal = localInput(params.get('endAt'), timeZone);
    } catch {
        // Keep the original URL for the API to validate.
    }
    return {
        city: params.get('city')?.trim() || '',
        locality: params.get('locality')?.trim() || '',
        partySize: params.get('partySize') || '1',
        type: params.get('type') || '',
        minAreaSqFt: params.get('minAreaSqFt') || '',
        maxAreaSqFt: params.get('maxAreaSqFt') || '',
        budget: params.has('maxBudgetMinor') ? String(Number(params.get('maxBudgetMinor')) / 100) : '',
        requiredAmenities: params.getAll('requiredAmenities'),
        preferredAmenities: params.getAll('preferredAmenities'),
        workStyle: params.get('workStyle') || '',
        sort: params.get('sort') || 'match',
        availableOnly: params.get('availableOnly') === 'true',
        startLocal,
        endLocal,
        timeZone,
    };
}

function checkInteger(value, max, message) {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1 || number > max) throw new Error(message);
    return number;
}

export function catalogSearchParams(draft, pageSize) {
    const next = new URLSearchParams();
    for (const field of ['city', 'locality', 'type', 'workStyle', 'sort']) {
        const value = draft[field].trim();
        if (value) next.set(field, value);
    }
    const people = checkInteger(draft.partySize, 10000, 'Enter a group size between 1 and 10,000.');
    next.set('partySize', String(people));

    if (draft.minAreaSqFt !== '') {
        const minArea = checkInteger(draft.minAreaSqFt, 10000000, 'Enter a valid minimum area in square feet.');
        next.set('minAreaSqFt', String(minArea));
    }
    if (draft.maxAreaSqFt !== '') {
        const maxArea = checkInteger(draft.maxAreaSqFt, 10000000, 'Enter a valid maximum area in square feet.');
        if (maxArea < Number(draft.minAreaSqFt)) throw new Error('Maximum area must be at least the minimum area.');
        next.set('maxAreaSqFt', String(maxArea));
    }
    if (draft.budget !== '') {
        const budget = Math.round(Number(draft.budget) * 100);
        if (!Number.isSafeInteger(budget) || Number(draft.budget) < 0) throw new Error('Enter a valid budget of ₹0 or more.');
        next.set('maxBudgetMinor', String(budget));
    }
    for (const field of amenityKeys) {
        for (const slug of draft[field]) next.append(field, slug);
    }

    if (draft.startLocal || draft.endLocal) {
        if (!draft.startLocal || !draft.endLocal) throw new Error('Choose both a start and an end time.');
        const {startAt, endAt} = intervalInputs(draft.startLocal, draft.endLocal, draft.timeZone);
        next.set('startAt', startAt);
        next.set('endAt', endAt);
        next.set('timeZone', draft.timeZone);
        if (draft.availableOnly) next.set('availableOnly', 'true');
    } else if (draft.availableOnly) {
        throw new Error('Choose a start and end time to check availability.');
    }
    if (pageSize) next.set('pageSize', pageSize);
    return next;
}

export function catalogTime(instant, timeZone) {
    try {
        return when(instant, timeZone);
    } catch {
        return instant;
    }
}

export function catalogDateSummary({startLocal, endLocal}) {
    if (!startLocal && !endLocal) return 'Any time';
    if (!startLocal || !endLocal) return 'Choose time';
    const localClock = new Date(startLocal + 'Z');
    return Number.isNaN(localClock.getTime()) ? 'Change time' : timeSummary.format(localClock);
}

export function catalogFilterChips(params, amenityOptions, timeZone) {
    const chips = [];
    let dateAdded = false;
    for (const [key, value] of params) {
        if (!apiKeys.has(key) || controls.has(key)) continue;
        if (key === 'startAt' || key === 'endAt') {
            if (dateAdded) continue;
            const times = ['startAt', 'endAt'].map(field => params.get(field)).filter(Boolean);
            chips.push({key: 'dateRange', value, label: times.map(instant => catalogTime(instant, timeZone)).join(' – ')});
            dateAdded = true;
            continue;
        }
        if (key === 'availableOnly' && value !== 'true') continue;
        let label = value;
        switch (key) {
            case 'type': label = Object.hasOwn(types, value) ? types[value] : value; break;
            case 'partySize': label = value + (value === '1' ? ' person' : ' people'); break;
            case 'minAreaSqFt': label = 'At least ' + value + ' sq ft'; break;
            case 'maxAreaSqFt': label = 'Up to ' + value + ' sq ft'; break;
            case 'maxBudgetMinor':
                label = 'Up to ' + money(value) + (params.has('startAt') && params.has('endAt') ? ' total' : ' per hour');
                break;
            case 'requiredAmenities': label = 'Required: ' + (Object.hasOwn(amenityOptions, value) ? amenityOptions[value] : value); break;
            case 'preferredAmenities': label = 'Prefer: ' + (Object.hasOwn(amenityOptions, value) ? amenityOptions[value] : value); break;
            case 'workStyle':
                label = Object.hasOwn(catalogWorkdays, value) ? catalogWorkdays[value] : Object.hasOwn(styles, value) ? styles[value] : value;
                break;
            case 'availableOnly': label = 'Available spaces only'; break;
        }
        chips.push({key, value, label});
    }
    return chips;
}

export function removeCatalogFilter(params, key, value) {
    const next = new URLSearchParams(params);
    if (key === 'dateRange') {
        for (const field of dateKeys) next.delete(field);
    } else if (amenityKeys.includes(key)) {
        const remaining = next.getAll(key).filter(item => item !== value);
        next.delete(key);
        for (const item of remaining) next.append(key, item);
    } else {
        next.delete(key);
        if (key === 'city') next.delete('locality');
    }
    return next;
}
