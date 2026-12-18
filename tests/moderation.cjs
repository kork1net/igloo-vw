const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Moderation } = require('../server/moderation.cjs');
const { containsProfanity } = require('../server/chat-filter.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-moderation-'));
try {
    for (const bad of ['מניאק', 'מְנִיאָק', 'מ.נ.י.א.ק', 'מננניאק', 'fuck', 'ＦＵＣＫ', 'f u c k', 'f\u200buck', '5h1t', 'בן-זונה']) {
        assert.equal(containsProfanity(bad), true, bad);
    }
    for (const good of ['שלום חברים', 'כוס קפה', 'מגזין', 'class', 'assignment', 'shitake', 'יש לי 150 מטבעות']) {
        assert.equal(containsProfanity(good), false, good);
    }
    let now = 1000;
    const filename = path.join(directory, 'moderation.json'), store = new Moderation(filename, () => now);
    const player = { id: 'player', username: 'Player' }, target = { id: 'target', username: 'Target' };
    const mod = { id: 'mod', username: 'Moderator', isModerator: true };
    const admin = { id: 'admin', username: 'Admin', isAdmin: true };
    assert.throws(() => store.inbox(player));
    assert.equal(store.chat(target, 'Game', 'שלום'), 'שלום');
    assert.throws(() => store.chat(target, 'Game', 'spam'));
    now += 1000;
    assert.throws(() => store.chat(target, 'Game', 'מניאק'));
    const report = store.report(player, target, 'Game', { reason: 'abuse', details: '<script>unsafe</script>' });
    assert.equal(store.inbox(mod).reports[0].details, '<script>unsafe</script>');
    assert.equal(store.inbox(mod).reports[0].context.length, 1);
    assert.throws(() => store.report(player, target, 'Game', { reason: 'abuse', details: 'duplicate' }));
    assert.throws(() => store.sanction(player, target, { action: 'mute', minutes: 5, reason: 'test' }));
    assert.throws(() => store.sanction(mod, admin, { action: 'mute', minutes: 5, reason: 'test' }));
    assert.throws(() => store.sanction(mod, mod, { action: 'mute', minutes: 5, reason: 'test' }));
    assert.throws(() => store.sanction(mod, target, { action: 'ban', minutes: 0, reason: 'test' }));
    store.sanction(mod, target, { action: 'mute', minutes: 5, reason: 'flood' });
    assert.throws(() => store.chat(target, 'Game', 'hello'));
    now += 5 * 60000 + 1;
    assert.equal(store.chat(target, 'Game', 'hello'), 'hello');
    store.sanction(admin, mod, { action: 'ban', minutes: 0, reason: 'serious' });
    assert.ok(store.banMessage(mod.id));
    store.resolve(mod, report);
    assert.equal(store.inbox(admin).openCount, 0);
    const reloaded = new Moderation(filename, () => now);
    assert.ok(reloaded.banMessage(mod.id));
    reloaded.sanction(admin, mod, { action: 'unban', reason: 'reviewed' });
    assert.equal(reloaded.banMessage(mod.id), null);
    const originalRename = fs.renameSync;
    fs.renameSync = () => { throw new Error('disk failure'); };
    try { assert.throws(() => reloaded.sanction(mod, target, { action: 'ban', minutes: 5, reason: 'test' }), /disk failure/); }
    finally { fs.renameSync = originalRename; }
    assert.equal(reloaded.banMessage(target.id), null);
    console.log('PASS: profanity normalization/false positives, staff hierarchy, private reports, cooldown, mute expiry, ban persistence, resolution and rollback');
} finally {
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected directory');
    fs.rmSync(directory, { recursive: true, force: true });
}
