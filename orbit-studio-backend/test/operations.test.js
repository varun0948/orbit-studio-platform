import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { publishWorkspace, slot, testApi } from './support.js';

const { pool, request, register } = await testApi();

test('the email worker skips opted-out recipients, retries delivery and records failure', async () => {
    const { DeliveryError } = await import('../src/delivery.js');
    const { dispatchOutbox } = await import('../src/outbox.js');
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const workspace = await publishWorkspace(request, owner, admin);
    const write = (path, body, cookie = member.cookie, method = 'POST') => request(path, { body, cookie, method });
    const patch = (body) => write('/profile', body, member.cookie, 'PATCH');
    const phone = '+9912' + String(member.id).padStart(7, '0');
    assert.equal((await patch({ phone })).status, 200);
    assert.equal((await write('/profile/phone/verification/start', {})).status, 404);
    assert.equal((await write('/owner/profile/phone/verification/confirm', {}, owner.cookie)).status, 404);
    assert.equal((await patch({ smsNotifications: true })).status, 400);

    async function booking() {
        const result = await request('/bookings', {
            method: 'POST', cookie: member.cookie, headers: { 'Idempotency-Key': randomUUID() },
            body: { workspaceId: workspace.id, ...slot(), partySize: 1, quotedTotalMinor: 35000, notes: 'Private test note' },
        });
        assert.equal(result.status, 201);
        const { rows } = await pool.query(`
            UPDATE public.notification_outbox o SET next_attempt_at = clock_timestamp() - interval '1 day'
            FROM public.audit_events e WHERE e.id = o.event_id AND e.resource_type = 'booking' AND e.resource_id = $1
              AND e.event_type = 'booking.requested' RETURNING o.id, o.channel, o.recipient_id
        `, [result.body.data.id]);
        return { id: result.body.data.id, jobs: rows };
    }

    const first = await booking();
    assert.equal(first.jobs.length, 2);
    assert.ok(first.jobs.every(({ channel }) => channel === 'email'));
    await patch({ emailNotifications: false });
    const results = await Promise.all([1, 1].map((limit) => dispatchOutbox({
        limit,
        send: (message) => {
            assert.ok(!message.body.includes('Private test note'));
            assert.ok(message.body.endsWith('/owner/bookings/' + first.id));
            throw new DeliveryError('provider_unavailable', { retry: true, retryAfter: 90 });
        },
    })));
    assert.equal(results.reduce((count, batch) => count + (batch.pending ?? 0), 0), 1);
    assert.equal(results.reduce((count, batch) => count + (batch.skipped ?? 0), 0), 1);
    const ownerEmail = first.jobs.find(({ recipient_id }) => recipient_id === owner.id);
    const { rows: [retry] } = await pool.query('SELECT * FROM public.notification_outbox WHERE id = $1', [ownerEmail.id]);
    assert.equal(retry.status, 'pending');
    assert.equal(retry.attempts, 1);
    assert.ok(retry.next_attempt_at > new Date(Date.now() + 60_000));
    await pool.query("UPDATE public.notification_outbox SET next_attempt_at = CURRENT_TIMESTAMP - interval '1 day' WHERE id = $1", [ownerEmail.id]);
    assert.deepEqual(await dispatchOutbox({ limit: 1 }), { captured: 1 });
    const { rows: [delivered] } = await pool.query('SELECT * FROM public.notification_outbox WHERE id = $1', [ownerEmail.id]);
    assert.equal(delivered.attempts, 2);
    assert.equal(delivered.provider_reference, delivered.deduplication_key);

    const second = await booking();
    await dispatchOutbox({ limit: second.jobs.length, send: () => { throw new DeliveryError('provider_rejected'); } });
    assert.equal((await request('/bookings/' + second.id, { cookie: member.cookie })).body.data.status, 'pending');
    const activity = await request('/admin/activity?pageSize=10', { cookie: admin.cookie });
    assert.ok(activity.body.data.some(({ eventType }) => eventType === 'alert.failed'));
    assert.ok(!JSON.stringify(activity.body).includes(phone));
    assert.equal((await request('/admin/activity', { cookie: owner.cookie })).status, 401);
    const reset = await patch({ phone: null });
    assert.equal(reset.body.data.smsNotifications, false);
    assert.equal(reset.body.data.phoneVerified, false);
});

