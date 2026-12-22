const assert = require('node:assert/strict');
const { compareItems } = require('../shared/item-order.js');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const catalog = buildCatalog();
const hairIds = new Set(require('../server/hair-catalog.json'));
const shopHair = catalog.items.filter(item => hairIds.has(item.id)).sort(compareItems);
assert.ok(shopHair.slice(0, 3).every(item => item.id.startsWith('hair/long-hair-with-bangs--')));
assert.ok(shopHair.slice(3, 6).every(item => item.id.startsWith('hair/boy-messy-hair-1--')));
for (const slot of new Set(catalog.items.map(item => item.slot))) {
    const items = catalog.items.filter(item => item.slot === slot).sort(compareItems);
    const closed = new Set(); let previous;
    for (const item of items) {
        const group = item.sortGroup || item.sourceItem || item.id;
        if (previous !== group) {
            assert.ok(!closed.has(group), `Split item family: ${group}`);
            if (previous) closed.add(previous);
            previous = group;
        }
    }
}
for (const id of ['black-shirt', 'blue-shirt', 'green-shirt', 'red-shirt', 'red-shirt--gray', 'red-shirt--pink']) {
    assert.equal(catalog.items.find(item => item.id === `shirt/${id}`).sortGroup, 'shirt/classic-shirt');
}
assert.notEqual(catalog.items.find(item => item.id === 'shirt/simple-red-shirt--gray').sortGroup, 'shirt/classic-shirt');
const body = catalog.items.filter(item => item.slot === 'bodyColor').sort(compareItems);
assert.deepEqual(body.map(item => item.order), body.map(item => item.order).toSorted((a, b) => a - b));
console.log('PASS: contiguous clothing families across every category, classic shirt colors grouped, body color order retained');
