// Match the authored white star pixels; leave the window frame and glass intact.
export function createIglooWindowStars(scene, scaleX, scaleY) {
    const source = scene.textures.get('igloo-floor-window').getSourceImage();
    const canvas = document.createElement('canvas'); canvas.width = 180; canvas.height = 105;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(source, 550, 50, 180, 105, 0, 0, 180, 105);
    const { data } = context.getImageData(0, 0, 180, 105);
    const pixels = new Set();
    for (let i = 0; i < 180 * 105; i++) {
        if (data[i * 4] === 255 && data[i * 4 + 1] === 255 && data[i * 4 + 2] === 255 && data[i * 4 + 3] === 255) pixels.add(i);
    }
    const stars = [];
    while (pixels.size) {
        const first = pixels.values().next().value, pending = [first], points = [];
        pixels.delete(first);
        while (pending.length) {
            const index = pending.pop(), x = index % 180, y = Math.floor(index / 180);
            points.push({ x: x + 550, y: y + 50 });
            for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
                if (nx < 0 || nx >= 180 || ny < 0 || ny >= 105) continue;
                const next = ny * 180 + nx;
                if (pixels.delete(next)) pending.push(next);
            }
        }
        stars.push(points);
    }
    const glow = scene.add.graphics().setDepth(-.5).setScale(scaleX, scaleY);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
        glow.clear();
        stars.forEach((points, index) => {
            const pulse = reduced ? .65 : (Math.sin(scene.time.now / (530 + index * 53) + index * 1.7) + 1) / 2;
            glow.fillStyle(0x2a2d56, .7 * (1 - pulse));
            for (const { x, y } of points) glow.fillRect(x, y, 1, 1);
            if (pulse < .85) return;
            const x = Math.round(points.reduce((sum, p) => sum + p.x, 0) / points.length);
            const y = Math.round(points.reduce((sum, p) => sum + p.y, 0) / points.length);
            glow.fillStyle(0xcbd5ff, (pulse - .85) * 2);
            glow.fillRect(x - 4, y, 9, 1).fillRect(x, y - 4, 1, 9);
        });
    };
    scene.events.on('update', draw);
    glow.once('destroy', () => scene.events.off('update', draw));
    scene.events.once('shutdown', () => glow.destroy());
    draw(); return glow;
}
