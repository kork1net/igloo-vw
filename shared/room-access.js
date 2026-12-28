// Shared with the login screen and server; moderators remain ordinary players.
export function canEnterRoom(user, room) {
    return ['Game', 'Shop', 'Cafe', 'IglooCenter', 'IglooInterior'].includes(room);
}

export function roomMovementMargin(room) {
    return room === 'IglooCenter' ? 20 : room === 'Game' ? 25 : 65;
}
