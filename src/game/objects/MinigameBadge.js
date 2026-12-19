export function createMinigameBadge(scene, container, texture = 'in-minigame-symbol') {
    const badge = scene.add.image(0, -62, texture).setOrigin(0.5, 1).setVisible(false);
    badge.setScale((texture === 'in-minigame-symbol' ? 32 : 40) / badge.width);
    container.add(badge);
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        const floating = scene.tweens.add({
            targets: badge, y: badge.y - 6, duration: 1000,
            ease: 'Sine.easeInOut', yoyo: true, repeat: -1
        });
        badge.once('destroy', () => floating.stop());
    }
    return badge;
}

export function createTradeBadge(scene, container) {
    return createMinigameBadge(scene, container, 'trade-symbol');
}
