const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Inventories } = require('../server/inventory.cjs');
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const { assertResident } = require('../server/resident-quests.cjs');
const config = require('../shared/cup-search.json');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-cup-search-'));
try {
    let store = new Inventories(directory);
    const user = { id: 'cup-test', username: 'CupTest' }, catalog = buildCatalog();
    const view = () => store.snapshot(user, catalog).quests[config.chainId];
    assert.equal(view(), undefined);
    store.persist(user, { ...store.load(user), rankingPoints: 260 });
    assert.equal(view().residentId, 'mia');
    store.acceptQuest(user, config.chainId, catalog);
    assert.equal(view().residentId, 'rani');
    assert.throws(() => assertResident(view(), 'Cafe'));
    const before = store.snapshot(user, catalog);
    store.claimQuest(user, config.chainId, 'ask-rani', catalog);
    assert.equal(view().steps[1].ready, false);
    const savedSearch = structuredClone(store.load(user).quests[config.chainId].search);
    assert.ok(Number.isInteger(savedSearch.target));
    assert.equal(JSON.stringify(view()).includes('"search":'), false, 'Do not expose the hidden solution');
    assert.ok(view().steps[1].completion.startsWith('שם?'));
    store = new Inventories(directory);
    assert.deepEqual(store.load(user).quests[config.chainId].search, savedSearch, 'Reconnect preserves the hiding place');
    assert.throws(() => store.claimQuest(user, config.chainId, 'find-cup', catalog));
    for (const spot of config.spots) {
        assert.throws(() => store.searchQuestSpot(user, spot.id, { ...spot, room: 'Cafe' }, catalog));
        assert.throws(() => store.searchQuestSpot(user, spot.id, { x: 0, y: 0, room: 'Shop' }, catalog));
    }
    const wrong = config.spots.filter((_, index) => index !== savedSearch.target);
    for (const spot of wrong) {
        const result = store.searchQuestSpot(user, spot.id, { ...spot, room: 'Shop' }, catalog);
        assert.equal(result.found, false);
        assert.equal(view().steps[1].ready, false);
        assert.throws(() => store.searchQuestSpot(user, spot.id, { ...spot, room: 'Shop' }, catalog));
    }
    const spot = config.spots[savedSearch.target];
    assert.equal(store.searchQuestSpot(user, spot.id, { ...spot, room: 'Shop' }, catalog).found, true);
    assert.equal(view().steps[1].ready, true);
    assert.throws(() => store.searchQuestSpot(user, spot.id, { ...spot, room: 'Shop' }, catalog));
    store.claimQuest(user, config.chainId, 'find-cup', catalog);
    assert.equal(view().residentId, 'mia');
    assert.throws(() => assertResident(view(), 'Shop'));
    store.claimQuest(user, config.chainId, 'return-cup', catalog);
    assert.equal(view().completed, true);
    const after = store.snapshot(user, catalog);
    assert.equal(after.currency - before.currency, 80);
    assert.equal(after.rankingPoints - before.rankingPoints, 45);
    assert.throws(() => store.claimQuest(user, config.chainId, 'return-cup', catalog));
    assert.deepEqual(store.snapshot(user, catalog), after);
    console.log('PASS: cup search unlock, handoffs, persistent hidden location, proximity, progress and one-time rewards');
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
