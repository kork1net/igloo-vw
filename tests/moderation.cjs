const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Moderation } = require('../server/moderation.cjs');
const { containsProfanity } = require('../server/chat-filter.cjs');
const { isAllowedChatText } = require('../shared/chat-text.js');
for (const text of ['שלום hello 123!', 'שָׁלוֹם', 'מחיר: 35 ₪', '"Hello" (שלום) - תודה…']) {
    assert.equal(isAllowedChatText(text), true, text);
}
for (const text of ['שלום 😀', 'hello 🇮🇱', '1️⃣', '☕', 'Привет', 'مرحبا', '你好', 'café', 'hi\u200bthere', 'hello\u202e']) {
    assert.equal(isAllowedChatText(text), false, text);
}
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-moderation-'));
try {
    for (const bad of ['מניאק', 'מְנִיאָק', 'מ.נ.י.א.ק', 'מננניאק', 'fuck', 'ＦＵＣＫ', 'f u c k', 'f\u200buck', '5h1t', 'בן-זונה']) {
        assert.equal(containsProfanity(bad), true, bad);
    }
    for (const good of ['שלום חברים', 'כוס קפה', 'מגזין', 'class', 'assignment', 'shitake', 'יש לי 150 מטבעות']) {
        assert.equal(containsProfanity(good), false, good);
    }
    for (const bad of ['מנ יא ק', 'מ ניאק', 'מני אק', 'אתה מנ יא ק עכשיו', 'בן זו נה',
        'fu ck', 'f uck', 'fu c k', 'hello sh it there', 'b i tch', 'מנ\tיא\nק', 'מנ. יא-ק']) {
        assert.equal(containsProfanity(bad), true, bad);
    }
    for (const good of ['אני מכין כוס קפה', 'בן אדם נחמד', 'אפשר לקנות חולצה', 'a good class assignment']) {
        assert.equal(containsProfanity(good), false, good);
    }
    // Persisted quotas apply to resolved reports too, and reset at Jerusalem midnight.
    let dailyNow = Date.parse('2026-12-18T21:00:00Z');
    const dailyFile = path.join(directory, 'daily.json');
    let daily = new Moderation(dailyFile, () => dailyNow);
    const dailyReporter = { id: 'daily-reporter', username: 'Daily' };
    const dailyRequest = { reason: 'abuse', details: 'test' };
    const dailyTarget = index => ({ id: `daily-target-${index}`, username: `Target${index}` });
    const firstDaily = daily.report(dailyReporter, dailyTarget(0), 'Game', dailyRequest);
    daily.resolve({ isAdmin: true, username: 'Admin' }, firstDaily);
    dailyNow += 61000;
    daily = new Moderation(dailyFile, () => dailyNow);
    assert.throws(() => daily.report(dailyReporter, dailyTarget(0), 'Shop', dailyRequest), /כבר דיווחתם/);
    for (let i = 1; i < 10; i++) {
        daily.report(dailyReporter, dailyTarget(i), 'Game', dailyRequest);
        dailyNow += 61000;
    }
    daily = new Moderation(dailyFile, () => dailyNow);
    assert.throws(() => daily.report(dailyReporter, dailyTarget(10), 'Game', dailyRequest), /10/);
    dailyNow = Date.parse('2026-12-18T22:00:00Z');
    assert.ok(daily.report(dailyReporter, dailyTarget(0), 'Game', dailyRequest));
    let now = 1000;
    let floodNow = 1000;
    const flood = new Moderation(path.join(directory, 'flood.json'), () => floodNow);
    const chatter = { id: 'chatter', username: 'Chatter' };
    assert.equal(flood.chat(chatter, 'Game', 'a'.repeat(100)).length, 70);
    assert.equal(flood.chat(chatter, 'Shop', 'rapid message'), 'rapid message');
    floodNow += 1000;
    assert.equal(flood.chat(chatter, 'Shop', 'hello there'), 'hello there');
    floodNow += 1000;
    assert.equal(flood.chat(chatter, 'Game', 'HELLO THERE!'), 'HELLO THERE!');
    floodNow += 1000;
    assert.equal(flood.chat(chatter, 'Cafe', 'h e l l o there'), 'h e l l o there');
    const messagesBeforeFlood = flood.messages.length;
    assert.throws(() => flood.chat(chatter, 'Game', 'different text'), /הצפה/);
    assert.equal(flood.messages.length, messagesBeforeFlood, 'Blocked messages never enter report context');
    assert.throws(() => flood.chat(chatter, 'Game', 'different text'), /בהמתנה/);
    assert.equal(flood.chat({ id: 'other-chatter' }, 'Game', 'independent'), 'independent');
    floodNow += 21000;
    assert.equal(flood.chat(chatter, 'Game', 'hello there'), 'hello there');
    for (let i = 0; i < 4; i++) {
        floodNow += 1000;
        flood.chat(chatter, 'Game', `message ${i}`);
    }
    floodNow += 1000;
    assert.throws(() => flood.chat(chatter, 'Game', 'sixth message'), /הצפה/);
    floodNow += 21000;
    flood.chat(chatter, 'Game', 'start again');
    for (let i = 0; i < 4; i++) assert.equal(flood.chat(chatter, 'Shop', `fast ${i}`), `fast ${i}`);
    assert.throws(() => flood.chat(chatter, 'Shop', 'fast fifth'), /הצפה/);
    floodNow += 21000;
    for (let i = 0; i < 7; i++) assert.throws(() => flood.chat(chatter, 'Shop', 'fuck'), /שאינן מתאימות/);
    assert.throws(() => flood.chat(chatter, 'Shop', 'eighth attempt'), /הצפה/);
    const filename = path.join(directory, 'moderation.json'), store = new Moderation(filename, () => now);
    const player = { id: 'player', username: 'Player' }, target = { id: 'target', username: 'Target' };
    const mod = { id: 'mod', username: 'Moderator', isModerator: true };
    const admin = { id: 'admin', username: 'Admin', isAdmin: true };
    assert.throws(() => store.inbox(player));
    assert.equal(store.chat(target, 'Game', 'שלום'), 'שלום');
    assert.equal(store.chat(target, 'Game', 'another message'), 'another message');
    now += 1000;
    assert.throws(() => store.chat(target, 'Game', 'מניאק'));
    assert.throws(() => store.report(player, { ...target, isAdmin: true }, 'Game', { reason: 'abuse', details: 'admin report' }), /לא ניתן לדווח על מנהלים/);
    const report = store.report(player, target, 'Game', { reason: 'abuse', details: '<script>unsafe</script>' });
    assert.equal(store.inbox(mod).reports[0].details, '<script>unsafe</script>');
    assert.equal(store.inbox(mod).reports[0].context.length, 2);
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
    assert.throws(() => store.deleteReport(player, report));
    assert.throws(() => store.deleteReport(mod, report));
    assert.throws(() => store.deleteReport(admin, 'missing'));
    store.deleteReport(admin, report);
    assert.equal(store.inbox(mod).reports.length, 0);
    assert.equal(store.data.actions.at(-1).action, 'deleteReport');
    assert.throws(() => store.resolve(mod, report), 'Deleted reports cannot return to the list');
    assert.throws(() => store.report(player, target, 'Game', { reason: 'abuse', details: 'duplicate after deletion' }),
        'Deleting must not reset the daily reporting quota');
    const reloaded = new Moderation(filename, () => now);
    assert.equal(reloaded.inbox(admin).reports.length, 0, 'Deletion survives restarting');
    assert.ok(reloaded.banMessage(mod.id));
    reloaded.sanction(admin, mod, { action: 'unban', reason: 'reviewed' });
    assert.equal(reloaded.banMessage(mod.id), null);
    const originalRename = fs.renameSync;
    fs.renameSync = () => { throw new Error('disk failure'); };
    try { assert.throws(() => reloaded.sanction(mod, target, { action: 'ban', minutes: 5, reason: 'test' }), /disk failure/); }
    finally { fs.renameSync = originalRename; }
    assert.equal(reloaded.banMessage(target.id), null);
    console.log('PASS: split profanity/false positives, persisted daily report quotas/reset, staff hierarchy, private reports, cooldown, mute expiry, ban persistence, resolution and rollback');
} finally {
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected directory');
    fs.rmSync(directory, { recursive: true, force: true });
}
