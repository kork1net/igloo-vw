function cloud(width, height, puffs) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const pixel = 2;
    for (let y = 0; y < height; y += pixel) for (let x = 0; x < width; x += pixel) {
        if (!puffs.some(([cx,cy,rx,ry]) => ((x + 1 - cx) / rx) ** 2 + ((y + 1 - cy) / ry) ** 2 <= 1)) continue;
        ctx.fillStyle = y > height - 8 ? '#c5ddf5' : y > height - 12 ? '#e1efff' : '#f5fbff';
        ctx.fillRect(x, y, pixel, pixel);
    }
    return canvas;
}

export function createWorldMapAmbience(canvas) {
    const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const clouds = [
        { image: cloud(92,28,[[17,19,17,7],[34,13,16,12],[53,12,18,12],[73,20,18,7],[45,21,32,6]]), x: 45, y: 17, speed: 2.1 },
        { image: cloud(108,30,[[17,21,16,7],[35,17,19,11],[57,12,20,12],[81,19,24,9],[58,24,38,5]]), x: 257, y: 9, speed: 1.5 },
        { image: cloud(78,24,[[14,16,13,7],[29,10,15,9],[47,14,16,9],[65,18,12,5],[39,18,29,5]]), x: 458, y: 29, speed: 1.8 }
    ];
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let active = true, frame, last = -Infinity;
    const started = performance.now();
    const draw = time => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < 38; i++) {
            const x = Math.round(((i * 137 + time * (i % 2 ? 7 : -5)) % 680 + 680) % 680 - 32);
            const y = 79 + i * 43 % 279 + Math.round(Math.sin(time * .7 + i) * 2), width = 11 + i % 4 * 3;
            ctx.globalAlpha = .13; ctx.fillStyle = '#2868bd';
            ctx.fillRect(x + 1, y + 2, width * 3, 2);
            ctx.globalAlpha = .22 + (.5 + .5 * Math.sin(time * 1.1 + i * 2)) * .18;
            ctx.fillStyle = '#c7f5ff';
            ctx.fillRect(x, y, width, 2); ctx.fillRect(x + width, y - 2, width - 2, 2); ctx.fillRect(x + width * 2 - 2, y, width, 2);
        }
        for (let i = 0; i < 22; i++) {
            const glow = Math.max(0, Math.sin(time * 1.6 + i * 2.3));
            ctx.globalAlpha = glow * .55; ctx.fillStyle = '#efffff';
            const x = 24 + i * 109 % 570, y = 85 + i * 61 % 264;
            ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x, y - 1, 1, 3);
        }
        ctx.globalAlpha = .88;
        for (const item of clouds) {
            const x = Math.round((item.x + time * item.speed + item.image.width) % (617 + item.image.width) - item.image.width);
            ctx.drawImage(item.image, x, item.y);
        }
        ctx.globalAlpha = 1;
    };
    const render = now => {
        if (!active || !canvas.isConnected) return;
        if (now - last >= 80) { draw((now - started) / 1000); last = now; }
        frame = requestAnimationFrame(render);
    };
    draw(0); if (!reduced) frame = requestAnimationFrame(render);
    return () => { active = false; cancelAnimationFrame(frame); };
}
