const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Inventories } = require('../server/inventory.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-demo-payments-'));
try {
    const store = new Inventories(directory);
    const user = { id: 'buyer', username: 'Buyer' }, other = { id: 'other', username: 'Other' };
    assert.equal(store.paymentView(user).mode, 'simulation');
    assert.equal(store.paymentView(user).balance, 0);
    const pack = store.paymentView(user).packages[0];
    const request = { id: 'payment-test-001', packageId: pack.id, coins: 999999, priceMinor: 1 };
    const pending = store.createDemoPayment(user, request);
    assert.equal(pending.coins, pack.coins);
    assert.equal(pending.priceMinor, pack.priceMinor);
    assert.equal(pending.status, 'pending');
    assert.deepEqual(store.createDemoPayment(user, request), pending);
    assert.equal(store.paymentView(user).transactions.length, 1);
    assert.throws(() => store.createDemoPayment(user, { ...request, packageId: 'large' }));
    assert.throws(() => store.createDemoPayment(user, { id: 'invalid', packageId: pack.id }));
    assert.throws(() => store.simulatePayment(other, { id: pending.id, outcome: 'completed' }));
    assert.throws(() => store.simulatePayment(user, { id: pending.id, outcome: 'arbitrary' }));
    const realBalance = store.load(user).superCoins;
    const regularBalance = store.load(user).currency;
    const originalPersist = store.persist;
    store.persist = () => { throw new Error('disk failure'); };
    assert.throws(() => store.simulatePayment(user, { id: pending.id, outcome: 'completed' }), /disk failure/);
    assert.equal(store.paymentView(user).balance, 0);
    assert.equal(store.paymentView(user).transactions[0].status, 'pending');
    store.persist = originalPersist;
    store.simulatePayment(user, { id: pending.id, outcome: 'completed' });
    const reopened = new Inventories(directory);
    reopened.simulatePayment(user, { id: pending.id, outcome: 'completed' });
    assert.equal(reopened.paymentView(user).balance, pack.coins);
    assert.equal(reopened.load(user).superCoins, realBalance);
    assert.equal(reopened.load(user).currency, regularBalance);
    assert.throws(() => reopened.simulatePayment(user, { id: pending.id, outcome: 'failed' }));
    for (const outcome of ['failed', 'cancelled']) {
        const transaction = reopened.createDemoPayment(user, { id: `payment-${outcome}`, packageId: pack.id });
        reopened.simulatePayment(user, { id: transaction.id, outcome });
        assert.throws(() => reopened.simulatePayment(user, { id: transaction.id, outcome: 'completed' }));
    }
    assert.equal(reopened.paymentView(user).balance, pack.coins);
    console.log('PASS: demo prices, ownership, durable transactions, idempotency, rollback, terminal states and isolated credit');
} finally {
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected directory');
    fs.rmSync(directory, { recursive: true, force: true });
}
