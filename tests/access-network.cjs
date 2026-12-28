const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-access-network-'));
// Simulate the trusted Render edge in this isolated local test only.
Object.assign(process.env, { NODE_ENV: 'test', RENDER: 'true', VW_PORT: '0', VW_DATA_DIR: directory });
const { io } = require('../server/index.cjs');
const sockets = [];
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(`Timeout: ${name}`)), 5000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
const client = (ip, auth) => {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, {
        auth, transports: ['websocket'], reconnection: false, extraHeaders: {
            'cf-connecting-ip': ip, 'x-forwarded-for': '192.0.2.99'
        }
    }); sockets.push(socket); return socket;
};
const request = (socket, name, data) => new Promise((resolve, reject) => socket.timeout(5000)
    .emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
(async () => {
    const password = 'access-network-password';
    const create = async (ip, username) => {
        const account = client(ip, { account: true }); await event(account, 'connect');
        const auth = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password });
        assert.equal(auth.ok, true); return { account, auth };
    };
    const admin = await create('203.0.113.1', 'Koko');
    const adminWorld = client('203.0.113.1', { token: admin.auth.token, room: 'Game' }); await event(adminWorld, 'currentPlayers');
    const mod = await create('203.0.113.2', 'Supervisor');
    const modWorld = client('203.0.113.2', { token: mod.auth.token, room: 'Game' }); await event(modWorld, 'currentPlayers');
    assert.equal((await request(adminWorld, 'staff:role', { username: 'Supervisor', enabled: true })).ok, true);
    const target = await create('203.0.113.3', 'BannedPlayer');
    let targetWorld = client('203.0.113.3', { token: target.auth.token, room: 'Game' }); await event(targetWorld, 'currentPlayers');
    const oldRound = await request(targetWorld, 'snow:start', {});
    assert.equal(oldRound.ok, true);
    const displaced = event(targetWorld, 'accessDenied'), closed = event(targetWorld, 'disconnect');
    const duplicate = client('203.0.113.3', { token: target.auth.token, room: 'Game' });
    const snapshot = await event(duplicate, 'currentPlayers');
    assert.match((await displaced).message, /במקום אחר/); await closed;
    assert.equal(Object.values(snapshot).filter(player => player.username === 'BannedPlayer').length, 1);
    const newRound = await request(duplicate, 'snow:start', {});
    assert.equal(newRound.ok, true);
    assert.notEqual(newRound.state.id, oldRound.state.id, 'Takeover cleans up the old minigame');
    await request(duplicate, 'snow:cancel', { id: newRound.state.id });
    const nextAuth = await request(target.account, 'auth:login', { username: 'BannedPlayer', password });
    const displacedAgain = event(duplicate, 'disconnect');
    targetWorld = client('203.0.113.3', { token: nextAuth.token, room: 'Game' }); await event(targetWorld, 'currentPlayers'); await displacedAgain;
    targetWorld.disconnect();
    targetWorld = client('203.0.113.3', { token: nextAuth.token, room: 'Shop' });
    const transitioned = await event(targetWorld, 'currentPlayers');
    assert.equal(transitioned[targetWorld.id].room, 'Shop');
    const shared = await create('203.0.113.3', 'SameNetwork');
    const sharedWorld = client('203.0.113.3', { token: shared.auth.token, room: 'Game' }); await event(sharedWorld, 'currentPlayers');
    const action = { username: 'BannedPlayer', action: 'ipban', reason: 'Repeated abuse', confirmed: true };
    assert.equal((await request(sharedWorld, 'staff:sanction', action)).ok, false);
    assert.equal((await request(modWorld, 'staff:sanction', { ...action, username: 'Koko' })).ok, false);
    assert.equal((await request(modWorld, 'staff:sanction', { ...action, confirmed: false })).ok, false);
    assert.equal((await request(modWorld, 'staff:sanction', action)).ok, false, 'Moderators cannot issue IP bans');
    assert.equal((await request(adminWorld, 'staff:sanction', { ...action, confirmed: false })).ok, false);
    const targetClosed = event(targetWorld, 'disconnect'), sharedClosed = event(sharedWorld, 'disconnect');
    assert.equal((await request(adminWorld, 'staff:sanction', action)).ok, true);
    await Promise.all([targetClosed, sharedClosed]);
    for (const [name, data] of [
        ['auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'EvadeAccount', password }],
        ['auth:login', { username: 'SameNetwork', password }],
        ['auth:resume', shared.auth.token]
    ]) assert.equal((await request(shared.account, name, data)).ok, false, 'Already open auth sockets cannot bypass IP bans');
    const blockedAccount = client('203.0.113.3', { account: true }); await event(blockedAccount, 'connect');
    assert.equal((await request(blockedAccount, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'AnotherEvader', password })).ok, false);
    const blockedWorld = client('203.0.113.3', { token: admin.auth.token, room: 'Game' });
    assert.match((await event(blockedWorld, 'accessDenied')).message, /רשת/);
    const { Moderation } = require('../server/moderation.cjs');
    const restored = new Moderation(path.join(directory, 'moderation.json'));
    assert.ok(restored.networkBanMessage('::ffff:203.0.113.3'));
    assert.ok(restored.banMessage(target.auth.user.id));
    const otherNetwork = client('203.0.113.9', { account: true }); await event(otherNetwork, 'connect');
    assert.equal((await request(otherNetwork, 'auth:login', { username: 'BannedPlayer', password })).ok, false,
        'Changing network does not remove the account ban');
    assert.ok(!fs.readFileSync(path.join(directory, 'moderation.json'), 'utf8').includes('203.0.113.3'));
    assert.equal((await request(modWorld, 'staff:sanction', { ...action, action: 'ipunban' })).ok, false, 'Moderators cannot remove IP bans');
    assert.equal((await request(adminWorld, 'staff:sanction', { ...action, action: 'ipunban' })).ok, true);
    assert.equal((await request(blockedAccount, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'AllowedAgain', password })).ok, true);
    assert.equal((await request(blockedAccount, 'auth:login', { username: 'BannedPlayer', password })).ok, false, 'Account remains banned after removing only the IP ban');
    const staffNeighbor = await create('203.0.113.2', 'StaffNeighbor');
    assert.equal((await request(adminWorld, 'staff:sanction', { ...action, username: staffNeighbor.auth.user.username })).ok, false, 'Shared staff network is protected');
    const state = new Moderation(path.join(directory, 'moderation.json'));
    const originalRename = fs.renameSync;
    fs.renameSync = () => { throw Error('disk failure'); };
    try { assert.throws(() => state.networkSanction(admin.auth.user, target.auth.user, action), /disk failure/); }
    finally { fs.renameSync = originalRename; }
    assert.equal(state.networkBanMessage('203.0.113.3'), null);
    console.log('PASS: one active avatar, takeover, fresh login, room handoff, staff IP bans, shared network disconnect, signup/login/resume blocking, persistence, rollback, reversal and staff protection');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    sockets.forEach(socket => socket.disconnect()); await new Promise(resolve => io.close(resolve));
    assert.equal(path.dirname(directory), os.tmpdir()); fs.rmSync(directory, { recursive: true, force: true });
});
