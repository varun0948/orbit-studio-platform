import { ApiError, invalid, notFound } from './http.js';
import { weeklyHoursData, workspaceWeeklyHours } from './schedules.js';
import { choice, integer, isId, only, styleTags, text } from './validation.js';

export const workspaceTypes = ['private_cabin', 'shared_desk', 'meeting_room'];
export const workspaceStatuses = ['draft', 'pending_review', 'published', 'rejected', 'paused'];
export const inventoryModes = ['shared', 'exclusive'];
export const maxCapacity = 10000;
export const maxArea = 10000000;
export const maxPrice = 100000000;
const workspaceSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:--[0-9]+)?$/;

export const workspaceAmenities = `COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', a.id::text, 'slug', a.slug, 'name', a.name) ORDER BY a.slug)
    FROM public.workspace_amenities wa JOIN public.amenities a ON a.id = wa.amenity_id
    WHERE wa.workspace_id = w.id
), '[]'::jsonb) AS amenities`;

export function workspaceData(row) {
    return {
        id: row.id,
        slug: row.slug,
        isDemo: Boolean(row.demo_key),
        name: row.name,
        description: row.description,
        type: row.type,
        inventoryMode: row.inventory_mode,
        capacity: row.capacity,
        areaSqFt: row.area_sq_ft,
        city: row.city,
        locality: row.locality,
        addressLine: row.address_line,
        timeZone: row.time_zone,
        priceMinor: row.price_minor,
        currency: row.currency,
        priceUnit: 'hour',
        pricePer: row.inventory_mode === 'shared' ? 'seat' : row.inventory_mode === 'exclusive' ? 'workspace' : null,
        amenities: row.amenities,
        workStyles: row.work_styles,
        images: row.images,
        houseRules: row.house_rules,
    };
}

