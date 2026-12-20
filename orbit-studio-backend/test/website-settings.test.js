import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testApi } from './support.js';

const { pool, request, register } = await testApi();

const content = {
    homepageEyebrow: 'Coworking in Ahmedabad',
    homepageTitle: 'A workspace for your team',
    homepageDescription: 'Find a meeting room, private cabin, or shared desk.',
    contactEmail: 'team@example.test',
    contactPhone: '+919876543210',
    faq: [{ question: 'How do I book?', answer: 'Choose a space and request an available time.' }],
    terms: 'Review the listing and booking terms.',
    privacy: 'Use the contact link for privacy requests.',
    cancellation: 'Review your booking to see the available cancellation options.',
};

test('admin publishes website settings atomically and public pages can read them', async () => {
    const [admin, owner, member] = await Promise.all([register('admin'), register('owner'), register()]);
    const path = '/admin/website-settings';
    const initial = await request('/website-settings');
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.body.data, { version: 1, content: null });
    assert.equal((await request(path)).status, 401);
    for (const account of [owner, member]) {
        assert.equal((await request(path, {
            method: 'PATCH', body: { version: 1, content }, cookie: account.cookie,
        })).status, 401);
    }

    const adminRead = await request(path, { cookie: admin.cookie });
    assert.equal(adminRead.status, 200);
    assert.deepEqual(adminRead.body, initial.body);

    const update = (version, nextContent) => request(path, {
        method: 'PATCH', body: { version, content: nextContent }, cookie: admin.cookie,
    });
    assert.equal((await update(1, { ...content, contactEmail: 'invalid' })).status, 400);
    assert.equal((await update(1, { ...content, faq: [...content.faq, ...content.faq] })).status, 400);
    assert.equal((await update(1, { ...content, phone: 'extra' })).status, 400);

    const saved = await update(1, content);
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.data, { version: 2, content });
    const stale = await update(1, { ...content, homepageTitle: 'Stale edit' });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, 'STALE_VERSION');
    assert.deepEqual((await request('/website-settings')).body, saved.body);

    const { rows } = await pool.query(
        "SELECT actor_id, metadata FROM public.audit_events WHERE event_type = 'website_settings.published'",
    );
    assert.deepEqual(rows, [{ actor_id: admin.id, metadata: { version: 2 } }]);
});
