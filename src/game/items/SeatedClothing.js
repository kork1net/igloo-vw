// Keep every output pixel on the authored 64 x 78 grid. Lower garments use
// separate leg projections; rotating the whole garment also rotates its waist.
export function seatedSourceRow(y, padding = 0, held = false) {
    const row = y - padding;
    if (held || row < 65) return y - 6;
    if (row <= 69) return padding + 59 + Math.round((row - 65) * 10 / 4);
    return y;
}

// Hip-to-toe axes turn sideways through 90 degrees. Preserve enough depth in
// both feet so neither bare skin nor footwear collapses into a thin strip.
const foldedLegs = {
    2: [
        { source: [19, 59, 11, 13], origin: [24, 60], across: [0, 10], along: [-11, 0] },
        { source: [30, 59, 11, 13], origin: [38, 60], across: [0, 10], along: [-11, 0] }
    ],
    3: [
        { source: [19, 59, 11, 13], origin: [22, 70], across: [0, -10], along: [11, 0] },
        { source: [31, 59, 10, 13], origin: [36, 70], across: [0, -10], along: [11, 0] }
    ],
    6: [
        { source: [19, 59, 14, 13], origin: [28, 70], across: [0, -11], along: [13, 0] }
    ]
};

const rearFeet = {
    4: [
        { source: [37, 64, 2, 8], origin: [42, 65], across: [2, 0], along: [0, 5] }
    ],
    5: [
        { source: [17, 64, 2, 8], origin: [12, 65], across: [2, 0], along: [0, 5] }
    ]
};

const rearTrouserLegs = {
    4: [
        { source: [17, 60, 11, 6], origin: [17, 65], across: [11, 0], along: [0, 5] },
        { source: [28, 60, 11, 6], origin: [28, 65], across: [16, 0], along: [0, 5] }
    ],
    5: [
        { source: [17, 60, 11, 6], origin: [12, 65], across: [16, 0], along: [0, 5] },
        { source: [29, 60, 10, 6], origin: [29, 65], across: [10, 0], along: [0, 5] }
    ]
};

export function seatedLegProjections(direction, slot) {
    if (slot === 'pants' && rearTrouserLegs[direction]) return rearTrouserLegs[direction];
    if (slot === 'shoes' && direction === 2) return [
        { source: [19, 64, 11, 8], origin: [20, 59], across: [0, 11], along: [-7, 0] },
        { source: [30, 64, 11, 8], origin: [34, 59], across: [0, 11], along: [-7, 0] }
    ];
    if (slot === 'shoes' && direction === 3) return [
        { source: [19, 64, 11, 8], origin: [26, 70], across: [0, -11], along: [7, 0] },
        { source: [31, 64, 10, 8], origin: [40, 70], across: [0, -11], along: [7, 0] }
    ];
    if (direction === 6 && slot === 'shoes') return [
        { source: [19, 64, 15, 8], origin: [31, 70], across: [0, -12], along: [10, 0] }
    ];
    return foldedLegs[direction] || (slot === 'shoes' ? rearFeet[direction] : null) || [];
}

function fitShoeSource(pixels, imageWidth, frameX, frameY, frameHeight, piece) {
    const [left, top, width] = piece.source;
    let first = frameHeight, last = -1;
    for (let y = top; y < frameHeight; y++) for (let x = left; x < left + width; x++) {
        if (pixels[((frameY + y) * imageWidth + frameX + x) * 4 + 3]) {
            first = Math.min(first, y); last = Math.max(last, y);
        }
    }
    return last >= first ? { ...piece, source: [left, first, width, last - first + 1] } : piece;
}

const bodyMasks = new WeakMap();
function seatedBodyMask(scene) {
    if (bodyMasks.has(scene.textures)) return bodyMasks.get(scene.textures);
    const source = scene.textures.get('player-sit').getSourceImage();
    const canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    const mask = { width: canvas.width, pixels: context.getImageData(0, 0, canvas.width, canvas.height).data };
    bodyMasks.set(scene.textures, mask);
    return mask;
}

