// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let connect;
let tick;
let now = 0;
let timerCleared = false;
const broadcasts = [];
class Server {
    on(event, callback) { connect = callback; }
    to(room) { return { emit: (event, data) => broadcasts.push({ room, event, data }) }; }
}
vm.runInNewContext(fs.readFileSync('server/index.cjs', 'utf8'), {
    require: name => name === 'socket.io' ? { Server }
        : name === './hosting.cjs' ? require('./helpers/hosting-memory.cjs')
        : name === './moderation.cjs' ? require('./helpers/moderation-memory.cjs')
        : ['./beta-whitelist.cjs', './staff-log.cjs', './coupons.cjs'].includes(name) ? require('./helpers/server-services-memory.cjs')
        : name === './client-ip.cjs' ? require('../server/client-ip.cjs')
        : name === './idle-presence.cjs' ? require('../server/idle-presence.cjs')
        : name === '../shared/collision.js' ? require('../shared/collision.js')
        : name === '../shared/rooms.json' ? require('../shared/rooms.json')
        : name === '../shared/room-access.js' ? require('../shared/room-access.js')
        : name === '../shared/shop-access.js' ? require('../shared/shop-access.js')
        : name === '../shared/square.json' ? require('../shared/square.json')
        : name === './snow-game.cjs' ? require('../server/snow-game.cjs')
        : name === './coffee-game.cjs' ? require('../server/coffee-game.cjs')
        : name === './magic-game.cjs' ? require('../server/magic-game.cjs')
        : name === './ice-escape-game.cjs' ? require('../server/ice-escape-game.cjs')
        : name === './resident-quests.cjs' ? require('../server/resident-quests.cjs')
        : name === './quest-ground.cjs' ? require('../server/quest-ground.cjs')
        : name === './quest-editor.cjs' ? require('../server/quest-editor.cjs')
        : name === './trades.cjs' ? require('../server/trades.cjs')
        : name === './inventory.cjs' ? require('./helpers/inventory-memory.cjs')
        : name === './rarities.cjs' ? { Rarities: class { snapshot() { return {}; } } }
        : name === './accounts.cjs' ? { Accounts: class {
            authenticate() { return { id: 'test-user', username: 'Walker', isAdmin: true }; }
        } } : { ...require('../scripts/item-catalog.cjs'),
            buildCatalog: () => ({ items: [{ id: 'black-shirt', slot: 'shirt' }] }) },
    process: { env: {} }, module: { exports: {} },
    console: { log() {} },
    performance: { now: () => now },
    setInterval: callback => { tick = callback; return 1; },
    clearInterval: () => { timerCleared = true; }
});
const handlers = {};
const corrections = [];
const socket = {
    id: 'walker', handshake: { auth: { room: 'Game' } },
    join() {}, use() {}, emit(event, state) { if (event === 'playerCorrection') corrections.push(state); },
    to: room => ({ emit: (event, data) => broadcasts.push({ room, event, data }) }),
    on: (event, callback) => { handlers[event] = callback; }
};
const state = { x: 500, y: 500, direction: 6, facingLeft: false, isMoving: true, isRunning: false };
const lastState = () => {
    const value = broadcasts.at(-1).data;
    return { ...value, x: Math.round(value.x * 1e6) / 1e6, y: Math.round(value.y * 1e6) / 1e6 };
};
function start(room, x, y) {
    socket.id = room + '-walker'; socket.handshake.auth = { room, player: { x, y } };
    connect(socket);
}
function snapshot() {
    let result; handlers.playerBackground({ hidden: false }, value => { result = value; }); return result;
}
start('Game', 500, 500);
handlers.playerBackground({ hidden: true, state, target: { x: 940, y: 500 } });
now += 1000; tick();
assert.equal(lastState().x, 720);
handlers.playerMove({ ...state, x: 501 });
assert.equal(lastState().x, 720, 'Stale foreground packets are ignored');
now += 1500; tick();
assert.equal(lastState().x, 940);
assert.equal(lastState().isMoving, false);
assert.equal(snapshot().x, 940);
handlers.disconnect();
start('Game', 500, 500);
handlers.playerBackground({ hidden: true, state: { ...state, isRunning: true }, target: { x: 1100, y: 500 } });
now += 1000; tick();
assert.equal(lastState().x, 880);
assert.equal(lastState().isRunning, true);
assert.equal(snapshot().x, 880);
handlers.playerBackground({ hidden: true, state: { ...state, x: 880 }, target: null });
now += 1000; tick();
assert.equal(lastState().x, 880);
assert.equal(lastState().isMoving, false);
handlers.disconnect();
assert.equal(timerCleared, true);

