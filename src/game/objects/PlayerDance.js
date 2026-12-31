import { jumpPose } from './PlayerJump';

// Six rigid pieces shared by dancing and jumping, cut from the dressed avatar.
// Coordinates are in the original avatar grid, with its feet at y=24.
const joints = {
    leftLeg: [-6, 5], rightLeg: [6, 5], torso: [0, -14],
    head: [0, -15], leftArm: [-11, -12], rightArm: [11, -12]
};
let serial = 0;
const partAt = (x, y, slot) => {
    if (slot === 'hands') return 'leftArm';
    // Gloves extend one row below the bare hands. Classify their whole
    // silhouette by hand, before the generic hip/leg boundary can split it.
    if (slot === 'gloves') return x < 0 ? 'leftArm' : 'rightArm';
    // Neckwear and other accessories stay whole, including pixels below the
    // neckline, so a scarf follows the head without being split across limbs.
    if (['hair', 'hat', 'accessory', 'necklace', 'glasses', 'head'].includes(slot)) return 'head';
    // Frame row 39 is the shoulders' top outline, not the bottom of the
    // head (which ends at row 38). Keep it attached to the moving arms/torso.
    if (y < -15) return 'head';
    if (y >= 5) return x < 0 ? 'leftLeg' : 'rightLeg';
    if (x < -11) return 'leftArm';
    if (x >= 11) return 'rightArm';
    return 'torso';
};

