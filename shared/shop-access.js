export const balloonCatalogEndsAt = Date.parse('2027-01-08T00:00:00+02:00');
export const isBalloonCatalogActive = (now = Date.now()) => Number.isFinite(now) && now < balloonCatalogEndsAt;

export function catalogAllowedInRoom(room, catalogId = 'main') {
    if (catalogId === 'balloons') return room === 'Game' && isBalloonCatalogActive();
    if (catalogId === 'exclusive') return true;
    if (catalogId === 'wizard') return room === 'IglooInterior';
    if (catalogId === 'cafe') return room === 'Cafe';
    return room === 'Shop' && ['main', 'hair', 'colors'].includes(catalogId);
}
