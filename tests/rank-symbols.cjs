const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {rankSymbol,rankSymbolSheets,rankSymbolDisplaySize}=require('../shared/rank-symbol.js');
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
const context=vm.createContext({rankSymbol,rankSymbolDisplaySize});vm.runInContext(source,context);
const data=new Map();
const badge={getData:key=>data.get(key),setData(key,value){data.set(key,value);return this;},
    setTexture(key,frame){const sheet=rankSymbolSheets.find(s=>s.texture===key);this.texture=key;this.frame=frame;this.width=sheet.frameWidth;this.height=sheet.frameHeight;return this;},
    setScale(scale){this.scale=scale;return this;}};
context.setRankBadge(badge,8,96);
context.setRankBadge(badge,9,96);
assert.equal(badge.texture,'levels-symbols2');assert.equal(badge.frame,0);
assert.equal(badge.width*badge.scale/badge.height/badge.scale,56/58);
assert.ok(Math.abs(54*badge.scale-96*48/50*1.25)<.00001,'Visible rank 9 is twenty-five percent taller than rank 8');
for(const size of [80,96,184]) assert.ok(Math.abs(rankSymbolDisplaySize(9,size)*54/58/(size*48/50)-1.25)<.00001);
badge.scale*=1.05;const pulsing=badge.scale;context.setRankBadge(badge,9,96);
assert.equal(badge.scale,pulsing,'Repeated card refresh does not restart the pulse');
console.log('PASS: nine native rank frames, second-sheet offset, future frames, correct aspect ratio and stable pulse during refresh');
