import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishWorkspace, testApi } from './support.js';

const { request, register } = await testApi();

test('admin account controls only change status and revoke access immediately', async () => {
    const [admin, owner, member] = await Promise.all([register('admin'), register('owner'), register()]);
    const workspace = await publishWorkspace(request, owner, admin);
    const change = (target, body, actor = admin) => request('/admin/users/' + target.id, {
        method: 'PATCH', cookie: actor.cookie, body,
    });

    assert.equal((await change(owner, { status: 'disabled' }, member)).status, 401);
    assert.equal((await change({ id: '0' + admin.id }, { status: 'disabled' })).body.error.code, 'SELF_ACCESS_CHANGE');
    const search = new URLSearchParams({ role: 'owner', status: 'active', search: owner.email.toUpperCase() });
    const accounts = await request('/admin/users?' + search, { cookie: admin.cookie });
    assert.equal(accounts.status, 200);
    assert.deepEqual(accounts.body.data.map(({ id }) => id), [owner.id]);
    assert.equal(Object.hasOwn(accounts.body.data[0], 'password_hash'), false);

    assert.equal((await request('/workspaces/' + workspace.id)).status, 200);
    const suspended = await change(owner, { status: 'suspended' });
    assert.equal(suspended.status, 200);
    assert.equal(suspended.body.data.status, 'suspended');
    assert.equal(suspended.body.data.role, 'owner');
    assert.equal((await request('/owner/auth/me', { cookie: owner.cookie })).status, 401);
    assert.equal((await request('/workspaces/' + workspace.id)).status, 404);
    assert.equal((await change(owner, { status: 'disabled' })).body.data.status, 'disabled');
    const disabledLogin = await request('/auth/owner/login', {
        method: 'POST', body: { email: owner.email, password: owner.password },
    });
    assert.equal(disabledLogin.status, 401);
    assert.equal((await change(owner, { status: 'active' })).body.data.status, 'active');
    const ownerLogin = await request('/auth/owner/login', {
        method: 'POST', body: { email: owner.email, password: owner.password },
    });
    assert.equal(ownerLogin.status, 200);
    assert.equal((await request('/owner/workspaces/' + workspace.id, { cookie: ownerLogin.cookie })).body.data.status, 'paused');
    assert.equal((await request('/owner/auth/me', { cookie: owner.cookie })).status, 401);

    assert.equal((await change(member, { role: 'owner' })).status, 400);
    assert.equal((await change(member, { role: 'admin', status: 'disabled' })).status, 400);
    assert.equal((await request('/auth/me', { cookie: member.cookie })).body.user.role, 'user');
    const activity = await request('/admin/activity?pageSize=50', { cookie: admin.cookie });
    assert.equal(activity.body.data.filter(event => event.eventType === 'user.access_updated').length, 3);
    assert.ok(activity.body.data.some(event => event.metadata?.pausedListings === 1));
});

test('two simultaneous administrator changes leave an active administrator', async () => {
    const [first, second] = await Promise.all([register('admin'), register('admin')]);
    const suspend = (current, target) => request('/admin/users/' + target.id, {
        method: 'PATCH', cookie: current.cookie, body: { status: 'disabled' },
    });
    const outcomes = await Promise.all([suspend(first, second), suspend(second, first)]);
    assert.equal(outcomes.filter(outcome => outcome.status === 200).length, 1);
    assert.ok(outcomes.some(outcome => [401, 403].includes(outcome.status)));
    const surviving = outcomes[0].status === 200 ? first : second;
    assert.equal((await request('/admin/auth/me', { cookie: surviving.cookie })).status, 200);
});
