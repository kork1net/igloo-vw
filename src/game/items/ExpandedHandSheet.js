import layout from '../../../shared/hand-layout.json';

const poses = [
    { side: 'left', x: 15, y: 54, mirror: false },
    { side: 'right', x: 49, y: 54, mirror: true },
    { side: 'left', x: 15, y: 54, mirror: false },
    { side: 'right', x: 49, y: 54, mirror: true },
    { side: 'right', x: 47, y: 54, mirror: true },
    { side: 'left', x: 17, y: 54, mirror: false },
    { side: 'side', x: 29, y: 54, mirror: true }
];

const diagonalGrips = {
    'hands/atlas': { x: 39, y: 86 },
    'hands/flashlight': { x: 39, y: 88 },
    'hands/notebook': { x: 39, y: 86 },
    'hands/compass': { x: 39, y: 85 }
};
const diagonalGrip = item => diagonalGrips[item?.sourceItem || item?.id];
export const hasRaisedDiagonalGrip = item => Boolean(diagonalGrip(item));
const cafeHandItems = new Set(['hands/strawberry-shake', 'hands/croissant']);
export const usesCafeHandGrip = item => cafeHandItems.has(item?.sourceItem || item?.id);

function handPosition(pixels, width, frame, pose, bottom = 58) {
    const [left, right] = pose.side === 'left' ? [10, 21] : pose.side === 'right' ? [42, 54] : [20, 32];
    for (let y = bottom; y >= 46; y--) {
        let sum = 0, count = 0;
        for (let x = left; x <= right; x++) {
            const p = ((frame.cutY + y) * width + frame.cutX + x) * 4;
            if (pixels[p + 3] > 128 && pixels[p] > 200 && pixels[p + 1] > 200 && pixels[p + 2] > 200) {
                sum += x; count++;
            }
        }
        if (count) return { x: Math.round(sum / count), y: y - 2 };
    }
    return { x: pose.x, y: pose.y };
}

export function createExpandedHandSheet(source, body, frames, frontBody, frontFrame, grip = null) {
    const inputWidth = layout.cellWidth + layout.paddingLeft;
    const frameWidth = layout.cellWidth + layout.paddingLeft * 2;
    const frameHeight = layout.cellHeight + layout.paddingTop;
    const canvas = document.createElement('canvas');
    canvas.width = frameWidth * layout.directions; canvas.height = frameHeight;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    const readBody = image => {
        const sample = document.createElement('canvas');sample.width = image.width;sample.height = image.height;
        const ctx = sample.getContext('2d', { willReadFrequently: true });ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, sample.width, sample.height).data;
    };
    const frontPixels = readBody(frontBody);
    const reference = handPosition(frontPixels, frontBody.width, frontFrame, poses[0]);
    const pixels = readBody(body);
    const anchor = { x: reference.x + layout.paddingLeft, y: reference.y + layout.paddingTop };
    poses.forEach((pose, direction) => {
        const frontDiagonal = grip && [2, 3].includes(direction);
        // The bottom outline at row 58 opens into the trousers. Read the
        // interior of the hand instead, then attach the authored grip to it.
        // These compact props stay fixed like authored hand sheets. Walking
        // legs must not move their grip between the two animation textures.
        const hand = frontDiagonal
            ? handPosition(frontPixels, frontBody.width, frames[direction], pose, 57)
            : handPosition(pixels, body.width, frames[direction], pose);
        const attachment = frontDiagonal ? grip : anchor;
        const outward = frontDiagonal ? (direction === 2 ? -3 : 3) : 0;
        const x = hand.x + layout.paddingLeft + outward, y = hand.y + layout.paddingTop;
        context.save();
        context.beginPath();context.rect(direction * frameWidth, 0, frameWidth, frameHeight);context.clip();
        context.translate(direction * frameWidth + x, y);
        const mirror = frontDiagonal ? !pose.mirror : pose.mirror;
        context.scale(mirror ? -1 : 1, 1);
        // Preserve the authored front/player position exactly. Other poses use
        // the same hand-relative attachment; no resizing, trimming or grip guess.
        context.drawImage(source, 0, 0, inputWidth, frameHeight,
            -attachment.x, -attachment.y, inputWidth, frameHeight);
        context.restore();
    });
    return canvas;
}

// These compact cafe props follow the authored coffee cup's visible hand in
// every direction. Copy only the new prop's front art; never resize it or copy
// any cup pixels. The empty rear cup frame deliberately hides the prop too.
export function createCafeHandSheet(source, reference, frames) {
    const frameWidth = layout.cellWidth + layout.paddingLeft * 2;
    const frameHeight = layout.cellHeight + layout.paddingTop;
    const canvas = document.createElement('canvas');
    canvas.width = frameWidth * layout.directions; canvas.height = frameHeight;
    const context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
    const sample = document.createElement('canvas'); sample.width = reference.width; sample.height = reference.height;
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });
    sampleContext.drawImage(reference, 0, 0);
    const pixels = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
    const bounds = frames.map(frame => {
        let left = frame.cutWidth, right = -1, top = frame.cutHeight;
        for (let y = 0; y < frame.cutHeight; y++) for (let x = 0; x < frame.cutWidth; x++) {
            if (pixels[((frame.cutY + y) * sample.width + frame.cutX + x) * 4 + 3] <= 128) continue;
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y);
        }
        return right < 0 ? null : { centerX: (left + right) / 2, top };
    });
    bounds.forEach((target, direction) => {
        if (!target || !bounds[0]) return;
        // The legacy cup's down-left frame uses the far hand. The new cafe
        // props belong on the wide, near arm on the right side of that pose.
        const nearHandOffset = direction === 2 ? 32 : 0;
        const dx = Math.round(target.centerX - bounds[0].centerX) + nearHandOffset;
        const dy = target.top - bounds[0].top;
        context.save();
        context.beginPath(); context.rect(direction * frameWidth, 0, frameWidth, frameHeight); context.clip();
        context.drawImage(source, 0, 0, layout.cellWidth + layout.paddingLeft, frameHeight,
            direction * frameWidth + dx, dy, layout.cellWidth + layout.paddingLeft, frameHeight);
        context.restore();
    });
    return canvas;
}

export function getHandheldTexture(scene, item, bodyTexture = 'player') {
    const poseKey = ['player-walk-1', 'player-walk-2'].includes(bodyTexture) ? bodyTexture : 'player';
    const cafeGrip = usesCafeHandGrip(item);
    const key = `${item.texture}:held:${poseKey}:${JSON.stringify(item.handheld)}${cafeGrip ? ':cafe-hand-v2' : ''}`;
    if (scene.textures.exists(key)) return key;
    const source = scene.textures.get(item.texture).getSourceImage();
    const canvas = cafeGrip ? createCafeHandSheet(source,
        scene.textures.get('clothing:hands/coffee-cup').getSourceImage(),
        poses.map((pose, direction) => scene.textures.getFrame('clothing:hands/coffee-cup', direction)))
        : createExpandedHandSheet(source,
        scene.textures.get(poseKey).getSourceImage(),
        poses.map((pose, direction) => scene.textures.getFrame(poseKey, direction)),
        scene.textures.get('player').getSourceImage(), scene.textures.getFrame('player', 0), diagonalGrip(item));
    scene.textures.addSpriteSheet(key, canvas, { frameWidth: item.frameWidth, frameHeight: item.frameHeight });
    return key;
}