export function getSeatedArmTexture(scene) {
    const key = 'player-sit:foreground-arm';
    if (scene.textures.exists(key)) return key;
    const source = scene.textures.get('player-sit').getSourceImage();
    const canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    const x = 6 * 64 + 21;
    context.drawImage(source, x, 53, 10, 13, x, 53, 10, 13);
    scene.textures.addSpriteSheet(key, canvas, { frameWidth: 64, frameHeight: 78 });
    return key;
}

const frontLegRects = {
    // The two top inner corners and upper crotch belong to the shirt. Only
    // expose the skin strip below its hem, keeping both knee outlines intact.
    0: [[20, 59, 11, 1], [20, 60, 12, 10], [34, 59, 11, 1], [33, 60, 12, 10], [32, 62, 1, 4]],
    // Include the distant thigh above the long foot, not just its bottom edge.
    2: [[13, 59, 11, 11], [24, 59, 14, 6], [24, 65, 20, 5]],
    3: [[36, 59, 11, 11], [22, 59, 14, 6], [16, 65, 20, 5]]
};

export function seatedLegPixel(direction, x, y) {
    return (frontLegRects[direction] || []).some(([left, top, width, height]) =>
        x >= left && x < left + width && y >= top && y < top + height);
}

export function seatedDiagonalToePixel(direction, x, y, hasShoes = false) {
    if (![2, 3].includes(direction)) return false;
    // Match the four exposed skin columns of the other bare foot. Footwear
    // keeps its separate seven-pixel opening and its existing proportions.
    const left = hasShoes ? direction === 2 ? 27 : 26 : 28;
    return x >= left && x < left + (hasShoes ? 7 : 4) && y >= 60 && y <= 69;
}

function diagonalFarLegPixel(direction, x, y) {
    if (direction === 2) return y >= 59 && y <= 64 && x >= 24 && x <= 37
        || y >= 65 && y <= 69 && x >= 24 && x <= 43;
    if (direction === 3) return y >= 59 && y <= 64 && x >= 22 && x <= 35
        || y >= 65 && y <= 69 && x >= 16 && x <= 35;
    return false;
}

export function getSeatedLegTexture(scene, texture) {
    const key = `${texture}:foreground-legs`;
    if (scene.textures.exists(key)) return key;
    const source = scene.textures.get(texture).getSourceImage();
    const canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    for (const [direction, rectangles] of Object.entries(frontLegRects)) {
        for (const [x, y, width, height] of rectangles) {
            const sx = Number(direction) * 64 + x;
            context.drawImage(source, sx, y, width, height, sx, y, width, height);
        }
    }
    scene.textures.addSpriteSheet(key, canvas, { frameWidth: 64, frameHeight: 78 });
    return key;
}

export function getSeatedKneeTexture(scene) {
    return getSeatedLegTexture(scene, 'player-sit');
}

// Inverse affine projection, sampled at pixel centres with nearest neighbours.
// No canvas rotation/interpolation: outlines and palette pixels stay crisp.
export function seatedLegSample(piece, x, y) {
    const [ox, oy] = piece.origin, [ax, ay] = piece.across, [bx, by] = piece.along;
    const determinant = ax * by - ay * bx;
    const dx = x + 0.5 - ox, dy = y + 0.5 - oy;
    const u = (dx * by - dy * bx) / determinant;
    const v = (ax * dy - ay * dx) / determinant;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
    const [sx, sy, width, height] = piece.source;
    return [sx + Math.floor(u * width), sy + Math.floor(v * height)];
}

export function shoeSoleColor(pixels, width, frameWidth, frameHeight) {
    const colors = new Map();
    for (let y = Math.max(0, frameHeight - 28); y < frameHeight; y++) {
        for (let x = 0; x < frameWidth; x++) {
            const index = (y * width + x) * 4;
            if (pixels[index + 3] < 128) continue;
            const rgb = Array.from(pixels.subarray(index, index + 3));
            const key = rgb.join(',');
            const entry = colors.get(key) || { rgb, count: 0 };
            entry.count++; colors.set(key, entry);
        }
    }
    let candidates = [...colors.values()];
    const pale = candidates.filter(({ rgb }) => Math.min(...rgb) >= 220);
    const upper = candidates.filter(({ rgb }) => Math.min(...rgb) < 220);
    const count = entries => entries.reduce((total, entry) => total + entry.count, 0);
    if (pale.length && count(upper) > count(pale)) candidates = upper;
    // White laces and dark outlines must not turn a coloured shoe's sole white
    // or almost black. Palette variants have already been applied at this point.
    const chromatic = candidates.filter(({ rgb }) => {
        const high = Math.max(...rgb), low = Math.min(...rgb);
        return high >= 100 && (high - low) / high > 0.2;
    });
    if (chromatic.length) candidates = chromatic;
    else if (candidates.length >= 3) {
        const brightness = ({ rgb }) => rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        const darkest = Math.min(...candidates.map(brightness));
        candidates = candidates.filter(entry => brightness(entry) > darkest);
    }
    candidates.sort((a, b) => b.count - a.count);
    return candidates[0]?.rgb || [105, 105, 105];
}

