const eyeBounds = new WeakMap();

function findEyes(frame) {
    if (eyeBounds.has(frame)) return eyeBounds.get(frame);
    const canvas = document.createElement('canvas');
    canvas.width = frame.cutWidth; canvas.height = frame.cutHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(frame.source.image, frame.cutX, frame.cutY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Uint8Array(canvas.width * canvas.height), eyes = [];
    // Each eye is its own connected patch. Keep two separate halos, never one
    // glow averaged between the eyes or over empty back-facing frames.
    for (let pixel = 0; pixel < seen.length; pixel++) {
        if (seen[pixel] || data[pixel * 4 + 3] < 128) continue;
        const pending = [pixel]; seen[pixel] = 1;
        let left = canvas.width, top = canvas.height, right = 0, bottom = 0;
        while (pending.length) {
            const index = pending.pop(), x = index % canvas.width, y = Math.floor(index / canvas.width);
            left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
            for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
                if (nx < 0 || ny < 0 || nx >= canvas.width || ny >= canvas.height) continue;
                const next = ny * canvas.width + nx;
                if (seen[next] || data[next * 4 + 3] < 128) continue;
                seen[next] = 1; pending.push(next);
            }
        }
        eyes.push({ left, top, right, bottom });
    }
    eyeBounds.set(frame, eyes); return eyes;
}

export function createDarkEyeGlow(scene, container, sprite, getItem) {
    const glow = scene.add.graphics(); container.add(glow);
    glow.setData('eyeGlowColor', 0xff244e);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
        const active = getItem()?.id === 'accessory/red-eyes--dark' && sprite.visible;
        const eyes = active ? findEyes(sprite.frame) : [];
        glow.setVisible(Boolean(active && eyes.length));
        if (!glow.visible) return;
        const pulse = reducedMotion ? 0.5 : (Math.sin(scene.time.now / 420) + 1) / 2;
        glow.setPosition(sprite.x, sprite.y).setScale(sprite.scaleX, sprite.scaleY);
        const spriteIndex = container.getIndex(sprite), glowIndex = container.getIndex(glow);
        const target = spriteIndex + (glowIndex > spriteIndex ? 1 : 0);
        if (target !== glowIndex) container.moveTo(glow, target);
        glow.clear();
        for (const eye of eyes) {
            const x = (sprite.flipX ? sprite.width - eye.right : eye.left) - sprite.displayOriginX;
            const y = (sprite.flipY ? sprite.height - eye.bottom : eye.top) - sprite.displayOriginY;
            const width = eye.right - eye.left, height = eye.bottom - eye.top;
            glow.fillStyle(0xf01843, 0.08 + pulse * 0.07);
            glow.fillRect(x - 3, y - 3, width + 6, height + 6);
            glow.fillRect(x - 4, y - 1, width + 8, height + 2);
            glow.fillStyle(0xff244e, 0.16 + pulse * 0.16).fillRect(x - 1, y - 1, width + 2, height + 2);
            glow.fillStyle(0xff3557, 0.35 + pulse * 0.3).fillRect(x, y, width, height);
            glow.fillStyle(0xffa0ad, pulse * 0.55).fillRect(x + 1, y + 2, Math.max(1, width - 2), 2);
        }
    };
    scene.events.on('prerender', draw);
    glow.once('destroy', () => scene.events.off('prerender', draw));
    sprite.once('destroy', () => glow.destroy());
    draw(); return glow;
}
