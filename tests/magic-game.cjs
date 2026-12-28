process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MagicRound, MagicGames, trace, generate, puzzleDuration, magicRewards } = require('../server/magic-game.cjs');
const { Inventories } = require('../server/inventory.cjs');
const artwork = fs.readFileSync(path.join(__dirname, '../public/assets/ui/LimitMagicsSheet.png'));
assert.equal(artwork.readUInt32BE(16), 288, 'Six 48px artwork cells including the rock');
assert.equal(artwork.readUInt32BE(20), 48);

function solve(board) {
    const copy = structuredClone(board);
    let best, bestChanges = Infinity;
    for (let mask = 0; mask < 2 ** copy.mirrors.length; mask++) {
        copy.mirrors.forEach((mirror, index) => { mirror.angle = (mask >> index) & 1; });
        const changes = copy.mirrors.filter((mirror, index) => mirror.angle !== board.mirrors[index].angle).length;
        if (changes < bestChanges && trace(copy).success) {
            best = copy.mirrors.map(mirror => mirror.angle); bestChanges = changes;
        }
    }
    if (best) return best;
    throw new Error('Unsolvable board');
}
const ordered = { entry: 1, mirrors: [{ id: 0, x: 2, y: 1, angle: 1 }, { id: 1, x: 2, y: 3, angle: 0 }],
    targets: [{ x: 2, y: 2 }, { x: 0, y: 3 }], rocks: [] };