export function managedWorkspaceData(row) {
    return {
        ...workspaceData(row),
        ownerId: row.owner_id,
        status: row.status,
        version: row.version,
        reviewReason: row.review_reason,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

function timeZone(value) {
    const zone = text(value, 'timeZone', 100);
    try {
        if (!/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) throw new RangeError();
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return zone;
    } catch {
        throw invalid('timeZone', 'Choose a valid IANA time zone.');
    }
}

function images(value) {
    if (!Array.isArray(value) || value.length > 12) throw invalid('images', 'Use up to 12 images.');
    return value.map((image) => {
        only(image, ['url', 'alt']);
        const url = text(image.url, 'images', 1000);
        const alt = text(image.alt, 'images', 200);
        try {
            const decoded = decodeURIComponent(url);
            const parsed = new URL(url, 'https://example.invalid');
            const relative = url.startsWith('/') && !decoded.startsWith('//') && !decoded.split('/').includes('..');
            if (/[\s\\]/.test(decoded) || parsed.username || parsed.password || parsed.protocol !== 'https:'
                || (!relative && !url.startsWith('https://'))) throw new Error();
        } catch {
            throw invalid('images', 'Use a safe site-root image path or an HTTPS image URL.');
        }
        return { url, alt };
    });
}

const fields = {
    name: ['name', (value) => text(value, 'name', 160)],
    description: ['description', (value) => text(value, 'description', 5000, { optional: true })],
    type: ['type', (value) => choice(value, 'type', workspaceTypes)],
    inventoryMode: ['inventory_mode', (value) => choice(value, 'inventoryMode', inventoryModes)],
    capacity: ['capacity', (value) => integer(value, 'capacity', 1, maxCapacity)],
    areaSqFt: ['area_sq_ft', (value) => integer(value, 'areaSqFt', 1, maxArea)],
    city: ['city', (value) => text(value, 'city', 120)],
    locality: ['locality', (value) => text(value, 'locality', 120)],
    addressLine: ['address_line', (value) => text(value, 'addressLine', 300)],
    timeZone: ['time_zone', timeZone],
    priceMinor: ['price_minor', (value) => integer(value, 'priceMinor', 0, maxPrice)],
    currency: ['currency', (value) => choice(value, 'currency', ['INR'])],
    workStyles: ['work_styles', styleTags],
    images: ['images', images],
    houseRules: ['house_rules', (value) => text(value, 'houseRules', 3000, { optional: true })],
};

export function listingChanges(body, { create = false } = {}) {
    only(body, [...Object.keys(fields), 'amenityIds', ...(create ? [] : ['version'])]);
    if (create && body.name === undefined) throw invalid('name', 'Enter a workspace name.');
    const updates = {};
    for (const [key, [column, parse]] of Object.entries(fields)) {
        if (key in body) updates[column] = parse(body[key]);
    }
    return updates;
}

export function listingValues(updates) {
    return Object.entries(updates).map(([column, value]) => column === 'images' ? JSON.stringify(value) : value);
}

function uniquePhotoCount(photos) {
    return new Set(photos.map(({ url }) => url.split('#', 1)[0])).size;
}

export async function assertComplete(client, workspace, { previousImages } = {}) {
    const required = ['name', 'description', 'type', 'inventoryMode', 'capacity', 'areaSqFt',
        'city', 'locality', 'addressLine', 'timeZone', 'priceMinor'];
    const data = workspaceData(workspace);
    for (const field of required) {
        if (data[field] === null) throw invalid(field, 'Complete this field before publication.');
    }
    // Listings already in review or live under the old rule can still save their details.
    const requiredPhotos = previousImages && uniquePhotoCount(previousImages) < 2 ? 1 : 2;
    if (uniquePhotoCount(workspace.images) < requiredPhotos) {
        const message = requiredPhotos === 1 ? 'Add a cover image with alternative text.'
            : 'Add at least two distinct workspace photos with alternative text.';
        throw invalid('images', message);
    }
    const { rowCount } = await client.query(
        'SELECT 1 FROM public.workspace_weekly_hours WHERE workspace_id = $1 LIMIT 1', [workspace.id],
    );
    if (!rowCount) throw invalid('weeklyHours', 'Add at least one opening window.');
}

export async function lockWorkspace(client, id, ownerId = null) {
    if (!isId(id)) throw notFound('Workspace not found.');
    const { rows: [workspace] } = await client.query(`
        SELECT * FROM public.workspaces WHERE id = $1 AND ($2::bigint IS NULL OR owner_id = $2) FOR UPDATE
    `, [id, ownerId]);
    if (!workspace) throw notFound('Workspace not found.');
    return workspace;
}

export function checkVersion(version, current) {
    integer(version, 'version', 1, 2147483647);
    if (version !== current) {
        throw new ApiError(409, 'STALE_VERSION', 'This resource changed. Refresh it and try again.', {
            currentVersion: current,
        });
    }
}

export async function replaceAmenities(client, id, values) {
    if (!Array.isArray(values) || values.length > 50 || values.some((value) => !isId(value))) {
        throw invalid('amenityIds', 'Select up to 50 distinct amenities.');
    }
    const ids = values.map((value) => String(BigInt(value)));
    if (new Set(ids).size !== ids.length) throw invalid('amenityIds', 'Select distinct amenities.');
    const { rowCount } = await client.query(`
        SELECT a.id FROM public.amenities a
        WHERE a.id = ANY($2::bigint[]) AND (a.active OR EXISTS (
            SELECT 1 FROM public.workspace_amenities wa WHERE wa.workspace_id = $1 AND wa.amenity_id = a.id
        )) ORDER BY a.id FOR SHARE
    `, [id, ids]);
    if (rowCount !== ids.length) throw invalid('amenityIds', 'Select available amenities.');
    await client.query('DELETE FROM public.workspace_amenities WHERE workspace_id = $1', [id]);
    await client.query(`
        INSERT INTO public.workspace_amenities (workspace_id, amenity_id)
        SELECT $1, unnest($2::bigint[])
    `, [id, ids]);
}

async function findWorkspace(client, column, reference, { ownerId = null, published = false, includeHours = false } = {}) {
    const hours = includeHours ? ', ' + workspaceWeeklyHours : '';
    const { rows: [workspace] } = await client.query(`
        SELECT w.*, ${workspaceAmenities}${hours} FROM public.workspaces w
        WHERE w.${column} = $1 AND ($2::bigint IS NULL OR w.owner_id = $2) AND (NOT $3::boolean OR w.status = 'published')
    `, [reference, ownerId, published]);
    if (!workspace) throw notFound('Workspace not found.');
    return workspace;
}

export async function readWorkspace(client, id, options = {}) {
    if (!isId(id)) throw notFound('Workspace not found.');
    return findWorkspace(client, 'id', id, options);
}

export async function readPublishedWorkspace(client, reference, { bySlug = false } = {}) {
    const valid = bySlug ? reference.length <= 131 && workspaceSlugPattern.test(reference) : isId(reference);
    if (!valid) throw notFound('Workspace not found.');
    const workspace = await findWorkspace(client, bySlug ? 'slug' : 'id', reference, { published: true, includeHours: true });
    return { ...workspaceData(workspace), weeklyHours: weeklyHoursData(workspace.weekly) };
}
