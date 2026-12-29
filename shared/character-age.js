export function characterCreatedAt(user) {
    const value = user?.createdAt || (user?.legalConsent?.source === 'registration' ? user.legalConsent.acceptedAt : null);
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
    return new Date(value).toISOString();
}

export function characterAgeDays(createdAt, now = Date.now()) {
    const timestamp = typeof createdAt === 'string' ? Date.parse(createdAt) : NaN;
    return Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 86400000)) : null;
}

export function characterAgeLabel(createdAt, compact = false) {
    const days = characterAgeDays(createdAt);
    const value = days === null ? 'לא ידוע' : `${days.toLocaleString('he-IL')} ימים`;
    return compact ? value : `גיל הדמות: ${value}`;
}

