const assert = require('node:assert/strict');
const { questChainRewards, questRewardTotals, questRewardBudget, questObjectiveReward } = require('../shared/quest-rewards.js');
const chains = require('../shared/resident-quests.json');
const tutorial = require('../shared/leo-quests.json');
for (const chain of chains) {
    const expected = questChainRewards(chain);
    chain.steps.forEach((step,index) => {
        assert.equal(step.coins,expected[index].coins,chain.id);
        assert.equal(step.rankingPoints,expected[index].rankingPoints,chain.id);
        assert.ok(Number.isSafeInteger(step.coins) && step.coins > 0);
    });
    for (const key of ['coins','rankingPoints']) assert.equal(
        chain.steps.reduce((sum,step)=>sum+step[key],0),questRewardBudget(chain),chain.id+' '+key);
}
for(let level=2;level<=2;level++) {
    for (const rules of [['collect','talk','talk'],['magicScore','collect'],['find','find','find','talk']]) {
        const rewards=questChainRewards({level,steps:rules.map(rule=>({rule}))});
        assert.equal(rewards.reduce((sum,reward)=>sum+reward.coins,0),questRewardTotals[level]);
    }
    if(level>2) assert.ok(questRewardTotals[level]>questRewardTotals[level-1]);
}
assert.equal(questRewardTotals[2],25);
for (const level of [3,4,5,6,7,8]) {
    assert.equal(questRewardTotals[level],undefined,'Advanced ranks have no fixed reward budget');
    const step={rule:'coffeeScore',target:6500};
    assert.deepEqual(questChainRewards({level,steps:[step]})[0],questObjectiveReward(step));
    assert.deepEqual(questChainRewards({level,steps:[{rule:'talk',target:1},step]})[1],questObjectiveReward(step),'The same objective pays the same reward regardless of chain length or stage position');
    assert.ok(questObjectiveReward({rule:'coffeeScore',target:8000}).coins>questObjectiveReward(step).coins);
    assert.ok(questObjectiveReward({rule:'collect',target:120}).coins>questObjectiveReward({rule:'collect',target:60}).coins);
}
assert.deepEqual(chains.find(chain=>chain.id==='limit-quiet-light').steps.map(step=>[step.coins,step.rankingPoints]),[[24,24],[20,20]],'Keep the approved spell reward and a reasonable short collection reward');
const warmLetter=chains.find(chain=>chain.id==='cryo-warm-letter');
assert.deepEqual(warmLetter.steps.map(step=>[step.coins,step.rankingPoints]),[[10,10],[65,65],[10,10]],'Keep the approved coffee challenge reward; dialogue follows objective-based rewards');
assert.deepEqual(questObjectiveReward({rule:'collect',target:24}),{coins:20,rankingPoints:20});
assert.equal(chains.find(chain=>chain.id==='rani-display').steps[0].coins,20);
for (let target=1;target<120;target++) assert.ok(questObjectiveReward({rule:'collect',target:target+1}).coins>=questObjectiveReward({rule:'collect',target}).coins,'Collection rewards increase with quantity');
const storm=chains.find(chain=>chain.id==='square-winter').steps[0];
assert.deepEqual([storm.coins,storm.rankingPoints],[65,65]);
const spool=chains.find(chain=>chain.id==='rani-runaway-spool');
assert.equal(spool.steps.reduce((sum,step)=>sum+step.coins,0),30);
const difficult=chains.find(chain=>chain.id==='cryo-full-survey');
assert.ok(questRewardBudget(difficult)>questRewardBudget(chains.find(chain=>chain.id==='limit-star-pages')),'Long demanding chains pay more than chains made mostly of findings');
assert.ok(difficult.steps[0].coins>difficult.steps[1].coins,'Long minigame objective pays more than the shorter compass collection');
const star=chains.find(chain=>chain.id==='limit-star-pages');
assert.equal(star.steps.length,7);
assert.ok(star.steps.every(step=>step.rule==='find'));
assert.deepEqual(star.steps.map(step=>step.coins),[15,15,15,20,20,20,20]);
assert.deepEqual(star.steps.map(step=>step.rankingPoints),[15,15,15,20,20,20,20]);
assert.equal(star.steps.reduce((sum,step)=>sum+step.coins,0),125);
const prism=chains.find(chain=>chain.id==='limit-prism-test');
const survey=chains.find(chain=>chain.id==='cryo-full-survey');
assert.deepEqual(survey.steps.map(step=>[step.id,step.rule,step.target]),[['stage-1','escapeGems',360],['stage-3','collect',50]]);
assert.deepEqual(survey.steps.map(step=>[step.coins,step.rankingPoints]),[[650,650],[40,40]],'Long cumulative work pays more than shorter collection tasks');
const cumulativeLimits = {magicSolved:60,magicTotal:90,coffeeOrders:220,snowTotal:90,escapeGems:180,collect:75};
for(const chain of chains.filter(chain=>chain.level>=5)) for(const step of chain.steps) {
    if (!(step.rule in cumulativeLimits)) continue;
    if (step.rule==='magicTotal' && step.target>=100000) continue;
    if (step.rule==='escapeGems' && step.target>=300) continue;
    assert.ok(step.coins<=cumulativeLimits[step.rule],chain.id+' cumulative reward remains modest');
    assert.equal(step.rankingPoints,step.coins);
}
assert.deepEqual(chains.find(chain=>chain.id==='limit-resonance').steps.map(step=>step.coins),[30,185],'25 cumulative puzzles pay modestly; the difficult single run stays unchanged');
const { views } = require('../server/resident-quests.cjs');
for (const progress of [{claimedIds:['stage-1']},{claimed:2}]) {
    const migrated=views({rankingPoints:7700,quests:{'cryo-full-survey':{started:true,...progress,progress:{'stage-3':30}}}},{} )['cryo-full-survey'];
    assert.equal(migrated.steps[migrated.claimedSteps].id,'stage-3','Removed survival stage advances to the preserved compass stage');
    assert.equal(migrated.steps[1].progressText,'30 / 50');
}
assert.equal(views({rankingPoints:7700,quests:{'cryo-full-survey':{started:true,claimed:3}}},{})['cryo-full-survey'].completed,true,'Previously completed chains remain complete');
assert.equal(prism.steps[0].rule,'magicTotal');
assert.equal(prism.steps[0].target,100000);
assert.equal(prism.steps[1].rule,'magicScore');
assert.equal(prism.steps[1].target,5100);
assert.deepEqual(prism.steps.map(step=>[step.coins,step.rankingPoints]),[[420,420],[450,450],[10,10]]);
const edge=chains.find(chain=>chain.id==='cryo-edge-route').steps[1];
assert.equal(chains.find(chain=>chain.id==='cryo-edge-route').steps[0].target,250);
assert.equal(edge.target,1350);
assert.deepEqual([edge.coins,edge.rankingPoints],[245,245],'Harder 30-gem objective retains its approved reward');
assert.equal(star.steps.at(-1).itemReward,'hands/atlas');
assert.ok(!chains.some(chain=>chain.steps.some(step=>step.rule==='magicScore'&&step.target===4100)));
assert.equal(chains.find(chain=>chain.id==='leo-snow-markers').steps[1].target,800);
assert.equal(chains.find(chain=>chain.id==='limit-resonance').steps[1].target,3500);
for(const chain of chains) for(const step of chain.steps.filter(s=>['find','search'].includes(s.rule))) {
    assert.ok(step.textVersion>=3,'Persistent copies must receive the revised subtle hints');
    for(const field of ['title','story','description']) {
        assert.ok(!/ליד (?:המדפים|השולחן|הספה|המזרקה|האבן)|בקצה (?:הימני של המדפים|המדפים)|מאחורי (?:המתלה|רגל העמדה)/u.test(step[field]),chain.id+' '+field);
    }
}
assert.equal(warmLetter.steps.find(step=>step.rule==='coffeeScore').target,1350);
const survival=chains.find(chain=>chain.id==='cryo-long-expedition').steps.find(step=>step.rule==='escapeSurvival');
assert.equal(survival.target,95);
assert.deepEqual([survival.coins,survival.rankingPoints],[260,260],'Lower survival target keeps its existing reward');
assert.equal(tutorial.steps.reduce((sum,step)=>sum+step.coins,0),51);
console.log('PASS: revised rank baselines, difficulty-weighted prizes, preserved approved reward, reduced finding rewards, subtle hints and fresh single-run targets');
