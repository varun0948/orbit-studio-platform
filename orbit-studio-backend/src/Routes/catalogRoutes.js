import { Router } from 'express';
import pool, { transaction } from '../db.js';
import { availabilityFor, inventoryFor, nextAvailableSlot } from '../availability.js';
import { catalogQuery, datedSearch, searchCatalog } from '../catalog.js';
import { invalid, noStore } from '../http.js';
import { launchLocationSql, launchLocationsOnly } from '../launchLocations.js';
import { instant } from '../time.js';
import { only, queryInteger } from '../validation.js';
import { maxCapacity, readPublishedWorkspace, readWorkspace } from '../workspaces.js';

export const catalogRoutes = Router();

export async function publicAmenities(req, res) {
    const { rows } = await pool.query('SELECT id, slug, name FROM public.amenities WHERE active ORDER BY slug');
    res.json({ data: rows });
}

catalogRoutes.get('/', async (req, res) => {
    const filters = catalogQuery(req.query, new Date());
    if (filters.start || filters.searchId) res.set('Cache-Control', 'no-store');
    const data = await transaction(async (client) => {
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
        return searchCatalog(client, filters);
    });
    if (filters.searchId) {
        await pool.query('INSERT INTO public.search_events (id) VALUES ($1) ON CONFLICT DO NOTHING', [filters.searchId]);
    }
    res.json(data);
});

catalogRoutes.get('/locations', async (req, res) => {
    const values = [];
    const scope = launchLocationsOnly(req.query.launchLocationsOnly)
        ? ' AND ' + launchLocationSql(value => '$' + values.push(value)) : '';
    const { rows } = await pool.query(`
        SELECT lower(city) AS city_key, min(city) AS city, min(locality) AS locality,
            array_agg(DISTINCT time_zone ORDER BY time_zone) AS time_zones
        FROM public.workspaces WHERE status = 'published'${scope}
        GROUP BY lower(city), lower(locality) ORDER BY city_key, lower(locality)
    `, values);
    const locations = new Map();
    for (const row of rows) {
        if (!locations.has(row.city_key)) locations.set(row.city_key, { city: row.city, localities: [] });
        locations.get(row.city_key).localities.push({ name: row.locality, timeZones: row.time_zones });
    }
    res.json({ data: [...locations.values()] });
});

catalogRoutes.get('/:id/availability', noStore, async (req, res) => {
    only(req.query, ['startAt', 'endAt', 'partySize']);
    const search = datedSearch(req.query, new Date());
    const data = await transaction(async (client) => {
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
        const workspace = await readWorkspace(client, req.params.id, { published: true });
        const inventory = await inventoryFor(client, [workspace.id], search);
        return availabilityFor(workspace, search, inventory.get(workspace.id));
    });
    res.json({ data });
});

catalogRoutes.get('/:id/next-availability', noStore, async (req, res) => {
    only(req.query, ['startAt', 'duration', 'partySize']);
    const duration = queryInteger(req.query.duration, 'duration', 30, 480);
    if (duration % 30) throw invalid('duration', 'Choose a duration in half-hour steps.');
    const search = {
        start: instant(req.query.startAt, 'startAt'), duration, now: new Date(),
        partySize: queryInteger(req.query.partySize ?? '1', 'partySize', 1, maxCapacity),
    };
    const data = await transaction(async (client) => {
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
        const workspace = await readWorkspace(client, req.params.id, { published: true });
        return nextAvailableSlot(client, workspace, search);
    });
    res.json({ data });
});

catalogRoutes.get('/by-slug/:slug', async (req, res) => {
    res.json({ data: await readPublishedWorkspace(pool, req.params.slug, { bySlug: true }) });
});

catalogRoutes.get('/:id', async (req, res) => {
    res.json({ data: await readPublishedWorkspace(pool, req.params.id) });
});
