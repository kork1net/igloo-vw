const assert = require('node:assert/strict');
const { containsInappropriateText } = require('../shared/profanity-filter.js');
for (const term of ['מיקמק', 'טרופי']) {
    for (const separator of ['', ' ', '.', '-', '*', '#', '\u200b']) {
        assert.equal(containsInappropriateText([...term].join(separator)), true, term+' separated by '+separator);
    }
    assert.equal(containsInappropriateText('שיחקתי ב'+term+' היום'),true);
    assert.equal(containsInappropriateText(term,{names:true}),false,'Chat-only restriction does not change name policy');
}
assert.equal(containsInappropriateText('אקלים טרופיים'),false,'Other words are not matched by substring');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { performance } = require('node:perf_hooks');
const { containsInappropriateText: blocked } = require('../shared/profanity-filter.js');
const { containsProfanity } = require('../server/chat-filter.cjs');
const { registrationNameError } = require('../shared/registration-name.js');
const { Moderation } = require('../server/moderation.cjs');

const bad = ['fuck', 'FUUUCCCK', 'ＦＵＣＫ', 'f.u.c.k', 'f _ u _ c _ k', 'fu ck',
    'f**k', 'fu*k', 'f***', 'f#ck', 'sh*t', 'sh1t', '5h1t123', '$hit', 'b!tch', 'b1tch',
    'a$$hole', 'fukcing', 'fuckfuck', 'f2u3c4k', 'מניאק', 'מְנִיאָק', 'מנ1אק', 'מנ1אק123',
    'מנ. יא-ק', 'מ נ י א ק', 'מנייאאאק', 'מנאיק', 'והמניאק', 'מניאקית', 'מניאקים',
    'שרמוטות', 'כוס אמק', 'כ*סאמק', 'בן ז*נה', 'אתהז*נה', 'ז0נה', 'ז1נה', 'זי ן',
    'f\u200buck', 'יחרא', 'יאזונה', 'מטומטם', 'טמבל', 'אתה ממש מטומטם', 'אתהטיפש', 'שאתהטיפש', 'את דפוקה', 'אתה הומו',
    'you are stupid', "you're an idiot", 'youre so stupid', 'u r stupid',
    'הלוואי שתמות', 'אני אהרוג אותך', 'i will kill you', 'kill yourself', 'send me nudes',
    'שלחי לי תמונה בעירום', 'פורנו', 'סקס', 'faggot', 'nigger', 'sharmuta', 'kus emek'];
// "u r" is deliberately covered by split chunks rather than a language model.
bad.push('בולבול', 'ב ו ל ב ו ל', 'בולבול123', 'זיןענק', 'זין ענק', 'זיןגדול', 'הזיןשלי', 'פיןענק', 'ציציגדול');
bad.push('פאק', 'שיט', 'פ*ק', 'ש*ט', 'ש#ט', 'בולשיט', 'בול שיט', 'פאקין', 'פאקיט', 'פאקוף', 'מאדרפאקר',
    'וואט דה פאק', 'wtf', 'W T F', 'stfu', 'gtfo', 'ffs', 'fml', 'phuck', 'fuq', 'fuking',
    'crap', 'crappy', 'damn', 'dammit', 'piss', 'pissed', 'shite', 'bullshite', 'פאאאאאק', 'שיייטטט');
for (const text of bad) assert.equal(blocked(text), true, text);
for (const word of ['fuck', 'מניאק', 'שרמוטה', 'bitch', 'פאק', 'שיט', 'בולשיט', 'stfu']) {
    for (const separator of [' ', '.', '-', '_', '\t']) {
        assert.equal(blocked([...word].join(separator)), true, word + '/' + separator);
    }
}
const good = ['שלום חברים', 'כוס קפה', 'כוסמין', 'מגזין', 'משקה מזין', 'אני שומר על תזונה',
    'בתזונה שלי יש חלב', 'השלמתי משימה', 'אפשר לקבל עזרה?', 'הדמות בלי בגדים',
    'אני הומו', 'הדלת סתומה', 'להרוג סליים במשחק', 'אני מרגיש עצוב ורוצה עזרה',
    'class', 'classic', 'assignment', 'assistant', 'shitake', 'cocktail', 'cockatiel',
    'pitch', 'batch', 'a little bit?', 'what?', 'the shirt is blue', 'I like this game',
    'יש לי 150 מטבעות', 'I have 35 coins', 'אפשר לקנות חולצה', 'a good class assignment', 'יש לי אפס מטבעות', 'צריך שמן למטבח'];
good.push('מאזין למוזיקה', 'דולפין', 'ספינה', 'פינה', 'פינחס', 'המגזין החדש');
good.push('שיטה טובה', 'השיטות האלה עובדות', 'תכשיט יפה', 'תכשיטים כחולים', 'אני אוהב שייט',
    'יצאנו לשייט', 'השייטים חזרו', 'scrap paper', 'a shipment arrived', 'the dam is open');
for (const text of good) assert.equal(blocked(text), false, text);
for (const text of [...bad, ...good]) assert.equal(containsProfanity(text), blocked(text), 'Server/client parity: ' + text);
for (const name of ['בולבול', 'זיןענק', 'בולבולגדול', 'זיןגדול123', 'Kingבולבול', 'ענקזין', 'אחלהזין', 'B1tch99', '5h1t123', 'מנ1אק', 'מניאק123', 'NiceBitch', 'KingDick', 'YouAreStupid', 'הומו', 'הווומוו']) {
    assert.ok(registrationNameError(name), name);
}
for (const name of ['מאזין', 'דולפין', 'פינחס', 'Koko', 'Shira', 'Assaf', 'Player123', 'קוזין', 'מגזין', 'מיכאל', 'סתיו', 'Naor', 'Dickson', 'Shitake', 'Scunthorpe', 'Classic', 'HomoSapiens']) {
    assert.equal(registrationNameError(name), '', name);
}
for (const value of [null, undefined, {}, 3, '']) assert.equal(blocked(value), false);
const started = performance.now();
for (let i = 0; i < 1000; i++) blocked(i % 2 ? 'a '.repeat(35) : 'f' + '*'.repeat(68) + 'k');
assert.ok(performance.now() - started < 5000, 'Bounded normalization/mask matching');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-strong-filter-'));
try {
    let now = 10000;
    const store = new Moderation(path.join(directory, 'moderation.json'), () => now);
    const user = { id: 'speaker', username: 'Speaker' };
    assert.equal(store.chat(user, 'Game', 'fu'), 'fu');
    const before = store.messages.length;
    assert.throws(() => store.chat(user, 'Game', 'ck'), /שאינן מתאימות/);
    assert.equal(store.messages.length, before, 'Blocked fragment must not reach chat context');
    assert.equal(store.chat(user, 'Game', 'שלום חברים'), 'שלום חברים');
    assert.equal(store.chat(user, 'Game', 'sh'), 'sh');
    assert.equal(store.chat({ id: 'different' }, 'Game', 'it'), 'it', 'Never combine users');
    assert.equal(store.chat(user, 'Shop', 'it'), 'it', 'Never combine rooms');
    assert.equal(store.chat(user, 'Game', 'sh'), 'sh');
    now += 5001;
    assert.equal(store.chat(user, 'Game', 'it'), 'it', 'Old fragments expire');
    for (let i = 0; i < 100; i++) assert.equal(store.chat(user, 'Game', 'normal message ' + i), 'normal message ' + i);
    console.log(`PASS: ${bad.length} offensive cases, separators, ${good.length} benign cases, names, bounded work, cross-message fragments and unrestricted normal conversation`);
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
