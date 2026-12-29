const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {IceEscapeRound,config}=require('../server/ice-escape-game.cjs');
function controlled() {
    let now=0;
    const round=new IceEscapeRound('timing-test',()=>now,()=>.5);
    return {round,at(value){now=value;return round.snapshot();}};
}
function protect(round) {
    round.tileAt(round.player.x,round.player.y).breakAt=Infinity;
    round.nextRandom=round.nextPickup=round.nextSpeedPickup=Infinity;
}
(async()=>{
    for(const interval of [1000/144,1000/60,1000/30,40,500,2700,17000]) {
        const test=controlled();protect(test.round);
        for(let time=interval;time<17000;time+=interval) test.at(time);
        assert.ok(Math.abs(test.at(17000).elapsed-17000)<.001,'No drift at interval '+interval);
        assert.equal(test.round.breakDelay,3000);
        assert.ok(Math.abs(test.at(17000).elapsed-17000)<.001,'Repeated reads cannot advance time');
    }
    const stalled=controlled();
    assert.equal(stalled.at(2700).elapsed,2700,'An update delayed over two seconds loses no time');
    const fall=stalled.at(10000);
    assert.equal(fall.phase,'finished');assert.equal(fall.reason,'fall');assert.equal(fall.elapsed,4000,'Backlog stops at the exact fall, not the late notification');
    assert.equal(stalled.at(20000).elapsed,4000,'Results remain frozen after finishing');
    const frozen=controlled();frozen.round.freezeUntil=config.freezeDuration;
    assert.equal(frozen.at(10000).elapsed,4000+config.freezeDuration,'Freeze pauses cracking but not survival time');
    const returnTest=controlled();protect(returnTest.round);
    const tile=returnTest.round.tiles[0];returnTest.round.crack(tile);
    returnTest.at(9999);assert.equal(tile.broken,true);
    returnTest.at(10000);assert.equal(tile.broken,false,'Regeneration remains six real seconds after breaking');
    const backwards=controlled();protect(backwards.round);
    backwards.at(1000);backwards.at(500);assert.equal(backwards.at(1500).elapsed,1500,'A backwards clock sample cannot count the same interval twice');
    const native=new IceEscapeRound('monotonic-test');
    const dateNow=Date.now;Date.now=()=>dateNow()+3600000;
    try {assert.ok(native.snapshot().elapsed<1000,'System clock jumps cannot advance gameplay');}
    finally {Date.now=dateNow;}
    const real=new IceEscapeRound('real-stopwatch');
    await new Promise(resolve=>setTimeout(resolve,2700));
    const clockAt=performance.now(),snapshot=real.snapshot();
    const actual=clockAt-real.startedAt;
    assert.ok(Math.abs(snapshot.elapsed-actual)<50,'Real stopwatch matches server survival time');
    console.log('PASS: real stopwatch '+actual.toFixed(1)+'ms, reported '+snapshot.elapsed.toFixed(1)+'ms; variable update rates, long stalls, exact fall, freeze, regeneration and monotonic clock');
})().catch(error=>{console.error(error);process.exitCode=1;});
