process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { Accounts } = require('../server/accounts.cjs');
const { characterAgeDays, characterAgeLabel } = require('../shared/character-age.js');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-admin-age-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
let server; const clients = [];
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timeout: ' + name)), 5000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(5000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
function client(auth) {
    const socket = connect(`http://localhost:${server.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
    clients.push(socket); return socket;
}
(async () => {
    const accountsFile = path.join(directory, 'accounts.json'), accounts = new Accounts(accountsFile);
    const users = {};
    for (const username of ['Koko', 'AgeModerator', 'AgeTarget', 'AgeOffline']) {
        users[username] = (await accounts.register({ username, password: 'admin-age-password', birthDate: '2000-01-01', legalConsent: consent })).user;
    }
    accounts.setModerator(users.Koko, users.AgeModerator, true);
    const original = { ...accounts.users.get('agetarget') };
    const edit = { username: 'AgeTarget', userId: users.AgeTarget.id, expectedCreatedAt: original.createdAt, days: 37 };
    assert.throws(() => accounts.setCharacterAge(users.AgeTarget, edit));
    assert.throws(() => accounts.setCharacterAge(accounts.findUser('AgeModerator'), edit));
    for (const days of [-1, 1.5, 36501, Infinity, '37', null]) assert.throws(() => accounts.setCharacterAge(users.Koko, { ...edit, days }));
    assert.throws(() => accounts.setCharacterAge(users.Koko, { ...edit, userId: 'stale-account-id' }));
    assert.throws(() => accounts.setCharacterAge(users.Koko, { ...edit, expectedCreatedAt: null }));
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => { if (from === accountsFile + '.tmp') throw Error('Simulated save failure'); return rename(from, to); };
    try { assert.throws(() => accounts.setCharacterAge(users.Koko, edit)); }
    finally { fs.renameSync = rename; }
    assert.equal(accounts.findUser('AgeTarget').createdAt, original.createdAt, 'Failed saves do not publish a changed age');
    const edited = accounts.setCharacterAge(users.Koko, edit);
    assert.equal(characterAgeDays(edited.createdAt), 37);
    assert.equal(characterAgeLabel(edited.createdAt, true), '37 ימים');
    assert.equal(accounts.users.get('agetarget').birthDate, original.birthDate);
    assert.equal(accounts.users.get('agetarget').hash, original.hash);
    assert.equal(accounts.users.get('agetarget').ageChangeHistory.at(-1).actorId, users.Koko.id);
    assert.equal(Object.hasOwn(edited, 'ageChangeHistory'), false);
    const old = accounts.users.get('ageoffline');
    accounts.persistUser({ ...old, createdAt: undefined, legalConsent: undefined });
    assert.equal(accounts.findUser('AgeOffline').createdAt, null);
    server = require('../server/index.cjs').io;
    const authSocket = client({ account: true }); await event(authSocket, 'connect');
    const login = username => request(authSocket, 'auth:login', { username, password: 'admin-age-password' });
    const adminAuth = await login('Koko'), moderatorAuth = await login('AgeModerator'), targetAuth = await login('AgeTarget');
    const admin = client({ token: adminAuth.token, room: 'Game' }); await event(admin, 'currentPlayers');
    const moderator = client({ token: moderatorAuth.token, room: 'Game' }); await event(moderator, 'currentPlayers');
    const target = client({ token: targetAuth.token, room: 'Game' }); await event(target, 'currentPlayers');
    const current = (await request(admin, 'admin:playerInventory', { username: 'AgeTarget' })).user;
    const update = { username: current.username, userId: current.id, expectedCreatedAt: current.createdAt, days: 55 };
    assert.equal((await request(target, 'admin:setCharacterAge', { ...update, isAdmin: true })).ok, false);
    assert.equal((await request(moderator, 'admin:setCharacterAge', update)).ok, false);
    const publicUpdate = event(moderator, 'playerMoved'), ownUpdate = event(target, 'account:ageUpdated');
    const result = await request(admin, 'admin:setCharacterAge', update);
    assert.equal(result.ok, true); assert.equal(characterAgeDays(result.user.createdAt), 55);
    assert.equal((await publicUpdate).createdAt, result.user.createdAt);
    assert.equal((await ownUpdate).createdAt, result.user.createdAt);
    assert.equal((await request(admin, 'admin:setCharacterAge', update)).ok, false, 'Stale edits are rejected');
    const resumed = await request(authSocket, 'auth:resume', targetAuth.token);
    assert.equal(resumed.user.createdAt, result.user.createdAt, 'Existing sessions see the new age');
    const offline = await request(admin, 'admin:setCharacterAge', { username: 'AgeOffline', userId: users.AgeOffline.id, expectedCreatedAt: null, days: 0 });
    assert.equal(offline.ok, true); assert.equal(characterAgeDays(offline.user.createdAt), 0);
    const restored = new Accounts(accountsFile);
    assert.equal(characterAgeDays(restored.findUser('AgeTarget').createdAt), 55);
    assert.equal(characterAgeDays(restored.findUser('AgeOffline').createdAt), 0);
    console.log('PASS: admin-only age edits, whole-day validation, stale targets/edits, save rollback, private audit, online broadcasts, session sync and offline/restart persistence');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
});
