import { createHash } from 'node:crypto';
import pool from './db.js';

export class ApiError extends Error {
    constructor(status, code, message, details = {}) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

export function notFound(message = 'Resource not found.') {
    return new ApiError(404, 'NOT_FOUND', message);
}

export function invalid(field, message) {
    return new ApiError(400, 'VALIDATION_ERROR', 'Check the highlighted fields.', {
        fieldErrors: { [field]: message },
    });
}

export function noStore(req, res, next) {
    res.set('Cache-Control', 'no-store');
    next();
}

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
const localOrigins = process.env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:5173'];
const configuredOrigins = [process.env.APP_PUBLIC_ORIGIN, ...(process.env.ALLOWED_ORIGINS ?? '').split(',')]
    .map((entry) => entry?.trim())
    .filter(Boolean);
const allowedOrigins = new Set([...localOrigins, ...configuredOrigins]);

export function checkMutation(req, res, next) {
    if (safeMethods.has(req.method)) return next();
    if (!req.is('application/json')) {
        throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request as JSON.');
    }
    let origin = req.get('Origin');
    if (origin === undefined && req.get('Referer')) {
        try {
            origin = new URL(req.get('Referer')).origin;
        } catch {
            // An invalid Referer cannot verify the origin.
        }
    }
    if (!allowedOrigins.has(origin)) {
        throw new ApiError(403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
    }
    next();
}

export function checkObjectBody(req, res, next) {
    if (!safeMethods.has(req.method) && (!req.body || Array.isArray(req.body) || typeof req.body !== 'object')) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Send a JSON object.');
    }
    next();
}

export async function consumeRateLimit(client, res, operation, identity, limit, seconds) {
    const bucket = createHash('sha256').update(`${operation}:${identity}`).digest('hex');
    const { rows: [window] } = await client.query(`
            INSERT INTO public.rate_limits (bucket, attempts, expires_at)
            VALUES ($1, 1, clock_timestamp() + $2 * interval '1 second')
            ON CONFLICT (bucket) DO UPDATE SET
                attempts = CASE WHEN rate_limits.expires_at <= clock_timestamp() THEN 1
                                ELSE LEAST(rate_limits.attempts + 1, $3 + 1) END,
                expires_at = CASE WHEN rate_limits.expires_at <= clock_timestamp() THEN EXCLUDED.expires_at
                                  ELSE rate_limits.expires_at END
            RETURNING attempts, GREATEST(1, ceil(extract(epoch FROM expires_at - clock_timestamp()))) AS retry_after
    `, [bucket, seconds, limit]);
    if (window.attempts > limit) {
        res.set('Retry-After', window.retry_after);
        throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.');
    }
}

export function rateLimit(operation, limit, seconds, identity = (req) => req.ip) {
    return async (req, res, next) => {
        await consumeRateLimit(pool, res, operation, identity(req), limit, seconds);
        next();
    };
}

export function requestLog(req, res, next) {
    const start = performance.now();
    res.on('finish', () => {
        console.log(JSON.stringify({
            event: 'http_request', method: req.method, route: req.route?.path ?? null,
            status: res.statusCode, durationMs: Math.round(performance.now() - start),
            ...(res.locals.errorCode ? { errorCode: res.locals.errorCode } : {}),
        }));
    });
    next();
}

export function handleError(error, req, res, next) {
    if (res.headersSent) return next(error);
    let problem = error;
    if (error.type === 'entity.parse.failed') {
        problem = new ApiError(400, 'VALIDATION_ERROR', 'Send valid JSON.');
    } else if (error.type === 'entity.too.large') {
        problem = new ApiError(400, 'VALIDATION_ERROR', 'The request body is too large.');
    } else if (error.type === 'charset.unsupported' || error.type === 'encoding.unsupported') {
        problem = new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request as JSON.');
    } else if (!(error instanceof ApiError)) {
        const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'UNKNOWN';
        console.error(JSON.stringify({ event: 'request_error', method: req.method, code }));
        const temporary = code.startsWith('08') || ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', '57P01', '53300'].includes(code)
            || error.message === 'timeout exceeded when trying to connect';
        problem = temporary
            ? new ApiError(503, 'SERVICE_UNAVAILABLE', 'Service temporarily unavailable.')
            : new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
    }
    res.locals.errorCode = problem.code;
    if (req.originalUrl.split('?')[0].toLowerCase().startsWith('/api/auth/')) {
        return res.status(problem.status).json({ message: problem.message });
    }
    res.status(problem.status).json({
        error: { code: problem.code, message: problem.message, ...problem.details },
    });
}
