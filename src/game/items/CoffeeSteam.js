const outlets = new WeakMap();

export const hasCoffeeSteam = item => (item?.sourceItem || item?.id) === 'hands/coffee-cup';

function outlet(frame, item) {
    let cache = outlets.get(frame);
    if (!cache) { cache = new Map(); outlets.set(frame, cache); }
    const colors = ['#865100', '#9c7333'].map(color =>
        parseInt((item.palette?.[color] || color).slice(1), 16));
    const key = colors.join(',');
    if (cache.has(key)) return cache.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = frame.cutWidth; canvas.height = frame.cutHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(frame.source.image, frame.cutX, frame.cutY,
        canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let totalX = 0, top = canvas.height, count = 0;
    let rimY = canvas.height, rimX = 0, rimCount = 0;
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        if (data[i + 3] > 128) {
            if (y < rimY) { rimY = y; rimX = 0; rimCount = 0; }
            if (y === rimY) { rimX += x + 0.5; rimCount++; }
        }
        if (data[i + 3] > 128 && colors.includes((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])) {
            totalX += x + 0.5; top = Math.min(top, y); count++;
        }
    }
    // Rear-facing cups hide the drink itself; use the visible upper rim there.
    const result = count ? { x: totalX / count, y: top }
        : rimCount ? { x: rimX / rimCount, y: rimY } : null;
    cache.set(key, result);
    return result;
}

// Shared by world avatars and clothing previews; follow the rendered direction,
// seated pose and mirroring without changing any of the authored cup pixels.
export function createCoffeeSteam(scene, container, sprite, getItem) {
    const steam = scene.add.graphics();
    container.add(steam);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
        const item = getItem();
        const center = sprite.visible && hasCoffeeSteam(item) ? outlet(sprite.frame, item) : null;
        steam.setVisible(Boolean(center));
        if (!center) return;
        const x = sprite.flipX ? sprite.width - center.x : center.x;
        steam.setPosition(sprite.x + (x - sprite.displayOriginX) * sprite.scaleX,
            sprite.y + (center.y - sprite.displayOriginY) * sprite.scaleY)
            .setScale(Math.abs(sprite.scaleX), Math.abs(sprite.scaleY)).setAlpha(sprite.alpha);
        const index = container.getIndex(sprite), current = container.getIndex(steam);
        const target = index + (current > index ? 1 : 0);
        if (current !== target) container.moveTo(steam, target);
        steam.clear();
        for (let i = 0; i < 3; i++) {
            const progress = reduced ? (i + 1) / 4 : ((scene.time.now + i * 470) % 1600) / 1600;
            const px = Math.round(Math.sin(progress * 4 + i) + i - 1);
            const py = -2 - Math.floor(progress * 9);
            steam.fillStyle(0xf5faff, (1 - progress) * 0.55);
            steam.fillRect(px, py, 2, 2);
            steam.fillStyle(0xcce3ef, (1 - progress) * 0.25);
            steam.fillRect(px + 1, py + 2, 1, 1);
        }
    };
    scene.events.on('prerender', draw);
    steam.once('destroy', () => scene.events.off('prerender', draw));
    sprite.once('destroy', () => steam.destroy());
    draw();
    return steam;
}
