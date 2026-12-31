import { ClothingLayers } from '../items/Clothing';
import motions from '../../../shared/player-motions.json';

export const movementFrameDensity = 4;

// Capture a fixed frame of the real six-part animation, using the original
// white avatar. Cache the result instead of keeping animated preview avatars.
export function movementFrame(scene, motion) {
    const key = `movement-frame:${motion}:${movementFrameDensity}x`;
    if (scene.textures.exists(key)) return key;
    const preview = scene.add.container(0, 0).setVisible(false);
    const body = scene.add.sprite(0, 24, 'player', 0).setOrigin(0.5, 1);
    preview.add(body);
    const clothing = new ClothingLayers(scene, preview, 0, 24, 1, body);
    try {
        clothing.setEquipment({});
        if (motion === 'jump') clothing.jumpStartedAt = 0;
        else clothing.setDancing(true, 0);
        clothing.update(0, false, 0, 'player');
        clothing.dance.renderFrame(motion === 'jump' ? motions.jumpDuration * 0.42 : 300);
        const rig = clothing.dance.rig;
        // Rotate at display density instead of baking diagonal outlines into
        // the original low-resolution grid and losing their fine edges.
        const density = movementFrameDensity;
        const canvas = document.createElement('canvas'); canvas.width = 192 * density; canvas.height = 192 * density;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.imageSmoothingEnabled = false;
        context.scale(density, density);
        for (const part of rig.list) {
            const frame = part.frame;
            context.save();
            context.translate(96 + rig.x + part.x, 128 + rig.y + part.y);
            context.rotate(part.rotation);
            context.scale(part.scaleX, part.scaleY);
            context.drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight,
                -part.displayOriginX, -part.displayOriginY, frame.cutWidth, frame.cutHeight);
            context.restore();
        }
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let left = canvas.width, top = canvas.height, right = 0, bottom = 0;
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
            if (!data[(y * canvas.width + x) * 4 + 3]) continue;
            left = Math.min(left, x); top = Math.min(top, y);
            right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
        }
        left = Math.floor(left / density) * density;
        top = Math.floor(top / density) * density;
        right = Math.ceil(right / density) * density;
        bottom = Math.ceil(bottom / density) * density;
        const frame = document.createElement('canvas');
        frame.width = right - left + 4 * density; frame.height = bottom - top + 4 * density;
        frame.getContext('2d').drawImage(canvas, left, top, right - left, bottom - top,
            2 * density, 2 * density, right - left, bottom - top);
        // This filter applies only to the supersampled thumbnails, never to
        // the source character sheets or avatars in the world.
        scene.textures.addCanvas(key, frame).setFilter(0);
        return key;
    } finally {
        // Also releases blink/render listeners and temporary limb textures.
        preview.destroy();
    }
}

export function createMovementFrameIcon(scene, x, y, motion) {
    const icon = scene.add.image(x, y, movementFrame(scene, motion))
        .setScale(1 / movementFrameDensity).setVertexRoundMode('full').setData('movementIcon', motion);
    // Place the displayed bounds on whole logical pixels, even for odd widths.
    icon.setOrigin(Math.floor(icon.displayWidth / 2) / icon.displayWidth,
        Math.floor(icon.displayHeight / 2) / icon.displayHeight);
    return icon;
}
