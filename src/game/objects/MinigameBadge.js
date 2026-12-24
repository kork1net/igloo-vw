export function createMinigameBadge(scene, container, texture = 'in-minigame-symbol', options = {}) {
    const badge = scene.add.image(0, 0, texture).setOrigin(0.5).setVisible(false);
    const scale = (texture === 'in-minigame-symbol' ? 32 : 40) / badge.width;
    const restingY = (options.bottomY ?? -62) - badge.height * scale / 2;
    badge.y = restingY;
    badge.setScale(scale);
    container.add(badge);
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        let floating;
        let transition;
        let shown = false;
        const setVisible = badge.setVisible.bind(badge);
        // Track requested visibility separately while the disappearance is playing.
        badge.setVisible = visible => {
            visible = Boolean(visible);
            if (visible === shown) return badge;
            shown = visible;
            transition?.stop();
            floating?.stop();
            if (visible) {
                badge.y = restingY;
                setVisible(true);
                badge.setScale(scale * 0.5).setAlpha(1);
                transition = scene.tweens.add({
                    targets: badge, scaleX: scale, scaleY: scale,
                    duration: 220, ease: 'Back.easeOut',
                    onComplete: () => {
                        if (!shown) return;
                        floating = scene.tweens.add({
                            targets: badge, y: { from: restingY, to: restingY - 6 },
                            duration: 1000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1
                        });
                    }
                });
            } else {
                transition = scene.tweens.add({
                    targets: badge, scaleX: 0, scaleY: 0, alpha: 0,
                    duration: 180, ease: 'Back.easeIn',
                    onComplete: () => {
                        if (shown) return;
                        setVisible(false);
                        badge.y = restingY;
                        badge.setScale(scale).setAlpha(1);
                    }
                });
            }
            return badge;
        };
        badge.once('destroy', () => {
            transition?.stop();
            floating?.stop();
        });
    }
    return badge;
}

export function createTradeBadge(scene, container) {
    return createMinigameBadge(scene, container, 'trade-symbol');
}
