import { profanityTerms, embeddedProfanityTerms, restrictedNameTerms,
    directedInsults, blockedPhrases, sexualCompoundRoots, sexualCompoundEndings, restrictedChatTerms } from './profanity-terms.js';

export const inappropriateChatError = 'ההודעה מכילה מילים שאינן מתאימות לצ׳אט. נסו לנסח אותה אחרת.';
const finals = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const compact = word => word.replace(/[ךםןףץ]/g, letter => finals[letter]).replace(/([a-zא-ת])\1+/g, '$1');
const canonical = word => compact(word.toLowerCase().replace(/[^a-zא-ת]/g, ''));
const prefixes = ['', 'ו', 'ה', 'ב', 'ל', 'מ', 'כ', 'ש', 'י', 'יא', 'וה', 'ול', 'וב', 'ומ', 'וכ', 'שה', 'שב', 'מה', 'בה', 'לה', 'וכש',
    'אתה', 'את', 'אתם', 'אתן', 'אני', 'הוא', 'היא', 'הם', 'הן'];
const words = new Set(profanityTerms.map(canonical));
const chatOnly = new Set(restrictedChatTerms.map(canonical));
const embedded = embeddedProfanityTerms.map(canonical);
const nameOnly = new Set(restrictedNameTerms.map(canonical));
const sexualRoots = sexualCompoundRoots.map(canonical);
const sexualEndings = sexualCompoundEndings.map(canonical);
const safeWords = new Set(['מזין', 'מזינה', 'מזינים', 'מזינות', 'תזונה', 'בתזונה', 'לתזונה', 'התזונה', 'מגזין', 'מגזינים', 'קוזין',
    'מאזין', 'מאזינה', 'מאזינים', 'מאזינות', 'אפין', 'אופין', 'לפינת', 'פינה', 'פינת', 'פינות', 'פינתי', 'פינתית',
    'ספינה', 'ספינות', 'דולפין', 'דולפינים', 'פינק', 'פינקי', 'פינחס', 'דפינה', 'דלפין', 'פינלנד', 'פיניש', 'פינוק', 'פינוקים'].map(canonical));
// Preserve legitimate double-yod spellings before repetition normalization.
// Otherwise "שייט" (sailing) becomes identical to the swear word "שיט".
const surfaceSafeWords = new Set(['שייט', 'שייטים', 'שייטת', 'שייטות']);
const phrases = new Set(blockedPhrases.map(canonical));
for (const target of ['אתה', 'את', 'אתם', 'אתן']) for (const qualifier of ['', 'ממש', 'פשוט', 'סתם', 'כל כך']) {
    for (const insult of directedInsults) phrases.add(canonical(`${target} ${qualifier} ${insult}`));
}
for (const target of ['you are', 'youre', 'ur', 'you']) for (const qualifier of ['', 'so', 'really', 'a', 'an']) {
    for (const insult of ['idiot', 'stupid', 'ugly', 'fat', 'dumb', 'retard']) phrases.add(canonical(`${target} ${qualifier} ${insult}`));
}
// Only adjacent transpositions of longer, explicit words; generic edit-distance
// matching would wrongly reject innocent words such as pitch, batch and class.
const typoWords = new Set();
for (const word of words) if (word.length >= 5) for (let i = 0; i < word.length - 1; i++) {
    typoWords.add(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
}
const shortMaskedWords = new Set(['פאק', 'שיט'].map(canonical));
const maskWords = [...words].filter(word => word.length >= 4 || shortMaskedWords.has(word));
const maxJoined = Math.max(...[...words, ...phrases].map(word => word.length)) + 3;
const nameSubstringExceptions = new Set(['shit', 'dick', 'cock', 'cunt', 'slut', 'zona', 'damn', 'piss', 'crap']);
const nameSubstrings = [...words].filter(word => word.length >= 4 && !nameSubstringExceptions.has(word));
const nameDecorations = ['x', 'xx', 'the', 'mr', 'dr', 'king', 'queen', 'super', 'mega', 'nice', 'big', 'little', 'im'];

function variants(value) {
    const text = value.slice(0, 512).normalize('NFKC').normalize('NFD').toLowerCase().replace(/[\p{M}\p{Cf}]/gu, '')
        .replace(/([a-zא-ת])\?(?=\s|$)/g, '$1 ');
    const leet = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't' };
    const result = new Set([text.replace(/[0-9]/g, ''), text.replace(/[013456789@$!|+]/g, c => leet[c]),
        text.replace(/[013456789@$!|+]/g, c => c === '1' || c === '|' || c === '!' ? 'l' : leet[c])]);
    const withoutTrailingDigits = text.replace(/(?<=[a-zא-ת])\d+(?=$|[^a-zא-ת0-9])/g, '');
    result.add(withoutTrailingDigits.replace(/[013456789@$!|+]/g, c => leet[c]));
    // Digits decorating an obfuscated name/token must not disguise the word.
    result.add(text.replace(/\b\d+|\d+\b/g, '').replace(/[013456789@$!|+]/g, c => leet[c]));
    if (/[א-ת]/.test(text)) for (const one of ['י', 'ו']) {
        result.add(withoutTrailingDigits.replace(/[01]/g, c => c === '0' ? 'ו' : one).replace(/[2-9]/g, ''));
    }
    return [...result];
}

