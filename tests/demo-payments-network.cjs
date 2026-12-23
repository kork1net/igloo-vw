// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { io: connect } = require('socket.io-client');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-demo-network-'));
process.env.VW_ACCOUNTS_FILE = path.join(directory, 'accounts.json');
process.env.VW_PORT = '0';
const { io } = require('../server/index.cjs');
const clients = [];
const client = auth => {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, {
        auth, reconnection: false, transports: ['websocket']
    });
    clients.push(socket); return socket;
};
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout: ${name}`)), 4000);
    socket.once(name, result => { clearTimeout(timer); resolve(result); });
});
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(4000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
(async () => {
    const account = client({ account: true }); await event(account, 'connect');
    const first = await request(account, 'auth:register', { birthDate: '2000-01-01', username: 'DemoBuyer', password: 'test-password-123' });
    const second = await request(account, 'auth:register', { birthDate: '2000-01-01', username: 'DemoOther', password: 'test-password-123' });
    const buyer = client({ token: first.token, room: 'Game' }); await event(buyer, 'currentPlayers');
    const other = client({ token: second.token, room: 'Cafe' }); await event(other, 'currentPlayers');
    const listed = await request(buyer, 'payments:catalog', {});
    assert.equal(listed.ok, true);
    const created = await request(buyer, 'payments:create', { id: 'network-demo-001', packageId: listed.payments.packages[0].id });
    assert.equal(created.ok, true);
    assert.equal((await request(other, 'payments:simulate', { id: created.transaction.id, outcome: 'completed' })).ok, false);
    const paid = await request(buyer, 'payments:simulate', { id: created.transaction.id, outcome: 'completed' });
    assert.equal(paid.ok, true);
    assert.equal(paid.payments.balance, created.transaction.coins);
    assert.equal(paid.inventory.superCoins, 0);
    assert.equal(paid.inventory.currency, first.inventory.currency);
    buyer.disconnect();
    const resumed = client({ token: first.token, room: 'Shop' }); await event(resumed, 'currentPlayers');
    const retried = await request(resumed, 'payments:simulate', { id: created.transaction.id, outcome: 'completed' });
    assert.equal(retried.payments.balance, created.transaction.coins);
    assert.equal(retried.payments.transactions.length, 1);
    console.log('PASS: authenticated demo endpoints, ownership, room independence, reconnect retries and real-wallet isolation');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
