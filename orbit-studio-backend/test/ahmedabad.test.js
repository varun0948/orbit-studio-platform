import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testApi} from './support.js';

const {request, register, pool} = await testApi();
const {seedAhmedabad} = await import('../src/seedAhmedabad.js');

test('the sample catalog publishes only Ahmedabad fixtures and preserves existing bookings', async () => {
    assert.equal((await seedAhmedabad({single: true})).created, 1);
    const catalog = '/workspaces?launchLocationsOnly=true&pageSize=50';
    const single = await request(catalog);
    assert.deepEqual(single.body.data.map(({slug}) => slug), ['bodakdev-daylight-desks']);

    const result = await seedAhmedabad();
    assert.equal(result.created, 3);
    const {rows: [sample]} = await pool.query(`
        SELECT id, owner_id, description FROM public.workspaces WHERE demo_key='ahmedabad:bodakdev-desks'
    `);
    const {rows: [oldListing]} = await pool.query(`
        INSERT INTO public.workspaces (
            demo_key, owner_id, name, description, type, inventory_mode, capacity, area_sq_ft,
            city, locality, address_line, time_zone, price_minor, images, status
        )
        SELECT 'ahmedabad:sg-highway-desks', owner_id, 'Sample · MG Road Social Studio', description,
            type, inventory_mode, capacity, area_sq_ft, 'Bengaluru', 'MG Road',
            address_line, time_zone, price_minor, images, 'published'
        FROM public.workspaces WHERE id=$1 RETURNING id
    `, [sample.id]);
    const {id: customerId} = await register();
    const {rows: [booking]} = await pool.query(`
        INSERT INTO public.bookings (
            workspace_id, customer_id, workspace_name, time_zone, start_at, end_at,
            party_size, price_minor, total_minor, currency, price_per
        )
        SELECT id, $1, name, time_zone, clock_timestamp()+interval '2 days',
            clock_timestamp()+interval '49 hours', 1, price_minor, price_minor, currency, 'seat'
        FROM public.workspaces WHERE id=$2 RETURNING id, workspace_id, status
    `, [customerId, oldListing.id]);

    await pool.query(`
        UPDATE public.users SET full_name='Removed account', email='removed-fixture@accounts.invalid',
            account_status='disabled'
        WHERE id=$1
    `, [sample.owner_id]);
    const restored = await seedAhmedabad();
    assert.equal(restored.created, 0);
    assert.equal(restored.recoveredSamples, 5);
    assert.equal(restored.updatedVisibility, 1);
    const {rows: [newOwner]} = await pool.query(`
        SELECT u.id, u.account_status FROM public.users u JOIN public.workspaces w ON w.owner_id=u.id
        WHERE w.id=$1
    `, [sample.id]);
    assert.notEqual(newOwner.id, sample.owner_id);
    assert.equal(newOwner.account_status, 'active');

    assert.equal((await request('/workspaces/' + oldListing.id)).status, 404);
    const stored = await pool.query('SELECT id, workspace_id, status FROM public.bookings WHERE id=$1', [booking.id]);
    assert.deepEqual(stored.rows, [booking]);
    const published = await request(catalog + '&partySize=4&requiredAmenities=wifi');
    assert.equal(published.body.total, 4);
    for (const item of published.body.data) {
        assert.equal(item.isDemo, true);
        assert.equal(item.city, 'Ahmedabad');
        assert.equal(item.locality, 'Bodakdev');
    }
    const locations = await request('/workspaces/locations?launchLocationsOnly=true');
    assert.deepEqual(locations.body.data.map(({city}) => city), ['Ahmedabad']);
    assert.equal((await seedAhmedabad()).updatedVisibility, 0);

    assert.equal((await seedAhmedabad({single: true})).updatedVisibility, 3);
    assert.equal((await seedAhmedabad({single: true})).updatedVisibility, 0);
    assert.equal((await request(catalog)).body.total, 1);
    assert.equal((await seedAhmedabad()).updatedVisibility, 3);
    assert.equal((await request(catalog)).body.total, 4);
});
