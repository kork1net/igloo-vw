const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-announcements-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
const { io } = require('../server/index.cjs');
const sockets = [];
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(`Timeout: ${name}`)), 4000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
const client = auth => {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
    sockets.push(socket); return socket;
};
const request = (socket, name, data) => new Promise((resolve, reject) => socket.timeout(4000)
    .emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
    const account = client({ account: true }); await event(account, 'connect');
    const players = [];
    for (const [username, room] of [['Koko', 'Game'], ['Dummy', 'Game'], ['SquarePlayer', 'Game'], ['ShopPlayer', 'Shop'], ['CafePlayer', 'Cafe']]) {
        const auth = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'announcement-test-password' });
        assert.equal(auth.ok, true);
        const socket = client({ token: auth.token, room }); await event(socket, 'currentPlayers');
        const received = []; socket.on('staff:announcement', message => received.push(message));
        players.push({ socket, received });
    }
    const [admin, mod, square, shop, cafe] = players;
    assert.equal((await request(admin.socket, 'staff:role', { username: 'Dummy', enabled: true })).ok, true);
    const announcement = { id: 'room-announcement-001', scope: 'room', message: '<img src=x onerror=alert(1)>\nHello room',
        room: 'Shop', sender: 'Koko', role: 'admin', appearance: { equipped: { hat: 'forged-hat' } } };
    assert.equal((await request(square.socket, 'staff:announce', announcement)).ok, false);
    assert.equal((await request(admin.socket, 'staff:announce', { ...announcement, scope: 'invalid' })).ok, false);
    assert.equal((await request(admin.socket, 'staff:announce', { ...announcement, message: 'x'.repeat(501) })).ok, false);
    const sent = await request(mod.socket, 'staff:announce', announcement);
    assert.equal(sent.ok, true); assert.equal(sent.recipientCount, 3);
    await sleep(30);
    for (const player of [admin, mod, square]) {
        assert.equal(player.received.length, 1);
        assert.equal(player.received[0].sender, 'Dummy'); assert.equal(player.received[0].role, 'moderator');
        assert.equal(player.received[0].message, announcement.message);
        assert.ok(player.received[0].appearance.equipped);
        assert.notEqual(player.received[0].appearance.equipped.hat, 'forged-hat');
        assert.deepEqual(Object.keys(player.received[0].appearance).sort(), ['equipped', 'gender']);
    }
    assert.equal(shop.received.length, 0); assert.equal(cafe.received.length, 0);
    assert.equal((await request(mod.socket, 'staff:announce', announcement)).announcementId, sent.announcementId);
    await sleep(30); assert.equal(square.received.length, 1, 'Retry must not show the window twice');
    assert.equal((await request(mod.socket, 'staff:announce', { ...announcement, id: 'room-announcement-002' })).ok, false);
    const all = await request(admin.socket, 'staff:announce', { id: 'all-announcement-001', scope: 'all', message: 'Hello everyone' });
    assert.equal(all.ok, true); assert.equal(all.recipientCount, 5);
    await sleep(30);
    for (const player of players) {
        assert.equal(player.received.at(-1).sender, 'Koko');
        assert.equal(player.received.at(-1).role, 'admin'); assert.equal(player.received.at(-1).message, 'Hello everyone');
    }
    const { Moderation } = require('../server/moderation.cjs');
    const restored = new Moderation(path.join(directory, 'moderation.json'));
    assert.equal(restored.data.actions.filter(action => action.action === 'announcement').length, 2);
    assert.equal(restored.announcement({ id: restored.data.actions.at(-1).actorId, username: 'Koko', isAdmin: true }, 'Game',
        { id: 'all-announcement-001', scope: 'all', message: 'Hello everyone' }, 1).replayed, true);
    console.log('PASS: staff-only announcements, trusted sender/room, room/global recipients, limits, cooldown, retry deduplication and durable audit');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    sockets.forEach(socket => socket.disconnect()); await new Promise(resolve => io.close(resolve));
    assert.equal(path.dirname(directory), os.tmpdir()); fs.rmSync(directory, { recursive: true, force: true });
});
