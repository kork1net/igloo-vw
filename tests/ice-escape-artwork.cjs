const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const image = fs.readFileSync('public/assets/ui/IceEscapeSheet.png');
assert.equal(image.readUInt32BE(16), 46 * 7);
assert.equal(image.readUInt32BE(20), 41);
const source = {};
const createIceEscapeArtwork = vm.runInNewContext(
    fs.readFileSync('src/game/minigames/IceEscapeArtwork.js', 'utf8').replace('export ', '') + '\ncreateIceEscapeArtwork', {
        document: { createElement() {
            const canvas = { calls: [] };
            const context = {
                drawImage(...args) { canvas.calls.push(args); },
                fillRect() { canvas.shade = this.fillStyle; canvas.composite = this.globalCompositeOperation; }
            };
            canvas.getContext = () => context;
            return canvas;
        } }
    });
const artwork = createIceEscapeArtwork(source);
let call;
const target = { drawImage(...args) { call = args; } };
for (let stage = 0; stage < 5; stage++) {
    artwork.tile(target, 100, 200, stage / 5);
    assert.equal(call[0].calls[0][1], stage * 46);
    assert.equal(call[0].composite, 'source-atop', 'Darkening preserves transparent sprite edges');
    assert.deepEqual(call.slice(1), [101, 204, 54, 48], 'Larger tiles stay centered within the unchanged 56px grid');
}
for (const index of [5, 6]) {
    artwork.pickup(target, index, 100, 100);
    assert.deepEqual(call.slice(1), [index * 46, 0, 46, 41, 77, 80, 46, 41]);
}
artwork.tile(target, 0, 0, .5, true);
assert.equal(call[0].shade, 'rgba(77,211,255,0.55)');
assert.equal(call[0].composite, 'source-atop', 'Frozen tint preserves transparent edges');
console.log('PASS: seven native sprite frames, five crack stages, transparent darkening and pickup crops');
