import { rankSymbol, rankSymbolDisplaySize, rankSymbolViewport } from '../../../shared/rank-symbol';

export function setRankBadge(badge, level, size = badge.getData('rankBadgeSize') || 80) {
    if (badge.getData('rankLevel') === level && badge.getData('rankBadgeSize') === size) return badge;
    const symbol = rankSymbol(level);
    badge.setTexture(symbol.texture, symbol.frame);
    const viewport = rankSymbolViewport(level);
    badge.setCrop(viewport.x, viewport.y, viewport.width, viewport.height);
    badge.setOrigin((viewport.x + viewport.width / 2) / badge.width,
        (viewport.y + viewport.height / 2) / badge.height);
    const scale = rankSymbolDisplaySize(level, size) * (level === 10 ? 1.1 : 1)
        / Math.max(viewport.width, viewport.height);
    badge.setData('rankLevel', level).setData('rankBadgeSize', size).setData('rankBaseScale', scale);
    badge.setData('rankViewport', viewport);
    badge.setScale(scale);
    return badge;
}

export function createRankBadge(scene, x, y, level, size) {
    const symbol = rankSymbol(level);
    return setRankBadge(scene.add.image(x, y, symbol.texture, symbol.frame), level, size);
}
