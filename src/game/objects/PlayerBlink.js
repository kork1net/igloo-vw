function closedEyesTexture(scene, sourceKey) {
    const key = `${sourceKey}:closed-eyes`;
    if (scene.textures.exists(key)) return key;
    const texture = scene.textures.get(sourceKey), source = texture.getSourceImage();
    const canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const context = canvas.getContext('2d');
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const dark = (x, y) => {
        const p = (y * canvas.width + x) * 4;
        return pixels[p + 3] > 0 && pixels[p] < 100 && pixels[p + 2] > pixels[p];
    };
    for (const name of texture.getFrameNames()) {
        const frame = texture.get(name);
        // Eyes are isolated 5x7 pixel blocks in the provided character sheets.
        // Exclude the face outline and mouth; back-facing frames have no eyes.
        const faceOffset = sourceKey === 'player-sit' ? 6 : 0;
        for (let y = 22 + faceOffset; y <= 28 + faceOffset; y++) for (let x = 8; x < 52; x++) {
            const sx = frame.cutX + x, sy = frame.cutY + y;
            if (!dark(sx, sy) || dark(sx - 1, sy) || dark(sx, sy - 1)) continue;
            let eye = true;
            for (let dy = 0; dy < 7; dy++) for (let dx = 0; dx < 5; dx++) {
                if (!dark(sx + dx, sy + dy)) eye = false;
            }
            if (!eye || dark(sx + 5, sy) || dark(sx, sy + 7)) continue;
            const skin = ((sy - 1) * canvas.width + sx) * 4;
            context.fillStyle = `rgb(${pixels[skin]},${pixels[skin + 1]},${pixels[skin + 2]})`;
            context.fillRect(sx, sy, 5, 7);
            const color = (sy * canvas.width + sx) * 4;
            context.fillStyle = `rgb(${pixels[color]},${pixels[color + 1]},${pixels[color + 2]})`;
            context.fillRect(sx, sy + 4, 5, 1);
        }
    }
    scene.textures.addSpriteSheet(key, canvas, { frameWidth: 64, frameHeight: 78 });
    return key;
}

export function createPlayerBlink(scene, container, body, eyelashes) {
    if (!body) return;
    const lids = scene.add.sprite(body.x, body.y, body.texture.key, body.frame.name).setVisible(false);
    container.add(lids);
    container.moveAbove(lids, body);
    const interval = () => 3000 + Math.random() * 3000;
    let next = scene.time.now + interval(), until = 0, closed = false;
    const update = () => {
        const now = scene.time.now;
        if (now >= next) { until = now + 140; next = until + interval(); }
        const blinking = now < until;
        if (blinking !== closed) {
            closed = blinking;
            eyelashes?.setVisible(!closed);
        }
        lids.setVisible(blinking && body.visible);
        if (!blinking) return;
        const key = closedEyesTexture(scene, body.texture.key);
        if (lids.texture.key !== key) lids.setTexture(key, body.frame.name);
        else if (lids.frame.name !== body.frame.name) lids.setFrame(body.frame.name);
        lids.setPosition(body.x, body.y).setOrigin(body.originX, body.originY)
            .setScale(body.scaleX, body.scaleY).setFlip(body.flipX, body.flipY)
            .setTint(body.tintTopLeft).setAlpha(body.alpha);
    };
    scene.events.on('prerender', update);
    lids.once('destroy', () => scene.events.off('prerender', update));
    return lids;
}
