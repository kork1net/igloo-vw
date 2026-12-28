const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { characterCreatedAt, characterAgeDays } = require('../shared/character-age.js');
const { Accounts } = require('../server/accounts.cjs');
const { Inventories } = require('../server/inventory.cjs');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-age-leaderboards-'));
(async () => {
    const now = Date.parse('2026-12-27T12:00:00Z');
    assert.equal(characterAgeDays('2026-12-25T12:00:01Z', now), 1);
    assert.equal(characterAgeDays('2026-12-25T12:00:00Z', now), 2);
    assert.equal(characterAgeDays('2027-01-01T00:00:00Z', now), 0);
    assert.equal(characterAgeDays(null, now), null);
    assert.equal(characterCreatedAt({ birthDate: '2000-01-01' }), null);
    assert.equal(characterCreatedAt({ legalConsent: { source: 'profile-completion', acceptedAt: '2026-01-01' } }), null);
    assert.equal(characterCreatedAt({ legalConsent: { source: 'registration', acceptedAt: '2026-01-01T00:00:00Z' } }), '2026-01-01T00:00:00.000Z');
    const accountsFile = path.join(directory, 'accounts.json');
    const accounts = new Accounts(accountsFile);
    const auth = await accounts.register({ username: 'AgeTester', password: 'age-test-password', birthDate: '2000-01-01', legalConsent: consent,
        createdAt: '1990-01-01T00:00:00Z' });
    assert.equal(characterAgeDays(auth.user.createdAt), 0, 'Client cannot forge character creation date');
    assert.ok(!Object.hasOwn(auth.user, 'birthDate') && !Object.hasOwn(auth.user, 'email'));
    assert.equal((await new Accounts(accountsFile).login({ username: 'AgeTester', password: 'age-test-password' })).user.createdAt, auth.user.createdAt);
    const store = new Inventories(path.join(directory, 'players'));
    const users = Array.from({ length: 25 }, (_, index) => ({ id: `leader-${index}`, username: `Leader${index}` }));
    for (const [index, user] of users.entries()) {
        store.persist(user, { ...store.newProfile(user), snowBest: index * 10,
            lastCoffeeRound: { id: 'legacy-coffee', score: index * 20 },
            lastMagicRound: { id: 'legacy-magic', score: index * 30 } });
    }
    for (const [game, multiplier] of [['snow', 10], ['coffee', 20], ['magic', 30]]) {
        const entries = store.leaderboard(users, game);
        assert.equal(entries.length, 10);
        assert.deepEqual(entries[0], { rank: 1, username: 'Leader24', score: 24 * multiplier });
        assert.equal(entries[9].rank, 10);
        assert.deepEqual(Object.keys(entries[0]).sort(), ['rank', 'score', 'username']);
    }
    const user = users[24];
    store.rewardCoffee(user, { id: 'coffee-high', finished: true, score: 1000, orders: 20 });
    store.rewardCoffee(user, { id: 'coffee-low', finished: true, score: 20, orders: 1 });
    store.rewardMagic(user, { id: 'magic-high', finished: true, score: 2000, rewardUnits: 20000 });
    store.rewardMagic(user, { id: 'magic-low', finished: true, score: 120, rewardUnits: 1800 });
    store.rewardSnow(user, { id: 'snow-high', elapsed: 45000, score: 800, catches: 80 });
    store.rewardSnow(user, { id: 'snow-low', elapsed: 45000, score: 10, catches: 1 });
    const restored = new Inventories(path.join(directory, 'players'));
    for (const [game, score] of [['snow', 800], ['coffee', 1000], ['magic', 2000]]) {
        assert.equal(restored.leaderboard(users, game)[0].score, score, 'Best survives a lower score and server restart');
        assert.ok(!restored.leaderboard(users.slice(0, 24), game).some(entry => entry.username === user.username), 'Deleted accounts are excluded');
    }
    restored.persist(user, restored.newProfile(user));
    assert.ok(!restored.leaderboard(users, 'magic').some(entry => entry.username === user.username), 'Reset clears the player record');
    const fresh = { id: 'unplayed', username: 'Unplayed' };
    assert.deepEqual(restored.leaderboard([fresh], 'coffee'), []);
    assert.equal(fs.existsSync(restored.filename(fresh)), false, 'Reading a leaderboard creates no new profiles');
    assert.throws(() => restored.leaderboard(users, '__proto__'));
    console.log('PASS: character age, unknown legacy dates, privacy, persistent best scores, legacy scores, top 10, deletion/reset and read-only tables');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    fs.rmSync(directory, { recursive: true, force: true });
});
