import { invalid } from './http.js';

export const workStyles = ['quiet', 'collaborative', 'client_facing', 'hybrid'];
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isId(value) {
    return typeof value === 'string' && /^-?\d{1,19}$/.test(value)
        && BigInt(value) >= -9223372036854775808n && BigInt(value) <= 9223372036854775807n;
}

export function only(object, allowed) {
    if (!object || Array.isArray(object) || typeof object !== 'object') {
        throw invalid('body', 'Enter an object.');
    }
    for (const key of Object.keys(object)) {
        if (!allowed.includes(key)) throw invalid(key, 'This field is not supported.');
    }
}

export function text(value, field, max, { optional = false } = {}) {
    if (optional && (value === null || value === undefined)) return null;
    if (typeof value !== 'string' || !value.trim() || value.includes('\0') || [...value.trim()].length > max) {
        throw invalid(field, `Enter text between 1 and ${max} characters.`);
    }
    return value.trim();
}

export function integer(value, field, min, max) {
    if (!Number.isSafeInteger(value) || value < min || value > max) {
        throw invalid(field, `Enter a whole number from ${min} to ${max}.`);
    }
    return value;
}

export function queryInteger(value, field, min, max) {
    return integer(typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN, field, min, max);
}

export function choice(value, field, values) {
    if (!values.includes(value)) throw invalid(field, 'Select a supported value.');
    return value;
}

export function boolean(value, field) {
    if (typeof value !== 'boolean') throw invalid(field, 'Choose true or false.');
    return value;
}

export function styleTags(value) {
    if (!Array.isArray(value) || value.length > workStyles.length || new Set(value).size !== value.length) {
        throw invalid('workStyles', 'Select distinct work styles.');
    }
    return value.map((style) => choice(style, 'workStyles', workStyles));
}

export function phone(value, field = 'phone') {
    if (typeof value !== 'string' || !/^\+[1-9]\d{7,14}$/.test(value)) {
        throw invalid(field, 'Enter an international phone number, including the country code.');
    }
    return value;
}

export function pagination(query) {
    const page = queryInteger(query.page ?? '1', 'page', 1, 1000000);
    const pageSize = queryInteger(query.pageSize ?? '20', 'pageSize', 1, 50);
    return { page, pageSize, offset: (page - 1) * pageSize };
}
