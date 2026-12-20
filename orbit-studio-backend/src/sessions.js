import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import pool from './db.js';
import { ApiError } from './http.js';
import { isId, uuidPattern } from './validation.js';

const jwtSecret = process.env.JWT_SECRET;
const issuer = process.env.JWT_ISSUER || 'flexo-spaces';
const audience = process.env.JWT_AUDIENCE || 'flexo-spaces-web';
const sessionSeconds = 3600;
const portalCookies = {
    member: { name: 'flexo_session', path: '/' },
    owner: { name: 'flexo_owner_session', path: '/api/owner' },
    admin: { name: 'flexo_admin_session', path: '/api/admin' },
};
const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
};

if (!/^[a-f0-9]{64}$/i.test(jwtSecret ?? '')) {
    throw new Error('Set JWT_SECRET to the 64-character value you generated.');
}

export function authUser(user) {
    const { id, full_name, email, role, email_verified_at, preferred_city, preferred_locality } = user;
    const data = { id: String(id), full_name, email, role, email_verified: Boolean(email_verified_at) };
    if (user.accountRole && user.accountRole !== role) data.accountRole = user.accountRole;
    if (preferred_city) data.preferredLocation = { city: preferred_city, locality: preferred_locality };
    return data;
}

export function needsEmailVerification(account) {
    return account.role !== 'admin' && account.email_verification_required && !account.email_verified_at;
}

export function memberRole(role) {
    return role === 'space_owner' ? 'owner' : role;
}

export function databaseRole(role) {
    return role === 'owner' ? 'space_owner' : role;
}

function tokenHash(value) {
    return createHash('sha256').update(value).digest('hex');
}

export async function issueSession(client, userId, portal = 'member') {
    const jti = randomUUID();
    const iat = Math.floor(Date.now() / 1000);
    const token = jwt.sign({ iat, scope: portal }, jwtSecret, {
        algorithm: 'HS256',
        issuer,
        audience,
        subject: String(userId),
        jwtid: jti,
        expiresIn: sessionSeconds,
    });
    await client.query(`
        INSERT INTO public.sessions (token_hash, user_id, created_at, expires_at)
        VALUES ($1, $2, to_timestamp($3), to_timestamp($4))
    `, [tokenHash(jti), userId, iat, iat + sessionSeconds]);
    return token;
}

export function setSessionCookie(res, token, portal = 'member') {
    const { name, path } = portalCookies[portal];
    res.cookie(name, token, { ...cookieOptions, path, maxAge: sessionSeconds * 1000 });
}

export function clearSessionCookie(res, portal) {
    const { name, path } = portalCookies[portal];
    res.clearCookie(name, { ...cookieOptions, path });
}

function readClaims(req, portal) {
    const token = req.cookies?.[portalCookies[portal].name];
    if (typeof token !== 'string' || !token || token.length > 4096) return null;
    let payload;
    try {
        payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'], maxAge: sessionSeconds });
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) return null;
        throw error;
    }
    if (!payload || typeof payload !== 'object' || !isId(payload.sub)
        // Previously issued member tokens omitted scope and remain valid until expiry.
        || (payload.scope === undefined ? 'member' : payload.scope) !== portal
        || !Number.isSafeInteger(payload.iat) || payload.iat > Math.floor(Date.now() / 1000)
        || !Number.isSafeInteger(payload.exp) || payload.exp !== payload.iat + sessionSeconds) return null;

    if (payload.iss === issuer && payload.aud === audience && typeof payload.jti === 'string' && uuidPattern.test(payload.jti)) {
        return { userId: payload.sub, hash: tokenHash(payload.jti), issuedAt: payload.iat, expiresAt: payload.exp };
    }
    if (portal === 'member' && payload.scope === undefined && payload.iss === undefined && payload.aud === undefined && payload.jti === undefined) {
        return { userId: payload.sub, hash: tokenHash(token), issuedAt: payload.iat, expiresAt: payload.exp, legacy: true };
    }
    return null;
}

async function registerLegacySession(claims) {
    await pool.query(`
        INSERT INTO public.sessions (token_hash, user_id, created_at, expires_at)
        SELECT $1, u.id, to_timestamp($3), to_timestamp($4)
        FROM public.users u CROSS JOIN public.auth_upgrade a
        WHERE u.id = $2 AND u.password_changed_at IS NULL
            AND to_timestamp($3) <= a.upgraded_at AND to_timestamp($4) > clock_timestamp()
        ON CONFLICT (token_hash) DO NOTHING
    `, [claims.hash, claims.userId, claims.issuedAt, claims.expiresAt]);
}

export async function resolveSession(req, portal) {
    const claims = readClaims(req, portal);
    if (!claims) return null;
    if (claims.legacy) await registerLegacySession(claims);
    const { rows } = await pool.query(`
        SELECT u.id, u.full_name, u.email, u.role, u.email_verified_at, u.preferred_city, u.preferred_locality
        FROM public.sessions s JOIN public.users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.user_id = $2 AND s.expires_at = to_timestamp($3)
            AND s.expires_at > clock_timestamp() AND s.revoked_at IS NULL AND u.account_status = 'active'
            AND (u.role = 'admin' OR NOT u.email_verification_required OR u.email_verified_at IS NOT NULL)
            AND (NOT $4::boolean OR u.password_changed_at IS NULL)
    `, [claims.hash, claims.userId, claims.expiresAt, Boolean(claims.legacy)]);
    const account = rows[0];
    if (!account || (portal === 'member' ? account.role === 'admin' : account.role !== databaseRole(portal))) return null;
    // An existing member session retains member permissions after owner approval.
    return portal === 'member' ? { ...account, role: 'user', accountRole: account.role } : account;
}

export async function revokeSession(req, portal) {
    const claims = readClaims(req, portal);
    if (!claims) return;
    if (claims.legacy) await registerLegacySession(claims);
    await pool.query(`
        UPDATE public.sessions SET revoked_at = clock_timestamp()
        WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL
    `, [claims.hash, claims.userId]);
}

function requirePortalSession(portal) {
    return async (req, res, next) => {
        req.account = await resolveSession(req, portal);
        if (!req.account) throw new ApiError(401, 'SIGN_IN_REQUIRED', 'Please sign in.');
        next();
    };
}

export const requireSession = requirePortalSession('member');
export const requireOwnerSession = requirePortalSession('owner');
export const requireAdminSession = requirePortalSession('admin');

export function requireRoles(...roles) {
    return (req, res, next) => {
        if (!roles.includes(memberRole(req.account.role))) {
            throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this action.');
        }
        next();
    };
}
