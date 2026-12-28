const assert = require('node:assert/strict');
const { worldMapSize, worldMapRegions, worldMapLocations, mapRegionState, mapRegionBounds } = require('../shared/world-map.js');
const rooms = require('../shared/rooms.json');
assert.deepEqual(worldMapSize,{width:617,height:368});
assert.equal(worldMapRegions.length,8);
assert.deepEqual(worldMapRegions.filter(region=>!region.room).map(region=>region.id),['mountains','camp','harbor']);
for(const region of worldMapRegions){
    const bounds=mapRegionBounds(region);assert.ok(bounds.width>0&&bounds.height>0);
    assert.ok(region.points.every(([x,y])=>x>=0&&x<=617&&y>=0&&y<=368));
    if(region.room){assert.ok(rooms.includes(region.room));assert.equal(mapRegionState(region,{isAdmin:true}),'available');assert.equal(mapRegionState(region,{isAdmin:true},region.room),'current');}
    else assert.equal(mapRegionState(region,{isAdmin:true}),'coming-soon');
}
for(const room of rooms){const pin=worldMapLocations[room];assert.ok(pin&&pin.x>0&&pin.x<617&&pin.y>0&&pin.y<368);}
assert.equal(mapRegionState(worldMapRegions.find(r=>r.id==='cafe'),{}),'available');
assert.equal(mapRegionState(worldMapRegions.find(r=>r.id==='shop'),{}),'available');
assert.equal(mapRegionState(worldMapRegions.find(r=>r.id==='heart'),{}),'available');
assert.equal(mapRegionState(worldMapRegions.find(r=>r.id==='igloo'),{isModerator:true}),'available');
console.log('PASS: all five live rooms, three future regions, artwork geometry, room markers and existing access permissions');