// Forged foreground positions, flooding, idle time and visibility toggles
// all share one finite movement budget measured by the server clock.
start('Shop', 400, 500);
handlers.playerMove({ ...state, x: 1000 });
assert.equal(lastState().x, 424);
assert.equal(corrections.at(-1).x, 424);
for (let i = 0; i < 100; i++) handlers.playerMove({ ...state, x: 1000 });
assert.equal(lastState().x, 424, 'More packets do not grant more travel');
now += 50; handlers.playerMove({ ...state, x: 1000 });
assert.equal(lastState().x, 435, 'Walking earns only 220 pixels per second');
now += 50; handlers.playerMove({ ...state, x: 1000, isRunning: true });
assert.equal(lastState().x, 454, 'Running is capped at 380 pixels per second');
now += 60000; handlers.playerMove({ ...state, x: 1000, isRunning: true });
assert.equal(lastState().x, 573, 'Idle time cannot bank unlimited travel');
handlers.playerBackground({ hidden: true, state: { ...state, x: 1000 }, target: null });
handlers.playerBackground({ hidden: true, state: { ...state, x: 1000 }, target: null });
assert.ok(Math.abs(snapshot().x - 573) < 0.001, 'Repeated hidden packets cannot teleport');
for (let i = 0; i < 100; i++) {
    handlers.playerBackground({ hidden: true, state: { ...state, x: 1000 }, target: null });
    snapshot();
}
assert.ok(Math.abs(snapshot().x - 573) < 0.001, 'Visibility toggles never replenish the budget');
// A real handoff may grant a small jitter allowance, never a new allowance
// for every foreground packet.
for (let i = 0; i < 100; i++) handlers.playerMove({ ...state, x: 1000 });
assert.ok(lastState().x <= 597);
handlers.playerMove({ ...state, x: NaN });
assert.ok(Number.isFinite(snapshot().x));
handlers.disconnect();

for (const room of ['Shop', 'Cafe']) {
    start(room, 640, 500);
    const initial = snapshot();
    // Twenty regular packets at walking speed do not cause corrections.
    const count = corrections.length;
    for (let i = 1; i <= 20; i++) {
        now += 50; handlers.playerMove({ ...state, x: 640 + 11 * i, y: 500 });
    }
    assert.equal(corrections.length, count);
    assert.equal(lastState().x, 860);
    handlers.playerBackground({ hidden: true, state: { ...state, x: 860, isRunning: true }, target: { x: 860, y: 65 } });
    now += 2000; tick();
    const minimum = require('../shared/collision.js').getShopInteriorColliders()[0].bottom + 4 - 24;
    assert.ok(lastState().y >= minimum && lastState().y < minimum + 2);
    now += 1000; tick(); assert.equal(lastState().isMoving, false);
    assert.ok(initial.y >= minimum);
    handlers.disconnect();
}
const walls = require('../shared/collision.js').getShopColliders(require('../shared/square.json'));
const wallX = (walls[0].left + walls[0].right) / 2;
const layout = require('../shared/square.json');
const doorX = layout.width * layout.shop.xRatio - layout.shop.width * layout.shop.scale / 2
    + (layout.shop.doorLeft + layout.shop.doorRight) / 2 * layout.shop.scale;
for (const x of [wallX, doorX]) {
    start('Game', x, 430);
    handlers.playerBackground({ hidden: true, state: { ...state, x, y: 430, isRunning: true }, target: { x, y: 240 } });
    now += 1000; tick();
    assert.ok(lastState().y >= 360 && lastState().y < 430);
    handlers.disconnect();
}
start('Game', 1145, 200);
handlers.playerBackground({ hidden: true, state: { ...state, x: 1145, y: 200, isRunning: true }, target: { x: 1145, y: 25 } });
now += 1000; tick();
assert.ok(lastState().y >= 136 && lastState().y <= 139);
now += 1000; tick(); assert.equal(lastState().isMoving, false);
handlers.disconnect();
console.log('PASS: authoritative speed budget, flood/idle/visibility abuse, regular walk/run, background handoffs, interior walls and snow edge');
