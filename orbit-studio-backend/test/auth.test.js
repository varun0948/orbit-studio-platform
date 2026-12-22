import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import jwt from 'jsonwebtoken';
import {origin, testApi} from './support.js';

const {pool, request, register} = await testApi();
const {dispatchOutbox} = await import('../src/outbox.js');
const {deliver} = await import('../src/delivery.js');
const post = (path, body, cookie) => request('/auth/' + path, {method: 'POST', body, cookie});

async function capturedEmail(email, subject) {
    const {rows: [row]} = await pool.query(`
        SELECT body FROM public.notification_captures
        WHERE recipient = $1 AND subject = $2 ORDER BY created_at DESC LIMIT 1
    `, [email, subject]);
    assert.ok(row, 'The account email was captured');
    return row.body;
}

async function capturedCode(email) {
    const body = await capturedEmail(email, 'Your Orbit Studio verification code');
    assert.ok(!body.includes('http'));
    const match = /verification code is (\d{6})\./.exec(body);
    assert.ok(match, 'The captured mail has a six-digit code');
    return match[1];
}

async function capturedResetLink(email) {
    const body = await capturedEmail(email, 'Reset your Orbit Studio password');
    const url = new URL(body.split('\n').find((line) => line.startsWith(origin + '/')));
    assert.equal(url.pathname, '/reset-password');
    assert.equal(url.search, '');
    return new URLSearchParams(url.hash.slice(1));
}

