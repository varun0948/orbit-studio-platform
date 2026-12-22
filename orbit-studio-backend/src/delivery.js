import pool from './db.js';
import { sendEmail as sendSmtpEmail, SmtpError } from './Services/EmailServices.js';

export { verifyEmailConnection as verifySmtpTransport } from './Services/EmailServices.js';

export class DeliveryError extends Error {
    constructor(code, { retry = false, retryAfter = 0 } = {}) {
        super(code);
        this.code = code;
        this.retry = retry;
        this.retryAfter = retryAfter;
    }
}

export function deliveryMode() {
    return process.env.NOTIFICATION_MODE || (process.env.NODE_ENV === 'production' ? 'provider' : 'capture');
}

export function publicUrl(path) {
    const production = process.env.NODE_ENV === 'production';
    const configuredOrigin = process.env.APP_PUBLIC_ORIGIN || (production ? '' : 'http://localhost:5173');
    let origin;
    try {
        origin = new URL(configuredOrigin);
    } catch {
        throw new DeliveryError('provider_configuration');
    }
    if (!['http:', 'https:'].includes(origin.protocol) || (production && origin.protocol !== 'https:') || origin.username || origin.password) {
        throw new DeliveryError('provider_configuration');
    }
    const url = new URL(path, origin);
    if (url.origin !== origin.origin) throw new DeliveryError('provider_configuration');
    return url;
}

function requireSettings(...settings) {
    if (settings.some((value) => !value)) throw new DeliveryError('provider_configuration');
}

function retryAfter(value) {
    if (value === null) return 0;
    const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
    return Number.isFinite(seconds) ? Math.min(Math.max(seconds, 0), 1800) : 0;
}

async function providerFetch(url, settings, fetcher) {
    try {
        return await fetcher(url, { ...settings, signal: AbortSignal.timeout(6000), redirect: 'error' });
    } catch {
        throw new DeliveryError('provider_unavailable', { retry: true });
    }
}

async function sendEmail(message, fetcher) {
    const { RESEND_API_KEY: key, RESEND_FROM: from } = process.env;
    requireSettings(key, from);
    const response = await providerFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': message.reference },
        body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            text: message.body,
            ...(message.html && { html: message.html }),
            ...(message.attachments?.length && {
                attachments: message.attachments.map(({filename, content, contentType, cid}) => ({
                    filename, content: content.toString('base64'), content_type: contentType, content_id: cid,
                })),
            }),
        }),
    }, fetcher);
    const data = await response.json().catch(() => null);
    if (response.ok && typeof data?.id === 'string') return data.id;
    const retry = response.status >= 500 || response.status === 429 || response.ok
        || data?.name === 'concurrent_idempotent_requests';
    throw new DeliveryError(retry ? 'provider_unavailable' : 'provider_rejected', {
        retry, retryAfter: retryAfter(response.headers.get('retry-after')),
    });
}

export async function deliver(message, fetcher = fetch) {
    if (message.channel !== 'email') throw new DeliveryError('unsupported_channel');
    const mode = deliveryMode();
    if (mode === 'capture') {
        if (process.env.NODE_ENV === 'production') throw new DeliveryError('provider_configuration');
        await pool.query(`
            INSERT INTO public.notification_captures (reference, channel, recipient, subject, body)
            VALUES ($1, 'email', $2, $3, $4) ON CONFLICT (reference) DO NOTHING
        `, [message.reference, message.to, message.subject, message.body]);
        return { status: 'captured', reference: message.reference };
    }
    if (mode !== 'provider') throw new DeliveryError('provider_configuration');
    if (process.env.SMTP_HOST?.trim()) {
        try {
            return { status: 'sent', reference: await sendSmtpEmail(message) };
            console.log('[EMAIL HTML CHECK]', {
                hasHtml: typeof message.html === 'string' && message.html.length > 0,
                htmlLength: message.html?.length ?? 0,
                subject: message.subject,
            });
        } catch (error) {
            if (!(error instanceof SmtpError)) throw error;
            throw new DeliveryError(error.code, { retry: error.retry });
        }
    }
    const reference = await sendEmail(message, fetcher);
    return { status: 'sent', reference };
}
