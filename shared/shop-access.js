export function catalogAllowedInRoom(room, catalogId = 'main') {
    if (catalogId === 'exclusive') return true;
    if (catalogId === 'wizard') return room === 'IglooInterior';
    return room === 'Shop' && ['main', 'hair', 'colors'].includes(catalogId);
}
