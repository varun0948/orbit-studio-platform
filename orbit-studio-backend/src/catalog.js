import { availabilityFor, inventoryFor } from './availability.js';
import { invalid } from './http.js';
import { launchLocationSql, launchLocationsOnly } from './launchLocations.js';
import { interval, localTimeReader } from './time.js';
import { choice, only, pagination, queryInteger, text, uuidPattern, workStyles } from './validation.js';
import { maxArea, maxCapacity, workspaceData, workspaceTypes } from './workspaces.js';

const sortOrders = {
    match: 'match_score DESC NULLS LAST, estimated_price, id',
    budget_asc: 'estimated_price, id',
    capacity_desc: 'capacity DESC, id',
    newest: 'created_at DESC, id',
};
const styleNames = {
    quiet: 'Quiet', collaborative: 'Collaborative', client_facing: 'Client-facing', hybrid: 'Hybrid',
};

function slugList(value, field) {
    if (value === undefined) return [];
    const entries = Array.isArray(value) ? value : [value];
    if (entries.length > 50) throw invalid(field, 'Select up to 50 amenities.');
    const slugs = entries.map((entry) => {
        const slug = text(entry, field, 60).toLowerCase();
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw invalid(field, 'Use valid amenity slugs.');
        return slug;
    });
    return [...new Set(slugs)];
}

export function datedSearch(query, now) {
    return {
        partySize: queryInteger(query.partySize ?? '1', 'partySize', 1, maxCapacity),
        now,
        ...interval(query, { booking: true, now }),
    };
}

export function catalogQuery(query, now) {
    only(query, ['city', 'locality', 'type', 'partySize', 'minAreaSqFt', 'maxAreaSqFt', 'maxBudgetMinor',
        'requiredAmenities', 'preferredAmenities', 'workStyle', 'startAt', 'endAt', 'availableOnly',
        'sort', 'page', 'pageSize', 'searchId', 'launchLocationsOnly']);
    const dated = 'startAt' in query || 'endAt' in query;
    const time = dated ? datedSearch(query, now) : {
        partySize: queryInteger(query.partySize ?? '1', 'partySize', 1, maxCapacity), now,
    };
    const filters = {
        ...time,
        ...pagination(query),
        launchLocationsOnly: launchLocationsOnly(query.launchLocationsOnly),
        city: text(query.city, 'city', 120, { optional: true }),
        locality: text(query.locality, 'locality', 120, { optional: true }),
        type: query.type === undefined ? null : choice(query.type, 'type', workspaceTypes),
        areaMin: query.minAreaSqFt === undefined ? null : queryInteger(query.minAreaSqFt, 'minAreaSqFt', 1, maxArea),
        areaMax: query.maxAreaSqFt === undefined ? null : queryInteger(query.maxAreaSqFt, 'maxAreaSqFt', 1, maxArea),
        budget: query.maxBudgetMinor === undefined ? null : queryInteger(query.maxBudgetMinor, 'maxBudgetMinor', 0, Number.MAX_SAFE_INTEGER),
        required: slugList(query.requiredAmenities, 'requiredAmenities'),
        preferred: slugList(query.preferredAmenities, 'preferredAmenities'),
        style: query.workStyle === undefined ? null : choice(query.workStyle, 'workStyle', workStyles),
        availableOnly: choice(query.availableOnly ?? 'false', 'availableOnly', ['true', 'false']) === 'true',
        sort: choice(query.sort ?? 'match', 'sort', Object.keys(sortOrders)),
        searchId: query.searchId ?? null,
    };
    if (filters.areaMax !== null && filters.areaMin > filters.areaMax) {
        throw invalid('maxAreaSqFt', 'Choose a maximum area at or above the minimum.');
    }
    if (filters.availableOnly && !dated) throw invalid('startAt', 'Choose start and end times to filter availability.');
    if (filters.searchId !== null) {
        if (typeof filters.searchId !== 'string' || !uuidPattern.test(filters.searchId)) {
            throw invalid('searchId', 'Use a valid search ID.');
        }
        filters.searchId = filters.searchId.toLowerCase();
    }
    return filters;
}

