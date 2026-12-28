const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { canAutoCompleteQuest } = require('../shared/quest-permissions.js');
const { Inventories } = require('../server/inventory.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
for (const username of ['Dummy','dummy','DUMMY']) assert.equal(canAutoCompleteQuest({username}),true);
for (const user of [null,{}, {username:'Dummy3'}, {username:'Other',isModerator:true}]) assert.equal(canAutoCompleteQuest(user),false);
assert.equal(canAutoCompleteQuest({username:'Admin',isAdmin:true}),true);
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-dummy-quest-'));
try {
    const store=new Inventories(directory), catalog=buildCatalog();
    const dummy={id:'dummy-test',username:'Dummy'};
    store.acceptQuest(dummy,'leo-welcome',catalog);
    store.claimQuest(dummy,'leo-welcome','meet-rani',catalog,true);
    store.claimQuest(dummy,'leo-welcome','first-purchase',catalog,true);
    assert.throws(()=>store.claimQuest(dummy,'leo-welcome','first-purchase',catalog,true));
    store.persist(dummy,{...store.load(dummy),rankingPoints:100});
    store.acceptQuest(dummy,'limit-first-alignment',catalog);
    store.claimQuest(dummy,'limit-first-alignment','stage-1',catalog,true);
    assert.equal(store.snapshot(dummy,catalog).quests['limit-first-alignment'].claimedSteps,1);
    assert.notEqual(store.snapshot(dummy,catalog).unlimitedItems,true);
    const other={id:'other',username:'Dummy3'};
    store.acceptQuest(other,'leo-welcome',catalog);
    assert.throws(()=>store.claimQuest(other,'leo-welcome','meet-rani',catalog,true));
    console.log('PASS: Dummy-only quest skip, tutorial and resident chains, ordinary inventory, duplicate and unauthorized denial');
} finally { fs.rmSync(directory,{recursive:true,force:true}); }
