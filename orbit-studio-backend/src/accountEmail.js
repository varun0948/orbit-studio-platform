
import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import argon2 from 'argon2';
import pool, {transaction} from './db.js';
import {publicUrl} from './delivery.js';
import {ApiError} from './http.js';
import {audit} from './queries.js';
import {authUser, issueSession, needsEmailVerification} from './sessions.js';
import {
    emailArtwork,
    otpEmailTemplate,
    passwordResetEmailTemplate,
} from './Services/EmailTemplates.js';

const tokenPattern = /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([0-9a-f]{64})$/;
const mail = {
    verify: {minutes: 10, subject: 'Your Orbit Studio verification code'},
    reset: {minutes: 30, subject: 'Reset your Orbit Studio password'},
};

const maxCodeAttempts = 5;
const proofCookie = 'flexo_signup_proof';
const proofSeconds = 20 * 60;
const proofOptions = {
    path: '/api/auth/email-verification',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
};

function portalForRole(role) {
    if (role === 'space_owner') return 'owner';
    return role === 'admin' ? 'admin' : 'member';
}

function signature(id, purpose) {
    // Separate signatures prevent reset credentials, OTPs and signup proof from being interchangeable.
    return createHmac('sha256', Buffer.from(process.env.JWT_SECRET, 'hex'))
        .update(`orbit-studio:account-email:${purpose}:${id}`)
        .digest();
}

function verificationCode(id) {
    const value = signature(id, 'signup-code').readBigUInt64BE();
    return String(value % 1_000_000n).padStart(6, '0');
}

function proofSignature(account, expires) {
    return signature(JSON.stringify([account.id, account.email, account.password_hash, expires]), 'signup-proof');
}

export function setSignupProof(res, account) {
    const expires = Math.floor(Date.now() / 1000) + proofSeconds;
    const proof = expires + '.' + proofSignature(account, expires).toString('hex');
    res.cookie(proofCookie, proof, {...proofOptions, maxAge: proofSeconds * 1000});
}

export function clearSignupProof(res) {
    res.clearCookie(proofCookie, proofOptions);
}

function validSignupProof(req, account) {
    const value = req.cookies?.[proofCookie];
    const match = typeof value === 'string' ? /^(\d{1,12})\.([0-9a-f]{64})$/.exec(value) : null;
    if (!match) return false;
    const expires = Number(match[1]);
    return expires > Math.floor(Date.now() / 1000)
        && timingSafeEqual(Buffer.from(match[2], 'hex'), proofSignature(account, expires));
}

async function legacySignup(client, email, req) {
    const {rows: [account]} = await client.query(`
        SELECT id, email, role, password_hash, email_verified_at, email_verification_required
        FROM public.users
        WHERE email = $1
          AND account_status = 'active' FOR UPDATE
    `, [email]);
    if (!account || !needsEmailVerification(account) || !validSignupProof(req, account)) {
        throw new ApiError(403, 'SIGNUP_PROOF_REQUIRED', 'Sign in with your password to continue email verification.');
    }
    return account;
}

function invalidLink() {
    return new ApiError(400, 'INVALID_EMAIL_LINK', 'This link is invalid or has expired. Request a new email.');
}

function invalidCode() {
    return new ApiError(400, 'INVALID_EMAIL_CODE', 'The code is incorrect or expired. Check your email or request a new code.');
}

export function validPassword(password) {
    if (typeof password !== 'string') return false;
    const length = [...password].length;
    return length >= 8 && length <= 128;
}

function lockSignupEmail(client, email) {
    return client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 15946))', [email]);
}

async function loadPendingSignup(database, email, lock = false) {
    const {rows: [pending]} = await database.query(`
        SELECT *,
               code_issued_at > clock_timestamp() - interval '1 minute' AS recently_sent, code_expires_at > clock_timestamp() AS code_active
        FROM public.pending_signups
        WHERE email = $1
          AND expires_at
            > clock_timestamp() ${lock ? 'FOR UPDATE' : ''}
    `, [email]);
    return pending;
}

export function readPendingSignup(email) {
    return loadPendingSignup(pool, email);
}

async function queuePendingCode(client, pendingId, codeId) {
    const eventId = await audit(client, {resource: 'account_email', id: codeId, event: 'account_email.verify'});
    await client.query(`
        INSERT INTO public.notification_outbox (event_id, pending_signup_id, channel, deduplication_key)
        VALUES ($1, $2, 'email', $3)
    `, [eventId, pendingId, `account-email-${codeId}`]);
}

