const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const filter = require('../shared/profanity-filter.js');
const chat = require('../shared/chat-text.js');
const source = fs.readFileSync(require.resolve('../src/game/network/Multiplayer.js'), 'utf8')
    .replace(/^import .*?;\r?\n/gm, '').replace('export default class Multiplayer', 'class Multiplayer');
const context = vm.createContext({ ...filter, ...chat, playChatSound() {} });
vm.runInContext(source + '\nthis.Multiplayer = Multiplayer;', context);
(async () => {
    const notices = [], sounds = [], sent = [], bubbles = [];
    const client = Object.create(context.Multiplayer.prototype);
    client.scene = { showItemNotice: text => notices.push(text), sound: { play: key => sounds.push(key) },
        sys: { isActive: () => true }, player: { showMessage: text => bubbles.push(text) } };
    client.socket = { connected: true, timeout() { return this; }, emit(event, text, callback) {
        sent.push(text); callback(null, { ok: true, message: text });
    } };
    const rejected = ['f**k', 'אתה ממש אפס', 'מ.נ.י.א.ק', 'פאק', 'שיט', 'ש*ט', 'פ*ק', 'בולשיט', 'W T F', 'stfu'];
    for (const text of rejected) {
        assert.equal(await client.sendChatMessage(text), false);
        assert.equal(client.lastChatError, filter.inappropriateChatError);
    }
    assert.equal(sent.length, 0);
    assert.equal(bubbles.length, 0);
    assert.equal(notices.length, rejected.length);
    assert.deepEqual(sounds, Array(rejected.length).fill('hurt-sfx'));
    assert.equal(await client.sendChatMessage('אפשר כוס קפה'), true);
    assert.deepEqual(sent, ['אפשר כוס קפה']);
    assert.deepEqual(bubbles, sent);
    assert.equal(client.chatSending, false);
    console.log('PASS: client rejects abuse before emit/bubble, gives feedback and permits the next valid message');
})().catch(error => { console.error(error); process.exitCode = 1; });
