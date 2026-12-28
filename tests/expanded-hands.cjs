const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { buildCatalog, normalizeEquipment } = require('../scripts/item-catalog.cjs');
const real = buildCatalog();
const wand = real.items.find(item => item.id === 'hands/BlueWand');
assert.deepEqual(wand.handheld, { layout: 'expanded' });
assert.equal(wand.frameWidth, 104); assert.equal(wand.frameHeight, 101);
assert.deepEqual(wand.walkTextures, {});
for (const color of ['red','green','purple','yellow']) {
    const variant=real.items.find(item=>item.id===`hands/BlueWand--${color}`);
    assert.ok(variant);
    assert.deepEqual(variant.handheld,wand.handheld);
    assert.equal(variant.texture,wand.texture);
    assert.equal(Object.keys(variant.palette).length,5,'Only gem colors are changed');
    assert.notEqual(variant.handEffect.color,wand.handEffect.color);
    assert.deepEqual(variant.handEffect.colors,wand.handEffect.colors.map(value=>
        parseInt(variant.palette['#'+value.toString(16).padStart(6,'0')].slice(1),16)));
}
for (const id of ['box-hold', 'coffee-cup', 'sofgania-choco', 'sofgania-riba']) {
    const item = real.items.find(item => item.id === `hands/${id}`);
    assert.equal(item.handheld, undefined, 'Existing hand sheet stays unchanged: ' + id);
    assert.equal(item.frameWidth, 64); assert.equal(item.frameHeight, 78);
}
assert.equal(normalizeEquipment({ hands: wand.id }, real).hands, wand.id);
const mainShop = require('../server/shop-catalog.json');
const economy = require('../server/economy.json');
for (const suffix of ['', '--blue', '--green', '--purple', '--black', '--gray']) {
    const id = 'hands/winter-gloves' + suffix;
    const gloves = real.items.find(item => item.id === id);
    assert.ok(gloves, id);
    assert.equal(gloves.handheld, undefined, 'Gloves keep their authored directional sheet');
    assert.deepEqual([gloves.frameWidth, gloves.frameHeight], [64, 78]);
    assert.equal(normalizeEquipment({ hands: id }, real).hands, id);
    assert.ok(mainShop.includes(id));
    assert.equal(economy.itemPrices[id], ['--black', '--gray'].includes(suffix) ? 55 : 35);
    if (suffix) assert.equal(Object.keys(gloves.palette).length, 5);
}
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-expanded-hands-'));
try {
    fs.mkdirSync(path.join(directory, 'hands'));
    const image = Buffer.alloc(24);
    Buffer.from('89504e470d0a1a0a', 'hex').copy(image);
    image.writeUInt32BE(525, 16); image.writeUInt32BE(103, 20);
    const filename = path.join(directory, 'hands/future-prop.png');
    const metadata = filename.slice(0, -4) + '.json';
    fs.writeFileSync(filename, image);
    assert.deepEqual(buildCatalog(directory).items[0].handheld, { layout: 'expanded' });
    fs.writeFileSync(metadata, JSON.stringify({ name: 'Future prop', variants: [{ id: 'gold', tint: '#ffdd66' }] }));
    const items = buildCatalog(directory).items;
    assert.equal(items.length, 2);
    for (const item of items) {
        assert.deepEqual(item.handheld, { layout: 'expanded' });
        assert.deepEqual([item.frameWidth, item.frameHeight], [104, 101]);
    }
    for (const value of [{ handSize: 44 }, { handGrip: { x: 0.5, y: 0.8 } }, { handMode: 'image' }]) {
        fs.writeFileSync(metadata, JSON.stringify(value));
        assert.throws(() => buildCatalog(directory), /authored front position|Invalid handMode/);
    }
    fs.writeFileSync(metadata, '{}');
    for (const [width,height] of [[26,59],[505,80],[467,101],[525,100]]) {
        image.writeUInt32BE(width,16);image.writeUInt32BE(height,20);fs.writeFileSync(filename,image);
        assert.throws(() => buildCatalog(directory), /Expanded hand sheet/, `${width}x${height}`);
    }
    image.writeUInt32BE(505,16);image.writeUInt32BE(80,20);fs.writeFileSync(filename,image);
    fs.writeFileSync(metadata, JSON.stringify({ handMode: 'sheet' }));
    fs.writeFileSync(filename.slice(0,-4)+'-walk-1.png',image);
    const legacy = buildCatalog(directory).items[0];
    assert.equal(legacy.handheld,undefined);
    assert.ok(legacy.walkTextures['player-walk-1']);
    fs.mkdirSync(path.join(directory,'shirt'));
    fs.writeFileSync(path.join(directory,'shirt/plain.png'),image);
    const shirt = buildCatalog(directory).items.find(item=>item.slot==='shirt');
    assert.equal(shirt.handheld,undefined);
    assert.deepEqual([shirt.frameWidth,shirt.frameHeight],[64,78]);
    console.log('PASS: expanded hand templates, fixed padding, legacy sheets, variants, slot isolation and invalid-format rejection');
} finally {
    assert.equal(path.dirname(directory),os.tmpdir());
    fs.rmSync(directory,{recursive:true,force:true});
}