export function seatedSolePixel(color, x, y) {
    const left = x >= 20 && x <= 31 ? 20 : x >= 33 && x <= 44 ? 33 : null;
    if (left === null || y < 59 || y > 69) return null;
    const u = x - left, v = y - 59;
    if ((v === 0 || v === 10) && (u === 0 || u === 11)) return null;
    const rim = u === 0 || u === 11 || v === 0 || v === 10;
    const tread = [3, 6, 8].includes(v) && u >= 2 && u <= 9;
    const factor = rim ? 0.46 : tread ? 0.66 : 1;
    const highlight = !rim && !tread && v === 1;
    return [...color.map(channel => Math.round(highlight ? channel + (255 - channel) * 0.12 : channel * factor)), 255];
}

export function getSeatedClothingTexture(scene, texture, item, hasShoes = false) {
    const key = `${texture}${item.slot === 'pants' && !hasShoes ? ':bare-feet' : ''}:seated`;
    if (scene.textures.exists(key)) return key;
    const source = scene.textures.get(texture).getSourceImage();
    const canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    context.drawImage(source, 0, 0);
    const input = context.getImageData(0, 0, canvas.width, canvas.height);
    const output = context.createImageData(canvas.width, canvas.height);
    const fw = item.frameWidth, fh = item.frameHeight;
    const padding = item.handheld ? 23 : 0;
    const torso = ['shirt', 'jacket'].includes(item.slot);
    const mask = ['pants', 'shoes'].includes(item.slot) || torso ? seatedBodyMask(scene) : null;
    const soleColor = item.slot === 'shoes' ? shoeSoleColor(input.data, canvas.width, fw, fh) : null;
    const copy = (frameX, frameY, x, y, sx, sy) => {
        if (sx < 0 || sx >= fw || sy < 0 || sy >= fh) return false;
        const from = ((frameY + sy) * canvas.width + frameX + sx) * 4;
        if (!input.data[from + 3]) return false;
        const to = ((frameY + y) * canvas.width + frameX + x) * 4;
        output.data.set(input.data.subarray(from, from + 4), to);
        return true;
    };
    const copyOpaque = (frameX, frameY, x, y, sx, sy, bounds) => {
        if (copy(frameX, frameY, x, y, sx, sy)) return;
        const [left, top, width, height] = bounds;
        for (let radius = 1; radius <= Math.max(width, height); radius++) {
            for (let dy = -radius; dy <= radius; dy++) {
                const dx = radius - Math.abs(dy);
                for (const nx of dx ? [sx - dx, sx + dx] : [sx]) {
                    const ny = sy + dy;
                    if (nx >= left && nx < left + width && ny >= top && ny < top + height
                        && copy(frameX, frameY, x, y, nx, ny)) return;
                }
            }
        }
    };
    for (let frameY = 0; frameY + fh <= canvas.height; frameY += fh) {
        for (let frameX = 0, direction = 0; frameX + fw <= canvas.width; frameX += fw, direction++) {
            // Keep the small crotch piece inside the inner knee outlines.
            if (item.slot === 'pants' && direction === 0 && !hasShoes) {
                for (let row = 0; row < 3; row++) {
                    copy(frameX, frameY, 32, 62 + row, 32, 56 + row);
                }
                continue;
            }
            const projections = seatedLegProjections(direction, item.slot).map(piece =>
                item.slot === 'shoes' && [2, 3, 4, 5].includes(direction)
                    ? fitShoeSource(input.data, canvas.width, frameX, frameY, fh, piece) : piece);
            for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
                if (item.slot === 'pants' && diagonalFarLegPixel(direction, x, y)) {
                    // Reveal a tall, narrow bare toe within the existing body,
                    // rather than leaving a wide five-pixel strip below a cuff.
                    if (!seatedDiagonalToePixel(direction, x, y, hasShoes)
                        && mask.pixels[(y * mask.width + direction * 64 + x) * 4 + 3]) {
                        const left = direction === 2 ? 24 : 16;
                        const sourceLeft = direction === 2 ? 30 : 19;
                        const sx = y < 65 ? x : sourceLeft + Math.floor((x - left) * 11 / 20);
                        const sy = y < 65 ? y : 60 + Math.round((y - 65) * 5 / 4);
                        copyOpaque(frameX, frameY, x, y, sx, sy, [19, 59, 22, 7]);
                    }
                    continue;
                }
                // Cut the torso behind both seated legs as well as redrawing
                // the legs in front. No shirt pixels can overlap either thigh.
                if (torso && seatedLegPixel(direction, x, y)
                    && mask.pixels[(y * mask.width + direction * 64 + x) * 4 + 3]) continue;
                if (item.slot === 'shoes') {
                    // Front shows the sole facing the viewer, not a long upper.
                    if (direction === 0) {
                        const color = seatedSolePixel(soleColor, x, y);
                        if (color) output.data.set(color, ((frameY + y) * canvas.width + frameX + x) * 4);
                    }
                } else if (item.slot === 'pants') {
                    if (direction === 6) {
                        if (y >= 59 && y <= 69 && x >= 19 && x < 28
                            && mask.pixels[(y * mask.width + 6 * 64 + x) * 4 + 3]) {
                            copyOpaque(frameX, frameY, x, y, x, 59 + Math.floor((y - 59) * 7 / 11), [19, 59, 14, 7]);
                        }
                    } else if ([4, 5].includes(direction)) {
                        if (y < 65) copy(frameX, frameY, x, y, x, y - 6);
                    } else if (y < 65) {
                        const betweenHands = direction === 2 ? x >= 20 && x <= 37
                            : direction === 3 ? x >= 23 && x <= 40 : true;
                        if (betweenHands) copy(frameX, frameY, x, y, x, y - 6);
                    } else if (direction === 1 && y <= 69
                        && mask.pixels[(y * mask.width + 64 + x) * 4 + 3]) {
                        // Match the authored seated body, never crop the body.
                        copy(frameX, frameY, x, y, x, 60 + Math.round((y - 65) * 5 / 4));
                    }
                } else {
                    const hiddenBehind = direction === 1 && y >= 65 && ['shirt', 'jacket'].includes(item.slot);
                    if (!hiddenBehind) copy(frameX, frameY, x, y, x, seatedSourceRow(y, padding, item.slot === 'hands'));
                }
                if (['pants', 'shoes'].includes(item.slot)) {
                    for (const projection of projections) {
                        const point = seatedLegSample(projection, x, y);
                        if (!point) continue;
                        if ([2, 3].includes(direction) && !seatedLegPixel(direction, x, y)) continue;
                        if ([4, 5].includes(direction) && !mask.pixels[(y * mask.width + direction * 64 + x) * 4 + 3]) continue;
                        if (direction === 6) {
                            // The shoe's upper edge rises one pixel above the
                            // foot while its sole stays on the original baseline.
                            const maskY = item.slot === 'shoes' ? Math.max(59, y) : y;
                            if (!mask.pixels[(maskY * mask.width + 6 * 64 + x) * 4 + 3]) continue;
                            const bounds = item.slot === 'pants' ? [19, 59, 14, 7] : projection.source;
                            if (point[1] < bounds[1] || point[1] >= bounds[1] + bounds[3]) continue;
                            copyOpaque(frameX, frameY, x, y, ...point, bounds);
                        } else copy(frameX, frameY, x, y, ...point);
                    }
                }
            }
        }
    }
    context.putImageData(output, 0, 0);
    scene.textures.addSpriteSheet(key, canvas, { frameWidth: fw, frameHeight: fh });
    return key;
}
