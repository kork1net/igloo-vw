const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const { Inventories } = require('../server/inventory.cjs');
const { catalogAllowedInRoom } = require('../shared/shop-access.js');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-wizard-shop-'));
try {
    const catalog = buildCatalog(), inventory = new Inventories(directory);
    const user = { id: 'wizard-shop-test', username: 'WizardShop' };
    assert.throws(() => inventory.purchase(user, 'hat/wizard-hat', catalog, 'wizard'), /מספיק מטבעות/);
    assert.equal(inventory.load(user).currency, 100);
    inventory.persist(user, { ...inventory.load(user), currency: 10000 });
    const stock = inventory.shopCatalog(catalog, 'wizard');
    assert.equal(stock.length, 20); assert.equal(new Set(stock.map(item => item.id)).size, 20);
    for (const prefix of ['hat/wizard-hat', 'shirt/wizard-torso', 'accessory/red-eyes', 'hands/BlueWand']) {
        assert.equal(stock.filter(item => item.id === prefix || item.id.startsWith(prefix + '--')).length, 5);
    }
    for (const item of stock) {
        assert.equal(item.price, 500);
        assert.ok(!item.id.endsWith('--dark'));
        inventory.purchase(user, item.id, catalog, 'wizard');
    }
    assert.equal(inventory.load(user).currency, 0);
    assert.ok(stock.every(item => inventory.snapshot(user, catalog).items.includes(item.id)));
    for (const item of catalog.items.filter(item => item.id.endsWith('--dark'))) {
        assert.throws(() => inventory.purchase(user, item.id, catalog, 'wizard'));
    }
    assert.equal(new Inventories(directory).load(user).currency, 0);
    assert.equal(catalogAllowedInRoom('IglooInterior', 'wizard'), true);
    for (const room of ['Game', 'Shop', 'Cafe', 'IglooCenter']) assert.equal(catalogAllowedInRoom(room, 'wizard'), false);
    assert.equal(catalogAllowedInRoom('IglooInterior', 'main'), false);
    assert.equal(catalogAllowedInRoom('Shop', 'main'), true);
    assert.equal(catalogAllowedInRoom('IglooInterior', 'exclusive'), true);
    console.log('PASS: five complete wizard sets, prices, purchases/persistence, dark-set exclusion and room restrictions');
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
