const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Inventories } = require('../server/inventory.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-super-coins-'));
try {
    const catalog = buildCatalog(), store = new Inventories(directory);
    const user = { id: 'super-test', username: 'SuperTest', isAdmin: false };
    assert.equal(store.snapshot(user, catalog).superCoins, 0);
    const legacy = { ...store.load(user), currency: 1000 };
    delete legacy.superCoins;
    store.persist(user, legacy);
    assert.equal(store.snapshot(user, catalog).superCoins, 0);
    const offers = store.shopCatalog(catalog, 'exclusive');
    assert.equal(offers.length, 3);
    assert.ok(offers.every(offer => offer.price === 10 && offer.currency === 'superCoins'));
    assert.throws(() => store.purchase(user, offers[0].id, catalog, 'exclusive'),
        error => error.code === 'INSUFFICIENT_FUNDS');
    assert.equal(store.snapshot(user, catalog).currency, 1000);
    assert.ok(!store.snapshot(user, catalog).items.includes(offers[0].id));
    const admin = { id: 'super-admin', username: 'Admin', isAdmin: true };
    const grant = { id: 'super-grant-test', kind: 'superCoins', amount: 10 };
    assert.throws(() => store.grant(user, user, grant));
    store.grant(user, admin, grant);
    store.grant(user, admin, grant);
    assert.equal(store.snapshot(user, catalog).superCoins, 10);
    assert.equal(store.snapshot(user, catalog).currency, 1000);
    assert.equal(store.snapshot(user, catalog).adminGifts[0].superCoins, 10);
    const originalPersist = store.persist;
    store.persist = () => { throw new Error('disk failure'); };
    assert.throws(() => store.purchase(user, offers[0].id, catalog, 'exclusive'), /disk failure/);
    assert.equal(store.snapshot(user, catalog).superCoins, 10);
    store.persist = originalPersist;
    store.purchase(user, offers[0].id, catalog, 'exclusive');
    const saved = new Inventories(directory).snapshot(user, catalog);
    assert.equal(saved.superCoins, 0);
    assert.equal(saved.currency, 1000);
    assert.ok(saved.items.includes(offers[0].id));
    assert.throws(() => store.purchase(user, offers[1].id, catalog, 'main'));
    const ordinary = store.shopCatalog(catalog, 'main')[0];
    store.purchase(user, ordinary.id, catalog, 'main');
    assert.equal(store.snapshot(user, catalog).superCoins, 0);
    assert.equal(store.snapshot(user, catalog).currency, 1000 - ordinary.price);
    store.grant(user, admin, { id: 'super-remove-test', kind: 'superCoins', amount: 100, operation: 'remove' });
    assert.equal(store.snapshot(user, catalog).superCoins, 0);
    assert.equal(store.load(user).adminGrants.at(-1).acknowledged, true);
    console.log('PASS: legacy/default balance, exclusive pricing, currency isolation, persistence and rollback');
} finally {
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected test directory');
    fs.rmSync(directory, { recursive: true, force: true });
}
