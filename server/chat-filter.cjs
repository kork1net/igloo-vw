const terms = [
    'זונה', 'זונות', 'בןזונה', 'בתזונה', 'מניאק', 'מניאקים', 'מניאקית',
    'שרמוטה', 'שרמוטות', 'כוסאמק', 'כוסעמק', 'כוסאמאשלך', 'כוסאימאשלך',
    'חרא', 'זין', 'תזדיין', 'תזדייני', 'תזדיינו', 'פאקינג',
    'fuck', 'fucking', 'fuckyou', 'shit', 'bitch', 'asshole', 'motherfucker'
];
const compact = text => text.replace(/(\p{L})\1+/gu, '$1');
const blocked = new Set(terms.map(compact));

function containsProfanity(message) {
    const normalized = message.normalize('NFKC').toLowerCase().replace(/[\p{M}\p{Cf}]/gu, '')
        .replace(/[013457]/g, digit => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[digit]);
    const candidates = normalized.replace(/[^\p{L}\p{N}\s]/gu, '').match(/\p{L}+/gu) || [];
    const words = normalized.match(/\p{L}+/gu) || [];
    for (let i = 0; i < words.length; i++) {
        if ([...words[i]].length !== 1) continue;
        let spelled = words[i];
        while (i + 1 < words.length && [...words[i + 1]].length === 1) spelled += words[++i];
        candidates.push(spelled);
    }
    return candidates.some(word => {
        const canonical = compact(word);
        return blocked.has(canonical) || (/^[והבל]/u.test(canonical) && blocked.has(canonical.slice(1)));
    });
}
module.exports = { containsProfanity };
