import assert from 'node:assert/strict';
import { test } from 'node:test';
import nodemailer from 'nodemailer';
import { deliver, verifySmtpTransport } from '../src/delivery.js';

const verification = {
    channel: 'email',
    reference: 'registration-123',
    to: 'new-user@example.test',
    subject: 'Verify your email',
    body: 'Your Orbit Studio verification code is 123456.',
};

function useSmtpSettings(testContext, overrides = {}) {
    const settings = {
        NOTIFICATION_MODE: 'provider',
        SMTP_HOST: 'smtp.example.test',
        SMTP_PORT: '587',
        SMTP_SECURE: 'false',
        SMTP_USER: 'orbit@example.test',
        SMTP_PASS: 'test-password',
        SMTP_FROM: 'Orbit Studio <orbit@example.test>',
        ...overrides,
    };
    const original = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
    Object.assign(process.env, settings);
    testContext.after(() => {
        for (const [key, value] of Object.entries(original)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });
}

test('SMTP verifies without sending and delivers the signup code over required STARTTLS', async (t) => {
    useSmtpSettings(t);
    const attempts = [];
    t.mock.method(nodemailer, 'createTransport', settings => {
        assert.equal(settings.host, 'smtp.example.test');
        assert.equal(settings.port, 587);
        assert.equal(settings.secure, false);
        assert.equal(settings.requireTLS, true);
        assert.equal(settings.tls.minVersion, 'TLSv1.2');
        assert.ok(settings.socketTimeout > 0);
        assert.deepEqual(settings.auth, { user: 'orbit@example.test', pass: 'test-password' });
        return {
            verify: async () => true,
            sendMail: async (mail) => {
                attempts.push(mail);
                return { accepted: [mail.to], messageId: mail.messageId };
            },
        };
    });
    assert.equal(await verifySmtpTransport(), true);
    assert.equal(attempts.length, 0);
    const response = await deliver(verification, () => assert.fail('Resend API should not be called'));
    assert.equal(attempts.length, 1);
    assert.equal(attempts[0].from, 'Orbit Studio <orbit@example.test>');
    assert.equal(attempts[0].to, verification.to);
    assert.equal(attempts[0].subject, verification.subject);
    assert.equal(attempts[0].text, verification.body);
    assert.deepEqual(response, { status: 'sent', reference: attempts[0].messageId });
});

test('SMTP retries a temporary rejection and stops after an ambiguous disconnect', async (t) => {
    useSmtpSettings(t, { SMTP_PORT: '465', SMTP_SECURE: '' });
    let failure = { code: 'EENVELOPE', responseCode: 450 };
    t.mock.method(nodemailer, 'createTransport', settings => {
        assert.equal(settings.secure, true);
        assert.equal(settings.requireTLS, false);
        return { sendMail: async () => { throw Object.assign(new Error('private SMTP response'), failure); } };
    });
    await assert.rejects(deliver(verification),
        { code: 'provider_unavailable', retry: true, message: 'provider_unavailable' });
    failure = { code: 'ETIMEDOUT', timeoutType: 'SOCKET_TIMEOUT', command: 'CONN' };
    await assert.rejects(deliver(verification),
        { code: 'provider_delivery_unknown', retry: false, message: 'provider_delivery_unknown' });
    failure = { code: 'EAUTH', responseCode: 535 };
    await assert.rejects(deliver(verification),
        { code: 'provider_authentication', retry: false, message: 'provider_authentication' });
});
