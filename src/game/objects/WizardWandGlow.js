// Small stepped halos and orbiting pixel sparks, anchored to the blue gem in
// limitWizard.png. Keep the source artwork and its original colors untouched.
export function createWizardWandGlow(scene, resident) {
    const body = resident.container.list.find(child =>
        child.texture?.key === resident.definition.texture && child.input);
    if (!body) return null;
    const effect = scene.add.container(
        body.x + (77 / 88 - body.originX) * body.displayWidth,
        body.y + (67 / 145 - body.originY) * body.displayHeight
    );
    const halo = scene.add.graphics();
    const sparks = scene.add.graphics();
    effect.add([halo, sparks]);
    resident.container.add(effect);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = (time = 0) => {
        const pulse = reducedMotion ? 0.5 : (Math.sin(time / 650) + 1) / 2;
        effect.setAlpha(0.7 + pulse * 0.3);
        halo.clear(); sparks.clear();
        for (const [radius, color, alpha] of [[17, 0x237aff, 0.08], [12, 0x4ab8ff, 0.14], [7, 0x9eeeff, 0.22]]) {
            const size = radius + Math.round(pulse * 2);
            halo.fillStyle(color, alpha);
            halo.fillRect(-size + 4, -size, size * 2 - 8, size * 2);
            halo.fillRect(-size, -size + 4, 4, size * 2 - 8);
            halo.fillRect(size - 4, -size + 4, 4, size * 2 - 8);
        }
        for (let i = 0; i < 4; i++) {
            const angle = (reducedMotion ? 0 : time / 1800) + i * Math.PI / 2;
            const x = Math.round(Math.cos(angle) * (13 + i % 2 * 4));
            const y = Math.round(Math.sin(angle) * (11 + i % 2 * 4));
            const shine = reducedMotion ? 0.65 : 0.35 + 0.65 * Math.max(0, Math.sin(time / 400 + i * 1.7));
            sparks.fillStyle(i % 2 ? 0xffffff : 0xa7f1ff, shine);
            sparks.fillRect(x - 2, y, 5, 1);
            sparks.fillRect(x, y - 2, 1, 5);
        }
        sparks.fillStyle(0xe9ffff, 0.4 + pulse * 0.4).fillRect(-1, -2, 2, 3);
    };
    draw(scene.time.now);
    if (!reducedMotion) scene.events.on('update', draw);
    effect.once('destroy', () => scene.events.off('update', draw));
    return effect;
}