test('public signup verifies the email and signs in once without a separate login', async () => {
    const health = await request('/health');
    assert.deepEqual(health.body, {status: 'ok', message: 'Orbit Studio API is running'});
    assert.equal((await request('/health/db')).body.database, process.env.TEST_PGDATABASE
        ?? decodeURIComponent(new URL(process.env.TEST_DATABASE_URL).pathname.slice(1)));
    assert.equal((await request('/auth/me')).status, 401);

    const email = `${randomUUID()}@example.test`;
    const password = 'A private verification fixture';
    const signup = {full_name: 'Verification fixture', email, password, role: 'admin'};
    const missingTerms = await post('register', signup);
    assert.equal(missingTerms.status, 400);
    assert.match(missingTerms.body.message, /Terms and Conditions/);
    assert.equal((await pool.query('SELECT 1 FROM public.users WHERE email = $1', [email])).rowCount, 0);

    const registration = await post('register', {...signup, termsAccepted: true});
    assert.equal(registration.status, 202);
    assert.equal(registration.body.verificationRequired, true);
    assert.match(registration.cookie, /^flexo_signup_proof=/);
    assert.equal((await pool.query('SELECT 1 FROM public.users WHERE email = $1', [email])).rowCount, 0);
    const {rows: [pending]} = await pool.query('SELECT terms_accepted_at FROM public.pending_signups WHERE email = $1', [email]);
    assert.ok(pending.terms_accepted_at instanceof Date);
    const replay = await post('register', {...signup, termsAccepted: true});
    assert.equal(replay.status, 202);
    assert.equal((await request('/auth/me', {cookie: registration.cookie})).status, 401);
    const blocked = await post('login', {email, password});
    assert.equal(blocked.body.error.code, 'EMAIL_VERIFICATION_REQUIRED');
    assert.match(blocked.cookie, /^flexo_signup_proof=/);
    assert.equal((await post('email-verification/status', {email})).status, 403);
    const delivery = () => post('email-verification/status', {email}, blocked.cookie);
    assert.deepEqual((await delivery()).body, {state: 'queued'});
    await pool.query(`
        UPDATE public.notification_outbox SET last_error = 'provider_unavailable'
        WHERE pending_signup_id = (SELECT id FROM public.pending_signups WHERE email = $1)
    `, [email]);
    assert.deepEqual((await delivery()).body, {state: 'delayed'});
    assert.equal((await post('email-verification/request', {email}, blocked.cookie)).status, 202);
    let verificationHtml;
    const processed = await dispatchOutbox({scope: 'account', send: async message => {
        if (message.to === email) verificationHtml = message.html;
        return deliver(message);
    }});
    assert.ok(processed.captured);
    assert.deepEqual((await delivery()).body, {state: 'captured'});
    const code = await capturedCode(email);
    assert.match(verificationHtml ?? '', />Email Verification<\/h1>/);
    const selectableCode = /class="orbit-otp"[^>]*>(\d{6})<\/strong>/.exec(verificationHtml);
    assert.equal(selectableCode?.[1], code, 'The six digits are one selectable text value');
    assert.doesNotMatch(verificationHtml, /\bhref=/, 'Copying the OTP stays in the email');
    const wrongCode = code === '000000' ? '000001' : '000000';
    assert.equal((await post('password-reset/confirm', {token: code, password})).status, 400);
    assert.equal((await post('email-verification/confirm', {email, code})).status, 403);
    const rejected = await post('email-verification/confirm', {email, code: wrongCode}, blocked.cookie);
    assert.equal(rejected.status, 400);
    assert.equal(rejected.cookie, undefined);
    assert.equal((await pool.query('SELECT 1 FROM public.users WHERE email = $1', [email])).rowCount, 0);
    const results = await Promise.all([
        post('email-verification/confirm', {email, code}, blocked.cookie),
        post('email-verification/confirm', {email, code}, blocked.cookie),
    ]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 403]);
    const confirmed = results.find(result => result.status === 200);
    assert.equal(confirmed.body.message, "Email verified. You're signed in.");
    assert.equal(confirmed.body.portal, 'member');
    assert.ok(confirmed.headers.getSetCookie().some(cookie => cookie.startsWith('flexo_signup_proof=;')));
    const {rows: [created]} = await pool.query('SELECT id, terms_accepted_at, email_verified_at FROM public.users WHERE email = $1', [email]);
    assert.deepEqual(created.terms_accepted_at, pending.terms_accepted_at);
    assert.ok(created.email_verified_at instanceof Date);
    assert.equal((await pool.query('SELECT 1 FROM public.pending_signups WHERE email = $1', [email])).rowCount, 0);
    assert.equal((await pool.query('SELECT 1 FROM public.sessions WHERE user_id = $1', [created.id])).rowCount, 1);

    const account = confirmed;
    assert.match(account.cookie, /^flexo_session=/);
    assert.match(account.headers.get('set-cookie'), /Path=\/; Expires=.*; HttpOnly; SameSite=Lax/);
    assert.equal(account.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Object.keys(account.body.user), ['id', 'full_name', 'email', 'role', 'email_verified']);
    assert.equal(account.body.user.role, 'user');
    assert.equal(account.body.user.email_verified, true);
    assert.deepEqual((await request('/auth/me', {cookie: account.cookie})).body, {user: account.body.user});
    const payload = jwt.verify(account.cookie.slice('flexo_session='.length), process.env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: process.env.JWT_ISSUER || 'flexo-spaces',
        audience: process.env.JWT_AUDIENCE || 'flexo-spaces-web',
    });
    assert.equal(payload.scope, 'member');
    assert.equal(payload.sub, account.body.user.id);
    assert.ok(payload.jti);
    assert.equal(payload.exp - payload.iat, 3600);

    const wrongType = await request('/auth/logout', {
        method: 'POST',
        body: {},
        cookie: account.cookie,
        headers: {'Content-Type': 'text/plain'}
    });
    assert.equal(wrongType.status, 415);
    assert.deepEqual(wrongType.body, {message: 'Send the request as JSON.'});
    for (const originHeader of ['https://other.example', origin + '.attacker.test', 'null', '']) {
        const failure = await request('/auth/logout', {
            method: 'POST',
            body: {},
            cookie: account.cookie,
            headers: {Origin: originHeader}
        });
        assert.equal(failure.status, 403);
    }
    assert.equal((await request('/auth/me', {cookie: account.cookie})).status, 200);

    const login = await request('/auth/login', {
        method: 'POST',
        body: {email: email.toUpperCase(), password}
    });
    assert.equal(login.status, 200);
    assert.deepEqual(login.body, {message: 'Signed in.', user: account.body.user});
    const logout = await request('/auth/logout', {method: 'POST', body: {}, cookie: login.cookie});
    assert.equal(logout.status, 200);
    assert.deepEqual(logout.body, {message: 'Signed out.'});
    assert.match(logout.headers.get('set-cookie'), /^flexo_session=; Path=\/; Expires=Thu, 01 Jan 1970/);
    assert.equal((await request('/auth/me', {cookie: login.cookie})).status, 401);
    assert.equal((await request('/auth/me', {cookie: account.cookie})).status, 200);
    assert.deepEqual((await request('/auth/logout', {method: 'POST', body: {}})).body, {message: 'Signed out.'});
});

