import { rankSymbol, rankSymbolDisplaySize } from '../../../shared/rank-symbol';

export function setRankBadge(badge, level, size = badge.getData('rankBadgeSize') || 80) {
    if (badge.getData('rankLevel') === level && badge.getData('rankBadgeSize') === size) return badge;
    const symbol = rankSymbol(level);
    badge.setTexture(symbol.texture, symbol.frame);
    const scale = rankSymbolDisplaySize(level, size) / Math.max(badge.width, badge.height);
    badge.setData('rankLevel', level).setData('rankBadgeSize', size).setData('rankBaseScale', scale);
    badge.setScale(scale);
    return badge;
}

export function createRankBadge(scene, x, y, level, size) {
    const symbol = rankSymbol(level);
    return setRankBadge(scene.add.image(x, y, symbol.texture, symbol.frame), level, size);
}
