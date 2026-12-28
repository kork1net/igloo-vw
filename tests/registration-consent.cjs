const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Accounts } = require('../server/accounts.cjs');
const { legalVersions, isMinorBirthDate, registrationConsentError } = require('../shared/registration-consent.js');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-registration-consent-'));
let sent = 0;
(async () => {
    const filename = path.join(directory, 'accounts.json');
    const accounts = new Accounts(filename, { mailer: { enabled: true, send: async () => { sent++; } } });
    const consent = { rulesAccepted: true, privacyAccepted: true,
        rulesVersion: legalVersions.rules, privacyVersion: legalVersions.privacy };
    const adult = { username: 'ConsentAdult', password: 'consent-test-password', birthDate: '2000-01-01' };
    const child = { ...adult, username: 'ConsentChild', birthDate: '2015-01-01' };
    for (const legalConsent of [undefined, {}, { ...consent, rulesAccepted: false },
        { ...consent, privacyAccepted: false }, { ...consent, rulesAccepted: 'true' },
        { ...consent, rulesVersion: 'outdated' }, { ...consent, privacyVersion: 'future-version' }]) {
        await assert.rejects(accounts.register({ ...adult, legalConsent }));
    }
    assert.equal(accounts.users.size, 0);
    assert.equal(fs.existsSync(filename), false, 'Rejected consent must not create an account');
    for (const guardianDeclared of [undefined, false, 'true', 1]) {
        await assert.rejects(accounts.register({ ...child, legalConsent: { ...consent, guardianDeclared } }));
    }
    const now = new Date('2026-12-26T12:00:00Z');
    assert.equal(isMinorBirthDate('2008-12-26', now), false);
    assert.equal(isMinorBirthDate('2008-12-27', now), true);
    assert.equal(isMinorBirthDate('2008-12-25', now), false);
    assert.equal(isMinorBirthDate('2008-02-29', new Date('2026-02-28T12:00:00Z')), true);
    assert.equal(isMinorBirthDate('2008-02-29', new Date('2026-03-01T12:00:00Z')), false);
    assert.equal(registrationConsentError(consent, adult.birthDate), '');
    const before = Date.now();
    const registered = await accounts.register({ ...adult, legalConsent: {
        ...consent, acceptedAt: '1900-01-01', guardianDeclared: true,
        guardianVerification: 'verified', source: 'forged-source'
    } });
    const stored = accounts.users.get('consentadult').legalConsent;
    assert.ok(Date.parse(stored.acceptedAt) >= before && Date.parse(stored.acceptedAt) <= Date.now());
    assert.equal(stored.source, 'registration');
    assert.equal(stored.rulesVersion, legalVersions.rules);
    assert.equal(stored.privacyVersion, legalVersions.privacy);
    assert.equal(stored.guardianDeclared, false);
    assert.equal(stored.guardianVerification, 'not-applicable');
    assert.equal('legalConsent' in registered.user, false, 'Do not publish private consent records');
    await accounts.register({ ...child, legalConsent: { ...consent, guardianDeclared: true } });
    const childRecord = accounts.users.get('consentchild');
    assert.equal(childRecord.legalConsent.guardianDeclared, true);
    assert.equal(childRecord.legalConsent.guardianVerification, 'self-declared');
    assert.equal('email' in childRecord, false, 'Email remains optional, including for a minor');
    assert.equal(sent, 0, 'Registration must not send parent or recovery emails');
    const restored = new Accounts(filename);
    assert.deepEqual(restored.users.get('consentadult').legalConsent, stored);
    await restored.login({ username: adult.username, password: adult.password });
    assert.deepEqual(restored.users.get('consentadult').legalConsent, stored, 'Login must not replace the receipt');
    const legacy = { ...restored.users.get('consentadult') }; delete legacy.legalConsent;
    restored.persistUser(legacy);
    await restored.login({ username: adult.username, password: adult.password });
    assert.equal(restored.users.get('consentadult').legalConsent, undefined, 'Never invent consent for existing accounts');
    for (const [kind, file] of [['rules', 'game-rules'], ['privacy', 'privacy-policy']]) {
        assert.ok(fs.readFileSync(path.join(__dirname, '../docs', file + '.md'), 'utf8').includes(legalVersions[kind]));
    }
    console.log('PASS: explicit/versioned consent, minor declaration, age boundaries, private server-time receipts, persistence and no email delivery');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    assert.equal(path.dirname(directory), os.tmpdir());
    fs.rmSync(directory, { recursive: true, force: true });
});
