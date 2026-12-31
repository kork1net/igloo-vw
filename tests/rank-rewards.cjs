const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Inventories } = require('../server/inventory.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const ranks = require('../shared/ranks.json');
const prizes = require('../shared/rank-rewards.json');
const directory = fs.mkdtempSync(path.join(os.tmpdir(),'igloo-rank-prizes-'));
try {
    const catalog=buildCatalog(); let store=new Inventories(directory);
    for(const [level,total] of [[1,0],[2,25],[3,65],[4,125],[5,205],[6,310],[7,440],[8,595],[9,825],[10,1125]]) {
        const user={id:'legacy-'+level};
        const profile={...store.load(user),rankingPoints:ranks[level-1].minPoints,currency:100};
        delete profile.rankRewardsThrough;
        store.persist(user,profile);
        const first=store.snapshot(user,catalog);
        assert.equal(first.currency,100+total);
        assert.equal(first.superCoins,level===10?1:0);
        assert.equal(first.rankRewardNotices.length,level===1?0:1);
        if(total) {
            assert.equal(first.rankRewardNotices[0].coins,total);
            assert.equal(first.rankRewardNotices[0].retroactive,true);
            assert.equal(first.rankRewardNotices[0].superCoins||0,level===10?1:0);
        }
        assert.deepEqual(store.snapshot(user,catalog),first,'Repeated snapshot cannot award twice');
        store=new Inventories(directory);
        assert.deepEqual(store.snapshot(user,catalog),first,'Reward and notice survive restart');
        if(total) {
            store.acknowledgeRankReward(user,first.rankRewardNotices[0].id);
            store.acknowledgeRankReward(user,first.rankRewardNotices[0].id);
            assert.equal(store.snapshot(user,catalog).rankRewardNotices.length,0);
            assert.equal(store.snapshot(user,catalog).currency,100+total);
        }
    }
    const changedThreshold={id:'previously-rank-eight'};
    const oldProfile={...store.load(changedThreshold),rankingPoints:ranks[7].minPoints-1,level:8,currency:100};
    delete oldProfile.rankRewardsThrough;
    store.persist(changedThreshold,oldProfile);
    const recalculated=store.snapshot(changedThreshold,catalog);
    assert.equal(recalculated.level,7,'Current thresholds override any old saved rank');
    assert.equal(recalculated.rankRewardNotices[0].to,7);
    assert.equal(recalculated.rankRewardNotices[0].coins,440);
    assert.equal(recalculated.currency,540);
    store.acknowledgeRankReward(changedThreshold,recalculated.rankRewardNotices[0].id);
    store.persist(changedThreshold,{...store.load(changedThreshold),rankingPoints:ranks[7].minPoints});
    const laterEight=store.snapshot(changedThreshold,catalog);
    assert.equal(laterEight.rankRewardNotices[0].coins,155,'Rank eight remains payable when actually reached');
    assert.equal(laterEight.currency,695);
    const fresh={id:'fresh-player'};
    assert.deepEqual(store.snapshot(fresh,catalog).rankRewardNotices,[]);
    const starting=store.load(fresh).currency;
    for(let level=2;level<=10;level++) {
        store.persist(fresh,{...store.load(fresh),rankingPoints:ranks[level-1].minPoints});
        const result=store.snapshot(fresh,catalog);
        const notice=result.rankRewardNotices.at(-1);
        assert.equal(notice.coins,prizes[level]);
        assert.equal(notice.retroactive,false);
    }
    assert.equal(store.snapshot(fresh,catalog).currency,starting+1125);
    assert.equal(store.snapshot(fresh,catalog).superCoins,1);
    store.persist(fresh,{...store.load(fresh),rankingPoints:0});
    store.snapshot(fresh,catalog);
    store.persist(fresh,{...store.load(fresh),rankingPoints:ranks[7].minPoints});
    assert.equal(store.snapshot(fresh,catalog).currency,starting+1125,'Losing and regaining rank never repays rewards');
    store.persist(fresh,{...store.load(fresh),rankingPoints:ranks[9].minPoints});
    assert.equal(store.snapshot(fresh,catalog).superCoins,1,'Regaining rank ten cannot repay its super coin');
    const failure={id:'disk-failure'};
    store.persist(failure,{...store.load(failure),rankingPoints:940});
    const before=store.load(failure), rename=fs.renameSync;
    fs.renameSync=()=>{throw Error('disk failure');};
    try {assert.throws(()=>store.snapshot(failure,catalog),/disk failure/);}
    finally {fs.renameSync=rename;}
    assert.deepEqual(store.load(failure),before,'Failed persistence never credits or consumes a reward');
    assert.equal(store.snapshot(failure,catalog).currency,before.currency+205);
    const specialFailure={id:'special-disk-failure'};
    store.persist(specialFailure,{...store.load(specialFailure),rankingPoints:11000,rankRewardsThrough:9,currency:100,superCoins:7});
    const specialBefore=store.load(specialFailure);
    fs.renameSync=()=>{throw Error('disk failure');};
    try {assert.throws(()=>store.snapshot(specialFailure,catalog),/disk failure/);}
    finally {fs.renameSync=rename;}
    assert.deepEqual(store.load(specialFailure),specialBefore,'Both balances and the reward marker roll back together');
    const paid=store.snapshot(specialFailure,catalog);
    assert.equal(paid.currency,400);assert.equal(paid.superCoins,8);
    assert.equal(paid.rankRewardNotices.at(-1).coins,300);assert.equal(paid.rankRewardNotices.at(-1).superCoins,1);
    assert.deepEqual(store.snapshot(specialFailure,catalog),paid);
    console.log('PASS: all rank prizes, legacy totals 205/595, no new-user notice, normal progression, restart, acknowledgement, rank drops and atomic rollback');
} finally {fs.rmSync(directory,{recursive:true,force:true});}
