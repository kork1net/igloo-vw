const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({ isNativeApp: () => false });
vm.runInContext(fs.readFileSync('src/game/ui/MobileDisplay.js', 'utf8').replace(/^import .*;\r?\n/gm, '').replaceAll('export const ', 'const ').replaceAll('export function ', 'function '), context);
for (const [width, height] of [[390,844], [844,390], [360,640], [640,360], [430,932], [932,430]]) {
    const layout = context.mobileWorldLayout(width,height);
    assert.equal(layout.rotated,false);
    assert.equal(layout.needsLandscape,height>width);
    const shownWidth=layout.width*layout.scale,shownHeight=layout.height*layout.scale;
    assert.ok(Math.abs(shownWidth-(width-12))<.001);
    assert.ok(Math.abs(shownHeight-(height-12))<.001);
    assert.ok(layout.x>=0 && layout.y>=0);
    assert.ok(layout.width<=1280 && layout.height<=720);
    assert.ok(layout.uiZoom<=1 && layout.uiZoom>0);
    assert.equal(context.mobileCameraScroll(0,0,layout.y,720),-layout.y);
    assert.equal(context.mobileCameraScroll(720,0,layout.y,720),layout.y);
    assert.equal(context.mobileCameraScroll(360,layout.y,layout.y,720),0);
    assert.equal(context.mobileCameraScroll(380,0,layout.y,720),Math.min(20,layout.y));
}
console.log('PASS: landscape prompt, no CSS rotation, cover fit, bounded crop, independent UI scale and reachable world edges');
