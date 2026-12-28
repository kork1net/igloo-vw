process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { Accounts } = require('../server/accounts.cjs');
const { Inventories } = require('../server/inventory.cjs');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-leaderboard-network-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
const clients = []; let server;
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
    const accounts = new Accounts(path.join(directory, 'accounts.json'));
    const profiles = new Inventories(path.join(directory, 'players'));
    const users = [];
    for (const [username, days, score] of [['BoardAlpha', 9, 100], ['BoardBeta', 4, 200]]) {
        const auth = await accounts.register({ username, password: 'leaderboard-password', birthDate: '2000-01-01', legalConsent: consent });
        accounts.persistUser({ ...accounts.users.get(username.toLowerCase()), createdAt: new Date(Date.now() - days * 86400000).toISOString() });
        profiles.persist(auth.user, { ...profiles.newProfile(auth.user), snowBest: score, coffeeBest: score * 2, magicBest: score * 3 });
        users.push(accounts.findUser(username));
    }
    server = require('../server/index.cjs').io;
    const authSocket = client({ account: true }); await event(authSocket, 'connect');
    const auths = [];
    for (const user of users) auths.push(await request(authSocket, 'auth:login', { username: user.username, password: 'leaderboard-password' }));
    assert.ok(auths.every(auth => auth.ok));
    const observer = client({ token: auths[0].token, room: 'Game', createdAt: '1900-01-01' });
    const own = await event(observer, 'currentPlayers');
    assert.equal(own[observer.id].createdAt, users[0].createdAt, 'Creation date is server supplied');
    const joined = event(observer, 'playerJoined');
    const other = client({ token: auths[1].token, room: 'Game' }); await event(other, 'currentPlayers');
    const publicPlayer = await joined;
    assert.equal(publicPlayer.createdAt, users[1].createdAt);
    for (const key of ['birthDate', 'email', 'hash', 'salt']) assert.equal(Object.hasOwn(publicPlayer, key), false);
    const before = fs.readFileSync(profiles.filename(users[0]), 'utf8');
    for (const [game, multiplier] of [['snow', 1], ['coffee', 2], ['magic', 3]]) {
        const result = await request(observer, 'minigame:leaderboard', { game, score: 99999999, userId: users[1].id });
        assert.equal(result.ok, true);
        assert.deepEqual(result.entries, [{ rank: 1, username: 'BoardBeta', score: 200 * multiplier }, { rank: 2, username: 'BoardAlpha', score: 100 * multiplier }]);
    }
    assert.equal(fs.readFileSync(profiles.filename(users[0]), 'utf8'), before, 'Table reads cannot submit a score or change inventory');
    assert.equal((await request(observer, 'minigame:leaderboard', { game: '__proto__' })).ok, false);
    assert.equal((await request(observer, 'minigame:leaderboard', {})).ok, false);
    let limited = false;
    for (let i = 0; i < 31; i++) if (!(await request(observer, 'minigame:leaderboard', { game: 'snow' })).ok) limited = true;
    assert.ok(limited, 'Leaderboard requests are rate limited');
    console.log('PASS: server-authoritative public character dates, private birth dates, all three tables, rejected forged scores and rate limiting');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
});
