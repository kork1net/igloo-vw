const assert = require('node:assert/strict');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const catalog = buildCatalog();
assert.ok(catalog.items.every(item => !item.hue), 'Live clothing variants use exact pixel palettes instead of hue filters');
for (const base of ['hat/green-hat1', 'pants/blue-jeans', 'pants/blue-shorts', 'pants/training-pants', 'shirt/red-dress']) {
    for (const item of catalog.items.filter(item => item.sourceItem === base)) {
        assert.ok(item.palette && Object.keys(item.palette).length, item.id);
        const values = Object.values(item.palette);
        assert.equal(new Set(values).size, values.length, `${item.id} preserves distinct source shades`);
    }
}
console.log('PASS: all live clothing variants avoid hue filters; migrated palettes preserve distinct shades');
