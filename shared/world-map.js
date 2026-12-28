import { canEnterRoom } from './room-access.js';

export const worldMapSize = { width: 617, height: 368 };

// Coordinates follow the unscaled artwork. Smaller building regions are drawn
// after the surrounding areas so each door remains a separate destination.
export const worldMapRegions = [
    { id: 'square', name: 'הכיכר הראשית', room: 'Game', points: [[181,193],[249,194],[291,196],[353,183],[381,197],[404,218],[405,254],[390,277],[375,291],[328,307],[248,310],[206,296],[174,276],[153,248],[153,224]] },
    { id: 'heart', name: 'לב האי', room: 'IglooCenter', points: [[198,104],[230,96],[329,95],[363,112],[368,151],[378,179],[350,195],[292,195],[255,192],[232,199],[192,183],[194,160],[211,139]] },
    { id: 'mountains', name: 'ההרים', points: [[75,132],[94,108],[112,87],[128,81],[137,54],[151,74],[170,94],[177,80],[197,109],[207,126],[210,150],[191,176],[143,171],[115,164],[82,150]] },
    { id: 'camp', name: 'המחנה', points: [[350,110],[385,104],[395,85],[419,89],[419,107],[444,109],[464,122],[472,157],[468,174],[445,190],[392,188],[376,177],[367,150]] },
    { id: 'harbor', name: 'הנמל', points: [[456,137],[474,126],[474,111],[500,95],[527,87],[553,99],[572,114],[573,127],[604,114],[607,149],[579,165],[565,182],[510,183],[495,164],[487,144],[465,151]] },
    { id: 'shop', name: 'החנות', room: 'Shop', points: [[199,222],[207,215],[214,213],[217,219],[239,223],[247,231],[244,252],[232,260],[207,254],[200,246]] },
    { id: 'cafe', name: 'בית הקפה', room: 'Cafe', points: [[321,218],[345,217],[356,214],[362,221],[363,251],[351,259],[324,256],[320,246]] },
    { id: 'igloo', name: 'האיגלו', room: 'IglooInterior', points: [[261,131],[267,121],[279,115],[293,115],[305,122],[310,134],[306,145],[294,149],[269,146]] }
];

export const worldMapLocations = {
    Game: { name: 'הכיכר הראשית', x: 309, y: 257 },
    Shop: { name: 'החנות', x: 224, y: 248 },
    Cafe: { name: 'בית הקפה', x: 343, y: 247 },
    IglooCenter: { name: 'לב האי', x: 252, y: 159 },
    IglooInterior: { name: 'האיגלו', x: 285, y: 133 }
};

export function mapRegionState(region, user, currentRoom) {
    if (!region.room) return 'coming-soon';
    if (region.room === currentRoom) return 'current';
    return canEnterRoom(user, region.room) ? 'available' : 'restricted';
}

export function mapRegionBounds(region) {
    const xs = region.points.map(point => point[0]), ys = region.points.map(point => point[1]);
    return { left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}
