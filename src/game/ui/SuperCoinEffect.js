let shineId = 0;

export function addSuperCoinEffect(scene, panel, icon) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const sparkles = scene.add.graphics();
    const halo = scene.add.graphics();
    panel.addAt(halo, panel.getIndex(icon));
    const frame = icon.frame;
    const shineKey = `super-coin-shine:${shineId++}`;
    const shineTexture = scene.textures.createCanvas(shineKey, frame.cutWidth, frame.cutHeight);
    const context = shineTexture.getContext();
    const shine = scene.add.image(icon.x, icon.y, shineKey)
        .setOrigin(icon.originX, icon.originY).setAlpha(0);
    panel.add(shine);
    panel.add(sparkles);
    const pulse = scene.tweens.add({ targets: icon,
        scaleX: icon.scaleX * 1.15, scaleY: icon.scaleY * 1.15,
        duration: 1000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    let disposed = false;
    const update = time => {
        // An update emission can already contain this listener when closing
        // the window destroys its texture earlier in the same frame.
        if (disposed || !panel.scene || !icon.scene || panel.windowClosing) return;
        sparkles.clear();
        halo.clear();
        const breath = (Math.sin(time / 420) + 1) / 2;
        // Layered stepped diamonds make a luminous halo without blurring the pixel art.
        for (let layer = 3; layer >= 0; layer--) {
            const radius = 23 + layer * 5 + Math.round(breath * 2);
            halo.fillStyle(layer % 2 ? 0xe6304d : 0xff6a70, 0.035 + breath * 0.035);
            for (let row = -radius; row <= radius; row += 4) {
                const half = Math.round((radius - Math.abs(row)) / 4) * 4;
                halo.fillRect(icon.x - half, icon.y + row, half * 2, 4);
            }
        }
        const sweep = time % 2600;
        shine.setPosition(icon.x, icon.y).setScale(icon.scaleX, icon.scaleY).setAlpha(sweep < 260 ? 0.9 : 0);
        if (sweep < 260) {
            const w = frame.cutWidth, h = frame.cutHeight;
            const band = Math.max(2, Math.round(w * 0.13));
            const x = -h / 2 - band + sweep / 260 * (w + h / 2 + band * 2);
            context.globalCompositeOperation = 'source-over';
            context.clearRect(0, 0, w, h);
            context.save();
            context.beginPath();
            context.moveTo(x, 0);
            context.lineTo(x + band, 0);
            context.lineTo(x + band + h / 2, h);
            context.lineTo(x + h / 2, h);
            context.closePath();
            context.clip();
            context.drawImage(frame.source.image, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
            context.restore();
            context.globalCompositeOperation = 'source-in';
            context.fillStyle = '#fff9e8';
            context.fillRect(0, 0, w, h);
            context.globalCompositeOperation = 'source-over';
            shineTexture.refresh();
        }
        for (let i = 0; i < 10; i++) {
            const phase = time / 1100 + i * Math.PI / 5;
            const brightness = Math.max(0, Math.sin(time / 330 + i * 1.7));
            const x = Math.round(icon.x + Math.cos(phase) * (27 + i % 3 * 4));
            const y = Math.round(icon.y + Math.sin(phase) * 25);
            const size = i % 2 ? 2 : 3;
            sparkles.fillStyle(i % 2 ? 0xffd46d : 0xffffff, brightness * 0.95);
            sparkles.fillRect(x - size * 2, y - 1, size * 4, 2);
            sparkles.fillRect(x - 1, y - size * 2, 2, size * 4);
            sparkles.fillStyle(0xffffff, brightness);
            sparkles.fillRect(x - 1, y - 1, 2, 2);
        }
    };
    scene.events.on('update', update);
    const cleanup = () => {
        if (disposed) return;
        disposed = true;
        scene.events.off('update', update);
        pulse.stop();
    };
    // Let the container destroy its own children without removing siblings
    // from the child list while Phaser is iterating over it.
    panel.once('destroy', cleanup);
    sparkles.once('destroy', cleanup);
    shine.once('destroy', () => {
        cleanup();
        scene.textures.remove(shineKey);
    });
}
