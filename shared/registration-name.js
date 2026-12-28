import { containsInappropriateText } from './profanity-filter.js';
export function registrationNameError(value) {
    if (typeof value !== 'string') return 'יש להזין שם משתמש.';
    const name = value.trim();
    if (!/^[A-Za-zא-ת0-9]+$/u.test(name)) return 'שם המשתמש יכול להכיל אותיות בעברית ובאנגלית בלבד וספרות, ללא מקפים או סימנים.';
    if (name.length < 4 || name.length > 12) return 'שם המשתמש צריך להכיל 4-12 תווים.';
    if (/^[0-9]+$/.test(name)) return 'שם המשתמש אינו יכול להכיל רק מספרים.';
    if (new Set(name.toLowerCase()).size === 1) return 'שם המשתמש אינו יכול להיות חזרה על אותה אות בלבד.';
    if (containsInappropriateText(name, { names: true })) return 'שם המשתמש מכיל מילים שאינן מתאימות למשחק. בחרו שם אחר.';
    return '';
}
