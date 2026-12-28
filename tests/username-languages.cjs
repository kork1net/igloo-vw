const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Accounts } = require('../server/accounts.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-usernames-'));
(async () => {
    const filename = path.join(directory, 'accounts.json');
    const accounts = new Accounts(filename);
    const password = 'username-test-password';
    for (const username of ['Игрок', 'لاعب', '玩家玩家', 'Παίκτης', 'José', 'Kоko', 'Ａlice', '𝓐lice', 'שָׁלוֹם', 'Test\u200bName', 'Test-Name', 'Test_Name', 'Test–Name']) {
        await assert.rejects(accounts.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password }), /בעברית ובאנגלית בלבד/, username);
    }
    assert.equal(accounts.users.size, 0);
    for (const username of ['שלום', 'Hello', 'שחקןTest12']) {
        assert.equal((await accounts.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password })).user.username, username);
    }
    await assert.rejects(accounts.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'אבג', password }));
    const saved = JSON.parse(fs.readFileSync(filename, 'utf8'));
    saved.users[0].username = 'Игрок'; saved.users[0].key = 'игрок';
    fs.writeFileSync(filename, JSON.stringify(saved));
    const restored = new Accounts(filename);
    assert.equal((await restored.login({ username: 'Игрок', password })).user.username, 'Игрок');
    await assert.rejects(restored.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'Игрок', password }), /בעברית ובאנגלית בלבד/);
    console.log('PASS: Hebrew/ASCII English registration, foreign/mixed/lookalike rejection, minimum length and legacy login');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    assert.equal(path.dirname(directory), os.tmpdir());
    fs.rmSync(directory, { recursive: true, force: true });
});
