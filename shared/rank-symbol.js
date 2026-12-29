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
    return level === 9 ? size * 48 / 50 * 1.25 * 58 / 54 : size;
}