export async function createPendingSignup({ name, email, password }) {
    const passwordHash = await argon2.hash(password);

    return transaction(async (client) => {
        await lockSignupEmail(client, email);

        const { rowCount } = await client.query(
            'SELECT 1 FROM public.users WHERE email = $1',
            [email]
        );

        if (rowCount) {
            throw new ApiError(
                409,
                'EMAIL_IN_USE',
                'An account with this email already exists. Sign in to continue.'
            );
        }

        const pending = await loadPendingSignup(client, email, true);

        if (pending?.recently_sent) {
            if (await argon2.verify(pending.password_hash, password)) {
                const {rowCount} = await client.query(`
                    SELECT 1 FROM public.notification_outbox WHERE pending_signup_id = $1 AND deduplication_key = $2
                `, [pending.id, `account-email-${pending.code_id}`]);
                if (!rowCount) await queuePendingCode(client, pending.id, pending.code_id);
                return pending;
            }

            throw new ApiError(
                429,
                'CODE_RECENTLY_SENT',
                'A code was requested recently. Try again in one minute.'
            );
        }

        const codeId = randomUUID();

        const { rows: [created] } = await client.query(`
            INSERT INTO public.pending_signups (
                id, email, full_name, password_hash,
                terms_accepted_at, code_id, code_expires_at, expires_at
            )
            VALUES (
                $1, $2, $3, $4, clock_timestamp(), $5,
                clock_timestamp() + $6 * interval '1 minute',
                clock_timestamp() + interval '1 day'
            )
            ON CONFLICT (email) DO UPDATE SET
                full_name = EXCLUDED.full_name,
                password_hash = EXCLUDED.password_hash,
                terms_accepted_at = EXCLUDED.terms_accepted_at,
                code_id = EXCLUDED.code_id,
                code_issued_at = EXCLUDED.code_issued_at,
                code_expires_at = EXCLUDED.code_expires_at,
                expires_at = EXCLUDED.expires_at,
                failed_attempts = 0
            RETURNING id, email, password_hash
        `, [
            randomUUID(),
            email,
            name,
            passwordHash,
            codeId,
            mail.verify.minutes
        ]);

        await queuePendingCode(client, created.id, codeId);
        return created;
    });
}

function requireSignupProof(req, pending) {
    if (!pending || !validSignupProof(req, pending)) {
        throw new ApiError(403, 'SIGNUP_PROOF_REQUIRED', 'Sign in with your password to continue email verification.');
    }
}

export async function queueAccountEmail(client, account, purpose) {
    const id = randomUUID();
    const {rowCount} = await client.query(`
        INSERT INTO public.account_email_challenges (id, user_id, email, purpose, expires_at)
        SELECT $1, $2, $3, $4, clock_timestamp() + $5 * interval '1 minute'
        WHERE NOT EXISTS (
            SELECT 1 FROM public.account_email_challenges
            WHERE user_id = $2
          AND purpose = $4
          AND email = $3
          AND created_at
            > clock_timestamp() - interval '1 minute'
            )
    `, [id, account.id, account.email, purpose, mail[purpose].minutes]);
    if (!rowCount) return;
    if (purpose === 'verify') {
        await client.query(`
            DELETE
            FROM public.account_email_challenges
            WHERE user_id = $1
              AND purpose = 'verify'
              AND id <> $2
        `, [account.id, id]);
    }
    const eventId = await audit(client, {resource: 'account_email', id, event: `account_email.${purpose}`});
    await client.query(`
        INSERT INTO public.notification_outbox (event_id, recipient_id, channel, deduplication_key)
        VALUES ($1, $2, 'email', $3)
    `, [eventId, account.id, `account-email-${id}`]);
}

export async function requestPasswordReset(email) {
    await transaction(async (client) => {
        const {rows: [account]} = await client.query(`
            SELECT id, email
            FROM public.users
            WHERE email = $1
              AND account_status = 'active' FOR UPDATE
        `, [email]);
        if (account) await queueAccountEmail(client, account, 'reset');
    });
}

