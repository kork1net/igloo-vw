import { getClothingTexture, applyClothingColor } from '../items/Clothing';

export function createModeratorBadge(scene, container, visible) {
    const source = scene.textures.get('admin-symbol').getSourceImage();
    const color = { texture: 'admin-symbol', hue: 150, frameWidth: source.width, frameHeight: source.height };
    const texture = getClothingTexture(scene, color);
    const badge = scene.add.image(0, 61, texture, texture === 'admin-symbol' ? undefined : 0)
        .setVisible(visible === true);
    badge.setScale(22 / badge.height);
    applyClothingColor(scene, badge, color);
    container.add(badge);
    return badge;
}
