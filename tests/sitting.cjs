process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { Accounts } = require('../server/accounts.cjs');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-sitting-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
let server; const clients = [];
const event = (socket, name, predicate = () => true) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(name, listener); reject(Error('Timeout: ' + name)); }, 5000);
    function listener(value) { if (predicate(value)) { clearTimeout(timer); socket.off(name, listener); resolve(value); } }
    socket.on(name, listener);
});
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(5000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
function client(auth) {
    const socket = connect(`http://localhost:${server.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
    clients.push(socket); return socket;
}
(async () => {
    const accounts = new Accounts(path.join(directory, 'accounts.json'));
    for (const username of ['Koko', 'SitModerator', 'SitViewer']) {
        await accounts.register({ username, password: 'sitting-test-password', birthDate: '2000-01-01', legalConsent: consent });
    }
    accounts.setModerator(accounts.findUser('Koko'), accounts.findUser('SitModerator'), true);
    server = require('../server/index.cjs').io;
    const login = client({ account: true }); await event(login, 'connect');
    const auth = {};
    for (const username of ['Koko', 'SitModerator', 'SitViewer']) {
        auth[username] = await request(login, 'auth:login', { username, password: 'sitting-test-password' });
    }
    const admin = client({ token: auth.Koko.token, room: 'Game' });
    const initial = await event(admin, 'currentPlayers'); assert.equal(initial[admin.id].seated, false);
    await request(admin, 'admin:vanish', { active: false });
    const viewer = client({ token: auth.SitViewer.token, room: 'Game' }); await event(viewer, 'currentPlayers');
    const moderator = client({ token: auth.SitModerator.token, room: 'Game' }); await event(moderator, 'currentPlayers');
    for (const socket of [viewer, moderator]) {
        const update = event(admin, 'playerMoved', p => p.id === socket.id && p.seated);
        assert.equal((await request(socket, 'player:sit', { active: true, direction: 3, facingLeft: false, userId: auth.Koko.user.id })).ok, true);
        const seated = await update;
        assert.equal(seated.id, socket.id, 'A pose request only changes its sender');
        assert.equal(seated.direction, 3);
        assert.equal((await request(socket, 'player:sit', { active: false })).ok, true);
    }
    assert.equal((await request(admin, 'player:sit', { active: 'true' })).ok, false);
    for (const invalid of [{direction:7},{direction:-1},{direction:'3'},{facingLeft:'yes'}]) {
        assert.equal((await request(viewer,'player:sit',{active:true,...invalid})).ok,false);
    }
    let visible = event(viewer, 'playerMoved', p => p.id === admin.id && p.seated);
    assert.deepEqual(await request(admin, 'player:sit', { active: true }), { ok: true, active: true });
    let seated = await visible; assert.equal(seated.isMoving, false);
    visible = event(viewer, 'playerMoved', p => p.id === admin.id && !p.seated);
    admin.emit('playerMove', { x: seated.x + 2, y: seated.y, direction: 6, isMoving: true });
    const standing = await visible; assert.equal(standing.seated, false);
    visible = event(viewer, 'playerMoved', p => p.id === admin.id);
    admin.emit('playerMove', { x: standing.x, y: standing.y, seated: true, isMoving: false });
    assert.equal((await visible).seated, false, 'Movement cannot forge a seated pose');
    assert.equal((await request(viewer, 'player:dance', { active: 'yes' })).ok, false);
    const danced = event(admin, 'playerMoved', p => p.id === viewer.id && p.dancing);
    const dancing = await request(viewer, 'player:dance', { active: true, userId: auth.Koko.user.id });
    assert.equal(dancing.active, true);
    assert(Number.isFinite(dancing.startedAt));
    const danceState = await danced;
    assert.equal(danceState.seated, false);
    assert.equal(danceState.isMoving, false);
    const danceEnded = event(admin, 'playerMoved', p => p.id === viewer.id && !p.dancing);
    viewer.emit('playerMove', { x: danceState.x + 1, y: danceState.y, isMoving: true });
    assert.equal((await danceEnded).danceStartedAt, null);
    await request(viewer, 'player:dance', { active: true });
    const satAfterDance = event(admin, 'playerMoved', p => p.id === viewer.id && p.seated);
    await request(viewer, 'player:sit', { active: true });
    assert.equal((await satAfterDance).dancing, false);
    for (const invalid of [null, [], {active:'yes'}, {direction:7}, {direction:'0'}, {facingLeft:1}]) {
        assert.equal((await request(viewer, 'player:jump', invalid)).ok, false);
    }
    const jumped = event(admin, 'playerMoved', p => p.id === viewer.id && Number.isFinite(p.jumpStartedAt));
    const jump = await request(viewer, 'player:jump', { direction: 3, facingLeft: true, userId: auth.Koko.user.id });
    const jumpState = await jumped;
    assert.equal(jump.ok, true);
    assert.equal(jump.startedAt, jumpState.jumpStartedAt);
    assert.equal(jumpState.direction, 3);
    assert.equal(jumpState.facingLeft, true);
    assert.equal(jumpState.seated, false);
    assert.equal(jumpState.dancing, false);
    assert.equal((await request(viewer, 'player:jump', {})).startedAt, jump.startedAt, 'Repeated requests cannot restart an airborne jump');
    await new Promise(resolve=>setTimeout(resolve,require('../shared/player-motions.json').jumpDuration+20));
    assert.equal((await request(viewer, 'player:jump', {active:true})).startedAt, jump.startedAt, 'A loop keeps its original shared timestamp');
    const stoppedJump=event(admin,'playerMoved',p=>p.id===viewer.id&&p.jumpStartedAt===null);
    assert.equal((await request(viewer,'player:jump',{active:false})).startedAt,null);
    await stoppedJump;
    await request(viewer, 'player:jump', {});
    const jumpEnded = event(admin, 'playerMoved', p => p.id === viewer.id && p.jumpStartedAt === null);
    viewer.emit('playerMove', { x: jumpState.x + 1, y: jumpState.y, isMoving: true, jumpStartedAt: Date.now() });
    assert.equal((await jumpEnded).jumpStartedAt, null, 'Movement cancels the jump and cannot forge one');
    await request(viewer, 'player:jump', {});
    const satAfterJump = event(admin, 'playerMoved', p => p.id === viewer.id && p.seated);
    await request(viewer, 'player:sit', { active: true });
    assert.equal((await satAfterJump).jumpStartedAt, null);
    console.log('PASS: sitting works for players, moderators and admins, preserves facing, affects only the sender and ends on movement');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
});
