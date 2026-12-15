import argon2 from 'argon2';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchLocations} from './launchLocations.js';
import pool, {transaction} from './db.js';

const operatorName = 'Orbit Studio Ahmedabad Sample Operator';
const legacyOperatorName = 'Flexo Ahmedabad Sample Operator';
const sampleNotice = 'This is fictional inventory, with indicative rates and original AI-created imagery. It does not represent an actual operator, street address, or reservation offer. Use it to explore search, booking requests, and management workflows.';
const sampleDescription = `Sample workspace for Orbit Studio. ${sampleNotice}`;
const legacyDescription = `Sample workspace for the Flexo Spaces project. ${sampleNotice}`;
const singleSampleKey = 'sg-highway-desks';

const amenities = [
    ['wifi', 'Wi-Fi'], ['meeting-rooms', 'Meeting rooms'], ['parking', 'Parking'],
    ['power-backup', 'Power backup'], ['cafeteria', 'Cafeteria'], ['security', 'Security'],
    ['air-conditioning', 'Air conditioning'], ['ergonomic-chairs', 'Ergonomic chairs'],
    ['printing', 'Printing & scanning'], ['whiteboard', 'Whiteboard'],
    ['video-conferencing', 'Video conferencing'], ['phone-booths', 'Phone booths'],
    ['accessible-entry', 'Accessible entry'], ['drinking-water', 'Drinking water'],
    ['lockers', 'Personal lockers'], ['reception', 'Reception'],
];
const sampleAddress = locality => 'Project demonstration · ' + locality + ' · no physical visitor address';
const alternatePhotos = {
    shared_desk: {url: '/catalog/shared-desks-detail.webp', alt: 'Coworkers at shared benches in a light-filled studio'},
    private_cabin: {url: '/catalog/private-cabin-detail.webp', alt: 'Private office with a large desk and visitor seating'},
    meeting_room: {url: '/catalog/meeting-room-detail.webp', alt: 'Long workshop table in a meeting room with windows'},
};

function seededLocation(locality) {
    return launchLocations.find(location => location.locality === locality);
}

const spaces = [
    ['bodakdev-desks', 'Bodakdev Daylight Desks', 'shared_desk', 'Bodakdev', 18, 1100, 15000, ['quiet', 'hybrid']],
    ['sg-highway-desks', 'MG Road Social Studio', 'shared_desk', 'MG Road', 24, 1500, 12000, ['collaborative', 'hybrid']],
    ['bodakdev-cabin-4', 'Bodakdev Focus Cabin', 'private_cabin', 'Bodakdev', 4, 220, 45000, ['quiet']],
    ['bodakdev-cabin-8', 'Bodakdev Team Suite', 'private_cabin', 'Bodakdev', 8, 480, 80000, ['quiet', 'hybrid']],
    ['sg-highway-cabin', 'MG Road Project Cabin', 'private_cabin', 'MG Road', 12, 720, 110000, ['collaborative']],
    ['bodakdev-meeting', 'Bodakdev Conversation Room', 'meeting_room', 'Bodakdev', 6, 200, 60000, ['client_facing', 'quiet']],
    ['sg-highway-meeting', 'Connaught Place Workshop Room', 'meeting_room', 'Connaught Place', 10, 360, 95000, ['collaborative', 'client_facing']],
    ['sg-highway-boardroom', 'Connaught Place Boardroom', 'meeting_room', 'Connaught Place', 16, 540, 140000, ['client_facing']],
];
const catalogKeys = spaces.map(([key]) => 'ahmedabad:' + key);

