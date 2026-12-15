import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { alwaysOpen, publishWorkspace, slot, testApi } from './support.js';

const { pool, request, register } = await testApi();

test('named workspace details preserve numeric links and reveal only regular opening hours', async () => {
    const [owner, admin] = await Promise.all([register('owner'), register('admin')]);
    const suffix = randomUUID().slice(0, 8);
    const name = 'Caf\u00e9 Lounge ' + suffix;
    const city = 'Named Catalog ' + suffix;
    const weeklyHours = [
        { weekday: 1, startLocalTime: '09:00', endLocalTime: '17:30' },
        { weekday: 7, startLocalTime: '18:00', endLocalTime: '24:00' },
    ];
    const fixture = await publishWorkspace(request, owner, admin, { name, city }, {
        weeklyHours: [...weeklyHours].reverse(), blocks: [{ ...slot(), reason: 'Private event' }],
    });
    const slug = 'cafe-lounge-' + suffix;
    const detailPath = '/workspaces/by-slug/' + slug;
    const numeric = await request('/workspaces/' + fixture.id);
    const named = await request(detailPath);
    assert.equal(numeric.status, 200);
    assert.equal(named.status, 200);
    assert.deepEqual(named.body, numeric.body);
    assert.equal(named.body.data.slug, slug);
    assert.deepEqual(named.body.data.weeklyHours, weeklyHours);
    assert.equal('blocks' in named.body.data, false);
    assert.equal((await request('/workspaces?' + new URLSearchParams({city}))).body.data[0].slug, slug);

    const renamed = await request('/owner/workspaces/' + fixture.id, {
        method: 'PATCH', cookie: owner.cookie, body: { name: 'Renamed Workspace ' + suffix, version: fixture.version },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.data.slug, slug);
    assert.equal((await request(detailPath)).body.data.name, renamed.body.data.name);

    const sharedSlug = 'parallel-lounge-' + suffix;
    const draftSlugs = await Promise.all(Array.from({length: 3}, () => request('/owner/workspaces', {
        method: 'POST', cookie: owner.cookie, body: {name: 'Parallel Lounge ' + suffix},
    })));
    assert.equal(draftSlugs.filter(({body}) => body.data?.slug === sharedSlug).length, 1);
    for (const draft of draftSlugs) {
        assert.equal(draft.status, 201);
        const {data} = draft.body;
        assert.ok([sharedSlug, `${sharedSlug}--${data.id}`].includes(data.slug));
        assert.equal((await request('/workspaces/by-slug/' + data.slug)).status, 404);
    }

    for (const name of ['123456789', '507f1f77bcf86cd799439011', 'c16f590f-e312-4921-954a-570e948bfbdf']) {
        const draft = await request('/owner/workspaces', { method: 'POST', cookie: owner.cookie, body: {name} });
        assert.equal(draft.status, 201);
        assert.match(draft.body.data.slug, new RegExp('^workspace-' + name + '(?:--[0-9]+)?$'));
    }
    const unicode = await request('/owner/workspaces', {
        method: 'POST', cookie: owner.cookie, body: { name: '\u092C\u0948\u0920\u0915' },
    });
    assert.equal(unicode.status, 201);
    assert.equal(unicode.body.data.slug, 'workspace--' + unicode.body.data.id);
    assert.equal((await request('/workspaces/by-slug/not_a_slug')).status, 404);

    const paused = await request('/owner/workspaces/' + fixture.id + '/status', {
        method: 'PATCH', cookie: owner.cookie, body: { action: 'pause', version: renamed.body.data.version },
    });
    assert.equal(paused.status, 200);
    assert.equal((await request(detailPath)).status, 404);
});

test('application review grants a live role and owners can publish and manage only their own listings', async () => {
    const [applicant, admin, otherOwner] = await Promise.all([register(), register('admin'), register('owner')]);
    assert.deepEqual((await request('/owner-applications/me', { cookie: applicant.cookie })).body, { data: null });
    assert.equal((await request('/owner/workspaces', { cookie: applicant.cookie })).status, 401);
    const applicationForm = {
        organisationName: 'Fixture Coworking', city: 'Fixture City', contactPhone: '+919876543210', message: 'Test application',
    };
    const application = await request('/owner-applications', { method: 'POST', cookie: applicant.cookie, body: applicationForm });
    assert.equal(application.status, 201);
    assert.equal((await request('/owner-applications', { method: 'POST', cookie: applicant.cookie, body: applicationForm })).status, 409);
    const path = '/admin/owner-applications/' + application.body.data.id;
    assert.equal((await request(path, { method: 'PATCH', cookie: otherOwner.cookie, body: { decision: 'approve' } })).status, 401);
    assert.equal((await request(path, { method: 'PATCH', cookie: admin.cookie, body: { decision: 'reject' } })).status, 400);
    const approve = await request(path, { method: 'PATCH', cookie: admin.cookie, body: { decision: 'approve' } });
    assert.equal(approve.body.data.status, 'approved');
    assert.equal((await request(path, { method: 'PATCH', cookie: admin.cookie, body: { decision: 'approve' } })).status, 409);
    assert.equal((await request('/auth/me', { cookie: applicant.cookie })).body.user.role, 'space_owner');
    assert.equal((await request('/owner/workspaces', { cookie: applicant.cookie })).status, 401);
    const owner = await request('/auth/owner/login', {
        method: 'POST', body: { email: applicant.email, password: applicant.password },
    });
    assert.equal(owner.status, 200);
    assert.equal((await request('/owner/workspaces', { cookie: owner.cookie })).status, 200);

    const draft = await request('/owner/workspaces', { method: 'POST', cookie: owner.cookie, body: { name: 'Incomplete draft' } });
    assert.equal(draft.status, 201);
    const schedule = await request(`/owner/workspaces/${draft.body.data.id}/schedule`, { cookie: owner.cookie });
    assert.equal(schedule.status, 200);
    assert.deepEqual(schedule.body.data.weeklyHours, Array.from({ length: 5 }, (_, day) => ({
        weekday: day + 1, startLocalTime: '09:00', endLocalTime: '18:00',
    })));
    assert.equal((await request(`/workspaces/${draft.body.data.id}`)).status, 404);
    assert.equal((await request(`/owner/workspaces/${draft.body.data.id}/status`, {
        method: 'PATCH', cookie: owner.cookie, body: { action: 'submit', version: 1 },
    })).status, 400);

    const slug = 'fixture-' + randomUUID();
    const amenity = await request('/admin/amenities', { method: 'POST', cookie: admin.cookie, body: { slug, name: 'Bike rack' } });
    assert.equal(amenity.status, 201);
    const fixture = await publishWorkspace(request, owner, admin, { amenityIds: [amenity.body.data.id], city: slug });
    assert.equal((await request(`/owner/workspaces/${fixture.id}`, { cookie: otherOwner.cookie })).status, 404);
    assert.equal((await request(`/owner/workspaces/${fixture.id}/schedule`, { cookie: otherOwner.cookie })).status, 404);
    const found = (await request('/workspaces/locations')).body.data.find(({ city }) => city === slug);
    assert.deepEqual(found.localities, [{ name: 'Garden', timeZones: ['Asia/Kolkata'] }]);
    assert.equal((await request(`/workspaces/${fixture.id}`)).body.data.amenities[0].name, 'Bike rack');
    assert.equal((await request('/admin/amenities/' + amenity.body.data.id, {
        method: 'PATCH', cookie: admin.cookie, body: { active: false },
    })).status, 200);
    assert.ok((await request('/amenities')).body.data.every((entry) => entry.slug !== slug));
    assert.equal((await request(`/workspaces/${fixture.id}`)).body.data.amenities[0].name, 'Bike rack');

    const change = await request(`/owner/workspaces/${fixture.id}`, {
        method: 'PATCH', cookie: owner.cookie, body: { priceMinor: 40000, version: fixture.version, amenityIds: [] },
    });
    assert.equal(change.body.data.version, fixture.version + 1);
    assert.equal(change.body.data.priceMinor, 40000);
    assert.equal(change.body.data.amenities.length, 0);
    const stale = await request(`/owner/workspaces/${fixture.id}/schedule`, {
        method: 'PUT', cookie: owner.cookie, body: { version: 1, weeklyHours: alwaysOpen, blocks: [] },
    });
    assert.equal(stale.body.error.code, 'STALE_VERSION');
    assert.equal((await request(`/owner/workspaces/${fixture.id}/status`, {
        method: 'PATCH', cookie: owner.cookie, body: { action: 'pause', version: change.body.data.version },
    })).body.data.status, 'paused');
    assert.equal((await request(`/workspaces/${fixture.id}`)).status, 404);
});

test('the next booking slot preserves local 9 AM when open and skips blocked times', async () => {
    const [owner, admin] = await Promise.all([register('owner'), register('admin')]);
    const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const atLocal = time => new Date(`${day}T${time}:00+05:30`).toISOString();
    const workspace = await publishWorkspace(request, owner, admin, {}, {
        weeklyHours: alwaysOpen.map(window => ({ ...window, startLocalTime: '09:00', endLocalTime: '23:00' })),
    });
    const path = `/workspaces/${workspace.id}/next-availability?` +
        new URLSearchParams({ startAt: atLocal('09:00'), duration: '60', partySize: '2' });
    const open = await request(path);
    assert.equal(open.status, 200);
    assert.deepEqual(open.body.data, { startAt: atLocal('09:00'), endAt: atLocal('10:00') });
    const schedule = await request(`/owner/workspaces/${workspace.id}/schedule`, { cookie: owner.cookie });
    const edited = await request(`/owner/workspaces/${workspace.id}/schedule`, {
        method: 'PUT', cookie: owner.cookie, body: {
            version: schedule.body.data.version, weeklyHours: schedule.body.data.weeklyHours,
            blocks: [{ startAt: atLocal('09:00'), endAt: atLocal('11:30'), reason: 'Private event' }],
        },
    });
    assert.equal(edited.status, 200);
    const next = await request(path);
    assert.equal(next.status, 200);
    assert.deepEqual(next.body.data, { startAt: atLocal('11:30'), endAt: atLocal('12:30') });
    const late = await request(`/workspaces/${workspace.id}/next-availability?` +
        new URLSearchParams({ startAt: atLocal('21:30'), duration: '60' }));
    assert.equal(late.status, 200);
    assert.equal(late.body.data.startAt, new Date(Date.parse(atLocal('09:00')) + 86_400_000).toISOString());
});

test('listing review requires two distinct workspace photos and preserves one-photo legacy edits', async () => {
    const [owner, admin] = await Promise.all([register('owner'), register('admin')]);
    const firstPhoto = { url: '/catalog/shared-desks.webp', alt: 'Shared desks' };
    const secondPhoto = { url: '/catalog/private-cabin.webp', alt: 'A second photo' };
    const { status, body: { data: firstDraft } } = await request('/owner/workspaces', {
        method: 'POST', cookie: owner.cookie, body: {
            name: 'Photo review fixture', description: 'A workspace for testing the publication checks.',
            type: 'shared_desk', inventoryMode: 'shared', capacity: 8, areaSqFt: 480,
            city: 'Fixture City', locality: 'Garden', addressLine: '8 Fixture Street',
            timeZone: 'Asia/Kolkata', priceMinor: 35000, images: [firstPhoto],
        },
    });
    assert.equal(status, 201);
    const ownerPath = '/owner/workspaces/' + firstDraft.id;
    const adminPath = '/admin/workspaces/' + firstDraft.id;
    const schedule = await request(ownerPath + '/schedule', {
        method: 'PUT', cookie: owner.cookie, body: { version: 1, weeklyHours: alwaysOpen, blocks: [] },
    });
    assert.equal(schedule.status, 200);
    const freshDraft = (await request(ownerPath, { cookie: owner.cookie })).body.data;
    const ownerUpdate = (version, changes) =>
        request(ownerPath, { method: 'PATCH', cookie: owner.cookie, body: { version, ...changes } });
    const submit = version => request(ownerPath + '/status', {
        method: 'PATCH', cookie: owner.cookie, body: { version, action: 'submit' },
    });
    const publish = version => request(adminPath + '/status', {
        method: 'PATCH', cookie: admin.cookie, body: { version, action: 'publish' },
    });
    const assertPhotosRequired = result => {
        assert.equal(result.status, 400);
        assert.match(result.body.error.fieldErrors.images, /at least two distinct workspace photos/i);
    };

    assertPhotosRequired(await submit(freshDraft.version));
    const duplicateDraft = await ownerUpdate(freshDraft.version, {
        images: [firstPhoto, { ...firstPhoto, url: firstPhoto.url + '#detail' }],
    });
    assert.equal(duplicateDraft.status, 200);
    assertPhotosRequired(await submit(duplicateDraft.body.data.version));

    const withTwo = await ownerUpdate(duplicateDraft.body.data.version, { images: [firstPhoto, secondPhoto] });
    assert.equal(withTwo.status, 200);
    const pending = await submit(withTwo.body.data.version);
    assert.equal(pending.body.data.status, 'pending_review');
    assertPhotosRequired(await ownerUpdate(pending.body.data.version, { images: [firstPhoto] }));

    await pool.query('UPDATE public.workspaces SET images = $1::jsonb WHERE id = $2', [JSON.stringify([firstPhoto]), firstDraft.id]);
    assertPhotosRequired(await publish(pending.body.data.version));
    const legacyEdit = await ownerUpdate(pending.body.data.version, { images: [firstPhoto], priceMinor: 36000 });
    assert.equal(legacyEdit.status, 200);
    assert.equal(legacyEdit.body.data.priceMinor, 36000);
    const updated = await ownerUpdate(legacyEdit.body.data.version, { images: [firstPhoto, secondPhoto] });
    assert.equal(updated.status, 200);
    const published = await publish(updated.body.data.version);
    assert.equal(published.body.data.status, 'published');
    assertPhotosRequired(await ownerUpdate(published.body.data.version, { images: [firstPhoto] }));

    await pool.query('UPDATE public.workspaces SET images = $1::jsonb WHERE id = $2', [JSON.stringify([firstPhoto]), firstDraft.id]);
    const legacyPublishedEdit = await ownerUpdate(published.body.data.version, { images: [firstPhoto], priceMinor: 38000 });
    assert.equal(legacyPublishedEdit.status, 200);
    assert.equal(legacyPublishedEdit.body.data.priceMinor, 38000);
});

test('search filters, price basis, ranking, pagination, and idempotent analytics', async () => {
    const [owner, admin] = await Promise.all([register('owner'), register('admin')]);
    const city = 'City ' + randomUUID();
    const amenities = (await request('/amenities')).body.data;
    const wifi = amenities.find((a) => a.slug === 'wifi').id;
    const parking = amenities.find((a) => a.slug === 'parking').id;
    const first = await publishWorkspace(request, owner, admin, {
        city, amenityIds: [wifi, parking], workStyles: ['quiet'], priceMinor: 35000,
    });
    const second = await publishWorkspace(request, owner, admin, {
        city, amenityIds: [wifi], workStyles: ['quiet'], priceMinor: 27000,
    });
    await publishWorkspace(request, owner, admin, { city, priceMinor: 5, capacity: 1 });
    const searchId = randomUUID();
    const query = new URLSearchParams({
        city: ` ${city.toUpperCase()} `, locality: 'garden', type: 'shared_desk', partySize: '3',
        minAreaSqFt: '450', maxAreaSqFt: '500', requiredAmenities: 'wifi', workStyle: 'quiet', searchId, pageSize: '1',
    });
    query.append('preferredAmenities', 'wifi');
    query.append('preferredAmenities', 'parking');
    let result = await request('/workspaces?' + query);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.total, 2);
    assert.equal(result.body.data[0].id, first.id);
    assert.equal(result.body.data[0].matchScore, 100);
    assert.ok(result.body.data[0].matchReasons.includes('Parking available'));
    assert.equal(result.body.data[0].availability.status, 'unchecked');
    query.set('page', '2');
    result = await request('/workspaces?' + query);
    assert.equal(result.body.data[0].id, second.id);
    assert.equal(result.body.data[0].matchScore, 70);
    query.set('page', '99');
    assert.deepEqual((await request('/workspaces?' + query)).body.data, []);
    assert.equal((await request('/workspaces?' + query)).body.total, 2);
    const { rowCount } = await pool.query('SELECT id FROM public.search_events WHERE id = $1', [searchId]);
    assert.equal(rowCount, 1);

    query.delete('page');
    query.set('maxBudgetMinor', '105000');
    query.set('sort', 'budget_asc');
    assert.equal((await request('/workspaces?' + query)).body.data[0].id, second.id);
    for (const [key, value] of Object.entries(slot(1.5))) query.set(key, value);
    query.set('maxBudgetMinor', '130000');
    result = await request('/workspaces?' + query);
    assert.equal(result.body.total, 1);
    assert.equal(result.body.data[0].availability.quote.totalMinor, 121500);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    query.append('requiredAmenities', 'parking');
    assert.equal((await request('/workspaces?' + query)).body.total, 0);
    assert.equal((await request('/workspaces?sort=random')).status, 400);
    assert.equal((await request('/workspaces?startAt=2026-12-01T09:00:00Z')).status, 400);
    assert.equal((await request('/workspaces?availableOnly=true')).status, 400);
});

