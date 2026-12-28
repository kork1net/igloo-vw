process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { canEnterRoom, roomMovementMargin } = require('../shared/room-access.js');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-center-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
const { io } = require('../server/index.cjs');
const clients = [];
function client(auth) {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, {
        auth, transports: ['websocket'], reconnection: false
    }); clients.push(socket); return socket;
}
function event(socket, name) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Timeout: ' + name)), 5000);
        socket.once(name, data => { clearTimeout(timer); resolve(data); });
    });
}
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(5000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
(async () => {
    const { getIglooCenterColliders, getIglooInteriorColliders, resolveMovement } = require('../shared/collision.js');
    const walls = getIglooCenterColliders();
    assert.equal(resolveMovement({ x: 640, y: 554 }, { x: 640, y: 200 }, walls).y, 410,
        'The doorway blocks a path into the igloo');
    assert.equal(resolveMovement({ x: 300, y: 350 }, { x: 1000, y: 350 }, walls).x, 384,
        'The dome blocks a path crossing its base');
    assert.equal(resolveMovement({ x: 300, y: 250 }, { x: 1000, y: 250 }, walls).x, 1000,
        'A path behind the building remains open');
    assert.equal(canEnterRoom({ isModerator: true }, 'IglooCenter'), true);
    assert.equal(roomMovementMargin('IglooCenter'), 20);
    assert.equal(roomMovementMargin('Game'), 25);
    assert.equal(roomMovementMargin('Shop'), 65);
    assert.ok(Math.abs(resolveMovement({ x: 1200, y: 500 }, { x: 1260, y: 700 }, walls).x - 1260) < 0.001);
    assert.equal(canEnterRoom({ isAdmin: true }, 'IglooCenter'), true);
    assert.equal(canEnterRoom({ isModerator: true }, 'IglooInterior'), true);
    assert.equal(canEnterRoom({ isAdmin: true }, 'IglooInterior'), true);
    const interiorWalls = getIglooInteriorColliders();
    assert.deepEqual(resolveMovement({ x: 400, y: 400 }, { x: 200, y: 400 }, interiorWalls),
        { x: 200, y: 400 }, 'The sofa has no collision and can be walked onto');
    const centerStop = resolveMovement({ x: 640, y: 542 }, { x: 640, y: 0 }, interiorWalls).y;
    assert.ok(Math.abs(centerStop - 277.3) < 0.01, 'The curved ice wall blocks the center on client and server');
    const sideStop = resolveMovement({ x: 80, y: 542 }, { x: 80, y: 0 }, interiorWalls).y;
    assert.ok(sideStop > centerStop + 80, 'The wall wraps forward at the sides');
    assert.equal(resolveMovement({ x: 1200, y: 542 }, { x: 1200, y: 0 }, interiorWalls).y, sideStop,
        'The rounded boundary is symmetric');
    assert.equal(resolveMovement({ x: 1036, y: 500 }, { x: 1036, y: 300 }, interiorWalls).y, 382,
        'Players cannot walk through the shop counter');
    assert.equal(resolveMovement({ x: 1100, y: 500 }, { x: 1100, y: 300 }, interiorWalls).y, 396,
        'The slanted front face blocks the player at its lower right edge');
    assert.equal(resolveMovement({ x: 1160, y: 500 }, { x: 1160, y: 300 }, interiorWalls).y, 380,
        'The right side follows the shorter perspective edge');
    const account = client({ account: true }); await event(account, 'connect');
    const register = async username => {
        const result = await request(account, 'auth:register', { username, password: 'test-password',
            birthDate: '2000-01-01', legalConsent: consent });
        assert.equal(result.ok, true); return result;
    };
    const admin = await register('Koko'), player = await register('CenterTest');
    const regular = client({ token: player.token, room: 'Game' }); await event(regular, 'currentPlayers');
    const ordinary = client({ token: player.token, room: 'IglooCenter', player: { isAdmin: true } });
    const ordinaryPlayers = await event(ordinary, 'currentPlayers');
    assert.equal(ordinaryPlayers[ordinary.id].isAdmin, false, 'Open access cannot forge an admin role');
    ordinary.disconnect();
    const ordinaryInterior = client({ token: player.token, room: 'IglooInterior' });
    await event(ordinaryInterior, 'currentPlayers');
    assert.equal((await request(ordinaryInterior, 'admin:quests', {residentId:'limit'})).ok,false);
    ordinaryInterior.disconnect();
    const inside = client({ token: admin.token, room: 'IglooCenter', player: { x: 640, y: 554 } });
    const players = await event(inside, 'currentPlayers');
    assert.equal(players[inside.id].room, 'IglooCenter');
    assert.equal((await request(inside, 'magic:start', {})).ok, false, 'The magic game moved indoors');
    assert.equal((await request(inside, 'shop:catalog', { catalogId: 'wizard' })).ok, false);
    assert.equal(Object.keys(players).length, 1, 'Room snapshots stay isolated');
    const trapped = client({ token: admin.token, room: 'IglooCenter', player: { x: 640, y: 390 } });
    const corrected = await event(trapped, 'currentPlayers');
    assert.equal(corrected[trapped.id].y, 410, 'Server also resolves an initial position inside the wall');
    const resumed = await request(account, 'auth:resume', admin.token);
    assert.equal(resumed.inventory.lastRoom, 'IglooCenter');
    const shop = client({ token: admin.token, room: 'IglooInterior', player: { x: 640, y: 542 } });
    const shopPlayers = await event(shop, 'currentPlayers');
    assert.equal(shopPlayers[shop.id].room, 'IglooInterior');
    const wizardCatalog = await request(shop, 'shop:catalog', { catalogId: 'wizard' });
    assert.equal(wizardCatalog.ok, true); assert.equal(wizardCatalog.items.length, 20);
    assert.ok(wizardCatalog.items.every(item => !item.id.endsWith('--dark')
        && item.price === 500));
    assert.equal((await request(shop, 'shop:catalog', { catalogId: 'main' })).ok, false);
    const magic = await request(shop, 'magic:start', {});
    assert.equal(magic.ok, true);
    assert.equal((await request(shop, 'magic:finish', { id: magic.state.id, revision: magic.state.revision })).ok, true);
    assert.equal(Object.keys(shopPlayers).length, 1);
    assert.equal((await request(account, 'auth:resume', admin.token)).inventory.lastRoom, 'IglooInterior');
    trapped.disconnect(); inside.disconnect();
    const returned = client({ token: admin.token, room: 'Game' });
    await event(returned, 'currentPlayers');
    assert.equal((await request(account, 'auth:resume', admin.token)).inventory.lastRoom, 'Game');
    const { Inventories } = require('../server/inventory.cjs');
    assert.throws(() => Inventories.prototype.rememberRoom.call({}, player.user, 'IglooCenter'));
    assert.throws(() => Inventories.prototype.rememberRoom.call({}, player.user, 'IglooInterior'));
    console.log('PASS: admin-only center and interior, forged role denial, walls/counter collisions, room isolation, remembered rooms and return');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
