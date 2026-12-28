const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Inventories } = require('../server/inventory.cjs');
const { MagicRound, trace } = require('../server/magic-game.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-single-round-'));
try {
    const store=new Inventories(directory),catalog=buildCatalog();
    const magic={id:'magic-test',username:'MagicTest'},coffee={id:'coffee-test',username:'CoffeeTest'};
    for(const user of [magic,coffee]) store.persist(user,{...store.load(user),rankingPoints:100});
    store.acceptQuest(magic,'limit-first-alignment',catalog);
    store.acceptQuest(coffee,'mia-cocoa-reserve',catalog);
    const magicStage=store.questStages(magic),coffeeStage=store.questStages(coffee);
    const view=(user,id)=>store.snapshot(user,catalog).quests[id].steps[0];
    for(let i=0;i<2;i++) {
        store.rewardMagic(magic,{id:'partial-magic-'+i,finished:true,score:400,solved:3,rewardUnits:0,questStages:magicStage});
        store.rewardCoffee(coffee,{id:'partial-coffee-'+i,finished:true,score:500,orders:6,questStages:coffeeStage});
    }
    assert.equal(view(magic,'limit-first-alignment').progressText,'3 / 6');
    assert.equal(view(coffee,'mia-cocoa-reserve').progressText,'6 / 12');
    assert.equal(view(magic,'limit-first-alignment').ready,false);
    assert.equal(view(coffee,'mia-cocoa-reserve').ready,false);
    let now=0;
    const round=new MagicRound('socket',()=>now);round.questStages=magicStage;
    const act=(action,data={})=>round.act(action,{id:round.id,revision:round.revision,...data});
    for(let count=1;count<=6;count++) {
        const copy=structuredClone(round.board);
        let angles;
        for(let mask=0;mask<2**copy.mirrors.length;mask++) {
            copy.mirrors.forEach((mirror,i)=>{mirror.angle=(mask>>i)&1;});
            const changes=copy.mirrors.filter((m,i)=>m.angle!==round.board.mirrors[i].angle).length;
            if(changes<=round.board.moves&&trace(copy).success) {angles=copy.mirrors.map(m=>m.angle);break;}
        }
        assert.ok(angles);
        round.board.mirrors.forEach((mirror,i)=>{if(mirror.angle!==angles[i])act('rotate',{mirror:mirror.id});});
        act('fire');assert.equal(round.solved,count,'Fire counts a solved puzzle immediately');
        if(count<6) {now+=1600;act('next');assert.equal(round.solved,count,'Next must not double count');}
    }
    assert.equal(round.stage,6,'Sixth puzzle counts while still on its feedback screen');
    act('finish');store.rewardMagic(magic,round);
    assert.equal(view(magic,'limit-first-alignment').ready,true,'Leaving without Next retains the sixth solution');
    store.rewardCoffee(coffee,{id:'full-coffee',finished:true,score:900,orders:12,questStages:coffeeStage});
    assert.equal(view(coffee,'mia-cocoa-reserve').ready,true);
    const stale={id:'stale',username:'StaleTest'};
    store.persist(stale,{...store.load(stale),rankingPoints:100,quests:{
        'mia-cocoa-reserve':{started:true,claimedIds:[],progress:{'stage-1':12}},
        'limit-first-alignment':{started:true,claimedIds:[],progress:{'stage-1':6}}
    }});
    assert.equal(view(stale,'mia-cocoa-reserve').ready,false,'Old cumulative progress cannot satisfy the new single-round objective');
    assert.equal(view(stale,'limit-first-alignment').ready,false);
    const legacy={id:'legacy-notebook',username:'BookTest'};
    store.persist(legacy,{...store.load(legacy),pendingQuestItems:['hands/field-notebook']});
    assert.equal(store.snapshot(legacy,catalog).quantities['hands/notebook'],1);
    assert.equal(new Inventories(directory).snapshot(legacy,catalog).quantities['hands/notebook'],1);
    assert.ok(!store.load(legacy).pendingQuestItems.length);
    const cryo={id:'cryo-book',username:'CryoTest',isAdmin:false};
    store.persist(cryo,{...store.load(cryo),rankingPoints:100,quests:{'cryo-first-notes':{
        started:true,claimedIds:['stage-1','stage-2'],progress:{}}}});
    store.claimQuest(cryo,'cryo-first-notes','stage-3',catalog);
    assert.equal(store.snapshot(cryo,catalog).quantities['hands/notebook'],1,'Cryo delivers the authored notebook directly');
    const gem={id:'gem-reward',username:'GemTest'};
    store.persist(gem,{...store.load(gem),rankingPoints:940,quests:{'limit-resonance':{
        started:true,claimedIds:['stage-1'],progress:{'stage-2':3500}}}});
    store.claimQuest(gem,'limit-resonance','stage-2',catalog);
    assert.equal(store.snapshot(gem,catalog).quantities['accessory/amethyst-necklace'],1,'Limit delivers the supplied gem necklace');
    const oldGem={id:'old-gem-reward',username:'OldGemTest'};
    store.persist(oldGem,{...store.load(oldGem),pendingQuestItems:['accessory/crystal-amulet-necklace']});
    assert.equal(store.snapshot(oldGem,catalog).quantities['accessory/amethyst-necklace'],1);
    assert.equal(new Inventories(directory).snapshot(oldGem,catalog).quantities['accessory/amethyst-necklace'],1,'Previously reserved necklace arrives exactly once');
    const goggles={id:'goggles-reward',username:'GogglesTest'};
    store.persist(goggles,{...store.load(goggles),rankingPoints:520,quests:{'cryo-warm-letter':{
        started:true,claimedIds:['stage-1','stage-2'],progress:{'stage-3':1}}}});
    store.claimQuest(goggles,'cryo-warm-letter','stage-3',catalog);
    assert.equal(store.snapshot(goggles,catalog).quantities['accessory/binoculars-glasses'],1,'Cryo delivers the supplied goggles');
    const oldGoggles={id:'old-goggles',username:'OldGoggles'};
    store.persist(oldGoggles,{...store.load(oldGoggles),pendingQuestItems:['hat/frost-goggles']});
    assert.equal(store.snapshot(oldGoggles,catalog).quantities['accessory/binoculars-glasses'],1);
    assert.equal(new Inventories(directory).snapshot(oldGoggles,catalog).quantities['accessory/binoculars-glasses'],1,'Reserved goggles arrive exactly once');
    const patrol={id:'patrol-reward',username:'PatrolTest'};
    store.persist(patrol,{...store.load(patrol),rankingPoints:260,quests:{'leo-evening-route':{
        started:true,claimedIds:['stage-1','stage-2'],progress:{'stage-3':18}}}});
    store.claimQuest(patrol,'leo-evening-route','stage-3',catalog);
    assert.equal(store.snapshot(patrol,catalog).quantities['hands/flashlight'],1,'Patrol rewards the authored flashlight');
    const oldPatrol={id:'old-patrol',username:'OldPatrol'};
    store.persist(oldPatrol,{...store.load(oldPatrol),pendingQuestItems:['accessory/night-watch-pin']});
    assert.equal(store.snapshot(oldPatrol,catalog).quantities['hands/flashlight'],1);
    assert.equal(new Inventories(directory).snapshot(oldPatrol,catalog).quantities['hands/flashlight'],1,'Reserved patrol reward arrives exactly once');
    const compass={id:'compass-reward',username:'CompassTest'};
    store.persist(compass,{...store.load(compass),rankingPoints:940,quests:{'cryo-cartographer':{
        started:true,claimedIds:['stage-1','stage-2'],progress:{'stage-3':1}}}});
    store.claimQuest(compass,'cryo-cartographer','stage-3',catalog);
    assert.equal(store.snapshot(compass,catalog).quantities['hands/compass'],1);
    const oldCompass={id:'old-compass',username:'OldCompass'};
    store.persist(oldCompass,{...store.load(oldCompass),pendingQuestItems:['hands/explorer-compass']});
    assert.equal(store.snapshot(oldCompass,catalog).quantities['hands/compass'],1);
    assert.equal(new Inventories(directory).snapshot(oldCompass,catalog).quantities['hands/compass'],1,'Reserved compass arrives exactly once');
    const aurora={id:'aurora-reward',username:'AuroraTest'};
    store.persist(aurora,{...store.load(aurora),rankingPoints:2100,quests:{'cryo-long-expedition':{
        started:true,claimedIds:['stage-1','stage-2'],progress:{'stage-3':60}}}});
    store.claimQuest(aurora,'cryo-long-expedition','stage-3',catalog);
    assert.equal(store.snapshot(aurora,catalog).quantities['hat/aurora-hat'],1);
    const oldAurora={id:'old-aurora',username:'OldAurora'};
    store.persist(oldAurora,{...store.load(oldAurora),pendingQuestItems:['hat/aurora-beanie']});
    assert.equal(store.snapshot(oldAurora,catalog).quantities['hat/aurora-hat'],1);
    assert.equal(new Inventories(directory).snapshot(oldAurora,catalog).quantities['hat/aurora-hat'],1,'Reserved aurora hat arrives exactly once');
    for (const [reserved,actual] of [['hands/star-atlas','hands/atlas'],['hat/prism-crown','hat/minsara-crown'],['shirt/expedition-coat','shirt/expedition-coat']]) {
        const user={id:'reserved-'+actual.replaceAll('/','-'),username:'ReservedTest'};
        store.persist(user,{...store.load(user),pendingQuestItems:[reserved]});
        assert.equal(store.snapshot(user,catalog).quantities[actual],1,actual+' delivered from reserved reward');
        assert.equal(new Inventories(directory).snapshot(user,catalog).quantities[actual],1,actual+' delivered exactly once');
        assert.deepEqual(store.load(user).pendingQuestItems,[]);
    }
    console.log('PASS: six actual solved spells without Next, non-cumulative 12 orders, stale progress isolation and direct/retroactive quest item delivery');
} finally {fs.rmSync(directory,{recursive:true,force:true});}