function rankedCatalog(filters) {
    const values = [];
    const bind = (value) => '$' + values.push(value);
    const party = bind(filters.partySize);
    const duration = bind(filters.start ? filters.end - filters.start : 3_600_000);
    const where = ["w.status = 'published'", `w.capacity >= ${party}`];
    if (filters.launchLocationsOnly) where.push(launchLocationSql(bind));
    if (filters.city) where.push(`lower(w.city) = lower(${bind(filters.city)})`);
    if (filters.locality) where.push(`lower(w.locality) = lower(${bind(filters.locality)})`);
    if (filters.type) where.push(`w.type = ${bind(filters.type)}`);
    if (filters.areaMin !== null) where.push(`w.area_sq_ft >= ${bind(filters.areaMin)}`);
    if (filters.areaMax !== null) where.push(`w.area_sq_ft <= ${bind(filters.areaMax)}`);
    const amenityCount = (slugs) => `(
        SELECT count(*) FROM public.workspace_amenities wa JOIN public.amenities a ON a.id = wa.amenity_id
        WHERE wa.workspace_id = w.id AND a.slug = ANY(${bind(slugs)}::text[])
    )`;
    if (filters.required.length) where.push(`${amenityCount(filters.required)} = ${bind(filters.required.length)}`);

    const weights = [];
    const scores = [];
    if (filters.preferred.length) {
        weights.push(60);
        scores.push(`60.0 * ${amenityCount(filters.preferred)} / ${filters.preferred.length}`);
    }
    if (filters.style) {
        weights.push(40);
        scores.push(`CASE WHEN ${bind(filters.style)} = ANY(w.work_styles) THEN 40 ELSE 0 END`);
    }
    const score = scores.length
        ? `round(100 * (${scores.join(' + ')})::numeric / ${weights.reduce((sum, weight) => sum + weight, 0)})::integer`
        : 'NULL::integer';
    const budget = filters.budget === null ? '' : `WHERE estimated_price <= ${bind(filters.budget)}`;
    const cte = `WITH ranked AS (
        SELECT w.*, round(w.price_minor::numeric *
            CASE WHEN w.inventory_mode = 'shared' THEN ${party}::integer ELSE 1 END *
            ${duration}::bigint / 3600000)::bigint AS estimated_price, ${score} AS match_score
        FROM public.workspaces w WHERE ${where.join(' AND ')}
    ), candidates AS (SELECT * FROM ranked ${budget})`;
    return { cte, values };
}

async function loadAmenities(client, ids) {
    if (!ids.length) return new Map();
    const { rows } = await client.query(`
        SELECT wa.workspace_id, jsonb_agg(jsonb_build_object('id', a.id::text, 'name', a.name, 'slug', a.slug)
            ORDER BY a.slug) AS amenities
        FROM public.workspace_amenities wa JOIN public.amenities a ON a.id = wa.amenity_id
        WHERE wa.workspace_id = ANY($1::bigint[]) GROUP BY wa.workspace_id
    `, [ids]);
    return new Map(rows.map((row) => [row.workspace_id, row.amenities]));
}

export async function searchCatalog(client, filters) {
    const { cte, values } = rankedCatalog(filters);
    const { offset, pageSize, availableOnly, page, searchId, start, now } = filters;
    const paging = availableOnly ? '' : `LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    let { rows } = await client.query(`
        ${cte} SELECT *, count(*) OVER() AS total FROM candidates ORDER BY ${sortOrders[filters.sort]} ${paging}
    `, availableOnly ? values : [...values, pageSize, offset]);
    let total = Number(rows[0]?.total ?? 0);
    if (!availableOnly && !rows.length && offset) {
        const { rows: [count] } = await client.query(`${cte} SELECT count(*) AS total FROM candidates`, values);
        total = Number(count.total);
    }
    const inventory = start ? await inventoryFor(client, rows.map(({ id }) => id), filters) : new Map();
    const localTime = localTimeReader();
    rows = rows.map((row) => ({
        ...row, availability: availabilityFor(row, filters, inventory.get(row.id), localTime),
    }));
    if (availableOnly) {
        rows = rows.filter(({ availability }) => availability.status === 'available');
        total = rows.length;
        rows = rows.slice(offset, offset + pageSize);
    }
    const amenities = await loadAmenities(client, rows.map(({ id }) => id));
    const data = rows.map((row) => {
        const assigned = amenities.get(row.id) ?? [];
        const reasons = assigned.filter(({ slug }) => filters.preferred.includes(slug)).map(({ name }) => `${name} available`);
        if (row.work_styles.includes(filters.style)) reasons.push(`${styleNames[filters.style]} work style`);
        return {
            ...workspaceData({ ...row, amenities: assigned }),
            availability: row.availability, matchScore: row.match_score, matchReasons: reasons,
        };
    });
    return { data, page, pageSize, total, searchId, checkedAt: start ? now : null };
}
