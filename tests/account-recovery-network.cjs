const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: connect } = require('socket.io-client');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-recovery-network-'));
const emails = [], sockets = [];
let io;
require('../server/recovery-email.cjs').createRecoveryMailer = () => ({ enabled: true, send: async message => emails.push(message) });
const once = (socket, event) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout: ${event}`)), 5000);
    socket.once(event, value => { clearTimeout(timer); resolve(value); });
});
const request = (socket, event, payload) => new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, payload, (error, value) => error ? reject(error) : resolve(value));
});
(async () => {
    Object.assign(process.env, { NODE_ENV: 'test', VW_ACCOUNTS_FILE: path.join(directory, 'accounts.json'), VW_PORT: '0' });
    ({ io } = require('../server/index.cjs'));
    const origin = `http://localhost:${io.httpServer.address().port}`;
    const client = auth => {
        const socket = connect(origin, { auth, transports: ['websocket'], reconnection: false }); sockets.push(socket); return socket;
    };
    const account = client({ account: true }); await once(account, 'connect');
    const payload = { legalConsent: acceptedRegistrationConsent, username: 'RecoveryNet', password: 'network-old-password', birthDate: '2000-01-01', email: 'network@example.com' };
    const missingDate = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, ...payload, birthDate: undefined });
    assert.equal(missingDate.ok, false);
    const auth = await request(account, 'auth:register', payload); assert.equal(auth.ok, true);
    assert.equal((await request(account, 'auth:checkName', { username: 'recoverynet' })).available, false);
    assert.equal((await request(account, 'auth:checkName', { username: 'FreeName' })).available, true);
    assert.equal((await request(account, 'auth:checkName', { username: 'Fuck123' })).ok, false);
    assert.equal((await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, ...payload, username: 'Fuuuck' })).ok, false);
    assert.ok(!('birthDate' in auth.user) && !('email' in auth.user));
    const world = client({ token: auth.token, room: 'Shop' }); await once(world, 'currentPlayers');
    const reset = await request(account, 'auth:recoveryRequest', { username: payload.username, email: payload.email });
    assert.equal(reset.ok, true);
    for (let i = 0; i < 50 && !emails.length; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(emails.length, 1);
    assert.equal((await request(account, 'auth:recoveryComplete', { resetToken: reset.challengeId, password: 'network-new-password', confirm: 'network-new-password' })).ok, false);
    const verified = await request(account, 'auth:recoveryVerify', { challengeId: reset.challengeId, code: emails[0].code });
    assert.equal(verified.ok, true);
    const revoked = once(world, 'authRequired');
    const disconnected = once(world, 'disconnect');
    const completed = await request(account, 'auth:recoveryComplete', { resetToken: verified.resetToken, password: 'network-new-password', confirm: 'network-new-password' });
    assert.equal(completed.ok, true); await revoked; await disconnected;
    assert.equal((await request(account, 'auth:resume', auth.token)).ok, false);
    assert.equal((await request(account, 'auth:login', { username: payload.username, password: payload.password })).ok, false);
    assert.equal((await request(account, 'auth:login', { username: payload.username, password: 'network-new-password' })).ok, true);
    assert.equal((await request(account, 'auth:recoveryVerify', { challengeId: reset.challengeId, code: emails[0].code })).ok, false);
    console.log('PASS: real recovery socket flow, required birth date, private data, verification gate, active game disconnection, revoked sessions and new-password login');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    sockets.forEach(socket => socket.disconnect());
    if (io) await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