test('signup code expires, limits guesses and can be replaced after the resend cooldown', async () => {
    const email = `${randomUUID()}@example.test`;
    const password = 'A second signup fixture password';
    const registration = await post('register', {full_name: 'OTP expiry fixture', email, password, termsAccepted: true});
    assert.equal(registration.status, 202);
    const {cookie} = registration;
    await dispatchOutbox({scope: 'account'});
    const code = await capturedCode(email);
    await pool.query(`
        UPDATE public.pending_signups SET code_issued_at = clock_timestamp() - interval '11 minutes',
            code_expires_at = clock_timestamp() - interval '1 minute' WHERE email = $1
    `, [email]);
    assert.equal((await post('email-verification/confirm', {email, code}, cookie)).status, 400);

    const resend = () => post('email-verification/request', {email}, cookie);
    assert.equal((await resend()).status, 202);
    await dispatchOutbox({scope: 'account'});
    const latestCode = await capturedCode(email);
    const wrongCode = latestCode === '000000' ? '000001' : '000000';
    for (let attempt = 0; attempt < 5; attempt++) {
        assert.equal((await post('email-verification/confirm', {email, code: wrongCode}, cookie)).status, 400);
    }
    assert.equal((await post('email-verification/confirm', {email, code: latestCode}, cookie)).status, 400);
    assert.equal((await resend()).status, 202);
    const {rows:[locked]} = await pool.query(
        'SELECT failed_attempts FROM public.pending_signups WHERE email = $1', [email]);
    assert.equal(locked.failed_attempts, 5);
    await pool.query(`
        UPDATE public.pending_signups SET code_issued_at = clock_timestamp() - interval '2 minutes' WHERE email = $1
    `, [email]);
    assert.equal((await resend()).status, 202);
    await dispatchOutbox({scope: 'account'});
    const newCode = await capturedCode(email);
    assert.equal((await post('email-verification/confirm', {email, code: newCode}, cookie)).status, 200);
});

test('a pending signup must finish verification before a password reset can be sent', async () => {
    const email = `${randomUUID()}@example.test`;
    const password = 'Initial pending signup password';
    const registration = await post('register', {full_name: 'Pending reset fixture', email, password, termsAccepted: true});
    assert.equal(registration.status, 202);
    assert.equal((await post('password-reset/request', {email})).status, 202);
    await dispatchOutbox({scope: 'account'});
    const {rows} = await pool.query('SELECT subject FROM public.notification_captures WHERE recipient = $1', [email]);
    assert.deepEqual(rows, [{subject: 'Your Orbit Studio verification code'}]);
    const code = await capturedCode(email);
    assert.equal((await post('email-verification/confirm', {email, code}, registration.cookie)).status, 200);
    assert.equal((await post('password-reset/request', {email})).status, 202);
    await dispatchOutbox({scope: 'account'});
    assert.ok((await capturedResetLink(email)).get('token'));
});

