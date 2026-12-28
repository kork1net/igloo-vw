const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { StaffLog, retentionMs, maxEntries } = require('../server/staff-log.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-staff-log-'));
const sockets = []; let io;
const request = (socket, event, data) => new Promise((resolve, reject) => socket.timeout(4000)
    .emit(event, data, (error, result) => error ? reject(error) : resolve(result)));
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timeout: ' + name)), 4000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
const staff = { username: 'Koko', isAdmin: true };
const ordinary = { username: 'Ordinary' };
(async () => {
    let now = 1000;
    const filename = path.join(directory, 'unit.json');
    const log = new StaffLog(filename, () => now);
    try {
        log.record('join', ordinary, 'Game');
        for (let i = 0; i < 205; i++) log.record('chat', ordinary, 'Game', '<img src=x>');
        assert.throws(() => log.list(ordinary));
        assert.throws(() => log.list(staff, 'invalid'));
        const page = log.list(staff);
        assert.equal(page.entries.length, 200); assert.equal(page.hasMore, true);
        const older = log.list({ isModerator: true }, page.entries.at(-1).id);
        assert.equal(older.entries.length, 6); assert.equal(older.hasMore, false);
        assert.equal(page.entries[0].text, '<img src=x>');
        assert.deepEqual(Object.keys(page.entries[0]).sort(), ['at', 'id', 'room', 'text', 'type', 'username']);
        log.flush();
        const restored = new StaffLog(filename, () => now);
        assert.equal(restored.list(staff).entries.length, 200); restored.close();
        now += retentionMs + 1;
        assert.equal(log.list(staff).entries.length, 0);
        log.entries = Array.from({ length: maxEntries + 1 }, (_, id) => ({ id, at: now }));
        log.prune(); assert.equal(log.entries.length, maxEntries);
    } finally { log.close(); }
    Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: path.join(directory, 'network'), VW_PORT: '0' });
    ({ io } = require('../server/index.cjs'));
    const client = async auth => {
        const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
        sockets.push(socket); await event(socket, auth.account ? 'connect' : 'currentPlayers'); return socket;
    };
    const account = await client({ account: true });
    const admin = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'Koko', password: 'staff-log-password' });
    const user = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'LogPlayer', password: 'staff-log-password' });
    const a = await client({ token: admin.token, room: 'Game' });
    const b = await client({ token: user.token, room: 'Cafe' });
    assert.equal((await request(b, 'staff:chatlog', {})).ok, false);
    assert.equal((await request(b, 'chatMessage', 'Hello from cafe')).ok, true);
    let result = await request(a, 'staff:chatlog', {});
    assert.equal(result.ok, true);
    assert.ok(result.entries.some(entry => entry.type === 'chat' && entry.text === 'Hello from cafe' && entry.room === 'Cafe'));
    assert.ok(result.entries.some(entry => entry.type === 'join' && entry.username === 'LogPlayer'));
    const bannedText = 'invalid 😀';
    assert.equal((await request(b, 'chatMessage', bannedText)).ok, false);
    assert.equal((await request(a, 'staff:chatlog', {})).entries.some(entry => entry.text === bannedText), false);
    b.disconnect();
    await new Promise(resolve => setTimeout(resolve, 40));
    result = await request(a, 'staff:chatlog', {});
    assert.ok(result.entries.some(entry => entry.type === 'leave' && entry.username === 'LogPlayer'));
    console.log('PASS: staff-only chatlog, accepted chat, joins/leaves, refresh, pagination, privacy, retention, size cap and persistence');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    sockets.forEach(socket => socket.disconnect());
    if (io) await new Promise(resolve => io.close(resolve));
    assert.equal(path.dirname(directory), os.tmpdir()); fs.rmSync(directory, { recursive: true, force: true });
});
