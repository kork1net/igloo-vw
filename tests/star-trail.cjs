const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Inventories}=require('../server/inventory.cjs');
const {buildCatalog}=require('../scripts/item-catalog.cjs');
const {chains,views}=require('../server/resident-quests.cjs');
const spots=require('../shared/quest-find-spots.json');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-star-trail-'));
try {
    const definition=chains.find(chain=>chain.id==='limit-star-pages'),catalog=buildCatalog(),store=new Inventories(directory);
    assert.equal(definition.steps.length,7);
    assert.equal(new Set(definition.steps.map(step=>step.findSpot)).size,7);
    for(const step of definition.steps) {
        assert.equal(step.rule,'find');assert.equal(step.target,1);
        assert.equal(spots.find(spot=>spot.id===step.findSpot).art,'star-fragment');
    }
    assert.equal(definition.steps.at(-1).id,'stage-4');
    for(const saved of [
        {started:true,claimed:4},
        {started:true,claimedIds:['stage-1','stage-2','stage-3','stage-4']}
    ]) assert.equal(views({rankingPoints:4000,quests:{'limit-star-pages':saved}},{} )['limit-star-pages'].completed,true,'Completed former chain stays complete');
    for(const saved of [{started:true,claimed:3},{started:true,claimedIds:['stage-1','stage-2','stage-3']}]) {
        const view=views({rankingPoints:4000,quests:{'limit-star-pages':saved}},{} )['limit-star-pages'];
        assert.equal(view.steps[view.claimedSteps].id,'star-trace-4');
    }
    const user={id:'old-magic-progress',username:'StarTest'};
    store.persist(user,{...store.load(user),rankingPoints:4000,quests:{'limit-star-pages':{
        started:true,claimedIds:definition.steps.slice(0,-1).map(step=>step.id),progress:{'stage-4':4100}
    }}});
    const snapshot=()=>store.snapshot(user,catalog).quests['limit-star-pages'];
    assert.equal(snapshot().steps.at(-1).ready,false,'Old magic points cannot complete a find');
    assert.throws(()=>store.claimQuest(user,definition.id,'stage-4',catalog));
    const spot=spots.find(spot=>spot.id===definition.steps.at(-1).findSpot);
    store.findQuestItem(user,{chainId:definition.id,stepId:'stage-4',spotId:spot.id},spot,catalog);
    assert.equal(snapshot().steps.at(-1).ready,true,'Finding is not skipped because old magic progress existed');
    store.claimQuest(user,definition.id,'stage-4',catalog);
    assert.equal(store.snapshot(user,catalog).quantities['hands/atlas'],1);
    assert.equal(snapshot().completed,true);
    assert.equal(new Inventories(directory).snapshot(user,catalog).quests[definition.id].completed,true);
    console.log('PASS: seven distinct hidden findings, preserved completed/partial legacy chains, stale magic progress reset, actual final find and one atlas');
}finally{fs.rmSync(directory,{recursive:true,force:true});}
