// Sparkle positions follow bright ice pixels and the sprite's current scale,
// including its hover animation. The supplied artwork is left untouched.
export function createIceSparkles(scene, sprite) {
    const frame = sprite.frame, width = frame.cutWidth, height = frame.cutHeight;
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(frame.source.image, frame.cutX, frame.cutY, width, height, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height), pixels = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i + 3] > 128 && data[i + 1] > 175 && data[i + 2] > 215) pixels.push({ x, y });
    }
    const anchors = [[.14,.56],[.3,.27],[.49,.1],[.68,.4],[.86,.59],[.53,.68]].map(([u,v]) =>
        pixels.reduce((best, point) => (point.x-u*width)**2+(point.y-v*height)**2 < (best.x-u*width)**2+(best.y-v*height)**2 ? point : best,
            pixels[0] || { x: u*width, y: v*height }));
    const graphics = scene.add.graphics(); sprite.parentContainer.add(graphics);
    graphics.setData('iceSparkleCount', anchors.length);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = (time = scene.time.now) => {
        graphics.clear();
        anchors.forEach((point, index) => {
            const pulse = reduced ? .5 : Math.max(0, Math.sin(time / 520 + index * 1.7)) ** 3;
            if (pulse < .02) return;
            const x = Math.round(sprite.x + (point.x - sprite.originX * width) * sprite.scaleX);
            const y = Math.round(sprite.y + (point.y - sprite.originY * height) * sprite.scaleY);
            graphics.fillStyle(0x85dfff, .22 * pulse).fillRect(x - 3, y - 3, 7, 7);
            graphics.fillStyle(0xecffff, .9 * pulse).fillRect(x - 3, y, 7, 1).fillRect(x, y - 3, 1, 7);
            graphics.fillStyle(0xffffff, pulse).fillRect(x - 1, y - 1, 3, 3);
        });
    };
    draw(); if (!reduced) scene.events.on('update', draw);
    graphics.once('destroy', () => scene.events.off('update', draw));
    sprite.once('destroy', () => graphics.destroy());
    return graphics;
}
