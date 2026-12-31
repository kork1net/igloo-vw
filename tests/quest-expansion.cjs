const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Inventories } = require('../server/inventory.cjs');
const { chains, assertResident } = require('../server/resident-quests.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const { rankForPoints } = require('../server/ranks.cjs');
const { canEnterRoom } = require('../shared/room-access.js');
const collision = require('../shared/collision.js');
const findSpots = require('../shared/quest-find-spots.json');
const ranks = require('../shared/ranks.json');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-quest-expansion-'));
const catalog = buildCatalog(), store = new Inventories(directory);
const additions = chains.filter(chain => chain.release === 'island-quests');
const highRankAdditions = chains.filter(chain => chain.release === 'high-rank-quests');
assert.equal(highRankAdditions.length,5);
assert.deepEqual([7,8,9].map(level=>highRankAdditions.filter(chain=>chain.level===level).length),[1,2,2]);
assert.ok(!chains.some(chain=>chain.id==='mia-before-opening'));
assert.equal(additions.length, 22);
assert.ok(!chains.some(chain=>chain.id==='mia-double-shift'));
assert.ok(!chains.some(chain=>chain.id==='mia-last-table'));
assert.ok(!chains.some(chain=>chain.id==='leo-island-shift'));
assert.ok(!chains.some(chain=>chain.steps.some(step=>step.rule==='coffeeScore'&&step.target>=8000)));
assert.deepEqual(Array.from({ length: 8 }, (_, i) => additions.filter(chain => chain.level === i + 1).length), [0,3,3,3,4,5,2,2]);
assert.equal(new Set(chains.map(chain => chain.id)).size, chains.length);
assert.equal(additions.filter(chain => chain.steps.some(step => step.rule === 'find')).length, 3);
const user = id => ({ id, username: id });
let roundId = 0;
function reward(player, step, amount, captured = store.questStages(player)) {
    const round = { id: `expansion-${++roundId}`, finished: true, finishedEarly: step.rule!=='snowDrop', elapsed: 45000,
        score: amount, catches: 1, orders: amount, rewardUnits: 0, solved: amount,
        gemsCollected: amount, questStages: captured };
    if (step.rule.startsWith('snow')) store.rewardSnow(player, round);
    else if (step.rule.startsWith('coffee')) store.rewardCoffee(player, round);
    else if (step.rule.startsWith('magic')) store.rewardMagic(player, round);
    else { if (step.rule === 'escapeSurvival') round.elapsed = amount * 1000; store.rewardIceEscape(player, round); }
    return round;
}
try {
    const revised = chains.find(chain=>chain.id==='limit-light-without-haste');
    assert.deepEqual(revised.steps.map(step=>step.rule),['talk','find','find','talk','talk']);
    const migrated=user('light-legacy');
    const oldProfile=store.load(migrated);
    store.persist(migrated,{...oldProfile,rankingPoints:8100,quests:{...oldProfile.quests,[revised.id]:{
        started:true,claimedIds:[revised.steps[0].id],progress:{[revised.steps[1].id]:150,[revised.steps[2].id]:5500}
    }}});
    const oldView=store.snapshot(migrated,catalog).quests[revised.id];
    assert.equal(oldView.steps[1].ready,false,'Old collected pages cannot complete the replacement glass search');
    assert.equal(oldView.steps[2].progressText,'0 / 1','Old magic score cannot count as finding the clasp');
    const completed=user('light-completed');
    store.persist(completed,{...store.load(completed),rankingPoints:8100,quests:{[revised.id]:{
        started:true,claimedIds:revised.steps.map(step=>step.id)
    }}});
    assert.equal(store.snapshot(completed,catalog).quests[revised.id].completed,true,'Completed chains stay completed');
    for (const chain of [...additions,...highRankAdditions]) {
        assert.ok(chain.steps.length >= 2);
        assert.ok(!/[–—]/u.test(JSON.stringify(chain)), 'Use regular hyphens in content');
        const player = user(chain.id);
        const snapshot = () => store.snapshot(player, catalog);
        const profile = store.load(player);
        store.persist(player, { ...profile, rankingPoints: ranks.find(rank => rank.level === chain.level).minPoints - 1 });
        assert.throws(() => store.acceptQuest(player, chain.id, catalog));
        store.persist(player, { ...store.load(player), rankingPoints: ranks.find(rank => rank.level === chain.level).minPoints });
        assert.ok(rankForPoints(store.load(player).rankingPoints).level >= chain.level);
        store.acceptQuest(player, chain.id, catalog);
        for (const step of chain.steps) {
            assert.equal(snapshot().quests[chain.id].residentId, step.residentId);
            assertResident(snapshot().quests[chain.id], {leo:'Game',rani:'Shop',mia:'Cafe',cryo:'IglooCenter',limit:'IglooInterior'}[step.residentId]);
            assert.throws(() => store.claimQuest(player, chain.id, step.id, catalog, true), 'Ordinary users cannot auto-complete');
            if (step.rule === 'collect') {
                assert.throws(() => store.claimQuest(player, chain.id, step.id, catalog));
                for (let i = 0; i < step.target; i++) store.collectQuestItem(player, chain.id, step.id, catalog);
            } else if (step.rule === 'snowDrop') {
                store.rollQuestDrop=()=>true;
                reward(player,step,1);
                assert.ok(snapshot().items.includes(step.dropItemId));
            } else if (step.rule === 'find') {
                const spot = findSpots.find(spot => spot.id === step.findSpot);
                assert.ok(spot, step.findSpot);
                const request = { chainId: chain.id, stepId: step.id, spotId: spot.id };
                assert.throws(() => store.findQuestItem(player, request, {room:spot.room,x:0,y:0},catalog));
                assert.throws(() => store.findQuestItem(player, request, {...spot,room:'unknown'},catalog));
                assert.throws(() => store.findQuestItem(player, request, {...spot,minigame:'ice-escape'},catalog));
                const walls = spot.room === 'Game' ? collision.getSquareColliders(require('../shared/square.json'))
                    : ['Shop','Cafe'].includes(spot.room) ? collision.getShopInteriorColliders()
                    : spot.room === 'IglooCenter' ? collision.getIglooCenterColliders() : collision.getIglooInteriorColliders();
                assert.deepEqual(collision.resolveMovement(spot, spot, walls), {x:spot.x,y:spot.y}, 'Hidden object must be reachable');
                const persist = store.persist; store.persist = () => { throw Error('disk failure'); };
                assert.throws(() => store.findQuestItem(player,request,spot,catalog),/disk failure/);
                store.persist = persist;
                store.findQuestItem(player,request,spot,catalog);
                const revision = snapshot().revision;
                store.findQuestItem(player,request,spot,catalog);
                assert.equal(snapshot().revision,revision,'Repeated finds are idempotent');
            } else if (step.rule !== 'talk') {
                reward(player,step,step.target,{});
                assert.equal(snapshot().quests[chain.id].steps.find(s => s.id === step.id).ready,false,'Historical rounds never count');
                const half = Math.floor(step.target/2);
                reward(player,step,half);
                reward(player,step,half);
                const best = step.rule.endsWith('Score') || step.rule.endsWith('Run') || step.rule === 'escapeSurvival';
                if (best) assert.equal(snapshot().quests[chain.id].steps.find(s=>s.id===step.id).ready,false,'Single-run targets do not add separate runs');
                const round = reward(player,step,step.target);
                const before = snapshot();
                // Replaying the same payout cannot increase progression or rewards.
                if (step.rule.startsWith('magic')) store.rewardMagic(player,round);
                else if (step.rule.startsWith('escape')) store.rewardIceEscape(player,round);
                else if (step.rule.startsWith('coffee')) store.rewardCoffee(player,round);
                else store.rewardSnow(player,round);
                assert.deepEqual(snapshot(),before);
            }
            assert.equal(snapshot().quests[chain.id].steps.find(s=>s.id===step.id).ready,true);
            store.claimQuest(player,chain.id,step.id,catalog);
            assert.throws(() => store.claimQuest(player,chain.id,step.id,catalog),'Stage rewards are one-time');
            if (step.itemReward) {
                if (catalog.items.some(item => item.id === step.itemReward)) {
                    assert.ok(snapshot().items.includes(step.itemReward));
                    assert.equal(snapshot().quantities[step.itemReward],1);
                    continue;
                }
                assert.ok(store.load(player).pendingQuestItems.includes(step.itemReward));
                assert.ok(!snapshot().items.includes(step.itemReward));
                const futureCatalog = { ...catalog, items: [...catalog.items, { id:step.itemReward,slot:step.itemReward.split('/')[0],name:step.itemRewardName }] };
                assert.ok(store.snapshot(player,futureCatalog).items.includes(step.itemReward),'Reserved item arrives when its asset is published');
                assert.equal(store.snapshot(player,futureCatalog).quantities[step.itemReward],1);
                assert.equal(new Inventories(directory).snapshot(player,futureCatalog).quantities[step.itemReward],1,'Reward delivery persists without duplicating');
            }
        }
        assert.equal(snapshot().quests[chain.id].completed,true);
        assert.equal(new Inventories(directory).snapshot(player,catalog).quests[chain.id].completed,true);
    }
    assert.ok(canEnterRoom({},'IglooCenter'));assert.ok(canEnterRoom({},'IglooInterior'));
    assert.equal(canEnterRoom({},'fake-room'),false);
    console.log('PASS: original chains plus five high-rank chains, full-round scarf drop, unlocks, fresh progress, reachable findings, handoffs and persistent one-time rewards');
} finally { fs.rmSync(directory,{recursive:true,force:true}); }
