const assert = require('node:assert/strict');
const { createRecoveryMailer } = require('../server/recovery-email.cjs');
(async () => {
    assert.equal(createRecoveryMailer({}).enabled, false);
    assert.equal(createRecoveryMailer({ RESEND_API_KEY: 'private-key', VW_EMAIL_FROM: 'bad\nfrom' }).enabled, false);
    let captured;
    const mailer = createRecoveryMailer({ RESEND_API_KEY: 'private-key', VW_EMAIL_FROM: 'Igloo <accounts@example.com>' }, async (url, options) => {
        captured = { url, ...options }; return { ok: true };
    });
    await mailer.send({ email: 'recipient@example.com', code: '012345', id: 'request-id' });
    assert.equal(captured.url, 'https://api.resend.com/emails');
    assert.equal(captured.headers.Authorization, 'Bearer private-key');
    assert.equal(captured.headers['Idempotency-Key'], 'password-reset/request-id');
    const body = JSON.parse(captured.body);
    assert.deepEqual(body.to, ['recipient@example.com']);
    assert.match(body.text, /012345/); assert.ok(!captured.body.includes('private-key'));
    const failed = createRecoveryMailer({ RESEND_API_KEY: 'key', VW_EMAIL_FROM: 'accounts@example.com' }, async () => ({ ok: false }));
    await assert.rejects(failed.send({ email: 'recipient@example.com', code: '012345', id: 'other' }));
    let inFlight = 0, maximum = 0;
    const queued = createRecoveryMailer({ RESEND_API_KEY: 'key', VW_EMAIL_FROM: 'accounts@example.com' }, async () => {
        inFlight++; maximum = Math.max(maximum, inFlight);
        await new Promise(resolve => setTimeout(resolve, 10)); inFlight--; return { ok: true };
    });
    await Promise.all([1, 2, 3].map(id => queued.send({ email: 'recipient@example.com', code: '012345', id: String(id) })));
    assert.equal(maximum, 1, 'Burst email requests are queued, never sent to the provider in parallel');
    console.log('PASS: Resend configuration, server-only credentials, recipient, one-use-code message and provider failure');
})().catch(error => { console.error(error); process.exitCode = 1; });
