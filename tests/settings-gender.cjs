process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-settings-gender-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
const { io } = require('../server/index.cjs');
const clients = [];
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timeout: ' + name)), 5000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(5000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
function client(auth) {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
    clients.push(socket); return socket;
}
(async () => {
    const accounts = client({ account: true }); await event(accounts, 'connect');
    const register = username => request(accounts, 'auth:register', { username, password: 'gender-test-password',
        birthDate: '2000-01-01', legalConsent: consent });
    const first = await register('GenderOwner'), second = await register('GenderViewer');
    assert.ok(first.ok && second.ok);
    const observer = client({ token: second.token, room: 'Game' }); await event(observer, 'currentPlayers');
    const owner = client({ token: first.token, room: 'Game' }); await event(owner, 'currentPlayers');
    for (const gender of [null, '', 'other', 1, {}, ['female']]) {
        assert.equal((await request(owner, 'account:setGender', { gender })).ok, false);
    }
    const moved = event(observer, 'playerMoved');
    const changed = await request(owner, 'account:setGender', { gender: 'female', username: second.user.username, isAdmin: true });
    assert.equal(changed.user.id, first.user.id); assert.equal(changed.user.gender, 'female');
    assert.equal(changed.user.isAdmin, false);
    assert.equal((await moved).gender, 'female');
    assert.equal((await request(accounts, 'auth:resume', first.token)).user.gender, 'female');
    assert.equal((await request(accounts, 'auth:resume', second.token)).user.gender, 'male', 'Cannot change a different account');
    assert.equal((await request(owner, 'account:setGender', { gender: 'female' })).ok, true, 'Repeating a saved choice is safe');
    const { Accounts } = require('../server/accounts.cjs');
    const restored = new Accounts(path.join(directory, 'accounts.json'));
    const login = await restored.login({ username: first.user.username, password: 'gender-test-password' });
    assert.equal(login.user.gender, 'female', 'Gender survives a server restart');
    assert.throws(() => restored.setGender('invalid', { gender: 'male' }));
    const back = event(observer, 'playerMoved');
    assert.equal((await request(owner, 'account:setGender', { gender: 'male' })).user.gender, 'male');
    assert.equal((await back).gender, 'male');
    console.log('PASS: gender validation, authenticated self-only updates, unchanged roles, room broadcasts, retry and restart persistence');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
