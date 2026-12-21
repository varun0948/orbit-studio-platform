import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalogApiQuery, catalogDraft, catalogLocationDefaults} from '../src/lib/catalogSearch.js';
import {accountActivityPath, dashboardPathFor, safeAdminReturnTo, safeOwnerReturnTo, safeReturnTo, workspaceDetailsEndpoint, workspacePath} from '../src/lib/routes.js';

globalThis.window = {location: {origin: 'http://127.0.0.1:5173'}};

test('tour return paths preserve their selection and query', () => {
    assert.equal(safeReturnTo('/request-tour?workspaceId=42&type=general'), '/request-tour?workspaceId=42&type=general');
});
test('external destinations and auth redirect loops fall back safely', () => {
    for (const path of ['https://example.com', '//example.com', '/\\example.com', '/login', '/register/?returnTo=/login', '/owner/register?returnTo=/owner', '/login///', '/VERIFY-EMAIL/#token=example', '/reset-password#token=example']) {
        assert.equal(safeReturnTo(path, '/owner'), '/owner', path);
    }
});

test('admin login resumes admin links and filters out member paths and login loops', () => {
    assert.equal(safeAdminReturnTo('/admin/live-workspaces?city=Delhi#monitor-timeline'),
        '/admin/live-workspaces?city=Delhi#monitor-timeline');
    for (const path of ['/admin/login', '/ADMIN/LOGIN/', '/login', '/account/bookings/42', '/admin/unknown', '//example.com/admin']) {
        assert.equal(safeAdminReturnTo(path), '/admin/dashboard', path);
    }
    assert.equal(safeReturnTo('/ADMIN/LOGIN?returnTo=/admin', '/account'), '/account');
    assert.equal(safeAdminReturnTo('/ADMIN/?source=bookmark#overview'), '/admin/dashboard?source=bookmark#overview');
    assert.equal(safeAdminReturnTo('/admin/dashboard?source=login'), '/admin/dashboard?source=login');
    assert.equal(safeAdminReturnTo('/admin/bookings/42?from=queue'), '/admin/bookings/42?from=queue');
    assert.equal(safeAdminReturnTo('/admin/settings'), '/admin/settings');
    assert.equal(safeAdminReturnTo('/admin/contact-us'), '/admin/contact-us');
});

test('owner sign-in resumes owner pages and filters unrelated paths and loops', () => {
    assert.equal(safeOwnerReturnTo('/owner/workspaces/42/schedule?day=2#calendar'), '/owner/workspaces/42/schedule?day=2#calendar');
    assert.equal(safeOwnerReturnTo('/owner/bookings'), '/owner/bookings');
    assert.equal(safeOwnerReturnTo('/owner/bookings/42?view=full'), '/owner/bookings/42?view=full');
    assert.equal(safeOwnerReturnTo('/owner/inquiries/42#reply'), '/owner/inquiries/42#reply');
    assert.equal(safeOwnerReturnTo('/owner/profile'), '/owner/profile');
    assert.equal(safeOwnerReturnTo('/owner/plans/meeting-rooms'), '/owner/plans/meeting-rooms');
    assert.equal(safeOwnerReturnTo('/owner/gallery'), '/owner/gallery');
    assert.equal(safeOwnerReturnTo('/owner/about-us'), '/owner/about-us');
    assert.equal(safeOwnerReturnTo('/owner/contact-us'), '/owner/contact-us');
    assert.equal(safeOwnerReturnTo('/owner/dashboard?tab=overview'), '/owner/dashboard?tab=overview');
    assert.equal(safeOwnerReturnTo('/OWNER/?source=bookmark#overview'), '/owner/dashboard?source=bookmark#overview');
    for (const path of ['/OWNER/LOGIN/', '/owner/register', '/admin/dashboard', '/account', '/owner/bookings/42/edit', '/ownership', '//example.com/owner']) {
        assert.equal(safeOwnerReturnTo(path), '/owner/dashboard');
    }
});

test('members land in Account, owners in management, and admins in Dashboard', () => {
    assert.equal(dashboardPathFor({role: 'user'}), '/account');
    assert.equal(dashboardPathFor({role: 'space_owner'}), '/owner/dashboard');
    assert.equal(dashboardPathFor({role: 'admin'}), '/admin/dashboard');
    assert.equal(accountActivityPath('?booking=42'), '/account/bookings/42');
    assert.equal(accountActivityPath('?inquiry=52'), '/account/inquiries/52');
    assert.equal(accountActivityPath(''), null);
});

test('the workspace catalog applies saved locations and respects explicit searches', () => {
    const preferred = {city: 'Pune', locality: 'Baner'};
    const params = catalogLocationDefaults(new URLSearchParams(), preferred);
    const draft = catalogDraft(params, 'Asia/Kolkata');
    assert.equal(draft.city, 'Pune');
    assert.equal(draft.locality, 'Baner');
    assert.equal(catalogApiQuery(params), 'city=Pune&locality=Baner&pageSize=9');

    const cityOnly = catalogLocationDefaults(new URLSearchParams(), {city: 'Bengaluru'});
    assert.equal(catalogDraft(cityOnly, 'Asia/Kolkata').locality, '');
    const explicit = new URLSearchParams({city: 'Ahmedabad'});
    assert.equal(catalogLocationDefaults(explicit, preferred), explicit);
    const cleared = new URLSearchParams({page: '1'});
    assert.equal(catalogLocationDefaults(cleared, preferred), cleared);
});

test('workspace links prefer stable names and detail requests still resolve legacy IDs', () => {
    assert.equal(workspacePath({id: '2', slug: 'bodakdev-focus-cabin'}), '/workspaces/bodakdev-focus-cabin');
    assert.equal(workspacePath({id: '2'}), '/workspaces/2');
    assert.equal(workspaceDetailsEndpoint('bodakdev-focus-cabin'), '/api/workspaces/by-slug/bodakdev-focus-cabin');
    assert.equal(workspaceDetailsEndpoint('locations'), '/api/workspaces/by-slug/locations');
    for (const id of ['2', '66cdd2bc03d4455213a073a0', '983f5984-743b-4584-bdd2-04298b28e370']) {
        assert.equal(workspaceDetailsEndpoint(id), '/api/workspaces/' + id);
    }
});
