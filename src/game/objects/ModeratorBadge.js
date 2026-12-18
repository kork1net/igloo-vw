import { getClothingTexture } from '../items/Clothing';
import { TintModes } from 'phaser';

export function createModeratorBadge(scene, container, visible, { showLabel = false } = {}) {
    const badgeGroup = scene.add.container(0, 0).setVisible(visible === true);
    container.add(badgeGroup);
    const source = scene.textures.get('admin-symbol').getSourceImage();
    const color = {
        texture: 'admin-symbol', frameWidth: source.width, frameHeight: source.height,
        palette: { '#8ebfff': '#ffe878', '#5791de': '#f2c52e', '#004cb0': '#a87508' }
    };
    const texture = getClothingTexture(scene, color);
    const badge = scene.add.image(0, showLabel ? 73 : 61, texture, texture === 'admin-symbol' ? undefined : 0)
        .setVisible(visible === true);
    badge.setScale(22 / badge.height);
    const label = scene.add.text(0, 53, 'מפקח', {
        fontFamily: 'Rubik, Arial, sans-serif', resolution: 2,
        fontSize: '11px', fontStyle: 'bold', color: '#ffdb40',
        stroke: '#654a0b', strokeThickness: 2
    }).setOrigin(0.5);
    label.setVisible(showLabel);
    badgeGroup.add([label, badge]);
    const reducedMotion = typeof window !== 'undefined'
        && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
        const glow = scene.add.container(badge.x, badge.y).setAlpha(0).setVisible(visible === true);
        const lights = [[-2, 0], [2, 0], [0, -2], [0, 2]].map(([x, y]) => {
            const light = scene.add.image(x, y, 'admin-symbol')
                .setTint(0xffdd58).setTintMode(TintModes.FILL).setAlpha(0.2);
            glow.add(light);
            return light;
        });
        badgeGroup.addAt(glow, badgeGroup.getIndex(badge));
        const sparkles = scene.add.graphics().setVisible(visible === true);
        badgeGroup.add(sparkles);
        const update = time => {
            glow.setVisible(badge.visible);
            sparkles.setVisible(badge.visible);
            if (!badgeGroup.visible || !badge.visible) return;
            const cycle = (time % 4600) / 4600;
            const intensity = cycle > 0.6 ? Math.sin((cycle - 0.6) / 0.4 * Math.PI) : 0;
            glow.setAlpha(intensity * 0.8);
            for (const light of lights) light.setScale(badge.scaleX, badge.scaleY);
            sparkles.clear();
            for (let i = 0; i < 2; i++) {
                const phase = time / 2900 + i * Math.PI;
                const alpha = Math.max(0, Math.sin(time / 650 + i * 2.1));
                if (alpha < 0.3) continue;
                const x = Math.round(badge.x + Math.cos(phase) * 15);
                const y = Math.round(badge.y + Math.sin(phase) * 10);
                sparkles.fillStyle(0xfff3b5, alpha * 0.8);
                sparkles.fillRect(x - 2, y, 5, 1);
                sparkles.fillRect(x, y - 2, 1, 5);
            }
        };
        scene.events.on('update', update);
        const pulse = scene.tweens.add({
            targets: badge,
            scaleX: badge.scaleX * 1.08,
            scaleY: badge.scaleY * 1.08,
            duration: 1400,
            ease: 'Sine.easeInOut',
            yoyo: true,
            repeat: -1
        });
        badge.once('destroy', () => {
            scene.events.off('update', update);
            pulse.stop();
            sparkles.destroy();
            glow.destroy();
        });
    }
    return badgeGroup;
}