assert.equal(trace(ordered).success, true);
assert.equal(trace({ ...ordered, targets: [...ordered.targets].reverse() }).success, false, 'Crystal order is enforced');
assert.equal(trace({ ...ordered, rocks: [{ x: 2, y: 2 }] }).success, false, 'Rocks stop magic');
assert.ok(trace({ ...ordered, mirrors: [] }).path.length <= 9, 'Leaving the board ends a shot');
const layouts = new Set(), entries = new Set();
for (const stage of [1, 2, 3, 4, 5, 6, 8, 12, 20, 200]) for (let sample = 0; sample < 35; sample++) {
    const board = generate(stage), solution = solve(board);
    entries.add(board.entry);
    layouts.add(JSON.stringify({ entry: board.entry,
        mirrors: board.mirrors.map(({ x, y }) => `${x},${y}`).sort(), targets: board.targets, rocks: board.rocks }));
    const required = board.mirrors.filter((mirror, index) => mirror.angle !== solution[index]).length;
    assert.ok(required >= Math.min(5, Math.max(1, Math.floor((stage + 1) / 3))), 'Difficulty increases without skipping the introductory stages');
    assert.ok(board.mirrors.length >= 1 && board.mirrors.length <= 12);
    if (stage === 1) assert.equal(board.mirrors.length, 1, 'First puzzle teaches one mirror');
    if (stage === 2) assert.equal(board.mirrors.length, 2, 'Second puzzle adds one mirror');
    if (stage <= 3) assert.equal(board.rocks.length, 0, 'No obstacles during the introduction');
    if (stage < 6) assert.equal(board.targets.length, 1, 'Only one goal while learning the controls');
    if (stage >= 12) assert.equal(board.targets.length, 3);
    if (stage <= 3) assert.ok(board.moves >= required + 3, 'Allow corrections in early puzzles');
    if (stage >= 20) assert.ok(board.mirrors.length >= 10, 'Later puzzles retain their challenge');
    // An alternate valid route can need more turns, but the authored solution
    // always fits. Search all orientations with the actual move budget.
    const copy = structuredClone(board);
    let withinBudget = required <= board.moves;
    if (!withinBudget) for (let mask = 0; mask < 2 ** copy.mirrors.length; mask++) {
        copy.mirrors.forEach((mirror, index) => { mirror.angle = (mask >> index) & 1; });
        const moves = copy.mirrors.filter((mirror, index) => mirror.angle !== board.mirrors[index].angle).length;
        if (moves <= board.moves && trace(copy).success) { withinBudget = true; break; }
    }
    assert.ok(withinBudget, `Stage ${stage} fits its turn budget`);
    assert.ok(board.mirrors.every(mirror => mirror.x >= 0 && mirror.x < 7 && mirror.y >= 0 && mirror.y < 6));
    assert.equal(new Set([...board.mirrors, ...board.targets, ...board.rocks].map(cell => `${cell.x},${cell.y}`)).size,
        board.mirrors.length + board.targets.length + board.rocks.length);
}
assert.ok(layouts.size >= 240, 'Randomness changes actual geometry, not just mirror angles or board IDs');
assert.equal(entries.size, 6, 'Magic can enter along any of the six rows');
let now = 0;
const round = new MagicRound('socket', () => now);
const act = (action, payload = {}) => round.act(action, { id: round.id, revision: round.revision, ...payload });
assert.throws(() => round.act('fire', { id: 'other', revision: 0 }));
assert.throws(() => act('rotate', { mirror: '0' }));
const solution = solve(round.board);
round.board.mirrors.forEach((mirror, index) => { if (mirror.angle !== solution[index]) act('rotate', { mirror: mirror.id }); });
const revision = round.revision;
act('fire');
assert.equal(round.solved, 1, 'A successful spell counts immediately, before Next');
assert.equal(round.phase, 'feedback'); assert.ok(round.score >= 120);
assert.throws(() => round.act('fire', { id: round.id, revision }));
assert.throws(() => act('next'), /המתינו/);
assert.equal(round.snapshot().nextReadyIn, 1500);
now += 750; assert.equal(round.snapshot().nextReadyIn, 750);
now += 850; assert.equal(round.snapshot().nextReadyIn, 0);
act('next'); assert.equal(round.stage, 2);
assert.equal(round.solved, 1, 'Next does not count the same solution twice');
assert.equal(round.lives, 3);
const earnedScore = round.score;
// Exhausting turns does not allow a forged extra rotation or free reset.
while (round.used < round.board.moves) act('rotate', { mirror: 0 });
assert.throws(() => act('rotate', { mirror: 0 }));
assert.throws(() => act('next'));
act('finish'); assert.equal(round.finished, true);
assert.equal(round.score, earnedScore);
assert.throws(() => act('fire'));
const failing = new MagicRound('other', () => now);
failing.board = { entry: 0, mirrors: [], targets: [{ x: 2, y: 1 }], rocks: [], moves: 2 };
failing.initial = structuredClone(failing.board);
for (let i = 0; i < 3; i++) {
    now += 1600; failing.act('fire', { id: failing.id, revision: failing.revision });
    if (i < 2) failing.act('next', { id: failing.id, revision: failing.revision });
}
assert.equal(failing.finished, true); assert.equal(failing.lives, 0); assert.equal(failing.score, 0);
const games = new MagicGames(); const owned = games.start('user', 'a');
assert.equal(games.start('user', 'a'), owned);
assert.throws(() => games.get('user', 'b')); games.cancel('user', 'b'); assert.equal(games.get('user', 'a'), owned);
games.cancel('user', 'a'); assert.throws(() => games.get('user', 'a'));
assert.equal(puzzleDuration(1), 45000);
assert.equal(puzzleDuration(2), 43000);
assert.equal(puzzleDuration(10), 27000);
assert.equal(puzzleDuration(18), 11000);
assert.equal(puzzleDuration(19), 10000);
assert.equal(puzzleDuration(200), 10000);
let clock = 0;
const timed = new MagicRound('timed', () => clock);
clock = 44999; assert.equal(timed.snapshot().phase, 'playing');
assert.equal(timed.snapshot().timeLeft, 1);
clock = 45000;
timed.act('fire', { id: timed.id, revision: timed.revision });
assert.equal(timed.phase, 'finished'); assert.equal(timed.reason, 'timeout');
assert.equal(timed.score, 0, 'A shot at the deadline earns no points');
assert.equal(timed.snapshot().timeLeft, 0);
clock = 0;
const successTimer = new MagicRound('success', () => clock);
const angles = solve(successTimer.board);
successTimer.board.mirrors.forEach((mirror, index) => {
    if (mirror.angle !== angles[index]) successTimer.act('rotate', { id: successTimer.id, revision: successTimer.revision, mirror: mirror.id });
});
clock = 2000; successTimer.act('fire', { id: successTimer.id, revision: successTimer.revision });
const frozen = successTimer.snapshot().timeLeft;
clock = 100000; assert.equal(successTimer.snapshot().phase, 'feedback');
assert.equal(successTimer.snapshot().timeLeft, frozen, 'Solved puzzles do not expire while reading feedback');
successTimer.act('next', { id: successTimer.id, revision: successTimer.revision });
assert.equal(successTimer.snapshot().timeLeft, puzzleDuration(2), 'A new puzzle gets a new timer');
assert.equal(successTimer.snapshot().duration, 43000, 'Completing a puzzle shortens the next server-enforced deadline');
const retryDeadline = successTimer.deadline;
successTimer.board = { entry: 0, mirrors: [], targets: [{ x: 1, y: 1 }], rocks: [], moves: 2 };
successTimer.initial = structuredClone(successTimer.board);
clock += 2000; successTimer.act('fire', { id: successTimer.id, revision: successTimer.revision });
successTimer.act('next', { id: successTimer.id, revision: successTimer.revision });
assert.equal(successTimer.deadline, retryDeadline, 'Retrying does not refill a puzzle timer');
clock = retryDeadline; assert.equal(successTimer.snapshot().reason, 'timeout');
let rewardClock = 0;
const progression = new MagicRound('rewards', () => rewardClock);
const progressionAct = action => progression.act(action, { id: progression.id, revision: progression.revision });
let expectedUnits = 0;
for (let stage = 1; stage <= 10; stage++) {
    const solution = solve(progression.board), beforeScore = progression.score;
    progression.board.mirrors.forEach((mirror, index) => {
        if (mirror.angle !== solution[index]) progression.act('rotate', { id: progression.id, revision: progression.revision, mirror: mirror.id });
    });
    progressionAct('fire'); assert.equal(progression.shot.success, true);
    expectedUnits += (progression.score - beforeScore) * (stage <= 3 ? 15 : stage <= 5 ? 35 : stage <= 8 ? 60 : 100);
    assert.equal(progression.rewardUnits, expectedUnits, 'Each puzzle earns at its own difficulty without retroactive boosts');
    if (stage === 3) {
        const introduction = magicRewards(progression.rewardUnits);
        assert.ok(introduction.coins <= 2 && introduction.rankingPoints <= 1,
            'Repeatedly completing only the introduction still yields very small rewards');
    }
    rewardClock += 2000;
    if (stage < 10) progressionAct('next');
}
const beforeFinishUnits = progression.rewardUnits;
progressionAct('finish'); assert.equal(progression.rewardUnits, beforeFinishUnits);
assert.ok(magicRewards(progression.rewardUnits).coins > 10, 'Continuing to harder puzzles remains worthwhile');
assert.throws(() => magicRewards(NaN));
assert.deepEqual(magicRewards(75000), { coins: 15, rankingPoints: 10 }, 'Increased coin and ranking reward rates');
assert.deepEqual(magicRewards(4999), { coins: 0, rankingPoints: 0 }, 'Fractional rewards round down');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-magic-'));
try {
    const user = { id: 'magic-test', username: 'MagicTest' }, inventories = new Inventories(directory);
    const before = structuredClone(inventories.load(user));
    assert.throws(() => inventories.rewardMagic(user, new MagicRound('active')));
    const reward = inventories.rewardMagic(user, round);
    assert.deepEqual({ coins: reward.coins, rankingPoints: reward.rankingPoints }, { coins: 0, rankingPoints: 0 });
    assert.deepEqual(inventories.rewardMagic(user, round), reward);
    const loaded = new Inventories(directory);
    assert.deepEqual(loaded.rewardMagic(user, round), reward);
    assert.equal(loaded.load(user).currency, before.currency + reward.coins);
    assert.equal(loaded.load(user).rankingPoints, (before.rankingPoints || 0) + reward.rankingPoints);
    const advanced = loaded.rewardMagic(user, progression);
    assert.deepEqual(advanced, { id: progression.id, score: progression.score, ...magicRewards(expectedUnits) });
    assert.deepEqual(new Inventories(directory).rewardMagic(user, progression), advanced);
    assert.equal(loaded.load(user).currency, before.currency + advanced.coins);
    assert.equal(loaded.load(user).rankingPoints, (before.rankingPoints || 0) + advanced.rankingPoints);
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
console.log('PASS: 350 random puzzles, progressive difficulty, authoritative deadlines, no late scoring/retry resets, lives and one-time rewards');
