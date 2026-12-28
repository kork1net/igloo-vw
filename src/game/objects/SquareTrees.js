function canopyTexture(scene, sourceKey) {
    const key = `${sourceKey}-canopy`;
    if (scene.textures.exists(key)) return key;
    const source = scene.textures.get(sourceKey).getSourceImage();
    const texture = scene.textures.createCanvas(key, source.width, source.height);
    const context = texture.getContext();
    context.drawImage(source, 0, 0);
    const image = context.getImageData(0, 0, source.width, source.height);
    const pixels = image.data, width = source.width, size = width * source.height;
    const mask = new Uint8Array(size), queue = new Int32Array(size);
    // The supplied artwork uses warm browns for trunks and green/white/blue
    // for snowy foliage. Keep foliage components, excluding detached snow lines.
    for (let i = 0; i < size; i++) {
        const p = i * 4;
        if (pixels[p + 3] && pixels[p + 1] >= pixels[p]) mask[i] = 1;
    }
    for (let seed = 0; seed < size; seed++) {
        if (mask[seed] !== 1) continue;
        let head = 0, tail = 1, hasLeaves = false;
        queue[0] = seed; mask[seed] = 2;
        const visit = index => {
            if (mask[index] === 1) { mask[index] = 2; queue[tail++] = index; }
        };
        while (head < tail) {
            const i = queue[head++], p = i * 4, x = i % width;
            if (pixels[p + 1] > pixels[p] && pixels[p + 1] > pixels[p + 2]) hasLeaves = true;
            if (x > 0) visit(i - 1);
            if (x < width - 1) visit(i + 1);
            if (i >= width) visit(i - width);
            if (i < size - width) visit(i + width);
        }
        for (let i = 0; i < tail; i++) mask[queue[i]] = hasLeaves ? 3 : 0;
    }
    for (let i = 0; i < size; i++) if (mask[i] !== 3) pixels[i * 4 + 3] = 0;
    context.putImageData(image, 0, 0);
    texture.refresh();
    return key;
}

export function createSquareTrees(scene, x, y, width, height) {
    const source = 'square-background-trees';
    const background = scene.add.image(x, y, source).setDisplaySize(width, height).setDepth(-0.5);
    // Game places the canopy below its buildings once their sorting lines exist.
    const canopy = scene.add.image(x, y, canopyTexture(scene, source)).setDisplaySize(width, height).setDepth(12);
    // The right-hand tree has been replaced by the island-heart sign. Crop both
    // aligned layers together; the source artwork and left-hand trees stay intact.
    background.setCrop(0, 0, 740, background.height);
    canopy.setCrop(0, 0, 740, canopy.height);
    return { background, canopy };
}
