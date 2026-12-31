const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Inventories } = require('../server/inventory.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const { catalogAllowedInRoom, balloonCatalogEndsAt } = require('../shared/shop-access.js');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-balloon-shop-'));
const originalNow = Date.now;
let clock = balloonCatalogEndsAt - 1;
Date.now = () => clock;
try {
    assert.equal(balloonCatalogEndsAt, Date.parse(require('../shared/new-year-gift.json').endsAt));
    const catalog = buildCatalog(), inventory = new Inventories(directory);
    const user = { id: 'balloon-shop-test', username: 'BalloonShop' };
    inventory.persist(user, { ...inventory.load(user), currency: 500, superCoins: 4 });
    const stock = inventory.shopCatalog(catalog, 'balloons');
    assert.equal(stock.length, 4);
    assert.ok(!stock.some(item => item.id === 'hands/2027balloon' || item.id.endsWith('--rainbow')));
    assert.equal(catalogAllowedInRoom('Game', 'balloons'), true);
    for (const room of ['Shop', 'Cafe', 'IglooCenter', 'IglooInterior']) assert.equal(catalogAllowedInRoom(room, 'balloons'), false);
    assert.throws(() => inventory.purchase(user, 'hands/2027balloon', catalog, 'balloons'));
    assert.throws(() => inventory.purchase(user, 'hands/2027balloon--rainbow', catalog, 'balloons'));
    for (const item of stock) {
        assert.equal(item.price, 1); assert.equal(item.currency, 'superCoins');
        assert.equal(item.limitedUntil, balloonCatalogEndsAt);
        inventory.purchase(user, item.id, catalog, 'balloons');
        assert.equal(inventory.snapshot(user, catalog).quantities[item.id], 1);
    }
    assert.equal(inventory.load(user).superCoins, 0);
    assert.equal(inventory.load(user).currency, 500, 'Regular coins are never charged');
    assert.throws(() => inventory.purchase(user, stock[0].id, catalog, 'balloons'), error => error.code === 'INSUFFICIENT_FUNDS');
    clock = balloonCatalogEndsAt;
    inventory.persist(user, { ...inventory.load(user), superCoins: 10 });
    const before = inventory.load(user);
    assert.equal(catalogAllowedInRoom('Game', 'balloons'), false);
    assert.deepEqual(inventory.shopCatalog(catalog, 'balloons'), []);
    assert.throws(() => inventory.purchase(user, stock[0].id, catalog, 'balloons'));
    assert.deepEqual(inventory.load(user), before, 'An expired catalog cannot charge or deliver items');
    assert.equal(new Inventories(directory).load(user).quantities[stock[0].id], 1);
    console.log('PASS: four limited balloon variants, one super coin each, excluded gift/rainbow, room gating, insufficient balance, exact Israel expiry and durable purchases');
} finally { Date.now = originalNow; fs.rmSync(directory, { recursive: true, force: true }); }
