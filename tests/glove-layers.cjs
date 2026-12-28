const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const catalog = require('../src/game/items/catalog.generated.json');
const code = fs.readFileSync('src/game/items/Clothing.js', 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
const ClothingLayers = vm.runInNewContext(code + '\nClothingLayers', {
    catalog, createPlayerBlink: () => null, hasCrystalEffect: () => false,
    createHandheldGlow: () => null, getHandheldTexture: (_, item) => item.texture
});
const children = [];
const container = {
    add(sprite) { children.push(sprite); },
    bringToTop(sprite) { children.splice(children.indexOf(sprite), 1); children.push(sprite); }
};
const scene = {
    game: { renderer: { gl: false } }, textures: { exists: () => true },
    add: { sprite(x, y, texture) {
        return {
            texture: { key: texture },
            setOrigin() { return this; }, setScale() { return this; },
            setTint() { return this; }, setVisible() { return this; },
            setTexture(key) { this.texture.key = key; return this; },
            setFrame() { return this; }, setFlipX() { return this; }
        };
    } }
};
const layers = new ClothingLayers(scene, container);
for (const item of catalog.items.filter(item => (item.sourceItem || item.id) === 'hands/winter-gloves')) {
    for (const shirt of ['shirt/winter-sweater', 'shirt/simple-red-shirt']) {
        layers.setEquipment({ hands: item.id });
        layers.setEquipment({ hands: item.id, shirt });
        layers.update(0);
        assert.ok(children.indexOf(layers.sprites.get('hands')) < children.indexOf(layers.sprites.get('shirt')), item.id);
    }
}
layers.setEquipment({ hands: 'hands/box-hold', shirt: 'shirt/winter-sweater' });
assert.ok(children.indexOf(layers.sprites.get('hands')) > children.indexOf(layers.sprites.get('shirt')));
console.log('PASS: all glove colors stay below shirts regardless of equip order; other hand items stay above');
