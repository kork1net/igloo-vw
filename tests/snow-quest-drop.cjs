const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Inventories}=require('../server/inventory.cjs');
const {buildCatalog}=require('../scripts/item-catalog.cjs');
const {SnowRound,config}=require('../server/snow-game.cjs');
const chain=require('../shared/resident-quests.json').find(c=>c.id==='leo-before-dawn');
const step=chain.steps[0],item=step.dropItemId;
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-scarf-drop-'));
const store=new Inventories(directory),catalog=buildCatalog();
let serial=0,rolls=0;
function user(active=true) {
    const u={id:'drop-'+(++serial),username:'ScarfTester'};
    store.persist(u,{...store.load(u),rankingPoints:4000,rankRewardsThrough:10});
    if(active)store.acceptQuest(u,chain.id,catalog);
    return u;
}
function round(u,extra={}) {return {id:'round-'+(++serial),elapsed:config.duration,score:100,catches:1,
    questStages:store.questStages(u),...extra};}
function ready(u){return store.snapshot(u,catalog).quests[chain.id].steps[0].ready;}
try {
    assert.equal(step.dropChanceBps,200);assert.equal(item,'accessory/scarf-necklace');
    for(const file of ['shop','hair','color','exclusive','wizard','cafe'])assert.ok(!require('../server/'+file+'-catalog.json').includes(item),'Green scarf stays out of shops');
    store.rollQuestDrop=chance=>{assert.equal(chance,200);rolls++;return true;};
    const inactive=user(false);store.rewardSnow(inactive,round(inactive));assert.equal(rolls,0);
    const active=user();
    store.rewardSnow(active,round(active,{questStages:{}}));assert.equal(rolls,0,'Rounds started before acceptance never roll');
    store.rewardSnow(active,round(active,{elapsed:config.duration-1,finishedEarly:true}));assert.equal(rolls,0,'Early finishes never roll');
    assert.throws(()=>store.rewardSnow(active,round(active,{elapsed:config.duration-1})));assert.equal(rolls,0);
    store.rollQuestDrop=()=>{rolls++;return false;};
    const lost=round(active),loss=store.rewardSnow(active,lost);assert.equal(rolls,1);assert.equal(loss.questItem,undefined);
    assert.equal(ready(active),false);assert.deepEqual(store.rewardSnow(active,lost),loss);assert.equal(rolls,1);
    store.rollQuestDrop=()=>{rolls++;return true;};
    const recipient=user(),donor=user(false),donorProfile=store.load(donor);
    store.persist(donor,{...donorProfile,...store.addItem(donorProfile,item)});
    store.exchange([donor,recipient],[[item],[]],catalog,'scarf-trade-test');
    assert.equal(store.snapshot(recipient,catalog).quantities[item],1);
    assert.equal(ready(recipient),false,'Receiving the scarf through trade cannot complete the quest');
    assert.throws(()=>store.claimQuest(recipient,chain.id,step.id,catalog),'A traded scarf cannot be claimed as a quest find');
    store.rollQuestDrop=()=>false;
    store.rewardSnow(recipient,round(recipient));
    assert.equal(ready(recipient),false,'Owning a traded scarf does not replace winning the draw');
    store.rollQuestDrop=()=>{rolls++;return true;};
    store.rewardSnow(recipient,round(recipient));
    assert.equal(ready(recipient),true,'The recipient must win their own scarf in a full round');
    assert.equal(store.snapshot(recipient,catalog).quantities[item],2);
    const won=round(active),before=store.load(active),persist=store.persist;
    store.persist=()=>{throw Error('disk failure');};
    assert.throws(()=>store.rewardSnow(active,won),/disk failure/);store.persist=persist;
    assert.deepEqual(store.load(active),before);const once=rolls;
    const result=store.rewardSnow(active,won);assert.equal(rolls,once,'Persistence retry reuses the original draw');
    assert.equal(result.questItem.itemId,item);assert.equal(ready(active),true);
    assert.equal(store.snapshot(active,catalog).quantities[item],1);
    store.rewardSnow(active,won);store.rewardSnow(active,round(active));assert.equal(rolls,once,'A ready stage cannot drop duplicate scarves');
    store.claimQuest(active,chain.id,step.id,catalog);
    assert.equal(store.snapshot(active,catalog).quantities[item],1,'Claiming the stage does not grant the scarf again');
    const legacy=user();const profile=store.load(legacy);
    store.persist(legacy,{...profile,quests:{...profile.quests,[chain.id]:{...profile.quests[chain.id],progress:{[step.id]:30000}}}});
    assert.equal(ready(legacy),false,'Old cumulative snow progress cannot complete the new drop objective');
    store.rewardSnow(legacy,round(legacy));assert.equal(ready(legacy),true);
    const capped=user();const full=store.load(capped);
    store.persist(capped,{...full,items:[...full.items,item],quantities:{...full.quantities,[item]:20}});
    const reserved=store.rewardSnow(capped,round(capped));assert.equal(reserved.questItem.pending,true);
    assert.equal(store.snapshot(capped,catalog).quantities[item],20);assert.equal(ready(capped),true);
    const freed=store.load(capped);store.persist(capped,{...freed,quantities:{...freed.quantities,[item]:19}});
    assert.equal(store.snapshot(capped,catalog).quantities[item],20);
    assert.ok(!store.load(capped).pendingQuestItems.includes(item));
    assert.equal(step.dropGuaranteedAfter,40);
    const unlucky=user();
    store.rollQuestDrop=()=>false;
    const attemptKey=`${chain.id}:${step.id}:${step.progressVersion||0}`;
    const attempts=()=>store.load(unlucky).quests[chain.id].dropAttempts?.[attemptKey]||0;
    store.rewardSnow(unlucky,round(unlucky,{elapsed:44999,finishedEarly:true}));
    store.rewardSnow(unlucky,round(unlucky,{questStages:{}}));
    assert.equal(attempts(),0,'Only full rounds with the stage active count toward the guarantee');
    for(let n=1;n<=39;n++) {
        const game=round(unlucky),result=store.rewardSnow(unlucky,game);
        assert.equal(result.questItem,undefined);assert.equal(ready(unlucky),false);
        store.rewardSnow(unlucky,game);
        assert.equal(attempts(),n,'Replaying a result cannot increase the attempt count');
    }
    const restarted=new Inventories(directory);
    restarted.rollQuestDrop=()=>{throw Error('Guaranteed win must not need a random draw');};
    assert.equal(restarted.load(unlucky).quests[chain.id].dropAttempts[attemptKey],39);
    const fortieth=round(unlucky),guaranteed=restarted.rewardSnow(unlucky,fortieth);
    assert.equal(guaranteed.questItem.itemId,item);
    assert.equal(restarted.snapshot(unlucky,catalog).quests[chain.id].steps[0].ready,true);
    assert.equal(restarted.snapshot(unlucky,catalog).quantities[item],1);
    restarted.rewardSnow(unlucky,fortieth);
    assert.equal(restarted.snapshot(unlucky,catalog).quantities[item],1,'Guaranteed payout remains one-time');
    let now=0;const timed=new SnowRound('owner',()=>now,()=>.5);
    now=44999;timed.finish();now=60000;timed.advance();
    assert.equal(timed.finishedEarly,true);assert.equal(timed.elapsed,44999,'Waiting after early exit cannot turn it into a full round');
    const reloaded=new Inventories(directory);assert.equal(reloaded.snapshot(active,catalog).quantities[item],1);
    console.log('PASS: 2% server-only full-round scarf draw, active-stage capture, no early/replay/retry abuse, legacy migration, atomic payout and quantity-cap reservation');
} finally {fs.rmSync(directory,{recursive:true,force:true});}
