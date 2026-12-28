const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomBytes } = require('node:crypto');
const { Accounts } = require('../server/accounts.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-admin-activation-'));
const filename = path.join(directory, 'accounts.json');
const secret = randomBytes(24).toString('hex');
Object.assign(process.env, { NODE_ENV: 'production', VW_ADMIN_IDS: '',
    VW_BOOTSTRAP_ADMIN_USERNAME: 'Koko', VW_BOOTSTRAP_ADMIN_SECRET: secret });
(async () => {
    const accounts = new Accounts(filename);
    const owner = await accounts.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'Koko', password: 'activation-test-password' });
    const peer = await accounts.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'Other', password: 'activation-test-password' });
    assert.equal(owner.user.isAdmin, false);
    assert.equal(owner.user.canActivateAdmin, true);
    assert.equal(peer.user.canActivateAdmin, false);
    assert.throws(() => accounts.activateAdmin('invalid', secret));
    assert.throws(() => accounts.activateAdmin(peer.token, secret));
    assert.throws(() => accounts.activateAdmin(owner.token, 'wrong'.repeat(10)));
    assert.equal(accounts.authenticate(owner.token).isAdmin, false);
    const originalRename = fs.renameSync;
    fs.renameSync = () => { throw new Error('disk failure'); };
    try { assert.throws(() => accounts.activateAdmin(owner.token, secret), /disk failure/); }
    finally { fs.renameSync = originalRename; }
    assert.equal(accounts.authenticate(owner.token).isAdmin, false);
    const activated = accounts.activateAdmin(owner.token, secret);
    assert.equal(activated.isAdmin, true);
    assert.equal(activated.canActivateAdmin, false);
    assert.equal(accounts.activateAdmin(owner.token, secret).isAdmin, true);
    assert.equal(accounts.findUser('koko').isAdmin, true);
    assert.ok(!JSON.stringify(activated).includes(secret));
    assert.ok(!fs.readFileSync(filename, 'utf8').includes(secret));
    const afterRestart = new Accounts(filename);
    assert.equal((await afterRestart.login({ username: 'Koko', password: 'activation-test-password' })).user.isAdmin, true);
    process.env.VW_BOOTSTRAP_ADMIN_SECRET = randomBytes(24).toString('hex');
    assert.equal(accounts.authenticate(owner.token).isAdmin, false, 'Rotating the key revokes activated roles');
    process.env.VW_BOOTSTRAP_ADMIN_SECRET = secret;
    const afterWipe = new Accounts(path.join(directory, 'fresh-accounts.json'));
    const recreated = await afterWipe.register({ legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'Koko', password: 'another-test-password' });
    assert.notEqual(recreated.user.id, owner.user.id);
    assert.equal(afterWipe.activateAdmin(recreated.token, secret).isAdmin, true);
    console.log('PASS: activation requires target account and secret, survives restart, repeats safely, recovers after wipe, rotates and rolls back atomically');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
