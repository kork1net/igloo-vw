const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {rankSymbol,rankSymbolSheets,rankSymbolDisplaySize,rankSymbolViewport}=require('../shared/rank-symbol.js');
const {maxLevel}=require('../shared/rank-settings.json');
assert.deepEqual(rankSymbol(8),{texture:'levels-symbols',frame:7});
assert.deepEqual(rankSymbol(9),{texture:'levels-symbols2',frame:0});
assert.deepEqual(rankSymbol(10),{texture:'levels-symbols2',frame:1},'Future symbols continue left to right in the second sheet');
for(let level=1;level<=maxLevel;level++) {
    const symbol=rankSymbol(level),sheet=rankSymbolSheets.find(sheet=>sheet.texture===symbol.texture);
    const png=fs.readFileSync(path.join(__dirname,'../public',sheet.path));
    const frames=Math.floor(png.readUInt32BE(16)/sheet.frameWidth)*Math.floor(png.readUInt32BE(20)/sheet.frameHeight);
    assert.ok(symbol.frame<frames,'Every unlocked rank has a complete native frame: '+level);
}
const source=fs.readFileSync(require.resolve('../src/game/ui/RankBadge.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export /g,'');
const context=vm.createContext({rankSymbol,rankSymbolDisplaySize,rankSymbolViewport});vm.runInContext(source,context);
const data=new Map();
const badge={getData:key=>data.get(key),setData(key,value){data.set(key,value);return this;},
    setTexture(key,frame){const sheet=rankSymbolSheets.find(s=>s.texture===key);this.texture=key;this.frame=frame;this.width=sheet.frameWidth;this.height=sheet.frameHeight;return this;},
    setCrop(x,y,width,height){this.crop={x,y,width,height};return this;},
    setOrigin(x,y){this.originX=x;this.originY=y;return this;},
    setScale(scale){this.scale=scale;return this;}};
context.setRankBadge(badge,8,96);
context.setRankBadge(badge,9,96);
assert.equal(badge.texture,'levels-symbols2');assert.equal(badge.frame,0);
assert.equal(badge.crop.width/badge.crop.height,56/58);
assert.deepEqual(badge.crop,{x:6,y:6,width:56,height:58});
assert.equal(badge.originX*badge.width,34);assert.equal(badge.originY*badge.height,35);
assert.ok(Math.abs(54*badge.scale-96*48/50*1.25)<.00001,'Visible rank 9 is twenty-five percent taller than rank 8');
for(const size of [80,96,184]) assert.ok(Math.abs(rankSymbolDisplaySize(9,size)*54/58/(size*48/50)-1.25)<.00001);
badge.scale*=1.05;const pulsing=badge.scale;context.setRankBadge(badge,9,96);
assert.equal(badge.scale,pulsing,'Repeated card refresh does not restart the pulse');
context.setRankBadge(badge,10,96);
assert.equal(badge.frame,1);assert.deepEqual(badge.crop,{x:0,y:0,width:69,height:72});
context.setRankBadge(badge,9,96);
assert.ok(Math.abs(badge.scale-96*48/50*1.25/54)<.00001,'Larger atlas cells do not change the old rank-nine scale');
console.log('PASS: ten rank frames, enlarged atlas cells, unchanged rank-nine crop/center/scale and stable pulse');
