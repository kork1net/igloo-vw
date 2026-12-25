import { profanityTerms } from './profanity-terms.js';
const compact = text => text.replace(/(\p{L})\1+/gu, '$1');
const blocked = profanityTerms.map(compact);
// Reserved as account names; ordinary chat uses its separate vocabulary.
const restrictedNames = new Set(['הומו', 'הומואים', 'homo', 'faggot', 'nigger'].map(compact));
function inappropriateName(name) {
    const lower = name.toLowerCase();
    const versions = [lower.replace(/[0-9]/g, ''), lower.replace(/[013457]/g,
        digit => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[digit]).replace(/[0-9]/g, '')].map(compact);
    // Longer terms also match names with added prefixes/suffixes. Short terms
    // require a whole-name match to avoid rejecting ordinary Hebrew names.
    return versions.some(version => restrictedNames.has(version)
        || blocked.some(word => word.length >= 4 ? version.includes(word) : version === word));
}
export function registrationNameError(value) {
    if (typeof value !== 'string') return 'יש להזין שם משתמש.';
    const name = value.trim();
    if (!/^[A-Za-zא-ת0-9]+$/u.test(name)) return 'שם המשתמש יכול להכיל אותיות בעברית ובאנגלית בלבד וספרות, ללא מקפים או סימנים.';
    if (name.length < 4 || name.length > 12) return 'שם המשתמש צריך להכיל 4-12 תווים.';
    if (/^[0-9]+$/.test(name)) return 'שם המשתמש אינו יכול להכיל רק מספרים.';
    if (new Set(name.toLowerCase()).size === 1) return 'שם המשתמש אינו יכול להיות חזרה על אותה אות בלבד.';
    if (inappropriateName(name)) return 'שם המשתמש מכיל מילים שאינן מתאימות למשחק. בחרו שם אחר.';
    return '';
}
