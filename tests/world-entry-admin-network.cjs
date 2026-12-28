const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { Accounts } = require('../server/accounts.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-entry-network-'));
const sockets = []; let io;
const password = 'entry-network-password';
const originalLimit = Accounts.prototype.limit; let expireLoginWindow = false;
Accounts.prototype.limit = function (...args) {
    if (expireLoginWindow) { for (const entry of this.attempts.values()) entry.until = 0; expireLoginWindow = false; }
    return originalLimit.apply(this, args);
};
const once = (socket, event) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout: ${event}`)), 6000);
    socket.once(event, value => { clearTimeout(timer); resolve(value); });
});
const request = (socket, event, data) => new Promise((resolve, reject) => socket.timeout(6000).emit(event, data,
    (error, result) => error ? reject(error) : resolve(result)));
(async () => {
    const filename = path.join(directory, 'accounts.json');
    Object.assign(process.env, { NODE_ENV: 'test', VW_ACCOUNTS_FILE: filename, VW_PORT: '0' });
    const seed = new Accounts(filename);
    for (const username of ['Koko', 'TargetPlayer', 'Moderator', 'LegacyPlayer', ...Array.from({ length: 20 }, (_, i) => `Filler${i}`)]) {
        await seed.register({ legalConsent: acceptedRegistrationConsent, username, password, birthDate: '2000-01-01' });
    }
    const legacy = { ...seed.users.get('legacyplayer') }; delete legacy.profileDetailsVersion; delete legacy.birthDate;
    seed.persistUser(legacy); seed.persistUser({ ...seed.users.get('moderator'), moderator: true });
    ({ io } = require('../server/index.cjs'));
    const origin = `http://localhost:${io.httpServer.address().port}`;
    const client = auth => { const socket = connect(origin, { auth, transports: ['websocket'], reconnection: false }); sockets.push(socket); return socket; };
    const account = client({ account: true }); await once(account, 'connect');
    const login = username => request(account, 'auth:login', { username, password });
    const legacyAuth = await login('LegacyPlayer'); assert.equal(legacyAuth.user.needsProfile, true);
    const blockedLegacy = client({ token: legacyAuth.token, room: 'Game' });
    assert.match((await once(blockedLegacy, 'accessDenied')).message, /תאריך לידה/);
    assert.equal((await request(account, 'auth:completeProfile', { token: legacyAuth.token, birthDate: '2026-01-01' })).ok, false);
    assert.equal((await request(account, 'auth:completeProfile', { token: 'invalid', birthDate: '2000-01-01' })).ok, false);
    const completed = await request(account, 'auth:completeProfile', { token: legacyAuth.token, birthDate: '2000-01-01', email: '' });
    assert.equal(completed.ok, true); assert.equal(completed.user.needsProfile, false);
    assert.ok(!('birthDate' in completed.user));
    const adminAuth = await login('Koko'), targetAuth = await login('TargetPlayer'), modAuth = await login('Moderator');
    let admin = client({ token: adminAuth.token, room: 'Game' }); await once(admin, 'currentPlayers');
    const target = client({ token: targetAuth.token, room: 'Shop' }); await once(target, 'currentPlayers');
    const mod = client({ token: modAuth.token, room: 'Cafe' }); await once(mod, 'currentPlayers');
    assert.equal((await request(target, 'admin:afk', { active: true })).ok, false);
    assert.equal((await request(mod, 'admin:afk', { active: true })).ok, false);
    assert.equal((await request(admin, 'admin:afk', { active: 'yes' })).ok, false);
    const afkState = once(admin, 'playerMoved');
    assert.equal((await request(admin, 'admin:afk', { active: true })).active, true);
    assert.equal((await afkState).afk, true);
    assert.equal((await request(admin, 'admin:afk', { active: false })).active, false);
    assert.deepEqual(await request(target, 'account:recoveryEmail', {}), { ok: true, email: '', locked: false });
    const linked = await request(target, 'account:setRecoveryEmail', { email: 'target@example.com', username: 'Koko' });
    assert.equal(linked.locked, true);
    assert.equal((await request(admin, 'account:recoveryEmail', {})).email, '', 'A supplied username cannot redirect email changes');
    assert.equal((await request(target, 'account:setRecoveryEmail', { email: 'replacement@example.com' })).ok, false);
    assert.equal((await request(mod, 'admin:playerInventory', { username: 'TargetPlayer' })).ok, false);
    const view = await request(admin, 'admin:playerInventory', { username: 'TargetPlayer' });
    assert.equal(view.ok, true); assert.ok(!('email' in view.user));
    assert.equal(view.inventory, undefined, 'Another player inventory must never be treated as the local inventory');
    assert.ok(Number.isSafeInteger(view.targetInventory.currency));
    const edit = { username: 'TargetPlayer', userId: view.user.id, itemId: 'shirt/black-shirt', quantity: 4, revision: view.targetInventory.revision };
    assert.equal((await request(mod, 'admin:editPlayerItem', edit)).ok, false);
    const synced = once(target, 'inventoryUpdated');
    const updated = await request(admin, 'admin:editPlayerItem', edit); assert.equal(updated.ok, true);
    assert.equal(updated.inventory, undefined);
    assert.equal((await synced).quantities[edit.itemId], 4);
    assert.equal((await request(admin, 'admin:editPlayerItem', edit)).ok, false, 'Stale edits must be rejected');
    assert.equal((await request(admin, 'admin:grant', { username: 'TargetPlayer', kind: 'item', itemId: edit.itemId, amount: 1, id: 'removed-item-gift' })).ok, false);
    const deletion = { username: 'TargetPlayer', userId: targetAuth.user.id, confirmUsername: 'TargetPlayer' };
    assert.equal((await request(mod, 'admin:deletePlayer', deletion)).ok, false);
    assert.equal((await request(admin, 'admin:deletePlayer', { ...deletion, confirmUsername: 'WrongPlayer' })).ok, false);
    const removed = once(target, 'accountReset');
    assert.equal((await request(admin, 'admin:deletePlayer', deletion)).ok, true); await removed;
    assert.equal((await request(account, 'auth:resume', targetAuth.token)).ok, false);
    assert.ok(!fs.existsSync(path.join(filename + '.players', targetAuth.user.id + '.json')));
    const recreated = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, username: 'TargetPlayer', password, birthDate: '2000-01-01' });
    assert.notEqual(recreated.user.id, targetAuth.user.id);
    assert.equal((await request(admin, 'admin:deletePlayer', deletion)).ok, false);
    const fillers = [];
    // Simulate expiry of the login throttle only; keep Socket.IO's heartbeat clock intact.
    for (let i = 0; i < 18; i++) {
        if (i === 10) expireLoginWindow = true;
        const saved = seed.users.get(`filler${i}`);
        const auth = await login(saved.username);
        if (!auth.ok) throw Error(auth.error);
        const socket = client({ token: auth.token, room: i % 2 ? 'Cafe' : 'Game' });
        await once(socket, 'currentPlayers'); fillers.push(socket);
    }
    // Resume a previously issued, eligible token while all 20 world slots are occupied.
    const full = await request(account, 'auth:resume', legacyAuth.token);
    assert.equal(full.access.full, true);
    const blockedFull = client({ token: legacyAuth.token, room: 'Game' });
    assert.match((await once(blockedFull, 'accessDenied')).message, /המשחק מלא/);
    const oldAdmin = admin;
    admin = client({ token: adminAuth.token, room: 'Shop' });
    assert.equal(Object.keys(await once(admin, 'currentPlayers')).length >= 1, true, 'Room changes remain possible at capacity');
    oldAdmin.disconnect(); fillers[0].disconnect(); await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal((await request(account, 'auth:resume', legacyAuth.token)).access.allowed, true);
    const accepted = client({ token: legacyAuth.token, room: 'Cafe' }); await once(accepted, 'currentPlayers');
    console.log('PASS: mandatory legacy profile gate, private fields, admin inventory permissions/live updates, deletion, 20-player capacity, room handoff and freed slot');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    Accounts.prototype.limit = originalLimit;
    sockets.forEach(socket => socket.disconnect());
    if (io) await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
