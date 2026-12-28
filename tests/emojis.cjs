const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const config = require('../shared/emojis.json');
const sheet = fs.readFileSync(path.join(__dirname, '../public/assets/ui/emojis.png'));
assert.equal(config.frames.length, 10);
const sortedFrames = [...config.frames].sort((a, b) => a.x - b.x);
for (let index = 0; index < sortedFrames.length; index++) {
    const frame = sortedFrames[index];
    assert.ok(frame.x >= 0 && frame.width > 0 && frame.x + frame.width <= sheet.readUInt32BE(16));
    if (index) assert.ok(frame.x >= sortedFrames[index - 1].x + sortedFrames[index - 1].width);
}
assert.deepEqual(config.frames.find(frame => frame.name === 'עצוב'), { name: 'עצוב', x: 195, width: 39 });
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-emojis-'));
process.env.VW_ACCOUNTS_FILE = path.join(directory, 'accounts.json'); process.env.VW_PORT = '0';
const { io } = require('../server/index.cjs');
const clients = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function client(auth) {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, reconnection: false, autoConnect: false });
    clients.push(socket);
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); socket.connect(); });
    return socket;
}
(async () => {
    try {
        const account = await client({ account: true });
        const result = await new Promise(resolve => account.emit('auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'EmojiTester', password: 'emoji-test-123' }, resolve));
        assert.equal(result.ok, true);
        const register = username => new Promise(resolve => account.emit('auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'emoji-test-123' }, resolve));
        const nearbyAccount = await register('EmojiNear'), elsewhereAccount = await register('EmojiOther');
        assert.equal(nearbyAccount.ok, true); assert.equal(elsewhereAccount.ok, true); account.disconnect();
        const sender = await client({ token: result.token }), neighbor = await client({ token: nearbyAccount.token }), otherRoom = await client({ token: elsewhereAccount.token, room: 'Shop' });
        const own = [], nearby = [], elsewhere = [], chat = [];
        sender.on('playerEmoji', data => own.push(data)); neighbor.on('playerEmoji', data => nearby.push(data));
        otherRoom.on('playerEmoji', data => elsewhere.push(data)); neighbor.on('chatMessage', data => chat.push(data));
        for (const emoji of [-1, config.frames.length, 0.5, '0', null]) sender.emit('playerEmoji', { emoji });
        await wait(60); assert.equal(own.length, 0);
        sender.emit('playerEmoji', { emoji: 3, id: neighbor.id, room: 'Shop' });
        await wait(60);
        assert.deepEqual(own, [{ id: sender.id, emoji: 3 }]); assert.deepEqual(nearby, own); assert.equal(elsewhere.length, 0);
        sender.emit('playerEmoji', { emoji: 2 }); sender.emit('chatMessage', 'still chatting');
        await wait(60); assert.equal(own.length, 1); assert.equal(chat[0].message, 'still chatting');
        await wait(config.cooldown); sender.emit('playerEmoji', { emoji: 6 });
        await wait(60); assert.equal(nearby.at(-1).emoji, 6); assert.equal(elsewhere.length, 0);
        for (const emoji of [7, 8, 9]) {
            await wait(config.cooldown); sender.emit('playerEmoji', { emoji });
            await wait(60); assert.equal(own.at(-1).emoji, emoji); assert.equal(nearby.at(-1).emoji, emoji);
            assert.equal(elsewhere.length, 0);
        }
        console.log('PASS emojis: valid frames, sender and room broadcast, server identity, room isolation, cooldown and simultaneous chat');
    } finally {
        clients.forEach(socket => socket.disconnect());
        await new Promise(resolve => io.close(resolve));
        assert.equal(path.dirname(fs.realpathSync(directory)).toLowerCase(), fs.realpathSync(os.tmpdir()).toLowerCase());
        fs.rmSync(directory, { recursive: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