test('provider sends email with stable retry keys and rejects SMS without external calls', async () => {
    const { deliver } = await import('../src/delivery.js');
    const settings = ['NOTIFICATION_MODE', 'RESEND_API_KEY', 'RESEND_FROM', 'SMTP_HOST'];
    const original = Object.fromEntries(settings.map((key) => [key, process.env[key]]));
    Object.assign(process.env, {
        NOTIFICATION_MODE: 'provider', RESEND_API_KEY: 'capture-only-test-key', RESEND_FROM: 'sender@example.test',
        SMTP_HOST: '',
    });
    try {
        const message = {
            channel: 'email', reference: 'test-replay', to: 'recipient@example.test', subject: 'Update', body: 'Test',
        };
        const email = await deliver(message, async (url, opts) => {
            assert.equal(url, 'https://api.resend.com/emails');
            assert.equal(opts.headers['Idempotency-Key'], 'test-replay');
            assert.deepEqual(JSON.parse(opts.body).to, ['recipient@example.test']);
            return Response.json({ id: 'test-email' });
        });
        assert.deepEqual(email, { status: 'sent', reference: 'test-email' });
        await assert.rejects(deliver(message, async () => Response.json({}, { status: 429, headers: { 'Retry-After': '10' } })),
            { code: 'provider_unavailable', retry: true, retryAfter: 10 });
        await assert.rejects(deliver({ channel: 'sms' }, () => assert.fail('SMS never calls a provider')), {
            code: 'unsupported_channel', retry: false,
        });
    } finally {
        for (const [key, value] of Object.entries(original)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
});

test('production settings reject local email capture and insecure email link origins', async () => {
    const { deliver, publicUrl } = await import('../src/delivery.js');
    const settings = ['NODE_ENV', 'NOTIFICATION_MODE', 'APP_PUBLIC_ORIGIN'];
    const original = Object.fromEntries(settings.map((key) => [key, process.env[key]]));
    Object.assign(process.env, { NODE_ENV: 'production', NOTIFICATION_MODE: 'capture', APP_PUBLIC_ORIGIN: 'http://example.test' });
    try {
        await assert.rejects(deliver({ channel: 'email' }), { code: 'provider_configuration' });
        assert.throws(() => publicUrl('/verify-email'), { code: 'provider_configuration' });
        process.env.APP_PUBLIC_ORIGIN = 'https://example.test';
        assert.equal(publicUrl('/verify-email').href, 'https://example.test/verify-email');
        assert.throws(() => publicUrl('//elsewhere.example.test'), { code: 'provider_configuration' });
    } finally {
        for (const [key, value] of Object.entries(original)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
});

test('review and booking emails reach the three portals with links and no private messages', async () => {
    const { dispatchOutbox } = await import('../src/outbox.js');
    const [admin, applicant, member] = await Promise.all([register('admin'), register(), register()]);
    await pool.query(`
        UPDATE public.users SET email_verified_at = NULL, email_verification_required = false
        WHERE id = ANY($1::bigint[])
    `, [[admin.id, member.id]]);
    const apply = await request('/owner-applications', {
        method: 'POST', cookie: applicant.cookie, body: {
            organisationName: 'Orbit launch fixture', city: 'Ahmedabad', contactPhone: '+919876543210', message: 'Private application note',
        },
    });
    assert.equal(apply.status, 201, JSON.stringify(apply.body));
    const application = apply.body.data;
    const review = await request(`/admin/owner-applications/${application.id}`, {
        method: 'PATCH', cookie: admin.cookie, body: { decision: 'approve' },
    });
    assert.equal(review.status, 200, JSON.stringify(review.body));
    const owner = await request('/auth/owner/login', {
        method: 'POST', body: { email: applicant.email, password: applicant.password },
    });
    assert.equal(owner.status, 200);
    const workspace = await publishWorkspace(request, owner, admin, { name: 'Orbit Desk <Garden & Hall>' });
    const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const create = await request('/bookings', {
        method: 'POST', cookie: member.cookie, headers: { 'Idempotency-Key': randomUUID() },
        body: {
            workspaceId: workspace.id, startAt: day + 'T03:30:00.000Z', endAt: day + 'T04:30:00.000Z',
            partySize: 1, quotedTotalMinor: 35000, notes: 'Private booking note',
        },
    });
    assert.equal(create.status, 201, JSON.stringify(create.body));
    const booking = create.body.data;
    const confirm = await request(`/owner/bookings/${booking.id}/decision`, {
        method: 'PATCH', cookie: owner.cookie, body: { decision: 'approve' },
    });
    assert.equal(confirm.status, 200, JSON.stringify(confirm.body));
    const opened = await request('/support/tickets', {
        method: 'POST', cookie: member.cookie, headers: { 'Idempotency-Key': randomUUID() },
        body: { subject: 'Assistance with my booking', message: 'Private support message', bookingId: booking.id },
    });
    assert.equal(opened.status, 201, JSON.stringify(opened.body));
    const ticket = opened.body.data;
    const reply = await request(`/admin/support/tickets/${ticket.id}/messages`, {
        method: 'POST', cookie: admin.cookie, headers: { 'Idempotency-Key': randomUUID() },
        body: { message: 'Private support reply' },
    });
    assert.equal(reply.status, 201, JSON.stringify(reply.body));

    const { deliver } = await import('../src/delivery.js');
    const bookingEmails = [];
    await dispatchOutbox({ scope: 'booking', limit: 500, send(message) {
        bookingEmails.push(message);
        return deliver(message);
    } });
    const bookingUrl = `/account/bookings/${booking.id}`;
    const receipt = bookingEmails.find(({ to, subject }) => to === member.email && subject.startsWith('Booking request received'));
    assert.ok(receipt);
    assert.match(receipt.body, /sent your request to the workspace owner for review/);
    assert.match(receipt.body, /9:00.*10:00.*IST/);
    assert.match(receipt.body, /Quoted total: ₹350\.00/);
    assert.match(receipt.html, /Orbit Desk &lt;Garden &amp; Hall&gt;/);
    assert.ok(receipt.html.includes(bookingUrl));
    assert.doesNotMatch(receipt.html, /Private booking note/);
    assert.equal(bookingEmails.some(({ subject }) => subject.startsWith('Owner application')), false);
    await dispatchOutbox({ limit: 500 });
    const { rows } = await pool.query(`
        SELECT n.recipient, n.subject, n.body, e.event_type
        FROM public.notification_captures n
        JOIN public.notification_outbox o ON o.deduplication_key = n.reference
        JOIN public.audit_events e ON o.event_id = e.id
        WHERE n.recipient = ANY($1::text[]) AND (
            (e.resource_type = 'owner_application' AND e.resource_id = $2)
            OR (e.resource_type = 'workspace' AND e.resource_id = $3)
            OR (e.resource_type = 'booking' AND e.resource_id = $4)
            OR (e.resource_type = 'support_ticket' AND e.resource_id = $5)
        )
    `, [[admin.email, applicant.email, member.email], application.id, workspace.id, booking.id, ticket.id]);
    for (const [event, recipient, path] of [
        ['owner_application.submitted', admin.email, '/admin/owners'],
        ['owner_application.approved', applicant.email, '/owner/login'],
        ['workspace.pending_review', admin.email, '/admin/workspaces'],
        ['workspace.published', applicant.email, `/owner/workspaces/${workspace.id}/edit`],
        ['booking.requested', applicant.email, `/owner/bookings/${booking.id}`],
        ['booking.requested', member.email, bookingUrl],
        ['booking.confirmed', member.email, bookingUrl],
        ['support_ticket.opened', admin.email, `/admin/support?ticket=${ticket.id}`],
        ['support_ticket.admin_reply', member.email, `/account/support?ticket=${ticket.id}`],
    ]) {
        const message = rows.find((item) => item.event_type === event && item.recipient === recipient);
        assert.ok(message, `Missing ${event} email`);
        assert.ok(message.subject.endsWith(' | Orbit Studio'));
        assert.ok(message.body.endsWith(path));
        assert.doesNotMatch(message.body, /Private /);
    }
});

test('account-only email delivery processes signup codes and resets while leaving workspace notices queued', async () => {
    const { dispatchOutbox } = await import('../src/outbox.js');
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const workspace = await publishWorkspace(request, owner, admin);
    const signupEmail = `${randomUUID()}@example.test`;
    const signup = await request('/auth/register', {
        method: 'POST', body: { full_name: 'New Member', email: signupEmail, password: 'Fixture password', termsAccepted: true },
    });
    assert.equal(signup.status, 202);
    const reset = await request('/auth/password-reset/request', {
        method: 'POST', body: { email: member.email },
    });
    assert.equal(reset.status, 202);

    async function listingReview() {
        const { rows: [row] } = await pool.query(`
            SELECT o.status, o.attempts FROM public.notification_outbox o
            JOIN public.audit_events e ON e.id = o.event_id
            WHERE e.resource_type = 'workspace' AND e.resource_id = $1 AND e.event_type = 'workspace.pending_review'
                AND o.recipient_id = $2
        `, [workspace.id, admin.id]);
        return row;
    }

    await dispatchOutbox({ scope: 'account', limit: 500 });
    const { rows: captured } = await pool.query(`
        SELECT recipient, subject FROM public.notification_captures WHERE recipient = ANY($1::text[])
        ORDER BY subject
    `, [[signupEmail, member.email]]);
    assert.deepEqual(captured, [
        { recipient: member.email, subject: 'Reset your Orbit Studio password' },
        { recipient: signupEmail, subject: 'Your Orbit Studio verification code' },
    ]);
    assert.deepEqual(await listingReview(), { status: 'pending', attempts: 0 });

    await dispatchOutbox({ limit: 500 });
    assert.deepEqual(await listingReview(), { status: 'captured', attempts: 1 });
});

test('signup email retries past the general delivery cap until its code expires', async () => {
    const {DeliveryError} = await import('../src/delivery.js');
    const {dispatchOutbox} = await import('../src/outbox.js');
    const email = `${randomUUID()}@example.test`;
    const signup = await request('/auth/register', {
        method: 'POST', body: {full_name: 'Retry fixture', email, password: 'Fixture password', termsAccepted: true},
    });
    assert.equal(signup.status, 202);

    const {rows: [job]} = await pool.query(`
        UPDATE public.notification_outbox o SET attempts = 5
        FROM public.pending_signups p WHERE o.pending_signup_id = p.id AND p.email = $1 RETURNING o.id
    `, [email]);
    const attempted = [];
    const send = (message) => {
        attempted.push(message.to);
        throw new DeliveryError('provider_unavailable', {retry: true});
    };
    await dispatchOutbox({scope: 'account', send});
    assert.ok(attempted.includes(email));
    const {rows: [retry]} = await pool.query(`
        SELECT status, attempts, next_attempt_at <= clock_timestamp() + interval '1 minute' AS bounded_delay
        FROM public.notification_outbox WHERE id = $1
    `, [job.id]);
    assert.deepEqual(retry, {status: 'pending', attempts: 6, bounded_delay: true});

    await pool.query(`
        UPDATE public.pending_signups SET code_issued_at = clock_timestamp() - interval '11 minutes',
            code_expires_at = clock_timestamp() - interval '1 minute' WHERE email = $1
    `, [email]);
    await pool.query('UPDATE public.notification_outbox SET next_attempt_at = clock_timestamp() WHERE id = $1', [job.id]);
    attempted.length = 0;
    await dispatchOutbox({scope: 'account', send});
    assert.ok(!attempted.includes(email));
    const {rows: [expired]} = await pool.query('SELECT status FROM public.notification_outbox WHERE id = $1', [job.id]);
    assert.equal(expired.status, 'skipped');
});

test('KPI snapshots use half-open cohorts and return null for missing denominators', async () => {
    const [owner, admin, member] = await Promise.all([register('owner'), register('admin'), register()]);
    const workspace = await publishWorkspace(request, owner, admin);
    const anchor = Date.now() - 2 * 86_400_000;
    const at = (ms) => new Date(anchor + ms);
    const tracked = randomUUID();
    const recent = randomUUID();
    await pool.query('INSERT INTO public.search_events (id, created_at) VALUES ($1, $3), ($2, $4)', [tracked, recent, at(0), at(1500)]);
    await pool.query('UPDATE public.users SET created_at = $2 WHERE id = $1', [member.id, at(-1)]);
    async function addBooking(status, search, end, confirmed, completed = null) {
        const { rows: [{ id }] } = await pool.query(`
            INSERT INTO public.bookings (workspace_id, customer_id, workspace_name, time_zone, start_at,
                end_at, party_size, price_minor, total_minor, currency, price_per, status, search_id, confirmed_at, completed_at)
            VALUES ($1,$2,$3,$4,$5,$6,1,35000,35000,'INR','seat',$7,$8,$9,$10) RETURNING id
        `, [workspace.id, member.id, workspace.name, workspace.timeZone, at(-3_600_000), at(end), status,
            search, at(confirmed), completed === null ? null : at(completed)]);
        return id;
    }
    const booked = await addBooking('completed', tracked, 200, -10, 500);
    await addBooking('cancelled', tracked, 1000, 30);
    await addBooking('confirmed', recent, 2500, 2200);
    await pool.query(`
        INSERT INTO public.booking_feedback (booking_id, requester_id, satisfaction_rating, match_rating, created_at)
        VALUES ($1, $2, 5, 4, $3)
    `, [booked, member.id, at(600)]);
    async function metrics(from, end, account = admin) {
        return request('/admin/metrics?' + new URLSearchParams({ from: at(from).toISOString(), endAt: at(end).toISOString() }),
            { cookie: account.cookie });
    }
    const result = await metrics(0, 2000);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.searchToBookingRate, 0.5);
    assert.equal(result.body.data.bookingCompletionRate, 0.5);
    assert.equal(result.body.data.averageMatchAccuracyScore, 4);
    assert.equal(result.body.data.userSatisfactionScore, 5);
    assert.equal(result.body.data.counts.trackedSearches, 2);
    assert.equal(result.body.data.counts.convertedSearches, 1);
    assert.equal(result.body.data.counts.eligibleConfirmedBookings, 2);
    assert.ok(result.body.data.registeredUsers >= 1);
    assert.equal((await metrics(0, 2000, member)).status, 401);
    const empty = (await metrics(-8000, -7000)).body.data;
    for (const key of ['searchToBookingRate', 'bookingCompletionRate', 'averageMatchAccuracyScore', 'userSatisfactionScore']) {
        assert.equal(empty[key], null);
    }
});
