const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { BetaWhitelist } = require('../server/beta-whitelist.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-beta-'));
const sockets = []; let io;
const request = (socket, name, data) => new Promise((resolve, reject) => socket.timeout(4000)
    .emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timeout: ' + name)), 4000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
(async () => {
    const admin = { id: 'admin', username: 'Admin', isAdmin: true };
    const target = { id: 'target', username: 'Tester' };
    const filename = path.join(directory, 'unit.json');
    let unitTime = Date.now();
    const list = new BetaWhitelist(filename, { now: () => unitTime });
    assert.equal(list.access(target).allowed, false);
    assert.equal(list.access(admin).allowed, true);
    assert.equal(list.requestEntry(target).requestStatus, 'pending');
    list.requestEntry(target);
    assert.equal(list.list(admin).requests.length, 1, 'Duplicate requests are idempotent');
    assert.equal(new BetaWhitelist(filename).list(admin).requests[0].id, target.id);
    assert.throws(() => list.update({ isModerator: true }, { action: 'decline', username: target.username }, () => target));
    list.update(admin, { action: 'decline', username: target.username }, () => target);
    assert.equal(list.list(admin).requests.length, 0);
    assert.equal(list.access(target).requestStatus, 'declined');
    assert.throws(() => list.requestEntry(target), /24/);
    unitTime += 86400001;
    assert.equal(list.requestEntry(target).requestStatus, 'pending');
    assert.throws(() => list.list({ isModerator: true }));
    assert.throws(() => list.update(target, { action: 'setEnabled', enabled: false }));
    assert.throws(() => list.update(admin, { action: 'setEnabled', enabled: 'false' }));
    list.update(admin, { action: 'add', username: target.username }, () => target);
    assert.equal(list.list(admin).requests.length, 0, 'Manual approval also clears the pending request');
    assert.equal(list.access({ ...target, username: 'Renamed' }).allowed, true, 'Approval follows account ID');
    assert.equal(list.access({ ...target, id: 'different-account' }).allowed, false);
    assert.equal(new BetaWhitelist(filename).access(target).allowed, true);
    const rename = fs.renameSync;
    fs.renameSync = () => { throw Error('disk failure'); };
    try { assert.throws(() => list.update(admin, { action: 'remove', username: target.username }, () => target)); }
    finally { fs.renameSync = rename; }
    assert.equal(list.access(target).allowed, true, 'Failed saves do not publish the change');

    const site = path.join(directory, 'site'); fs.mkdirSync(site); fs.writeFileSync(path.join(site, 'index.html'), 'Beta');
    Object.assign(process.env, { NODE_ENV: 'production', VW_DATA_DIR: path.join(directory, 'data'), VW_PORT: '0',
        VW_STATIC_DIR: site, VW_PUBLIC_URL: 'https://beta.example', VW_ADMIN_IDS: '', VW_WHITELIST_DEFAULT_ENABLED: 'true',
        VW_BOOTSTRAP_ADMIN_USERNAME: 'BootstrapOne', VW_BOOTSTRAP_ADMIN_SECRET: 'isolated-test-owner-secret-32-characters' });
    ({ io } = require('../server/index.cjs'));
    const client = async (auth, expected = 'currentPlayers') => {
        const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, reconnection: false, transports: ['websocket'] });
        sockets.push(socket); const value = await event(socket, auth.account ? 'connect' : expected); return { socket, value };
    };
    const { socket: account } = await client({ account: true });
    assert.deepEqual(await request(account, 'beta:status', {}), { ok: true, enabled: true });
    const register = async username => {
        const result = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'isolated-beta-password' });
        assert.equal(result.ok, true); assert.equal(result.access.allowed, false); return result;
    };
    const owner = await register('Koko'); process.env.VW_ADMIN_IDS = owner.user.id;
    assert.equal((await request(account, 'auth:resume', owner.token)).access.allowed, true);
    const { socket: a } = await client({ token: owner.token });
    const tester = await register('BetaTester'), outsider = await register('Outsider'), moderator = await register('BetaMod');
    assert.equal((await request(account, 'auth:requestBeta', { token: 'invalid', username: 'Koko' })).ok, false);
    const pending = await request(account, 'auth:requestBeta', { token: tester.token, username: 'Outsider' });
    assert.equal(pending.ok, true); assert.equal(pending.access.allowed, false); assert.equal(pending.access.requestStatus, 'pending');
    await request(account, 'auth:requestBeta', { token: tester.token });
    assert.equal((await request(a, 'admin:whitelist', {})).requests.length, 1);
    assert.equal((await request(a, 'admin:whitelist', {})).requests[0].username, 'BetaTester', 'Request identity comes from the token');
    assert.equal((await request(account, 'auth:resume', tester.token)).access.requestStatus, 'pending');
    for (const room of ['Game', 'Shop', 'Cafe']) {
        const blocked = await client({ token: tester.token, room, player: { isAdmin: true } }, 'accessDenied');
        assert.ok(blocked.value.message.includes('לאישור'));
    }
    assert.equal((await request(account, 'auth:login', { username: 'BetaTester', password: 'isolated-beta-password' })).access.allowed, false);
    assert.equal((await request(account, 'auth:resume', tester.token)).access.allowed, false);
    assert.equal((await request(a, 'admin:updateWhitelist', { action: 'add', username: 'MissingAccount' })).ok, false);
    const update = data => request(a, 'admin:updateWhitelist', data);
    assert.equal((await update({ action: 'add', username: 'betatester' })).ok, true);
    assert.equal((await request(a, 'admin:whitelist', {})).requests.length, 0);
    assert.equal((await request(account, 'auth:resume', tester.token)).access.allowed, true);
    const { socket: t } = await client({ token: tester.token, room: 'Cafe' });
    assert.equal((await request(t, 'admin:whitelist', {})).ok, false);
    const removed = event(t, 'accessDenied');
    assert.equal((await update({ action: 'remove', username: 'BetaTester' })).ok, true);
    await removed;
    assert.equal((await request(account, 'auth:resume', tester.token)).access.allowed, false);
    await update({ action: 'add', username: 'BetaMod' });
    assert.equal((await request(a, 'staff:role', { username: 'BetaMod', enabled: true })).ok, true);
    const { socket: m } = await client({ token: moderator.token });
    assert.equal((await request(m, 'admin:whitelist', {})).ok, false);
    assert.equal((await request(m, 'admin:updateWhitelist', { action: 'setEnabled', enabled: false })).ok, false);
    assert.equal((await request(m, 'admin:updateWhitelist', { action: 'setMaintenance', enabled: true })).ok, false);
    await request(account, 'auth:requestBeta', { token: outsider.token });
    assert.equal((await request(m, 'admin:updateWhitelist', { action: 'decline', username: 'Outsider' })).ok, false);
    assert.equal((await update({ action: 'decline', username: 'Outsider' })).ok, true);
    assert.equal((await request(account, 'auth:requestBeta', { token: outsider.token })).ok, false);
    await update({ action: 'setEnabled', enabled: false });
    const { socket: o } = await client({ token: outsider.token, room: 'Shop' });
    const kicked = event(o, 'accessDenied');
    await update({ action: 'setEnabled', enabled: true }); await kicked;
    assert.equal(new BetaWhitelist(path.join(directory, 'data/accounts.json.whitelist.json')).data.enabled, true);
    const modKicked=event(m,'accessDenied');
    assert.equal((await update({ action:'setMaintenance', enabled:true })).maintenance,true);
    assert.ok((await modKicked).message.includes('מצב עדכון'));
    const maintenanceLogin=await request(account,'auth:resume',moderator.token);
    assert.equal(maintenanceLogin.access.allowed,false,'Approved moderator is blocked during updates');
    assert.equal(maintenanceLogin.access.maintenance,true);
    assert.equal((await request(account,'auth:requestBeta',{token:moderator.token})).access.maintenance,true);
    const direct=await client({token:moderator.token,room:'Cafe'},'accessDenied');
    assert.ok(direct.value.message.includes('מצב עדכון'));
    assert.equal((await request(a,'staff:inbox',{})).updateMode,true);
    await update({action:'setMaintenance',enabled:false});
    assert.equal((await request(account,'auth:resume',moderator.token)).access.allowed,true);
    assert.equal(new BetaWhitelist(path.join(directory,'data/accounts.json.whitelist.json'),{maintenance:true}).data.maintenance,false,'Restart cannot undo the admin opening the game');
    const bootstrap = await register('BootstrapOne');
    assert.equal(bootstrap.user.canActivateAdmin, true);
    assert.equal((await request(account, 'auth:activateAdmin', { token: bootstrap.token, secret: 'wrong' })).ok, false);
    const activated = await request(account, 'auth:activateAdmin', { token: bootstrap.token, secret: process.env.VW_BOOTSTRAP_ADMIN_SECRET });
    assert.equal(activated.ok, true); assert.equal(activated.access.allowed, true); assert.equal(activated.user.isAdmin, true);
    const { socket: activatedOwner } = await client({ token: bootstrap.token });
    assert.equal((await request(activatedOwner, 'admin:whitelist', {})).ok, true);
    console.log('PASS: closed beta default, public signup/login, all-room gate, trusted account IDs, admin-only management, live removal, toggling, persistence, rollback and owner activation');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    sockets.forEach(socket => socket.disconnect());
    if (io) await new Promise(resolve => io.close(resolve));
    assert.equal(path.dirname(directory), os.tmpdir()); fs.rmSync(directory, { recursive: true, force: true });
});
