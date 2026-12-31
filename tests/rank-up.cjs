const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const registry = new Map([['auth', { user: { id: 'player' } }], ['inventory', {level:3}]]);
const scene = { registry, sys: { isActive: () => true }, input: { enabled: true },
    multiplayer: { socket: { connected: true } } };
const context = vm.createContext({ settings: require('../shared/rank-settings.json'),
    hasOpenMinigame: require('../src/game/ui/NotificationGate.js').hasOpenMinigame,
    document: { querySelector: () => null } });
vm.runInContext(fs.readFileSync('src/game/ui/RankUp.js', 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, ''), context);
const { queueRankUp, showNextRankUp } = context;
queueRankUp(scene, undefined, { level: 3 });
queueRankUp(scene, { level: 3 }, { level: 3 });
queueRankUp(scene, { level: 3 }, { level: 2 });
assert.equal(registry.get('rankUpQueue'), undefined, 'Login, duplicate snapshots and demotions do not celebrate');
queueRankUp(scene, { level: 1 }, { level: 2 });
queueRankUp(scene, { level: 2 }, { level: 3 });
assert.deepEqual(Array.from(registry.get('rankUpQueue'), entry => [entry.from, entry.to]), [[1, 2], [2, 3]]);
for (const key of ['snowGame', 'coffeeGame', 'coffeeModal', 'minigameWindow', 'inventoryWindow', 'playerCard', 'activeResident', 'rankUpModal']) {
    scene[key] = {};
    showNextRankUp(scene);
    assert.equal(registry.get('rankUpQueue').length, 2, `Keep celebrations queued during ${key}`);
    scene[key] = null;
}
scene.input.enabled = false;
showNextRankUp(scene);
assert.equal(registry.get('rankUpQueue').length, 2);
scene.input.enabled = true;
registry.set('auth', { user: { id: 'different-player' } });
showNextRankUp(scene);
assert.equal(registry.get('rankUpQueue').length, 0, 'Queued celebrations never leak across accounts');
queueRankUp(scene, { level: 7 }, { level: 8 });
queueRankUp(scene, { level: 8 }, { level: 9 });
queueRankUp(scene, { level: 9 }, { level: 10 });
queueRankUp(scene, { level: 10 }, { level: 11 });
assert.deepEqual(Array.from(registry.get('rankUpQueue'), entry => [entry.from, entry.to]), [[7, 8], [8, 9], [9, 10]]);
console.log('PASS: rank-up detection, no login/duplicate/demotion popup, ordered queue, minigame/modal deferral and account isolation');
