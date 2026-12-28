const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-trade-presence-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0', VW_WHITELIST_DEFAULT_ENABLED: 'false' });
const { io } = require('../server/index.cjs');
const sockets = [];
const event = (socket, name, predicate = () => true) => new Promise((resolve, reject) => {
    const listener = data => { if (predicate(data)) { clearTimeout(timer); socket.off(name, listener); resolve(data); } };
    const timer = setTimeout(() => { socket.off(name, listener); reject(Error('Timeout: ' + name)); }, 4000);
    socket.on(name, listener);
});
const request = (socket, name, data) => new Promise((resolve, reject) => socket.timeout(4000)
    .emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
(async () => {
    const client = async auth => {
        const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
        sockets.push(socket); const snapshot = await event(socket, auth.account ? 'connect' : 'currentPlayers'); return { socket, snapshot };
    };
    const { socket: account } = await client({ account: true });
    const register = async username => {
        const result = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'trade-presence-password' });
        assert.equal(result.ok, true); return result.token;
    };
    const aToken = await register('TradeAlpha'), bToken = await register('TradeBravo'), cToken = await register('TradeWatcher');
    const { socket: a } = await client({ token: aToken }), { socket: b } = await client({ token: bToken });
    const invitation = await request(a, 'trade:request', { targetId: b.id }); assert.equal(invitation.ok, true);
    const active = event(a, 'playerMoved', state => state.id === a.id && state.trading === true);
    assert.equal((await request(b, 'trade:respond', { id: invitation.id, accept: true })).ok, true); await active;
    const { socket: observer, snapshot } = await client({ token: cToken });
    assert.equal(snapshot[a.id].trading, true); assert.equal(snapshot[b.id].trading, true);
    const clearedA = event(observer, 'playerMoved', state => state.id === a.id && state.trading === false);
    const clearedB = event(observer, 'playerMoved', state => state.id === b.id && state.trading === false);
    assert.equal((await request(a, 'trade:cancel', { id: invitation.id })).ok, true);
    await Promise.all([clearedA, clearedB]);
    const unchanged = event(observer, 'playerMoved', state => state.id === a.id);
    a.emit('playerProfile', { trading: true }); assert.equal((await unchanged).trading, false, 'Clients cannot forge trading presence');
    const second = await request(a, 'trade:request', { targetId: b.id });
    await request(b, 'trade:respond', { id: second.id, accept: true });
    const disconnected = event(observer, 'playerMoved', state => state.id === a.id && state.trading === false);
    b.disconnect(); await disconnected;
    console.log('PASS: trade presence for both participants and late observers, cancellation, disconnect cleanup and trusted server state');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    sockets.forEach(socket => socket.disconnect()); await new Promise(resolve => io.close(resolve));
    assert.equal(path.dirname(directory), os.tmpdir()); fs.rmSync(directory, { recursive: true, force: true });
});
