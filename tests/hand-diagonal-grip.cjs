const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const layout = require('../shared/hand-layout.json');
const source = fs.readFileSync(require.resolve('../src/game/items/ExpandedHandSheet.js'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
const canvases = [];
const document = { createElement() {
    const canvas = { draws: [], getContext() { return {
        save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
        translate(x,y) { this.position = [x,y]; }, scale() {},
        drawImage(image) { this.image = image; if (this.position) canvas.draws.push(this.position); },
        getImageData() { return {data:this.image.pixels}; }
    }; } };
    canvases.push(canvas); return canvas;
} };
const context = vm.createContext({ layout, document });
vm.runInContext(source,context);
function body(row) {
    const pixels = new Uint8ClampedArray(448*78*4);
    for(let direction=0;direction<7;direction++) for(let x=10;x<=54;x++) {
        const index=(row*448+direction*64+x)*4;
        pixels.fill(255,index,index+4);
    }
    return {width:448,height:78,pixels};
}
const idle=body(57),walk=body(50),frames=Array.from({length:7},(_,i)=>({cutX:i*64,cutY:0}));
for(const id of ['hands/flashlight','hands/notebook','hands/compass']) {
    context.item={id};
    const grip=vm.runInContext('diagonalGrip(item)',context);
    const first=context.createExpandedHandSheet({},idle,frames,idle,frames[0],grip);
    const next=context.createExpandedHandSheet({},walk,frames,idle,frames[0],grip);
    for(const direction of [2,3]) assert.deepEqual(next.draws[direction],first.draws[direction],id+' stays fixed while walking');
    const unadjusted=context.createExpandedHandSheet({},idle,frames,idle,frames[0]);
    assert.equal(first.draws[2][0],unadjusted.draws[2][0]-3);
    assert.equal(first.draws[3][0],unadjusted.draws[3][0]+3);
}
console.log('PASS: notebook, flashlight and compass diagonal grips stay fixed through walk animation and sit farther outward');
