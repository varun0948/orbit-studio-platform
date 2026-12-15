import {Router} from 'express';
import argon2 from 'argon2';
import validator from 'validator';
import {
    clearSignupProof,
    confirmPasswordReset,
    confirmSignupCode,
    createPendingSignup,
    readPendingSignup,
    requestPasswordReset,
    requestSignupCode,
    setSignupProof,
    signupDeliveryState,
    validPassword,
} from '../accountEmail.js';
import pool, {transaction} from '../db.js';
import {ApiError, noStore, rateLimit} from '../http.js';
import {
    authUser,
    clearSessionCookie,
    issueSession,
    needsEmailVerification,
    requireAdminSession,
    requireOwnerSession,
    requireSession,
    revokeSession,
    setSessionCookie,
} from '../sessions.js';

const router = Router();
router.use(noStore);

router.post('/register', rateLimit('register', 15, 900), async (req, res) => {
    const {full_name, email, password, termsAccepted} = req.body;
    if (typeof full_name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({message: 'Name, email and password are required.'});
    }

    const name = full_name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!name || name.includes('\0') || [...name].length > 120 || !validator.isEmail(normalizedEmail)) {
        return res.status(400).json({message: 'Enter your name and a valid email address.'});
    }
    if (!validPassword(password)) {
        return res.status(400).json({message: 'Use a password of 8–128 characters.'});
    }
    if (termsAccepted !== true) {
        return res.status(400).json({message: 'Agree to the Terms and Conditions to continue.'});
    }
    const pending = await createPendingSignup({name, email: normalizedEmail, password});
    setSignupProof(res, pending);
    res.status(202).json({
        message: 'Verification email requested.',
        verificationRequired: true,
    });
});

function requestAddress(req) {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!validator.isEmail(email)) throw new ApiError(400, 'INVALID_EMAIL', 'Enter a valid email address.');
    return email;
}

router.post(
    '/email-verification/request',
    rateLimit('request-email-verification', 15, 900),
    async (req, res) => {
        await requestSignupCode(requestAddress(req), req);

        res.status(202).json({
            message: 'Verification email requested.',
        });
    }
);

router.post('/email-verification/status', rateLimit('signup-email-status', 180, 900), async (req, res) => {
    res.json({state: await signupDeliveryState(requestAddress(req), req)});
});

router.post('/email-verification/confirm', rateLimit('confirm-email-verification', 15, 900), async (req, res) => {
    const {portal, token, user} = await confirmSignupCode(requestAddress(req), req.body.code, req);
    setSessionCookie(res, token, portal);
    clearSignupProof(res);
    res.json({message: "Email verified. You're signed in.", portal, user});
});
router.post('/password-reset/request', rateLimit('request-password-reset', 15, 900), async (req, res) => {
    await requestPasswordReset(requestAddress(req));
    res.status(202).json({message: 'If the email belongs to an active account, we will send a password reset link.'});
});
router.post('/password-reset/confirm', rateLimit('confirm-password-reset', 15, 900), async (req, res) => {
    const {token, password} = req.body;
    const portal = await confirmPasswordReset(token, password);
    res.json({message: 'Password reset. Sign in with your new password.', portal});
});

// Verify a password hash on unsuccessful lookups as well.
const dummyPasswordHash = await argon2.hash('orbit-studio-login-dummy-value');
const badCredentials = {message: 'Invalid email or password.'};

function verificationRequired(res, pending) {
    setSignupProof(res, pending);
    return res.status(403).json({
        error: {code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address to finish signing up.'},
    });
}

async function signIn(req, res, portal) {
    const adminPortal = portal === 'admin';
    const {email, password} = req.body;
    if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({message: 'Email and password are required.'});
    }

    const normalizedEmail = email.trim().toLowerCase();
    const passwordLength = [...password].length;
    if (!validator.isEmail(normalizedEmail) || passwordLength === 0 || passwordLength > 128) {
        return res.status(401).json(badCredentials);
    }

    const {rows: [account]} = await pool.query(
        `SELECT id, full_name, email, password_hash, role, account_status
         FROM public.users
         WHERE email = $1`, [normalizedEmail],
    );
    const pending = !account && portal === 'member' ? await readPendingSignup(normalizedEmail) : null;
    const matches = await argon2.verify(account?.password_hash ?? pending?.password_hash ?? dummyPasswordHash, password);
    if (matches && pending) return verificationRequired(res, pending);
    if (!matches || account?.account_status !== 'active') return res.status(401).json(badCredentials);

    if (adminPortal && account.role !== 'admin') return res.status(401).json(badCredentials);
    if (portal === 'owner' && account.role !== 'space_owner') {
        return res.status(403).json({
            error: {code: 'OWNER_ACCESS_REQUIRED', message: 'Sign in with an approved space owner account.'},
        });
    }
    if (portal === 'member' && account.role === 'admin') {
        return res.status(403).json({
            error: {code: 'ADMIN_PORTAL_REQUIRED', message: 'Use the administrator sign-in page.'},
        });
    }
    if (portal === 'member' && account.role === 'space_owner') {
        return res.status(403).json({
            error: {code: 'OWNER_PORTAL_REQUIRED', message: 'Use the space owner sign-in page.'},
        });
    }

    const result = await transaction(async (client) => {
        const {rows: [current]} = await client.query(`
            SELECT id,
                   full_name,
                   email,
                   password_hash,
                   role,
                   account_status,
                   email_verified_at,
                   email_verification_required,
                   preferred_city,
                   preferred_locality
            FROM public.users
            WHERE id = $1 FOR UPDATE
        `, [account.id]);
        if (!current || current.password_hash !== account.password_hash || current.email !== normalizedEmail
            || current.role !== account.role || current.account_status !== 'active') return null;
        const token = needsEmailVerification(current) ? null : await issueSession(client, current.id, portal);
        return {account: current, token};
    });
    if (!result) return res.status(401).json(badCredentials);
    if (!result.token) return verificationRequired(res, result.account);
    setSessionCookie(res, result.token, portal);
    res.status(200).json({message: 'Signed in.', user: authUser(result.account)});
}

const loginRateLimit = rateLimit('login', 40, 900);
router.post('/login', loginRateLimit, (req, res) => signIn(req, res, 'member'));
router.post('/owner/login', loginRateLimit, (req, res) => signIn(req, res, 'owner'));
router.post('/admin/login', loginRateLimit, (req, res) => signIn(req, res, 'admin'));

function currentUser(req, res) {
    res.json({user: authUser(req.account)});
}

async function signOut(req, res, portal) {
    await revokeSession(req, portal);
    clearSessionCookie(res, portal);
    res.json({message: 'Signed out.'});
}

router.get('/me', requireSession, currentUser);
router.post('/logout', (req, res) => signOut(req, res, 'member'));

export const ownerAuthRoutes = Router();
ownerAuthRoutes.get('/me', requireOwnerSession, currentUser);
ownerAuthRoutes.post('/logout', (req, res) => signOut(req, res, 'owner'));

export const adminSessionRoutes = Router();
adminSessionRoutes.get('/me', requireAdminSession, currentUser);
adminSessionRoutes.post('/logout', (req, res) => signOut(req, res, 'admin'));

router.use(() => {
    throw new ApiError(404, 'NOT_FOUND', 'Resource not found.');
});

export default router;