test('availability uses shared peak load, end-to-start adjacency, blocks and local slot grids', async () => {
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const { startAt, endAt } = slot(2);
    const middle = new Date(Date.parse(startAt) + 3_600_000).toISOString();
    const city = 'Availability ' + randomUUID();
    const workspace = await publishWorkspace(request, owner, admin, { city });
    const blocked = await publishWorkspace(request, owner, admin, { city, priceMinor: 10 }, { blocks: [{ startAt, endAt }] });
    for (const [start, end] of [[startAt, middle], [middle, endAt]]) {
        await pool.query(`
            INSERT INTO public.bookings (workspace_id, customer_id, workspace_name, time_zone, start_at, end_at,
                party_size, status, price_minor, total_minor, currency, price_per, confirmed_at)
            VALUES ($1, $2, $3, $4, $5, $6, 3, 'confirmed', 35000, 105000, 'INR', 'seat', clock_timestamp())
        `, [workspace.id, member.id, workspace.name, workspace.timeZone, start, end]);
    }
    const query = new URLSearchParams({ startAt, endAt, partySize: '5' });
    const result = await request(`/workspaces/${workspace.id}/availability?` + query);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.status, 'available');
    assert.equal(result.body.data.remainingCapacity, 5);
    assert.equal(result.body.data.quote.totalMinor, 350000);
    const block = await request(`/workspaces/${blocked.id}/availability?` + query);
    assert.equal(block.body.data.reason, 'blocked');
    const fullSearch = new URLSearchParams(query);
    fullSearch.set('city', city);
    fullSearch.set('availableOnly', 'true');
    fullSearch.set('pageSize', '1');
    const search = await request('/workspaces?' + fullSearch);
    assert.equal(search.body.total, 1);
    assert.equal(search.body.data[0].id, workspace.id);
    assert.equal(search.body.data[0].availability.remainingCapacity, result.body.data.remainingCapacity);
    assert.ok((await request(`/workspaces/${workspace.id}/availability?` + new URLSearchParams({
        startAt: new Date(Date.parse(startAt) + 60_000).toISOString(), endAt, partySize: '1',
    }))).body.data.reason === 'outside_slot_grid');
    assert.equal((await request(`/owner/workspaces/${workspace.id}/schedule`, {
        method: 'PUT', cookie: owner.cookie, body: { version: 2, weeklyHours: alwaysOpen, blocks: [{ startAt, endAt }] },
    })).body.error.code, 'CONFIRMED_BOOKING_CONFLICT');
    assert.equal((await request(`/owner/workspaces/${workspace.id}`, {
        method: 'PATCH', cookie: owner.cookie, body: { version: workspace.version, capacity: 2 },
    })).body.error.code, 'CONFIRMED_BOOKING_CONFLICT');
});

