import { addHoverOutline } from '../ui/HoverOutline';
import { addButtonHover } from '../ui/ButtonHover';
import { isBalloonCatalogActive } from '../../../shared/shop-access';

export function createBalloonCatalog(scene) {
    if (!isBalloonCatalogActive()) return null;
    const fountain = scene.fountain, scale = fountain.scaleX;
    const balloons = scene.add.image(fountain.x - 225 * scale, fountain.y - 20 * scale, 'balloons-catalog')
        .setOrigin(0, 1).setScale(scale).setDepth(fountain.depth + .001)
        .setInteractive({ pixelPerfect: true, alphaTolerance: 128, useHandCursor: true });
    const outline = addHoverOutline(scene, balloons);
    addButtonHover(scene, balloons, [balloons, outline]);
    balloons.on('pointerdown', (pointer, x, y, event) => {
        event?.stopPropagation();
        if (!scene.input.enabled || !isBalloonCatalogActive()) return;
        scene.sound.play('wood-tap-ui');
        scene.openShopCatalog('balloons');
    });
    const expiry = scene.time.addEvent({ delay: 1000, loop: true, callback: () => {
        if (isBalloonCatalogActive()) return;
        if (scene.catalogOpen && scene.activeCatalogId === 'balloons' && scene.inventoryWindow) scene.toggleInventory();
        balloons.destroy();
    } });
    balloons.once('destroy', () => { expiry.remove(); outline.destroy(); });
    return balloons;
}
