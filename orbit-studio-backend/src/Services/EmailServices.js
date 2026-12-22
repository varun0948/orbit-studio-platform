import {createHash} from 'node:crypto';
import nodemailer from 'nodemailer';

export class SmtpError extends Error {

    constructor(code, retry = false) {
        super(code);
        this.code = code;
        this.retry = retry;
    }
}

function smtpConnection() {
    const {SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM} = process.env;
    const host = SMTP_HOST?.trim();
    const user = SMTP_USER?.trim();
    const from = SMTP_FROM?.trim() || user;
    const port = Number(SMTP_PORT || 587);
    const secureSetting = SMTP_SECURE?.trim().toLowerCase();
    if (!host || !user || !SMTP_PASS || !Number.isInteger(port) || port < 1 || port > 65535
        || (secureSetting && secureSetting !== 'true' && secureSetting !== 'false')) {
        throw new SmtpError('provider_configuration');
    }
    const secure = secureSetting ? secureSetting === 'true' : port === 465 || port === 2465;
    const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        requireTLS: !secure,
        tls: {minVersion: 'TLSv1.2'},
        auth: {user, pass: SMTP_PASS},
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 25_000,
        disableFileAccess: true,
        disableUrlAccess: true,
    });
    return {transporter, host, from};
}

function smtpError(error) {
    console.error('[SMTP ERROR DETAILS]', {
        name: error.name,
        message: error.message,
        code: error.code,
        responseCode: error.responseCode,
        command: error.command,
        syscall: error.syscall,
    });
    if (error instanceof SmtpError) return error;

    const {code, responseCode, timeoutType, originalCode} = error;
    if (code === 'EAUTH' && !(responseCode >= 400 && responseCode < 500)) {
        return new SmtpError('provider_authentication');
    }
    if (code === 'ETLS' || code === 'EREQUIRETLS') return new SmtpError('provider_tls');
    if (responseCode >= 400 && responseCode < 500 || code === 'EDNS'
        || ['CONNECT_TIMEOUT', 'GREETING_TIMEOUT', 'UPGRADE_TIMEOUT'].includes(timeoutType)
        || ['ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH'].includes(originalCode)) {
        return new SmtpError('provider_unavailable', true);
    }
    if (responseCode >= 500 && responseCode < 600 || code === 'EENVELOPE' || code === 'EMESSAGE') {
        return new SmtpError('provider_rejected');
    }
    // A disconnected SMTP server may have accepted the message before the response was lost.
    return new SmtpError('provider_delivery_unknown');
}

export async function sendEmail({ reference, to, subject, body, html, attachments }) {
    try {
        const { transporter, host, from } = smtpConnection();

        const messageId =
            '<' +
            createHash('sha256').update(reference).digest('hex') +
            '@orbit-studio.invalid>';

        const result = await transporter.sendMail({
            from,
            to,
            subject,
            text: body,
            ...(html && { html }),
            ...(attachments?.length && { attachments }),
            messageId,
            ...(host.toLowerCase() === 'smtp.resend.com' && {
                headers: { 'Resend-Idempotency-Key': reference },
            }),
        });

        if (!result.accepted?.length) {
            throw new SmtpError('provider_rejected');
        }

        return result.messageId || messageId;
    } catch (error) {
        throw smtpError(error);
    }
}

export async function verifyEmailConnection() {
    try {
        const {transporter} = smtpConnection();
        return await transporter.verify();
    } catch (error) {
        throw smtpError(error);
    }
}
