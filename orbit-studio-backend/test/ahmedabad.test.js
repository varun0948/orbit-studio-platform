import assert from 'node:assert/strict';
import {test} from 'node:test';
import {testApi} from './support.js';

const {request,register}=await testApi();
const {seedAhmedabad}=await import('../src/seedAhmedabad.js');
const {default:pool}=await import('../src/db.js');

test('Launch catalog updates untouched samples in place and hides other areas from scoped searches',async()=>{
    assert.equal((await seedAhmedabad({single:true})).created,1);
    const single=await request('/workspaces?pageSize=50');
    assert.deepEqual(single.body.data.map(({slug})=>slug),['mg-road-social-studio']);
    const {sampleOperator}=await seedAhmedabad();
    const existing=await pool.query('SELECT id,full_name,role FROM public.users WHERE email<>$1',[sampleOperator]);
    const {rows:[listing]}=await pool.query('SELECT id,description,version FROM public.workspaces WHERE demo_key=$1',['ahmedabad:bodakdev-desks']);
    assert.match(listing.description,/^Sample workspace for Orbit Studio\./);
    await pool.query('UPDATE public.users SET full_name=$2 WHERE email=$1',[sampleOperator,'Flexo Ahmedabad Sample Operator']);
    await pool.query('UPDATE public.workspaces SET description=$2 WHERE id=$1',[listing.id,listing.description.replace('Orbit Studio.','the Flexo Spaces project.')]);
    const {rows:[legacy]}=await pool.query("SELECT id,version FROM public.workspaces WHERE demo_key='ahmedabad:sg-highway-desks'");
    const {rows:[edited]}=await pool.query("SELECT id FROM public.workspaces WHERE demo_key='ahmedabad:sg-highway-cabin'");
    const oldAddress='Project demonstration · SG Highway · no physical visitor address';
    await pool.query("UPDATE public.workspaces SET name=$2,city='Ahmedabad',locality='SG Highway',address_line=$3 WHERE id=$1",
        [legacy.id,'Sample · SG Highway Social Studio',oldAddress]);
    await pool.query("UPDATE public.workspaces SET name=$2,city='Ahmedabad',locality='SG Highway',address_line=$3 WHERE id=$1",
        [edited.id,'Sample · Owner edited cabin',oldAddress]);
    const repeat=await seedAhmedabad();
    assert.equal(repeat.created,0);
    assert.equal(repeat.updatedLocations,1);
    const {rows:[moved]}=await pool.query("SELECT id,city,locality,version FROM public.workspaces WHERE demo_key='ahmedabad:sg-highway-desks'");
    assert.deepEqual(moved,{id:legacy.id,city:'Bengaluru',locality:'MG Road',version:legacy.version+1});
    assert.equal((await seedAhmedabad()).updatedLocations,0);
    const {rows:[operator]}=await pool.query('SELECT full_name FROM public.users WHERE email=$1',[sampleOperator]);
    assert.equal(operator.full_name,'Orbit Studio Ahmedabad Sample Operator');
    const {rows:[updated]}=await pool.query('SELECT description,version FROM public.workspaces WHERE id=$1',[listing.id]);
    assert.deepEqual(updated,{description:listing.description,version:listing.version+1});
    const unchanged=await pool.query('SELECT id,full_name,role FROM public.users WHERE id=ANY($1)',[existing.rows.map(item=>item.id)]);
    assert.deepEqual(unchanged.rows.sort((a,b)=>Number(a.id)-Number(b.id)),existing.rows.sort((a,b)=>Number(a.id)-Number(b.id)));
    const response=await request('/workspaces?city=Ahmedabad&locality=Bodakdev&partySize=4&requiredAmenities=wifi&requiredAmenities=parking&pageSize=50');
    assert.equal(response.status,200);
    assert.equal(response.body.total,4);
    for(const item of response.body.data){assert.equal(item.isDemo,true);assert.equal(item.city,'Ahmedabad');assert.equal(item.locality,'Bodakdev');assert.ok(item.capacity>=4);assert.match(item.name,/^Sample/);}
    const definitions=await request('/amenities');
    assert.ok(definitions.body.data.length>=16);
    const locations=await request('/workspaces/locations?launchLocationsOnly=true');
    assert.deepEqual(locations.body.data.flatMap(({city,localities}) => localities.map(({name}) => [city,name])), [
        ['Ahmedabad','Bodakdev'], ['Bengaluru','MG Road'], ['Delhi','Connaught Place'],
    ]);
    const scoped = await request('/workspaces?launchLocationsOnly=true&pageSize=50');
    assert.equal(scoped.status,200);
    assert.equal(scoped.body.total,7);
    const old = await request('/workspaces?city=Ahmedabad&locality=SG%20Highway&launchLocationsOnly=true');
    assert.equal(old.body.total,0);
    const detailed = await request('/workspaces/' + edited.id);
    assert.equal(detailed.status,200);
});

test('Single-sample setup pauses only marked fixtures and preserves bookings and edited listings',async()=>{
    await seedAhmedabad();
    const {id:customerId}=await register();
    const {rows:[booking]}=await pool.query(`
        INSERT INTO public.bookings (
            workspace_id,customer_id,workspace_name,time_zone,start_at,end_at,
            party_size,price_minor,total_minor,currency,price_per
        )
        SELECT id,$1,name,time_zone,clock_timestamp()+interval '2 days',clock_timestamp()+interval '49 hours',
            1,price_minor,price_minor,currency,'seat'
        FROM public.workspaces WHERE demo_key='ahmedabad:bodakdev-desks'
        RETURNING id,workspace_id,status
    `,[customerId]);
    const {rows:[edited]}=await pool.query(`
        UPDATE public.workspaces SET description='Updated workspace details'
        WHERE demo_key='ahmedabad:sg-highway-cabin' RETURNING slug
    `);

    const seeded=await seedAhmedabad({single:true});
    assert.equal(seeded.updatedVisibility,6);
    assert.equal((await seedAhmedabad({single:true})).updatedVisibility,0);
    const published=await request('/workspaces?pageSize=50');
    assert.deepEqual(published.body.data.map(({slug})=>slug).sort(),[edited.slug,'mg-road-social-studio'].sort());
    const previousListing=await request('/workspaces/' + booking.workspace_id);
    assert.equal(previousListing.status,404);
    const stored=await pool.query('SELECT id,workspace_id,status FROM public.bookings WHERE id=$1',[booking.id]);
    assert.deepEqual(stored.rows,[booking]);
});
