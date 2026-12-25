function sleepLetterTexture(scene) {
    const key = 'afk-pixel-z';
    if (scene.textures.exists(key)) return key;
    const glyph = ['11111', '00001', '00010', '00100', '01000', '10000', '11111'];
    const graphics = scene.add.graphics();
    const pixels = [];
    glyph.forEach((row, y) => [...row].forEach((value, x) => {
        if (value === '1') pixels.push({ x: 4 + x * 2, y: 4 + y * 2, row: y });
    }));
    graphics.fillStyle(0x315a80);
    for (const p of pixels) graphics.fillRect(p.x, p.y + 1, 4, 4);
    graphics.fillStyle(0xf0fbff);
    for (const p of pixels) graphics.fillRect(p.x - 1, p.y - 1, 4, 4);
    const colors = [0xc9efff, 0xa8dbf6, 0x8ac8eb, 0x75b8df, 0x65a7d2, 0x5898c5, 0x477ea9];
    for (const p of pixels) graphics.fillStyle(colors[p.row]).fillRect(p.x, p.y, 2, 2);
    graphics.generateTexture(key, 18, 22);
    graphics.destroy();
    return key;
}

export function createAfkEffect(scene, container) {
    const effect = scene.add.container(0, 0).setVisible(false);
    container.add(effect);
    const texture = sleepLetterTexture(scene);
    const letters = Array.from({ length: 3 }, () => scene.add.image(0, 0, texture)
        .setOrigin(0.5, 1).setScale(0.65).setAlpha(0));
    effect.add(letters);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let shown = false, startedAt = 0;
    const animate = time => {
        letters.forEach((letter, index) => {
            const age = time - startedAt - index * 750;
            if (age < 0) { letter.setAlpha(0); return; }
            const phase = (age % 2250) / 2250;
            letter.setPosition(10 + phase * 24 + Math.sin(phase * Math.PI * 2) * 1.25,
                -54 - phase * 24);
            const fade = Math.max(0, (phase - 0.72) / 0.28);
            letter.setScale(0.65 + fade * 0.45);
            letter.setAlpha(Math.min(1, phase / 0.12) * Math.min(1, (1 - phase) / 0.28) * 0.95);
        });
    };
    const setVisible = effect.setVisible.bind(effect);
    effect.setVisible = visible => {
        visible = Boolean(visible);
        if (visible === shown) return effect;
        shown = visible; setVisible(visible);
        scene.events.off('update', animate);
        if (visible) {
            container.bringToTop(effect);
            if (reducedMotion) {
                letters.forEach((letter, index) => letter.setPosition(10 + index * 7, -54 - index * 6).setAlpha(0.85));
            } else {
                startedAt = scene.time.now;
                animate(startedAt);
                scene.events.on('update', animate);
            }
        }
        return effect;
    };
    effect.once('destroy', () => scene.events.off('update', animate));
    return effect;
}
