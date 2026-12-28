// Anchors are native pixel coordinates in Cryo.png; no changes to the artwork.
export function createCryoGemGlow(scene, resident) {
    const body = resident.container.list.find(child =>
        child.texture?.key === resident.definition.texture && child.input);
    if (!body) return null;
    const effect = scene.add.container(body.x, body.y).setScale(body.scaleX, body.scaleY);
    const gems = [{ x: 14, y: 71, radius: 12 }, { x: 85, y: 100, radius: 7 }].map(point => {
        const graphics = scene.add.graphics();
        graphics.setPosition(point.x - body.originX * body.frame.width,
            point.y - body.originY * body.frame.height);
        effect.add(graphics);
        return { ...point, graphics };
    });
    resident.container.add(effect);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = (time = 0) => {
        gems.forEach(({ graphics, radius }, index) => {
            const phase = time / 700 + index * 1.6;
            const pulse = reducedMotion ? 0.5 : (Math.sin(phase) + 1) / 2;
            graphics.clear();
            for (const [size, color, alpha] of [[radius + 4, 0x287cff, 0.09], [radius + 1, 0x57c7ff, 0.15], [radius - 3, 0xb4efff, 0.18]]) {
                const r = size + Math.round(pulse);
                graphics.fillStyle(color, alpha * (0.7 + pulse * 0.5));
                graphics.fillPoints([{ x: -r + 3, y: -r }, { x: r - 3, y: -r },
                    { x: r, y: -r + 3 }, { x: r, y: r - 3 }, { x: r - 3, y: r },
                    { x: -r + 3, y: r }, { x: -r, y: r - 3 }, { x: -r, y: -r + 3 }], true);
            }
            for (let i = 0; i < 3; i++) {
                const angle = (reducedMotion ? 0 : time / 1900) + i * Math.PI * 2 / 3 + index;
                const x = Math.round(Math.cos(angle) * radius), y = Math.round(Math.sin(angle) * radius);
                const alpha = reducedMotion ? 0.7 : 0.25 + Math.max(0, Math.sin(time / 330 + i * 2 + index)) * 0.75;
                graphics.fillStyle(i % 2 ? 0xa8eaff : 0xffffff, alpha);
                graphics.fillRect(x - 2, y, 5, 1).fillRect(x, y - 2, 1, 5);
            }
        });
    };
    draw(scene.time.now);
    if (!reducedMotion) scene.events.on('update', draw);
    effect.once('destroy', () => scene.events.off('update', draw));
    return effect;
}
