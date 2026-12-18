const terms = [
    'זונה', 'זונות', 'בןזונה', 'בתזונה', 'מניאק', 'מניאקים', 'מניאקית',
    'שרמוטה', 'שרמוטות', 'כוסאמק', 'כוסעמק', 'כוסאמאשלך', 'כוסאימאשלך',
    'חרא', 'זין', 'תזדיין', 'תזדייני', 'תזדיינו', 'פאקינג',
    'fuck', 'fucking', 'fuckyou', 'shit', 'bitch', 'asshole', 'motherfucker'
];
const compact = text => text.replace(/(\p{L})\1+/gu, '$1');
const blocked = new Set(terms.map(compact));
const maxLength = Math.max(...[...blocked].map(word => word.length)) + 1;
const isBlocked = word => blocked.has(word) || (/^[והבל]/u.test(word) && blocked.has(word.slice(1)));

function containsProfanity(message) {
    const normalized = message.normalize('NFKC').toLowerCase().replace(/[\p{M}\p{Cf}]/gu, '')
        .replace(/[013457]/g, digit => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[digit]);
    const candidates = normalized.replace(/[^\p{L}\p{N}\s]/gu, '').match(/\p{L}+/gu) || [];
    // Join adjacent chunks, including mixed splits such as "fu ck" or "מנ יא ק".
    // Match complete chunks rather than substrings inside legitimate words.
    for (let start = 0; start < candidates.length; start++) {
        let joined = '';
        for (let end = start; end < candidates.length; end++) {
            joined = compact(joined + candidates[end]);
            if (joined.length > maxLength) break;
            if (isBlocked(joined)) return true;
        }
    }
    return false;
}
module.exports = { containsProfanity };
