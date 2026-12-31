const skinOrder = ['body-color/skin-light', 'body-color/skin', 'body-color/skin-tan', 'body-color/skin-dark'];
const baggyOrder = ['pants/baggy-gray-pants--black', 'pants/baggy-gray-pants', 'pants/baggy-gray-pants--white'];
const itemGroup = item => skinOrder.includes(item.id) ? 'body-color/skin' : item.sortGroup || item.sourceItem || item.id;
const colorOrder = item => Math.max(0, skinOrder.includes(item.id) ? skinOrder.indexOf(item.id) : baggyOrder.indexOf(item.id));

export function compareItems(a, b) {
    const groupA = itemGroup(a);
    const groupB = itemGroup(b);
    if (groupA === groupB && (groupA === 'body-color/skin' || groupA === 'pants/baggy-gray-pants')) {
        return colorOrder(a) - colorOrder(b) || a.id.localeCompare(b.id, 'en');
    }
    return (a.order ?? 0) - (b.order ?? 0)
        || groupA.localeCompare(groupB, 'en', { numeric: true })
        || colorOrder(a) - colorOrder(b)
        || a.id.localeCompare(b.id, 'en', { numeric: true });
}

export function compareInventoryItems(a, b) {
    return (b.inventoryRelease ?? 0) - (a.inventoryRelease ?? 0) || compareItems(a, b);
}
