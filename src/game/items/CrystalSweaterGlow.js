const frames = new WeakMap();
const crystalItems = new Set(['shirt/winter-sweater--turquoise-pearl', 'accessory/amethyst-necklace', 'hat/aurora-hat', 'hands/atlas', 'hat/minsara-crown']);
const isNewYearBalloon = item => (item?.sourceItem || item?.id) === 'hands/2027balloon';
export const hasCrystalEffect = item => crystalItems.has(item?.id) || isNewYearBalloon(item);

function crystalPixels(frame) {
    if (frames.has(frame)) return frames.get(frame);
    const canvas = document.createElement('canvas');
    canvas.width = frame.cutWidth; canvas.height = frame.cutHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(frame.source.image, frame.cutX, frame.cutY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = [], accents = [], highlights = [];
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
        const index = (y * canvas.width + x) * 4;
        if (data[index + 3] < 128) continue;
        const pixel = { x, y }; pixels.push(pixel);
        if (Math.max(data[index], data[index + 1], data[index + 2]) > 140) highlights.push(pixel);
        if (data[index] > data[index + 1] && data[index + 2] > data[index + 1]) accents.push(pixel);
    }
    const rows = new Map();
    for (const pixel of pixels) rows.set(pixel.y, (rows.get(pixel.y) || 0) + 1);
    const surfacePixels = pixels.filter(pixel => rows.get(pixel.y) >= 4);
    const result = { pixels, accents, highlights, surfacePixels }; frames.set(frame, result); return result;
}

export function createCrystalSweaterGlow(scene, container, sprite, getItem) {
    const glow = scene.add.graphics(); container.add(glow);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
        glow.setVisible(sprite.visible && hasCrystalEffect(getItem()));
        if (!glow.visible) return;
        const sampled = crystalPixels(sprite.frame);
        const balloon = isNewYearBalloon(getItem());
        const pixels = balloon ? sampled.surfacePixels : sampled.pixels;
        const aurora = getItem()?.id === 'hat/aurora-hat';
        const crown = getItem()?.id === 'hat/minsara-crown';
        const atlas = getItem()?.id === 'hands/atlas';
        const accents = aurora || crown || atlas ? sampled.highlights : sampled.accents;
        const compact = atlas || getItem()?.id === 'accessory/amethyst-necklace';
        glow.setPosition(sprite.x, sprite.y).setScale(sprite.scaleX, sprite.scaleY);
        const spriteIndex = container.getIndex(sprite), glowIndex = container.getIndex(glow);
        const target = spriteIndex + (glowIndex > spriteIndex ? 1 : 0);
        if (target !== glowIndex) container.moveTo(glow, target);
        glow.clear();
        const time = reduced ? 900 : scene.time.now;
        const position = pixel => ({
            x: (sprite.flipX ? sprite.width - pixel.x - 1 : pixel.x) - sprite.displayOriginX,
            y: (sprite.flipY ? sprite.height - pixel.y - 1 : pixel.y) - sprite.displayOriginY
        });
        // A narrow diagonal glint only paints opaque garment pixels.
        const sweep = balloon
            ? (time % 8000) / 6500 * (sprite.width + sprite.height + 64) - 32
            : (time % 4200) / 3000 * (sprite.width + sprite.height + 24) - 12;
        for (const pixel of pixels) {
            const strength = Math.max(0, 1 - Math.abs(pixel.x + pixel.y - sweep) / (balloon ? 20 : compact ? 3 : crown ? 5 : 10));
            if (!strength) continue;
            const { x, y } = position(pixel);
            const shine = balloon ? 0xffffff : crown && Math.sin(time / 650) > 0 ? 0xc9f8ff : aurora || crown ? 0xe9c6ff : 0xf4e5ff;
            glow.fillStyle(shine, strength * .85).fillRect(x, y, 1, 1);
        }
        if (balloon) {
            for (let i = 0; i < 3 && pixels.length; i++) {
                const pixel = pixels[Math.floor((i + .5) * pixels.length / 3)];
                const { x, y } = position(pixel);
                const pulse = reduced ? .3 : Math.max(0, Math.sin(time / 500 + i * 2.1)) ** 6;
                glow.fillStyle(0xdaf7ff, pulse * .25).fillRect(x - 2, y - 2, 5, 5);
                glow.fillStyle(0xffffff, pulse).fillRect(x - 1, y, 3, 1).fillRect(x, y - 1, 1, 3);
            }
            return;
        }
        // The embroidered crystal colors pulse without spilling over the body.
        const shimmer = reduced ? .18 : .15 + .2 * (Math.sin(time / 450) + 1) / 2;
        glow.fillStyle(0xc694ff, shimmer);
        for (const pixel of accents) {
            const { x, y } = position(pixel);
            glow.fillRect(x, y, 1, 1);
        }
        const sparkleCount = compact ? 2 : crown ? 3 : 6;
        for (let i = 0; i < sparkleCount && accents.length; i++) {
            const pixel = accents[Math.floor((i + .5) * accents.length / sparkleCount)];
            const { x, y: pixelY } = position(pixel);
            const y = pixelY - (crown ? 3 : 0);
            const pulse = reduced ? .35 : Math.max(0, Math.sin(time / 280 + i * 1.9)) ** 2;
            const radius = compact ? 1 : 2;
            if (!compact) glow.fillStyle(0xa66aff, pulse * .25).fillRect(x - 3, y - 3, 7, 7);
            glow.fillStyle(0xcba3ff, pulse * .4).fillRect(x - radius, y - radius, radius * 2 + 1, radius * 2 + 1);
            glow.fillStyle(crown && i % 2 ? 0xb6f3ff : 0xe6ceff, pulse).fillRect(x - radius, y, radius * 2 + 1, 1).fillRect(x, y - radius, 1, radius * 2 + 1);
            glow.fillStyle(0xffffff, pulse).fillRect(x, y, 1, 1);
        }
    };
    scene.events.on('prerender', draw);
    glow.once('destroy', () => scene.events.off('prerender', draw));
    sprite.once('destroy', () => glow.destroy());
    draw(); return glow;
}
