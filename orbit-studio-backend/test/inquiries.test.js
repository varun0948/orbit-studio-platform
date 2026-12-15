import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { publishWorkspace, slot, testApi } from './support.js';

const { request, register } = await testApi();

function inquire(account, workspace, form = {}, key = randomUUID()) {
    return request('/inquiries', { method: 'POST', cookie: account.cookie,
        headers: { 'Idempotency-Key': key },
        body: { workspaceId: workspace.id, type: 'general', message: 'Private workspace expectations', ...form },
    });
}

function respond(owner, id, proposal = {}) {
    return request(`/owner/inquiries/${id}/respond`, {
        method: 'PATCH', cookie: owner.cookie, body: { message: 'Fixture response', ...proposal },
    });
}

function reply(member, id, decision) {
    return request(`/inquiries/${id}/reply`, { method: 'PATCH', cookie: member.cookie, body: { decision } });
}

test('general messages and tour proposals remain scoped and leave availability unchanged', async () => {
    const [owner, admin, member, unrelated] = await Promise.all([
        register('owner'), register('admin'), register(), register('owner'),
    ]);
    const workspace = await publishWorkspace(request, owner, admin);
    const key = randomUUID();
    const general = await inquire(member, workspace, {}, key);
    assert.equal(general.status, 201, JSON.stringify(general.body));
    assert.deepEqual((await inquire(member, workspace, {}, key)).body, general.body);
    assert.equal((await inquire(member, workspace, { message: 'Changed' }, key)).body.error.code, 'IDEMPOTENCY_KEY_REUSED');
    const generalId = general.body.data.id;
    assert.equal((await respond(unrelated, generalId)).status, 404);
    assert.equal((await request(`/owner/inquiries/${generalId}`, { cookie: unrelated.cookie })).status, 404);
    assert.equal((await request(`/owner/inquiries/${generalId}`, { cookie: member.cookie })).status, 401);
    assert.equal((await respond(owner, generalId)).body.data.messages[0].message, 'Fixture response');
    assert.equal((await reply(member, generalId, 'accepted')).status, 409);
    const ownerClose = await request(`/owner/inquiries/${generalId}/close`, { method: 'PATCH', cookie: owner.cookie, body: {} });
    assert.equal(ownerClose.body.data.status, 'closed');
    const meeting = slot();
    const tour = await inquire(member, workspace, { type: 'tour', requestedStartAt: meeting.startAt });
    assert.equal(tour.status, 201);
    const tourId = tour.body.data.id;
    const proposal = await respond(owner, tourId, { proposedStartAt: meeting.startAt });
    assert.equal(proposal.body.data.proposal.kind, 'meeting');
    assert.equal((await respond(owner, tourId, { proposedStartAt: meeting.startAt })).status, 409);
    assert.equal((await reply(member, tourId, 'accepted')).body.data.proposal.status, 'accepted');
    assert.equal((await reply(member, tourId, 'declined')).status, 409);
    assert.equal((await request('/workspaces/' + workspace.id + '/availability?' + new URLSearchParams(meeting))).body.data.status,
        'available');
    const close = await request(`/inquiries/${tourId}/close`, { method: 'PATCH', cookie: member.cookie, body: {} });
    assert.equal(close.body.data.status, 'closed');
    assert.equal((await respond(owner, tourId)).status, 409);
});

test('introductions check eligibility twice, require two decisions, hide private notes, and revoke sharing', async () => {
    const [owner, admin, member, target, other] = await Promise.all([
        register('owner'), register('admin'), register(), register(), register(),
    ]);
    const workspace = await publishWorkspace(request, owner, admin);
    const changeProfile = (account, body) => request('/profile', { method: 'PATCH', cookie: account.cookie, body });
    for (const [account, teamName] of [[member, 'Requester Team'], [target, 'Target Team'], [other, 'Other Team']]) {
        assert.equal((await changeProfile(account, { teamName, workStyles: ['quiet'], introOptIn: true })).status, 200);
    }
    const booking = await request('/bookings', { method: 'POST', cookie: target.cookie, headers: { 'Idempotency-Key': randomUUID() },
        body: { workspaceId: workspace.id, ...slot(), partySize: 1, quotedTotalMinor: 35000 } });
    assert.equal(booking.status, 201);
    assert.equal((await request(`/owner/bookings/${booking.body.data.id}/decision`, {
        method: 'PATCH', cookie: owner.cookie, body: { decision: 'approve' },
    })).status, 200);
    const intro = await inquire(member, workspace, { type: 'team_intro', workStyles: ['quiet'] });
    assert.equal(intro.status, 201, JSON.stringify(intro.body));
    const id = intro.body.data.id;
    const url = `/inquiries/${id}`;
    const candidates = await request(`/owner/inquiries/${id}/team-candidates`, { cookie: owner.cookie });
    assert.deepEqual(candidates.body.data, [{ userId: target.id, teamName: 'Target Team', workStyles: ['quiet'] }]);
    assert.equal((await respond(owner, id, { targetUserId: other.id })).status, 400);
    assert.equal((await respond(owner, id, { targetUserId: target.id })).status, 200);
    assert.equal((await request('/inquiries', { cookie: target.cookie })).body.total, 1);
    const preview = (await request(url, { cookie: target.cookie })).body.data;
    assert.equal(preview.message, undefined);
    assert.equal(preview.messages, undefined);
    assert.equal(preview.proposal.counterparty.email, undefined);
    assert.equal((await reply(member, id, 'accepted')).body.data.proposal.status, 'proposed');
    assert.equal((await request(url, { cookie: member.cookie })).body.data.proposal.counterparty.email, undefined);
    assert.equal((await reply(target, id, 'accepted')).body.data.proposal.counterparty.email, member.email);
    assert.equal((await request(url, { cookie: member.cookie })).body.data.proposal.counterparty.email, target.email);
    assert.equal((await request('/owner' + url, { cookie: owner.cookie })).body.data.proposal.counterparty, undefined);
    assert.equal((await request(url, { cookie: other.cookie })).status, 404);
    assert.equal((await changeProfile(target, { introOptIn: false })).status, 200);
    assert.equal((await request(url, { cookie: member.cookie })).body.data.proposal.status, 'withdrawn');
    assert.equal((await request(url, { cookie: target.cookie })).body.data.proposal.counterparty.email, undefined);
    assert.equal((await changeProfile(target, { introOptIn: true })).status, 200);
    const next = (await inquire(member, workspace, { type: 'team_intro' })).body.data.id;
    assert.equal((await respond(owner, next, { targetUserId: target.id })).status, 200);
    assert.equal((await reply(target, next, 'declined')).body.data.proposal.status, 'declined');
    assert.equal((await reply(member, next, 'accepted')).status, 409);
});