export function createPlayerDance(clothing) {
    const { scene, container, body } = clothing;
    const rig = scene.add.container(0, 0).setData('playerDance', true);
    container.add(rig);
    let signature, textures = [], parts = {}, active = false;
    const restore = () => {
        body.setVisible(true);
        clothing.eyelashes?.setVisible(true);
        for (const [slot, sprite] of clothing.sprites) sprite.setVisible(Boolean(clothing.equipped[slot]));
    };
    const clear = () => {
        rig.removeAll(true);
        for (const key of textures) scene.textures.remove(key);
        textures = []; parts = {};
    };
    const build = () => {
        clear();
        const size = 192, ox = 96, oy = 128;
        const canvases = Object.fromEntries(Object.keys(joints).map(key => {
            const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
            return [key, canvas];
        }));
        const sources = new Map([[body, 'body']]);
        for (const [slot, sprite] of clothing.sprites) if (clothing.equipped[slot]) {
            const gloves = slot === 'hands' && /^hands\/winter-gloves(?:--|$)/.test(clothing.equipped[slot] || '');
            sources.set(sprite, gloves ? 'gloves' : slot);
        }
        if (clothing.eyelashes) sources.set(clothing.eyelashes, 'head');
        for (const sprite of container.list) {
            const slot = sources.get(sprite);
            if (!slot) continue;
            const frame = sprite.frame;
            const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
            const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
            const x = Math.round(ox + sprite.x - sprite.displayOriginX);
            const y = Math.round(oy + sprite.y - sprite.displayOriginY);
            ctx.drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight,
                x, y, frame.cutWidth, frame.cutHeight);
            const pixels = ctx.getImageData(0, 0, size, size);
            const tint = sprite.tintTopLeft ?? 0xffffff;
            const layers = Object.fromEntries(Object.keys(joints).map(key => [key, ctx.createImageData(size, size)]));
            for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
                const i = (py * size + px) * 4;
                if (!pixels.data[i + 3]) continue;
                const target = layers[partAt(px - ox, py - oy, slot)].data;
                target[i] = Math.round(pixels.data[i] * ((tint >> 16) & 255) / 255);
                target[i + 1] = Math.round(pixels.data[i + 1] * ((tint >> 8) & 255) / 255);
                target[i + 2] = Math.round(pixels.data[i + 2] * (tint & 255) / 255);
                target[i + 3] = pixels.data[i + 3];
            }
            for (const key of Object.keys(joints)) {
                ctx.putImageData(layers[key], 0, 0);
                canvases[key].getContext('2d').drawImage(canvas, 0, 0);
            }
        }
        for (const [part, [jx, jy]] of Object.entries(joints)) {
            const canvas = canvases[part], ctx = canvas.getContext('2d');
            const { data } = ctx.getImageData(0, 0, size, size);
            let left = size, top = size, right = 0, bottom = 0;
            for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3]) {
                left = Math.min(left, x); top = Math.min(top, y);
                right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
            }
            const width = Math.max(1, right - left), height = Math.max(1, bottom - top);
            const cropped = document.createElement('canvas'); cropped.width = width; cropped.height = height;
            if (left < size) cropped.getContext('2d').drawImage(canvas, left, top, width, height, 0, 0, width, height);
            const key = `dance:${++serial}:${part}`;
            scene.textures.addCanvas(key, cropped); textures.push(key);
            const piece = scene.add.sprite(jx, jy, key)
                .setOrigin((ox + jx - left) / width, (oy + jy - top) / height).setData('dancePart', part);
            rig.add(piece); parts[part] = piece;
            if (body.input) piece.setInteractive({ pixelPerfect: true, alphaTolerance: 1, useHandCursor: true })
                .on('pointerdown', (pointer, x, y, event) => body.emit('pointerdown', pointer, x, y, event));
        }
    };
    const draw = (now = Date.now(), preview = false) => {
        if (!active) return;
        body.setVisible(false); clothing.eyelashes?.setVisible(false);
        for (const sprite of clothing.sprites.values()) {
            sprite.setVisible(false);
            sprite.handGlow?.setVisible(false); sprite.coffeeSteam?.setVisible(false);
            sprite.crystalGlow?.setVisible(false); sprite.eyeGlow?.setVisible(false);
        }
        clothing.hanukiaFlames?.setVisible(false);
        const reduced = !preview && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        for (const [name, [x, y]] of Object.entries(joints)) parts[name].setPosition(x, y).setAngle(0);
        if (Number.isFinite(clothing.jumpStartedAt)) {
            const pose = jumpPose(reduced ? null : clothing.jumpStartedAt, now);
            rig.setPosition(0, pose.crouch - pose.height).setData('playerMotion', 'jump');
            parts.leftArm.setAngle(65 * pose.reach - pose.crouch * 4);
            parts.rightArm.setAngle(-65 * pose.reach + pose.crouch * 4);
            parts.leftLeg.setAngle(14 * pose.tuck + pose.crouch * 3).setY(5 - Math.round(pose.tuck * 3));
            parts.rightLeg.setAngle(-14 * pose.tuck - pose.crouch * 3).setY(5 - Math.round(pose.tuck * 3));
            return;
        }
        rig.setData('playerMotion', 'dance');
        const t = reduced ? 0 : (now - clothing.danceStartedAt) / 1000 * Math.PI * 2 / 1.2;
        const sway = Math.sin(t), bounce = Math.abs(Math.sin(t));
        rig.setPosition(Math.round(sway * 2), -Math.round(bounce * 2));
        parts.torso.setAngle(sway * 7);
        parts.head.setPosition(Math.round(sway), -15 - Math.round(bounce)).setAngle(-sway * 5);
        parts.leftArm.setAngle(-20 - sway * 38);
        parts.rightArm.setAngle(20 - sway * 38);
        parts.leftLeg.setAngle(Math.max(0, sway) * 22).setY(5 - Math.round(Math.max(0, sway) * 3));
        parts.rightLeg.setAngle(Math.min(0, sway) * 22).setY(5 - Math.round(Math.max(0, -sway) * 3));
    };
    const prerender = () => draw();
    scene.events.on('prerender', prerender);
    rig.once('destroy', () => {
        scene.events.off('prerender', prerender);
        for (const key of textures) scene.textures.remove(key);
    });
    return {
        rig,
        restore,
        renderFrame(now) { draw(now, true); },
        update() {
            active = clothing.dancing === true || Number.isFinite(clothing.jumpStartedAt);
            rig.setVisible(active);
            if (!active) return;
            const next = JSON.stringify([clothing.equipped, clothing.gender]);
            if (next !== signature) { build(); signature = next; }
            draw();
        }
    };
}