test('the three portals receive one-use reset links and stale passwords and sessions stop working', async () => {
    const unknown = await post('password-reset/request', {email: `${randomUUID()}@example.test`});
    assert.equal(unknown.status, 202);
    for (const portal of ['member', 'owner', 'admin']) {
        const account = await register(portal === 'member' ? 'user' : portal);
        const login = portal === 'member' ? 'login' : portal + '/login';
        const session = portal === 'member' ? '/auth/me' : '/' + portal + '/auth/me';
        await pool.query('UPDATE public.users SET email_verified_at = NULL WHERE id = $1', [account.id]);
        const signedIn = await post(login, {email: account.email, password: account.password});
        assert.equal(signedIn.status, 200);
        assert.equal(signedIn.body.user.email_verified, false);
        assert.equal((await request(session, {cookie: account.cookie})).status, 200);
        const requestReset = await post('password-reset/request', {email: account.email});
        assert.equal(requestReset.status, unknown.status);
        assert.deepEqual(requestReset.body, unknown.body);
        await dispatchOutbox({scope: 'account'});
        const link = await capturedResetLink(account.email);
        assert.equal(link.get('portal'), portal);
        const token = link.get('token');
        const password = `New private password for ${portal}`;
        const results = await Promise.all([
            post('password-reset/confirm', {token, password}),
            post('password-reset/confirm', {token, password}),
        ]);
        assert.deepEqual(results.map(({status}) => status).sort(), [200, 400]);
        assert.equal(results.find(({status}) => status === 200).body.portal, portal);
        assert.equal((await request(session, {cookie: account.cookie})).status, 401);
        if (account.memberCookie) assert.equal((await request('/auth/me', {cookie: account.memberCookie})).status, 401);
        assert.equal((await post(login, {email: account.email, password: account.password})).status, 401);
        const newSession = await post(login, {email: account.email, password});
        assert.equal(newSession.status, 200);
        assert.equal(newSession.body.user.email_verified, false);
    }
});

test('expired links fail even after their email was captured', async () => {
    const account = await register();
    await post('password-reset/request', {email: account.email});
    await dispatchOutbox({scope: 'account'});
    const link = await capturedResetLink(account.email);
    await pool.query(`
        UPDATE public.account_email_challenges
        SET created_at = clock_timestamp() - interval '1 hour', expires_at = clock_timestamp() - interval '1 minute'
        WHERE user_id = $1
    `, [account.id]);
    const response = await post('password-reset/confirm', {token: link.get('token'), password: 'A private expired-link password'});
    assert.equal(response.status, 400);
    assert.match(response.body.message, /expired/);
});

test('admin sign-in issues sessions only for admins and directs them away from member sign-in', async () => {
    const [member, admin] = await Promise.all([register(), register('admin')]);
    const login = (path, account, password = account.password, cookie) => request(path, {
        method: 'POST', body: {email: account.email, password}, cookie,
    });

    const wrongRole = await login('/auth/admin/login', member, member.password, member.cookie);
    const wrongPassword = await login('/auth/admin/login', admin, 'wrong password');
    assert.equal(wrongRole.status, 401);
    assert.equal(wrongRole.headers.get('set-cookie'), null);
    assert.deepEqual(wrongRole.body, wrongPassword.body);
    assert.equal((await request('/auth/me', {cookie: member.cookie})).body.user.role, 'user');

    const wrongPortal = await login('/auth/login', admin);
    assert.equal(wrongPortal.status, 403);
    assert.equal(wrongPortal.body.error.code, 'ADMIN_PORTAL_REQUIRED');
    assert.equal(wrongPortal.headers.get('set-cookie'), null);
    assert.equal((await login('/auth/login', admin, 'wrong password')).status, 401);

    const signedIn = await login('/auth/admin/login', admin);
    assert.equal(signedIn.status, 200);
    assert.equal(signedIn.body.user.role, 'admin');
    assert.equal((await request('/admin/live-workspaces', {cookie: signedIn.cookie})).status, 200);
    assert.equal((await request('/admin/live-workspaces', {cookie: member.cookie})).status, 401);
    assert.equal((await login('/auth/login', member)).status, 200);
});

