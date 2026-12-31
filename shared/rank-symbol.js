import sheets from './rank-symbols.json' with { type: 'json' };

export const rankSymbolSheets = sheets;
export function rankSymbol(level) {
    if (!Number.isInteger(level) || level < 1) throw new Error('Invalid rank');
    const sheet = [...sheets].reverse().find(sheet => sheet.firstLevel <= level);
    return { texture: sheet.texture, frame: level - sheet.firstLevel };
}

export function rankSymbolDisplaySize(level, size) {
    // Rank 9 uses a larger visible silhouette than the earlier badges;
    // account for its transparent frame while preserving the native ratio.
    return level === 9 ? size * 48 / 50 * 1.25 * 58 / 54
        : level === 10 ? size * 48 / 50 * 1.25 * 72 / 64 : size;
}

export function rankSymbolViewport(level) {
    const symbol = rankSymbol(level), sheet = sheets.find(sheet => sheet.texture === symbol.texture);
    // The old rank-9 cell was moved six pixels in each direction onto a
    // larger canvas. Preserve its old crop, center and display scale exactly.
    return level === 9 ? { x: 6, y: 6, width: 56, height: 58 }
        : { x: 0, y: 0, width: sheet.frameWidth, height: sheet.frameHeight };
}