export async function seedAhmedabad({single = false} = {}) {
    const host = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).hostname : process.env.PGHOST || 'localhost';
    if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
        throw new Error('Sample catalog setup is restricted to a local development database.');
    }
    const password = process.env.DEMO_CATALOG_PASSWORD;
    if (password && ([...password].length < 8 || [...password].length > 128)) throw new Error('Use a demo password of 8–128 characters.');
    return transaction(async client => {
        await client.query('SELECT pg_advisory_xact_lock(201010819)');
        const email = 'ahmedabad.catalog@flexo.example.test';
        const {rows: [previous]} = await client.query('SELECT id, full_name, role, self_registered FROM public.users WHERE email=$1', [email]);
        if (previous && (previous.self_registered || ![operatorName, legacyOperatorName].includes(previous.full_name) || previous.role !== 'space_owner')) {
            throw new Error('The reserved sample operator address is already used by another account.');
        }
        let ownerId = previous?.id;
        if (!ownerId) {
            const hash = await argon2.hash(password || randomBytes(48).toString('base64url'));
            const {rows: [owner]} = await client.query("INSERT INTO public.users(full_name,email,password_hash,role,self_registered) VALUES($1,$2,$3,'space_owner',false) RETURNING id", [operatorName, email, hash]);
            ownerId = owner.id;
        } else if (password) {
            await client.query('UPDATE public.users SET password_hash=$2 WHERE id=$1', [ownerId, await argon2.hash(password)]);
            await client.query('DELETE FROM public.sessions WHERE user_id=$1', [ownerId]);
        }
        if (previous?.full_name === legacyOperatorName) {
            await client.query('UPDATE public.users SET full_name=$2,updated_at=clock_timestamp() WHERE id=$1 AND full_name=$3', [ownerId, operatorName, legacyOperatorName]);
        }
        if (previous) {
            await client.query(`
                UPDATE public.workspaces SET description=$2,version=version+1,updated_at=clock_timestamp()
                WHERE owner_id=$1 AND demo_key=ANY($3) AND description=$4
            `, [ownerId, sampleDescription, catalogKeys, legacyDescription]);
        }
        for (const [slug, name] of amenities) {
            await client.query('INSERT INTO public.amenities(slug,name) VALUES($1,$2) ON CONFLICT(slug) DO NOTHING', [slug, name]);
        }
        let created = 0;
        let updatedLocations = 0;
        const selected = single ? spaces.filter(([key]) => key === singleSampleKey) : spaces;
        for (const [key, name, type, locality, capacity, area, price, styles] of selected) {
            const {city} = seededLocation(locality);
            const asset = type === 'shared_desk' ? 'shared-desks' : type === 'private_cabin' ? 'private-cabin' : 'meeting-room';
            const demoKey = 'ahmedabad:' + key;
            const imageUrl = '/catalog/' + asset + '.webp';
            const cover = {url: imageUrl, alt: name + ' — sample workspace interior'};
            const gallery = [cover, alternatePhotos[type]];
            if (city !== 'Ahmedabad') {
                const oldName = name.replace(locality, 'SG Highway');
                const {rowCount} = await client.query(
                    "UPDATE public.workspaces SET name=$5,city=$6,locality=$7,address_line=$8, " +
                    "images=CASE WHEN images #>> '{0,url}'=$9 AND images #>> '{0,alt}'=$10 " +
                    "THEN jsonb_set(images,'{0,alt}',to_jsonb($11::text)) ELSE images END, " +
                    "version=version+1,updated_at=clock_timestamp() " +
                    "WHERE owner_id=$1 AND demo_key=$2 AND name=$3 AND address_line=$4 AND city='Ahmedabad' AND locality='SG Highway'",
                    [ownerId, demoKey, 'Sample · '+oldName, sampleAddress('SG Highway'), 'Sample · '+name, city,
                        locality, sampleAddress(locality), imageUrl, oldName+' — sample workspace interior', name+' — sample workspace interior']
                );
                updatedLocations += rowCount;
            }
            const {rows:[listing]} = await client.query(`
                INSERT INTO public.workspaces(demo_key,owner_id,name,description,type,inventory_mode,capacity,area_sq_ft,city,locality,address_line,time_zone,price_minor,work_styles,images,house_rules,status)
                VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Asia/Kolkata',$12,$13,$14,$15,'published')
                ON CONFLICT(demo_key) DO NOTHING RETURNING id
            `, [demoKey, ownerId, 'Sample · '+name,
                sampleDescription,
                type, type === 'shared_desk' ? 'shared' : 'exclusive', capacity, area, city, locality,
                sampleAddress(locality), price, styles,
                JSON.stringify(gallery),
                'Demonstration only. No physical visit or payment is arranged. In a real listing, confirm visitor access and equipment with the owner.']);
            if (!listing) {
                await client.query(`
                    UPDATE public.workspaces SET images = $3::jsonb, version = version + 1, updated_at = clock_timestamp()
                    WHERE owner_id = $1 AND demo_key = $2 AND images = $4::jsonb
                `, [ownerId, demoKey, JSON.stringify(gallery), JSON.stringify([cover])]);
                continue;
            }
            created++;
            await client.query('INSERT INTO public.workspace_weekly_hours(workspace_id,weekday,start_minute,end_minute) SELECT $1,day,540,1200 FROM generate_series(1,6) AS day', [listing.id]);
            const assigned = ['wifi','power-backup','security','air-conditioning','ergonomic-chairs','drinking-water','reception','parking', ...(type === 'meeting_room' ? ['whiteboard','video-conferencing'] : ['cafeteria','printing','phone-booths','lockers']), ...(locality === 'Bodakdev' ? ['accessible-entry'] : [])];
            await client.query('INSERT INTO public.workspace_amenities(workspace_id,amenity_id) SELECT $1,id FROM public.amenities WHERE slug=ANY($2) AND active', [listing.id, assigned]);
        }
        let updatedVisibility = 0;
        if (single) {
            const {rowCount} = await client.query(`
                UPDATE public.workspaces
                SET status = CASE WHEN demo_key = $3 THEN 'published' ELSE 'paused' END,
                    version = version + 1, updated_at = clock_timestamp()
                WHERE owner_id = $1 AND demo_key = ANY($2) AND name LIKE 'Sample · %'
                    AND description IN ($4, $5)
                    AND ((demo_key = $3 AND status = 'paused') OR (demo_key <> $3 AND status = 'published'))
            `, [ownerId, catalogKeys, 'ahmedabad:' + singleSampleKey, sampleDescription, legacyDescription]);
            updatedVisibility = rowCount;
        }
        return {created, updatedLocations, updatedVisibility, locations:launchLocations, sampleOperator:email, operatorLoginEnabled:Boolean(password)};
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try { console.log(JSON.stringify(await seedAhmedabad({single: process.argv.includes('--single')}))); }
    catch (error) { console.error('Sample catalog setup failed:', error.message); process.exitCode=1; }
    finally { await pool.end(); }
}
