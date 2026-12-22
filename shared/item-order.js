export function compareItems(a, b) {
    const groupA = a.sortGroup || a.sourceItem || a.id;
    const groupB = b.sortGroup || b.sourceItem || b.id;
    return (a.order ?? 0) - (b.order ?? 0)
        || groupA.localeCompare(groupB, 'en', { numeric: true })
        || a.id.localeCompare(b.id, 'en', { numeric: true });
}