test('availability handles repeated DST wall times, midnight boundaries and closed gaps', async () => {
    const { availabilityFor } = await import('../src/availability.js');
    const workspace = { time_zone: 'America/New_York', currency: 'INR', price_minor: 101, capacity: 4, inventory_mode: 'exclusive' };
    const now = new Date('2026-10-31T00:00:00Z');
    const start = new Date('2026-11-01T01:00:00-04:00');
    const end = new Date('2026-11-01T02:00:00-05:00');
    const inventory = { weekly: [{ weekday: 7, start_minute: 60, end_minute: 120 }], blocks: [], bookings: [] };
    const result = availabilityFor(workspace, { start, end, now, partySize: 4 }, inventory);
    assert.equal(result.status, 'available');
    assert.equal(result.quote.totalMinor, 202);
    const gap = { ...inventory, weekly: [{ weekday: 7, start_minute: 60, end_minute: 90 }] };
    assert.equal(availabilityFor(workspace, { start, end, now, partySize: 1 }, gap).reason, 'outside_hours');
    const midnight = {
        weekly: [{ weekday: 1, start_minute: 1410, end_minute: 1440 }, { weekday: 2, start_minute: 0, end_minute: 30 }],
        blocks: [], bookings: [],
    };
    const overnight = { now, start: new Date('2026-11-02T23:30:00-05:00'), end: new Date('2026-11-03T00:30:00-05:00'), partySize: 1 };
    assert.equal(availabilityFor(workspace, overnight, midnight).status, 'available');
});