function maskedMatch(pattern, word) {
    const visible = pattern.replace(/[*#?]/g, '').length;
    if (visible < 2) return /^f[*#]{2,}$/.test(pattern) && word.startsWith('fuck');
    if (!/[*#?]/.test(pattern)) return false;
    if (visible > word.length) return false;
    const first = pattern.search(/[*#?]/), tail = pattern.match(/[a-zא-ת]+$/)?.[0] || '';
    if (!word.startsWith(pattern.slice(0, first)) || !word.endsWith(tail)) return false;
    // A small glob DP, bounded by the word/message limits; never run a regex
    // assembled from untrusted input or accept a mask made entirely of symbols.
    let row = Array(word.length + 1).fill(false); row[0] = true;
    for (const letter of pattern.replace(/[*#?]+/g, '*')) {
        const next = Array(word.length + 1).fill(false);
        if (letter === '*') next[0] = row[0];
        for (let i = 1; i <= word.length; i++) next[i] = letter === '*'
            ? row[i] || next[i - 1] : row[i - 1] && letter === word[i - 1];
        row = next;
    }
    return row[word.length];
}

function repeatedWord(word) {
    for (let size = 3; size <= Math.min(maxJoined, word.length / 2); size++) {
        if (word.length % size === 0 && words.has(word.slice(0, size))
            && word === word.slice(0, size).repeat(word.length / size)) return true;
    }
    return false;
}

function blockedCandidate(candidate, names) {
    if (prefixes.some(prefix => candidate.startsWith(prefix) && surfaceSafeWords.has(candidate.slice(prefix.length)))) return false;
    const word = compact(candidate);
    if (prefixes.some(prefix => word.startsWith(prefix) && safeWords.has(word.slice(prefix.length)))
        && !(names && nameOnly.has(word))) return false;
    if (embedded.some(root => word.includes(root))) return true;
    if (repeatedWord(word)) return true;
    for (const prefix of prefixes) {
        if (!word.startsWith(prefix)) continue;
        const core = word.slice(prefix.length);
        if (!names && chatOnly.has(canonical(core))) return true;
        if (safeWords.has(core)) continue;
        if (sexualRoots.some(root => core === root || sexualEndings.some(ending => core === root + ending || core === ending + root))) return true;
        if (words.has(core) || phrases.has(core) || typoWords.has(core) || names && nameOnly.has(core)) return true;
        if (/[*#?]/.test(core) && maskWords.some(term => maskedMatch(core, term))) return true;
    }
    if (names) {
        if (sexualRoots.some(root => root !== canonical('פין') && word.includes(root))) return true;
        if (nameSubstrings.some(term => word.includes(term))) return true;
        for (const decoration of nameDecorations) if (word.startsWith(decoration)) {
            const core = word.slice(decoration.length);
            if (words.has(core) || nameOnly.has(core) || typoWords.has(core)) return true;
        }
    }
    return false;
}

export function containsInappropriateText(value, { names = false } = {}) {
    if (typeof value !== 'string' || !value) return false;
    for (const variant of variants(value)) {
        const tokens = variant.match(/[a-zא-ת*#?]+/g) || [];
        for (let start = 0; start < tokens.length; start++) {
            if (!/[a-zא-ת]/.test(tokens[start])) continue;
            let joined = '';
            for (let end = start; end < tokens.length && end - start < maxJoined; end++) {
                joined += tokens[end];
                if (blockedCandidate(joined, names)) return true;
                if (compact(joined).length > maxJoined) break;
            }
        }
    }
    return false;
}