export async function requestSignupCode(email, req) {
    await transaction(async (client) => {
        await lockSignupEmail(client, email);

        const pending = await loadPendingSignup(client, email, true);

        if (pending) {
            requireSignupProof(req, pending);

            if (pending.recently_sent) return;

            const codeId = randomUUID();

            await client.query(`
                UPDATE public.pending_signups
                SET code_id = $2,
                    code_issued_at = clock_timestamp(),
                    code_expires_at = clock_timestamp() + $3 * interval '1 minute',
                    expires_at = clock_timestamp() + interval '1 day',
                    failed_attempts = 0
                WHERE id = $1
            `, [pending.id, codeId, mail.verify.minutes]);

            await queuePendingCode(client, pending.id, codeId);
            return;
        }

        const account = await legacySignup(client, email, req);
        await queueAccountEmail(client, account, 'verify');
    });
}

export async function signupDeliveryState(email, req) {
    const pending = await loadPendingSignup(pool, email);
    requireSignupProof(req, pending);
    if (!pending.code_active) return 'expired';
    const {rows: [job]} = await pool.query(`
        SELECT status, last_error
        FROM public.notification_outbox
        WHERE pending_signup_id = $1
          AND deduplication_key = $2
    `, [pending.id, `account-email-${pending.code_id}`]);
    if (!job || job.status === 'failed' || job.status === 'skipped') return 'failed';
    if (job.status === 'sent' || job.status === 'captured') return job.status;
    return job.last_error ? 'delayed' : 'queued';
}

async function completePendingSignup(client, pending, code, req) {
    requireSignupProof(req, pending);
    if (!pending.code_active || pending.failed_attempts >= maxCodeAttempts) return null;
    if (!timingSafeEqual(Buffer.from(code), Buffer.from(verificationCode(pending.code_id)))) {
        await client.query('UPDATE public.pending_signups SET failed_attempts = failed_attempts + 1 WHERE id = $1', [pending.id]);
        return null;
    }
    const {rows: [account]} = await client.query(`
        INSERT INTO public.users (full_name, email, password_hash, role, email_verification_required,
                                  email_verified_at, terms_accepted_at)
        VALUES ($1, $2, $3, 'user', true, clock_timestamp(), $4) RETURNING id, full_name, email, role, email_verified_at
    `, [pending.full_name, pending.email, pending.password_hash, pending.terms_accepted_at]);
    await client.query(`
        UPDATE public.notification_outbox
        SET recipient_id      = $2,
            pending_signup_id = NULL
        WHERE pending_signup_id = $1
    `, [pending.id, account.id]);
    await client.query('DELETE FROM public.pending_signups WHERE id = $1', [pending.id]);
    return account;
}

async function completeLegacySignup(client, email, code, req) {
    const account = await legacySignup(client, email, req);
    const {rows: [challenge]} = await client.query(`
        SELECT id, failed_attempts
        FROM public.account_email_challenges
        WHERE user_id = $1
          AND email = $2
          AND purpose = 'verify'
          AND expires_at > clock_timestamp()
        ORDER BY created_at DESC LIMIT 1 FOR
        UPDATE
    `, [account.id, account.email]);
    if (!challenge || challenge.failed_attempts >= maxCodeAttempts) return null;
    if (!timingSafeEqual(Buffer.from(code), Buffer.from(verificationCode(challenge.id)))) {
        await client.query(`
            UPDATE public.account_email_challenges
            SET failed_attempts = failed_attempts + 1
            WHERE id = $1
        `, [challenge.id]);
        return null;
    }
    await client.query("DELETE FROM public.account_email_challenges WHERE user_id = $1 AND purpose = 'verify'", [account.id]);
    const {rows: [verified]} = await client.query(`
        UPDATE public.users
        SET email_verified_at = clock_timestamp(),
            updated_at        = clock_timestamp()
        WHERE id = $1 RETURNING id, full_name, email, role, email_verified_at, preferred_city, preferred_locality
    `, [account.id]);
    return verified;
}

export async function confirmSignupCode(email, code, req) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw invalidCode();
    const result = await transaction(async (client) => {
        await lockSignupEmail(client, email);
        const pending = await loadPendingSignup(client, email, true);
        const account = pending ? await completePendingSignup(client, pending, code, req)
            : await completeLegacySignup(client, email, code, req);
        if (!account) return null;
        const portal = portalForRole(account.role);
        const token = await issueSession(client, account.id, portal);
        return {portal, token, user: authUser(account)};
    });
    if (!result) throw invalidCode();
    return result;
}

