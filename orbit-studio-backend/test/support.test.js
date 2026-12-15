import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { publishWorkspace, slot, testApi } from './support.js';

const { request, register } = await testApi();

function post(path, account, body, key = randomUUID()) {
    return request(path, { method: 'POST', cookie: account.cookie, body, headers: { 'Idempotency-Key': key } });
}

test('an approved listing supports confirmation and a private member-admin support conversation', async () => {
    const [admin, owner, member, other] = await Promise.all([
        register('admin'), register('owner'), register(), register(),
    ]);
    const workspace = await publishWorkspace(request, owner, admin, { name: 'Sample Support Studio' });
    const listing = await request(`/workspaces/by-slug/${workspace.slug}`);
    assert.equal(listing.body.data.id, workspace.id);
    const interval = slot();
    const availability = await request(`/workspaces/${workspace.id}/availability?` + new URLSearchParams({
        ...interval, partySize: '1',
    }));
    assert.equal(availability.body.data.status, 'available');
    const created = await post('/bookings', member, {
        ...interval, workspaceId: workspace.id, partySize: 1,
        quotedTotalMinor: availability.body.data.quote.totalMinor,
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const booking = created.body.data;
    assert.equal(booking.status, 'pending');
    const pending = await request(`/owner/bookings?status=pending&workspaceId=${workspace.id}`, { cookie: owner.cookie });
    assert.equal(pending.body.data[0].id, booking.id);
    const confirmed = await request(`/owner/bookings/${booking.id}/decision`, {
        method: 'PATCH', cookie: owner.cookie, body: { decision: 'approve' },
    });
    assert.equal(confirmed.body.data.status, 'confirmed');
    const memberBooking = await request(`/bookings/${booking.id}`, { cookie: member.cookie });
    assert.deepEqual(memberBooking.body.data.history.map(({ status }) => status), ['pending', 'confirmed']);

    const memberQueue = '/support/tickets';
    const adminQueue = '/admin/support/tickets';
    const body = { subject: 'Booking confirmation help', message: 'Please check my confirmation.', bookingId: booking.id };
    assert.equal((await request(memberQueue)).status, 401);
    assert.equal((await request(memberQueue, { cookie: owner.cookie })).status, 401);
    assert.equal((await request(adminQueue, { cookie: member.cookie })).status, 401);
    const previouslyOpen = await request(adminQueue + '?status=open', { cookie: admin.cookie });
    assert.equal(previouslyOpen.status, 200);
    assert.equal((await post(memberQueue, other, body)).status, 404);
    const key = randomUUID();
    const [ticket, replay] = await Promise.all([post(memberQueue, member, body, key), post(memberQueue, member, body, key)]);
    assert.equal(ticket.status, 201, JSON.stringify(ticket.body));
    assert.equal(ticket.headers.get('cache-control'), 'no-store');
    assert.deepEqual(ticket.body, replay.body);
    const { id } = ticket.body.data;
    assert.equal(ticket.body.data.bookingId, booking.id);
    assert.equal(ticket.body.data.workspaceName, workspace.name);
    assert.equal(ticket.body.data.requesterEmail, member.email);
    assert.deepEqual(ticket.body.data.messages.map(({ role, message }) => ({ role, message })), [
        { role: 'member', message: body.message },
    ]);
    const memberDetail = `${memberQueue}/${id}`;
    const adminDetail = `${adminQueue}/${id}`;
    assert.equal((await request(memberDetail, { cookie: other.cookie })).status, 404);
    assert.equal((await post(memberDetail + '/messages', other, { message: 'Unrelated follow-up' })).status, 404);
    assert.equal((await request(memberQueue, { cookie: other.cookie })).body.total, 0);
    const queue = await request(adminQueue + '?status=open&page=1&pageSize=1', { cookie: admin.cookie });
    assert.equal(queue.body.total, previouslyOpen.body.total + 1);
    assert.equal(queue.body.data[0].id, id);
    assert.equal('messages' in queue.body.data[0], false);
    assert.deepEqual((await request(adminDetail, { cookie: admin.cookie })).body, ticket.body);

    const reply = { message: 'Your booking is confirmed.' };
    const replyKey = randomUUID();
    const answer = await post(adminDetail + '/messages', admin, reply, replyKey);
    assert.equal(answer.status, 201);
    assert.deepEqual((await post(adminDetail + '/messages', admin, reply, replyKey)).body, answer.body);
    const followUp = await post(memberDetail + '/messages', member, { message: 'Thank you.' });
    assert.equal(followUp.status, 201);
    assert.deepEqual(followUp.body.data.messages.map(({ role, message }) => ({ role, message })), [
        { role: 'member', message: body.message }, { role: 'admin', message: reply.message },
        { role: 'member', message: 'Thank you.' },
    ]);
    const changeStatus = (status) => request(adminDetail, { method: 'PATCH', cookie: admin.cookie, body: { status } });
    assert.equal((await changeStatus('closed')).body.data.status, 'closed');
    assert.equal((await request(memberDetail, { cookie: member.cookie })).body.data.status, 'closed');
    const closedReply = await post(memberDetail + '/messages', member, { message: 'New message' });
    assert.equal(closedReply.status, 409);
    assert.equal(closedReply.body.error.code, 'TICKET_CLOSED');
    assert.equal((await changeStatus('open')).body.data.status, 'open');
    assert.equal((await post(memberDetail + '/messages', member, { message: 'Reopened follow-up' })).status, 201);
});
