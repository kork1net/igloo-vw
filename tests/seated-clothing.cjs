const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../src/game/items/SeatedClothing.js'), 'utf8').replace(/export /g, '');
const document = { createElement() {
    return { width: 0, height: 0, getContext() {
        const canvas = this;
        return {
            drawImage(image) { this.image = image; },
            getImageData() { return { data: this.image.pixels }; },
            createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
            putImageData(image) { canvas.pixels = image.data; }
        };
    } };
} };
const context = vm.createContext({ document }); vm.runInContext(source, context);
const textures = new Map();
const scene = { textures: {
    exists: key => textures.has(key),
    get: key => ({ getSourceImage: () => textures.get(key) }),
    addSpriteSheet: (key, canvas) => textures.set(key, canvas)
} };
function sheet(key, top, bottom) {
    const image = { width: 448, height: 78, pixels: new Uint8ClampedArray(448 * 78 * 4) };
    for (let d = 0; d < 7; d++) for (let y = top; y <= bottom; y++) for (let x = 0; x < 64; x++) {
        image.pixels.set([d + 1, y, x, 255], (y * 448 + d * 64 + x) * 4);
    }
    textures.set(key, image);
}
const item = slot => ({ slot, frameWidth: 64, frameHeight: 78 });
const pixel = (key, d, x, y) => {
    const index = (y * 448 + d * 64 + x) * 4;
    return [...textures.get(key).pixels.slice(index, index + 4)];
};
sheet('pants', 56, 65); sheet('shoes', 64, 71); sheet('player-sit', 0, 69);
textures.get('player-sit').pixels[(69 * 448 + 64 + 19) * 4 + 3] = 0;
const pants = context.getSeatedClothingTexture(scene, 'pants', item('pants'), true);
const bare = context.getSeatedClothingTexture(scene, 'pants', item('pants'), false);
const shoes = context.getSeatedClothingTexture(scene, 'shoes', item('shoes'), true);
for (let y = 0; y < 78; y++) for (let x = 0; x < 64; x++) {
    assert.equal(pixel(shoes, 1, x, y)[3], 0, 'Back-facing shoes are hidden');
    if (y >= 70) assert.equal(pixel(pants, 1, x, y)[3], 0, 'Back-facing trousers end at the last seated body row');
    for (let d = 0; d < 7; d++) {
        const p = pixel(shoes, d, x, y);
        if (p[3] && d !== 0) assert.equal(p[0], d + 1, 'No pixels leak across direction frames');
    }
}
for (let y = 59; y <= 69; y++) assert.equal(pixel(shoes, 0, 24, y)[3], 255, 'Front sole covers the full knee height');
assert.equal(pixel(pants, 1, 24, 69)[3], 255, 'Rear trouser hem reaches the seated body bottom');
assert.equal(pixel(pants, 1, 19, 69)[3], 0, 'Rear trouser hem respects the exact body silhouette');
assert.equal(pixel(pants, 0, 24, 65)[3], 0);
for (let y = 0; y < 78; y++) for (let x = 0; x < 64; x++) {
    const centrePiece = y >= 62 && y <= 64 && x === 32;
    assert.equal(pixel(bare, 0, x, y)[3], centrePiece ? 255 : 0, 'Only three inner trouser pixels show without covering knee outlines');
    for (const direction of [1,4,5,6]) {
        assert.deepEqual(pixel(bare, direction, x, y), pixel(pants, direction, x, y), 'Removing shoes changes only the front trouser pose');
    }
}
assert.deepEqual(pixel(shoes, 6, 40, 64).slice(0, 2), [7, 71], 'Side-facing toe projects forward');
assert.equal(pixel(shoes, 6, 30, 64)[3], 0, 'Shoes do not cover the hip');
assert.equal(pixel(shoes, 6, 35, 58)[3], 255, 'Side shoe upper edge rises one pixel to match the reference');
assert.equal(pixel(shoes, 6, 35, 57)[3], 0, 'Side shoe grows only one pixel upward');
assert.equal(pixel(shoes, 6, 35, 69)[3], 255, 'Side shoe retains its original sole baseline');
assert.equal(pixel(shoes, 6, 35, 70)[3], 0, 'Side shoe does not extend downward');
// The input's transparent arm cutout used to create a gap after folding.
const gapImage = textures.get('pants');
for (let x = 22; x <= 29; x++) gapImage.pixels[(59 * 448 + 6 * 64 + x) * 4 + 3] = 0;
textures.set('gapped-pants', gapImage);
const filled = context.getSeatedClothingTexture(scene, 'gapped-pants', item('pants'), true);
for (let y = 59; y <= 69; y++) for (let x = 19; x <= 34; x++) {
    assert.equal(pixel(filled, 6, x, y)[3], 255, 'Folded hip and thigh have no transparent pinholes');
}
// Detect the coloured upper rather than white laces or the dark outline.
function shoeColors(entries) {
    const pixels = new Uint8ClampedArray(64 * 78 * 4); let index = 55 * 64 * 4;
    for (const [rgb, count] of entries) for (let i = 0; i < count; i++, index += 4) pixels.set([...rgb, 255], index);
    return context.shoeSoleColor(pixels, 64, 64, 78);
}
for (const [dark, base, light] of [
    [[85, 16, 16], [172, 50, 50], [215, 107, 107]],
    [[16, 39, 85], [50, 91, 172], [107, 143, 215]],
    [[23, 28, 39], [48, 53, 65], [74, 82, 97]],
    [[69, 69, 69], [105, 105, 105], [125, 125, 125]]
]) {
    const detected = shoeColors([[dark, 70], [base, 44], [light, 30], [[255, 255, 255], 58]]);
    assert.deepEqual(Array.from(detected), base, 'Sole inherits the shoe upper colour');
    const surface = Array.from(context.seatedSolePixel(detected, 24, 61));
    const tread = Array.from(context.seatedSolePixel(detected, 24, 62));
    assert.deepEqual(surface, [...base, 255]);
    assert.ok(tread.slice(0, 3).every((channel, i) => channel < surface[i]), 'Tread stripes are darker than the sole');
}
for (const d of [2, 3]) {
    const pieces = context.seatedLegProjections(d, 'pants');
    assert.equal(pieces.length, 2, 'Each front-diagonal leg has its own perspective');
    assert.equal(Math.abs(pieces[0].across[1]), Math.abs(pieces[1].across[1]), 'Both diagonal feet keep the same full height');
    const longFoot = pieces[d === 2 ? 1 : 0];
    assert.equal(Math.abs(longFoot.across[1]), 10, 'The corrected foot keeps ten pixels of height');
    assert.equal(Math.abs(longFoot.along[0]), 11, 'The corrected shoe uses a compact leg projection, not a stretched twenty-pixel one');
    const x = d === 2 ? 29 : 30;
    for (let y = 60; y <= 69; y++) {
        assert.equal(pixel(shoes, d, x, y)[3], 255, 'Diagonal shoe fills the tall toe');
        assert.equal(pixel(pants, d, x, y)[3], 0, 'Trouser cuff does not hide the top of the bare toe');
        const left = y < 65 ? d === 2 ? 24 : 22 : d === 2 ? 24 : 16;
        const right = y < 65 ? d === 2 ? 37 : 35 : d === 2 ? 43 : 35;
        const exposed = Array.from({length:right-left+1},(_,i)=>left+i).filter(x=>pixel(bare,d,x,y)[3]===0);
        assert.deepEqual(exposed,[28,29,30,31],'Bare diagonal foot matches the four skin columns of the other foot');
    }
    const farLeft = d === 2 ? 24 : 16;
    for (let y = 60; y <= 69; y++) {
        const shoeXs = Array.from({length:20}, (_,i)=>farLeft+i).filter(x=>pixel(shoes,d,x,y)[3]);
        assert.ok(shoeXs.length<=7, 'The corrected shoe is never flattened into a wide strip');
    }
    for (let y = 70; y < 78; y++) for (let x = 0; x < 64; x++) assert.equal(pixel(shoes, d, x, y)[3], 0, 'Shoes never extend the authored feet downward');
}
for (const d of [4, 5]) {
    assert.equal(context.seatedLegProjections(d, 'shoes').length, 1);
    assert.equal(context.seatedLegProjections(d, 'pants').length, 2);
    for (let y = 0; y < 78; y++) for (let x = 0; x < 64; x++) {
        const toe = d === 4 ? x >= 42 && x <= 43 : x >= 12 && x <= 13;
        assert.equal(pixel(shoes,d,x,y)[3],toe&&y>=65&&y<=69?255:0,'Rear view shows only a narrow shoe tip');
        if(y<65) {
            const sy=y-6;
            const expected=sy>=56&&sy<=65?[d+1,sy,x,255]:[0,0,0,0];
            assert.deepEqual(pixel(pants,d,x,y),expected,'Rear trouser waist stays unchanged');
        }
    }
    for(let y=65;y<=69;y++)for(const x of d===4?[20,25,30,35,40]:[15,20,25,30,35]) {
        assert.equal(pixel(pants,d,x,y)[3],255,'Trousers cover the seated legs down to the hem');
    }
}
// Gray footwear has six source rows, sneakers eight. Both must fill their
// complete toe opening rather than projecting two transparent rows as a gap.
sheet('short-shoes',64,69);
const shortShoes=context.getSeatedClothingTexture(scene,'short-shoes',item('shoes'),true);
for(const d of [2,3]) {
    const spans=d===2?[[13,19],[27,33]]:[[26,32],[40,46]];
    for(const [left,right] of spans)for(let y=59;y<=69;y++)for(let x=left;x<=right;x++) {
        assert.equal(pixel(shortShoes,d,x,y)[3],255,'Short gray shoes fill the full opening and rise one pixel');
        assert.equal(pixel(shoes,d,x,y)[3],255,'Sneakers keep the same fitted toe silhouette');
    }
}
sheet('torso', 0, 77);
for (const slot of ['shirt', 'jacket']) {
    textures.set(slot, textures.get('torso'));
    const fitted = context.getSeatedClothingTexture(scene, slot, item(slot), false);
    for (const d of [0, 2, 3]) {
        for (let y = 59; y <= 69; y++) for (let x = 0; x < 64; x++) {
            if (context.seatedLegPixel(d, x, y)) {
                assert.equal(pixel(fitted, d, x, y)[3], 0, 'Shirt and jacket cannot cover either seated leg');
            }
        }
    }
    assert.equal(pixel(fitted, 2, 30, 54)[3], 255, 'Clipping preserves the upper shirt');
}
const count = textures.size;
assert.equal(context.getSeatedClothingTexture(scene, 'pants', item('pants'), true), pants);
assert.equal(textures.size, count, 'Pose sheets are cached, not rebuilt every frame');
console.log('PASS: direction-specific sitting, rotated legs, front soles, hidden rear feet, no bare-knee stripe, exact palette pixels and cached sheets');