function signupCodeMessage(email, id, reference) {
    const {subject, minutes} = mail.verify;
    const code = verificationCode(id);
    return {
        channel: 'email',
        reference,
        to: email,
        subject,
        body: `Your Orbit Studio verification code is ${code}.

Enter it on the signup screen within ${minutes} minutes.
If you did not request this, you can ignore this email.`,
        html: otpEmailTemplate({code, minutes}),
        attachments: emailArtwork('verify'),
    };
}
export async function pendingSignupMessage({ id, pendingSignupId, reference }) {
    const { rows: [pending] } = await pool.query(`
        SELECT email
        FROM public.pending_signups
        WHERE id = $1
          AND code_id = $2
          AND code_expires_at > clock_timestamp()
          AND failed_attempts < $3
    `, [pendingSignupId, id, maxCodeAttempts]);

    if (!pending) return null;

    return signupCodeMessage(pending.email, id, reference);
}
export async function accountEmailMessage({id, recipientId, reference}) {
    const {rows: [challenge]} = await pool.query(`
        SELECT c.email, c.purpose, u.role
        FROM public.account_email_challenges c
                 JOIN public.users u ON u.id = c.user_id
        WHERE c.id = $1
          AND c.user_id = $2
          AND c.email = u.email
          AND c.expires_at > clock_timestamp()
          AND u.account_status = 'active'
          AND (c.purpose = 'reset' OR (
            u.role <> 'admin' AND u.email_verification_required AND u.email_verified_at IS NULL AND
            c.failed_attempts < $3
            ))
    `, [id, recipientId, maxCodeAttempts]);
    if (!challenge) return null;
    const {email, purpose, role} = challenge;
    if (purpose === 'verify') return signupCodeMessage(email, id, reference);
    const {subject, minutes} = mail[purpose];
    const message = {channel: 'email', reference, to: email, subject};
    const url = publicUrl('/reset-password');
    const token = id + '.' + signature(id, purpose).toString('hex');
    url.hash = new URLSearchParams({token, portal: portalForRole(role)}).toString();
    return {
        ...message,
        body: `Open this link to reset your password for Orbit Studio:

${url}

The link expires ${minutes} minutes after it was requested. If you did not request this, you can ignore this email.`,
        html: passwordResetEmailTemplate({resetUrl: url.href, minutes}),
        attachments: emailArtwork('reset'),
    };
}

export async function confirmPasswordReset(token, password) {
    const match = typeof token === 'string' ? tokenPattern.exec(token) : null;
    if (!match) throw invalidLink();
    const [, id, received] = match;
    if (!timingSafeEqual(Buffer.from(received, 'hex'), signature(id, 'reset'))) throw invalidLink();
    if (!validPassword(password)) {
        throw new ApiError(400, 'INVALID_PASSWORD', 'Use a password of 8–128 characters.');
    }

    return transaction(async (client) => {
        const {rows: [account]} = await client.query(`
            SELECT u.id, u.role
            FROM public.account_email_challenges c
                     JOIN public.users u ON u.id = c.user_id
            WHERE c.id = $1
              AND c.purpose = 'reset'
              AND c.email = u.email
              AND c.expires_at > clock_timestamp()
              AND u.account_status = 'active'
                FOR UPDATE OF u
        `, [id]);
        if (!account) throw invalidLink();
        // Delete only a still-valid challenge after locking the account to serialize consumption and resets.
        const {rowCount} = await client.query(`
            DELETE
            FROM public.account_email_challenges
            WHERE id = $1
              AND expires_at > clock_timestamp()
        `, [id]);
        if (!rowCount) throw invalidLink();
        const passwordHash = await argon2.hash(password);
        await client.query(`
            UPDATE public.users
            SET password_hash       = $2,
                password_changed_at = clock_timestamp(),
                updated_at          = clock_timestamp()
            WHERE id = $1
        `, [account.id, passwordHash]);
        await client.query(`
            UPDATE public.sessions
            SET revoked_at = clock_timestamp()
            WHERE user_id = $1
              AND revoked_at IS NULL
        `, [account.id]);
        await client.query('DELETE FROM public.account_email_challenges WHERE user_id = $1', [account.id]);
        return portalForRole(account.role);
    });
}