test('owner sign-in requires an active owner and never issues a member session', async () => {
    const [member, owner, admin] = await Promise.all([register(), register('owner'), register('admin')]);
    const signIn = (account, password = account.password, path = '/auth/owner/login') => request(path, {
        method: 'POST', body: { email: account.email, password }, cookie: account.cookie,
    });
    for (const account of [member, admin]) {
        const denied = await signIn(account);
        assert.equal(denied.status, 403);
        assert.equal(denied.body.error.code, 'OWNER_ACCESS_REQUIRED');
        assert.equal(denied.headers.get('set-cookie'), null);
    }
    assert.equal((await signIn(owner, 'wrong password')).status, 401);
    const approved = await signIn(owner);
    assert.equal(approved.status, 200);
    assert.equal(approved.body.user.role, 'space_owner');
    assert.match(approved.headers.get('set-cookie'), /^flexo_owner_session=.+; Path=\/api\/owner; Expires=.*; HttpOnly; SameSite=Lax/);
    assert.equal((await request('/owner/workspaces', { cookie: approved.cookie })).status, 200);
    assert.equal((await request('/owner/profile', { cookie: approved.cookie })).body.data.role, 'owner');
    assert.equal((await request('/owner/workspaces', { cookie: owner.memberCookie })).status, 401);
    const memberView = await request('/auth/me', { cookie: owner.memberCookie });
    assert.equal(memberView.body.user.id, owner.id);
    assert.equal(memberView.body.user.role, 'user');
    const wrongPortal = await signIn(owner, owner.password, '/auth/login');
    assert.equal(wrongPortal.status, 403);
    assert.equal(wrongPortal.body.error.code, 'OWNER_PORTAL_REQUIRED');
    assert.equal(wrongPortal.headers.get('set-cookie'), null);
    assert.equal((await request('/admin/auth/me', { cookie: admin.cookie })).body.user.id, admin.id);
    await pool.query("UPDATE public.users SET account_status = 'disabled' WHERE id = $1", [owner.id]);
    assert.equal((await request('/owner/auth/me', { cookie: approved.cookie })).status, 401);
    assert.equal((await signIn(owner)).status, 401);
});

test('member, owner, and admin cookies coexist and each sign-out revokes only its own session', async () => {
    const admin = await register('admin');
    const owner = await register('owner');
    const memberAccount = await register();
    const member = await request('/auth/login', {
        method: 'POST', body: { email: memberAccount.email, password: memberAccount.password },
        cookie: [admin.cookie, owner.cookie].join('; '),
    });
    assert.equal(member.status, 200);
    assert.match(admin.headers.get('set-cookie'), /^flexo_admin_session=.+; Path=\/api\/admin; Expires=.*; HttpOnly; SameSite=Lax/);
    assert.match(member.headers.get('set-cookie'), /^flexo_session=/);

    const portals = [
        { account: owner, authPath: '/owner/auth', cookiePath: '/api/owner' },
        { account: member, authPath: '/auth', cookiePath: '/' },
        { account: admin, authPath: '/admin/auth', cookiePath: '/api/admin' },
    ];
    const cookies = portals.map(({ account }) => account.cookie).join('; ');
    for (const { account, authPath } of portals) {
        assert.deepEqual((await request(authPath + '/me', { cookie: cookies })).body, { user: account.body.user });
        for (const other of portals.filter(portal => portal.account !== account)) {
            assert.equal((await request(authPath + '/me', { cookie: other.account.cookie })).status, 401);
            const renamed = account.cookie.split('=')[0] + '=' + other.account.cookie.split('=')[1];
            assert.equal((await request(authPath + '/me', { cookie: renamed })).status, 401);
        }
    }

    for (const [index, { account, authPath, cookiePath }] of portals.entries()) {
        const logout = await request(authPath + '/logout', { method: 'POST', body: {}, cookie: cookies });
        assert.equal(logout.status, 200);
        assert.ok(logout.headers.get('set-cookie').startsWith(account.cookie.split('=')[0] + '=; Path=' + cookiePath + ';'));
        for (const [otherIndex, other] of portals.entries()) {
            const me = await request(other.authPath + '/me', { cookie: cookies });
            assert.equal(me.status, otherIndex <= index ? 401 : 200);
        }
    }
});

