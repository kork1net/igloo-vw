// Keep these identifiers in sync with the version shown in each document.
export const legalVersions = Object.freeze({
    rules: '2026-12-26-draft.1',
    privacy: '2026-12-26-draft.1'
});

export function isMinorBirthDate(birthDate, now = new Date()) {
    if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false;
    const cutoff = `${now.getUTCFullYear() - 18}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
    return birthDate > cutoff;
}

export function registrationConsentError(consent, birthDate, now = new Date()) {
    if (consent?.rulesAccepted !== true || consent?.privacyAccepted !== true) {
        return 'יש לקרוא ולאשר את כללי המשחק ואת מדיניות הפרטיות כדי להירשם.';
    }
    if (consent.rulesVersion !== legalVersions.rules || consent.privacyVersion !== legalVersions.privacy) {
        return 'המסמכים עודכנו. רעננו את העמוד, קראו את המסמכים ואשרו מחדש.';
    }
    if (isMinorBirthDate(birthDate, now) && consent.guardianDeclared !== true) {
        return 'למשתמשים מתחת לגיל 18 נדרשת הצהרה שהורה או אפוטרופוס קרא ואישר את ההשתתפות.';
    }
    return '';
}
