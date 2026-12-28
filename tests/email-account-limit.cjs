const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Accounts } = require('../server/accounts.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-email-limit-'));
(async () => {
    const filename = path.join(directory, 'accounts.json');
    const accounts = new Accounts(filename);
    const register = (username, email) => accounts.register({ legalConsent: acceptedRegistrationConsent, username, email, password: 'email-limit-password', birthDate: '2000-01-01' });
    await register('EmailFirst', ' Parent@example.com ');
    await register('EmailSecond', 'parent@EXAMPLE.COM');
    const concurrent = await Promise.allSettled(['ThirdOne', 'ThirdTwo', 'ThirdThree'].map(name => register(name, 'parent@example.com')));
    assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal([...accounts.users.values()].filter(user => user.email === 'parent@example.com').length, 3);
    await assert.rejects(register('FourthOne', 'PARENT@example.com'), /3 חשבונות/);
    const restored = new Accounts(filename);
    await assert.rejects(restored.register({ legalConsent: acceptedRegistrationConsent, username: 'AfterRestart', email: 'parent@example.com', password: 'email-limit-password', birthDate: '2000-01-01' }), /3 חשבונות/);
    await register('OtherEmail', 'different@example.com');
    for (const name of ['NoEmailOne', 'NoEmailTwo', 'NoEmailThree', 'NoEmailFour']) await register(name, '');
    console.log('PASS: normalized three-account email cap, concurrent registration, restart persistence, separate email and optional blank email');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