test('expired and wrong-issuer JWTs fail, and a legacy token remains revocable', async () => {
    const account = await register();
    const {rows: [upgrade]} = await pool.query('SELECT upgraded_at FROM public.auth_upgrade');
    const legacyIat = Math.floor(upgrade.upgraded_at.getTime() / 1000) - 1;
    // Keep this test repeatable after the real rollout grace window on the isolated test database.
    const legacyIssue = Math.max(legacyIat, Math.floor(Date.now() / 1000) - 5);
    if (legacyIssue > legacyIat) {
        await pool.query('UPDATE public.auth_upgrade SET upgraded_at = clock_timestamp()');
    }
    const oldToken = jwt.sign({sub: account.id, iat: legacyIssue}, process.env.JWT_SECRET, {expiresIn: 3600});
    const legacyCookie = 'flexo_session=' + oldToken;
    assert.equal((await request('/auth/me', {cookie: legacyCookie})).status, 200);
    assert.equal((await request('/auth/logout', {method: 'POST', body: {}, cookie: legacyCookie})).status, 200);
    assert.equal((await request('/auth/me', {cookie: legacyCookie})).status, 401);

    const verified = jwt.decode(account.cookie.slice('flexo_session='.length));
    const {scope, ...previousMemberPayload} = verified;
    assert.equal(scope, 'member');
    const previousMemberCookie = 'flexo_session=' + jwt.sign(previousMemberPayload, process.env.JWT_SECRET);
    assert.equal((await request('/auth/me', {cookie: previousMemberCookie})).body.user.role, 'user');
    const failures = [
        {...verified, iat: verified.iat - 7200, exp: verified.exp - 7200},
        {...verified, iss: 'unknown'},
        {...verified, aud: 'unknown'},
        {...verified, jti: undefined},
    ];
    for (const payload of failures) {
        const invalid = jwt.sign(payload, process.env.JWT_SECRET);
        assert.equal((await request('/auth/me', {cookie: 'flexo_session=' + invalid})).status, 401);
    }
});

test('profile ownership, field validation, and current role and account status', async () => {
    const {cookie, id} = await register();
    assert.equal((await request('/profile')).status, 401);
    assert.equal((await request('/profile')).headers.get('cache-control'), 'no-store');
    const {body} = await request('/profile', {cookie});
    assert.equal(body.data.phone, null);
    assert.equal(body.data.emailNotifications, true);
    assert.equal(body.data.smsNotifications, false);
    assert.equal((await request('/profile', {method: 'PATCH', cookie, body: {role: 'admin'}})).status, 400);
    assert.equal((await request('/profile', {method: 'PATCH', cookie, body: {smsNotifications: true}})).status, 400);
    const changed = await request('/profile', {
        method: 'PATCH', cookie,
        body: {phone: '+919876543210', teamName: 'Sample Team', workStyles: ['quiet'], introOptIn: true},
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.data.phoneVerified, false);
    await pool.query("UPDATE public.users SET role = 'space_owner' WHERE id = $1", [id]);
    assert.equal((await request('/auth/me', {cookie})).body.user.role, 'user');
    assert.equal((await request('/profile', {cookie})).body.data.role, 'user');
    assert.equal((await request('/profile', {method: 'PATCH', cookie, body: {teamName: 'Updated'}})).body.data.role, 'user');
    await pool.query("UPDATE public.users SET account_status = 'disabled' WHERE id = $1", [id]);
    assert.equal((await request('/auth/me', {cookie})).status, 401);
});

test('authentication throttling is shared and sends Retry-After', async () => {
    const headers = { 'X-Forwarded-For': '198.19.' + Math.floor(Math.random() * 256) + '.' + Math.floor(Math.random() * 256) };
    const attempts = await Promise.all(Array.from({ length: 16 }, () =>
        request('/auth/register', { method: 'POST', body: {}, headers })));
    assert.equal(attempts.filter(({ status }) => status === 400).length, 15);
    const limited = attempts.find(({ status }) => status === 429);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
