export function emailError(value) {
    if (typeof value !== 'string') return 'יש להזין כתובת אימייל תקינה.';
    const email = value.trim();
    if (!email) return '';
    if (email.length > 254 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(email)
        || email.split('@')[0].length > 64 || email.startsWith('.') || email.includes('..') || email.includes('.@')) {
        return 'יש להזין כתובת אימייל תקינה.';
    }
    return '';
}

export function birthDateError(value, now = new Date()) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'יש להזין תאריך לידה.';
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || value < '1900-01-01') {
        return 'יש להזין תאריך לידה תקין.';
    }
    const cutoff = new Date(Date.UTC(now.getUTCFullYear() - 5, now.getUTCMonth(), now.getUTCDate()));
    return date > cutoff ? 'ההרשמה לאיגלו מותרת מגיל 5 ומעלה.' : '';
}
