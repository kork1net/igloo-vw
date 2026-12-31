import catalog from './catalog.generated.json';
import { createPlayerBlink } from '../objects/PlayerBlink';
import { getSeatedClothingTexture, getSeatedArmTexture, getSeatedKneeTexture, getSeatedLegTexture } from './SeatedClothing';
import { getHandheldTexture, hasRaisedDiagonalGrip, usesCafeHandGrip } from './ExpandedHandSheet';
import { createHandheldGlow } from './HandheldGlow';
import { createCoffeeSteam, hasCoffeeSteam } from './CoffeeSteam';
import { createPlayerDance } from '../objects/PlayerDance';
import { jumpPose } from '../objects/PlayerJump';
import { createDarkEyeGlow } from './DarkEyeGlow';
import { createCrystalSweaterGlow, hasCrystalEffect } from './CrystalSweaterGlow';
import { balloonRainbowColors } from './NewYearBalloon';

export const clothingItems = catalog.items;
export const clothingSlots = catalog.slots;
export const getClothingItem = id => clothingItems.find(item => item.id === id);
export const inventoryCategories = [
    { id: 'bodyColor', name: 'צבע שחקן', slots: ['bodyColor'] },
    { id: 'hat', name: 'כובעים', slots: ['hat'] },
    { id: 'hair', name: 'שיער', slots: ['hair'] },
    { id: 'accessory', name: 'אקססוריז', slots: ['accessory', 'necklace', 'glasses'] },
    { id: 'shirt', name: 'חולצות', slots: ['shirt', 'jacket'] },
    { id: 'pants', name: 'מכנסיים', slots: ['pants'] },
    { id: 'shoes', name: 'נעליים', slots: ['shoes'] },
    { id: 'hands', name: 'דברים לידיים', slots: ['hands'] }
];

export function normalizeEquipment(equipped) {
    return Object.fromEntries(clothingSlots.map(slot => {
        const legacy = ['necklace', 'glasses'].includes(slot) ? equipped?.accessory : null;
        const id = equipped?.[slot] ?? legacy;
        return [slot, getClothingItem(id)?.slot === slot ? id : null];
    }));
}

export function loadClothing(scene) {
    const queued = new Set();
    for (const item of clothingItems) {
        if (item.slot === 'bodyColor') continue;
        if (item.handheld) {
            if (!queued.has(item.texture) && !scene.textures.exists(item.texture)) {
                queued.add(item.texture);
                scene.load.image(item.texture, item.path);
            }
            continue;
        }
        for (const sheet of [item, ...Object.values(item.walkTextures || {})]) {
            if (!queued.has(sheet.texture) && !scene.textures.exists(sheet.texture)) {
                queued.add(sheet.texture);
                scene.load.spritesheet(sheet.texture, sheet.path, {
                    frameWidth: item.frameWidth, frameHeight: item.frameHeight
                });
            }
        }
    }
}

export function getClothingTexture(scene, item, bodyTexture = 'player', hasShoes = false) {
    if (bodyTexture === 'player-sit') {
        return getSeatedClothingTexture(scene, getClothingTexture(scene, item, 'player'), item, hasShoes);
    }
    let texture = item.handheld ? getHandheldTexture(scene, item, bodyTexture)
        : item.walkTextures?.[bodyTexture]?.texture || item.texture;
    if (item.palette) {
        const key = `${texture}:palette:${JSON.stringify(item.palette)}`;
        if (!scene.textures.exists(key)) {
            const source = scene.textures.get(texture).getSourceImage();
            const canvas = document.createElement('canvas');
            canvas.width = source.width; canvas.height = source.height;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(source, 0, 0);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            const colors = new Map(Object.entries(item.palette).map(([from, to]) => [parseInt(from.slice(1), 16), parseInt(to.slice(1), 16)]));
            const balloonRainbow = balloonRainbowColors(item, pixels, item.frameWidth, item.frameHeight);
            for (let i = 0; i < pixels.data.length; i += 4) {
                if (!pixels.data[i + 3]) continue;
                const original = (pixels.data[i] << 16) | (pixels.data[i + 1] << 8) | pixels.data[i + 2];
                const pixel = i / 4;
                const color = balloonRainbow?.(original, pixel % canvas.width, Math.floor(pixel / canvas.width)) ?? hanukiaRainbowColor(item, original,
                    (pixel % canvas.width) % item.frameWidth,
                    Math.floor(pixel / canvas.width) % item.frameHeight,
                    Math.floor((pixel % canvas.width) / item.frameWidth)) ?? colors.get(original);
                if (color === undefined) continue;
                pixels.data[i] = color >> 16;
                pixels.data[i + 1] = (color >> 8) & 255;
                pixels.data[i + 2] = color & 255;
            }
            context.putImageData(pixels, 0, 0);
            scene.textures.addSpriteSheet(key, canvas, { frameWidth: item.frameWidth, frameHeight: item.frameHeight });
        }
        texture = key;
    }
    if (!item.hue || scene.game.renderer.gl) return texture;
    // Canvas renderer fallback: recolor once per shared sheet, never on every frame.
    const key = `${texture}:hue:${item.hue}`;
    if (!scene.textures.exists(key)) {
        const source = scene.textures.get(texture).getSourceImage();
        const canvas = document.createElement('canvas');
        canvas.width = source.width;
        canvas.height = source.height;
        const context = canvas.getContext('2d');
        context.filter = `hue-rotate(${item.hue}deg)`;
        context.drawImage(source, 0, 0);
        scene.textures.addSpriteSheet(key, canvas, {
            frameWidth: item.frameWidth, frameHeight: item.frameHeight
        });
    }
    return key;
}

export function applyClothingColor(scene, sprite, item) {
    if (item.slot === 'bodyColor') { sprite.setTint(item.tint); return; }
    sprite.setTint(item.tint ?? 0xffffff);
    const hue = item.hue || 0;
    if (sprite.clothingHue === hue) return;
    sprite.clothingHue = hue;
    if (!scene.game.renderer.gl) return;
    if (!hue) { sprite.clothingColorFilter?.setActive(false); return; }
    if (!sprite.clothingColorFilter) {
        sprite.enableFilters();
        sprite.clothingColorFilter = sprite.filters.external.addColorMatrix();
    }
    sprite.clothingColorFilter.colorMatrix.reset().hue(hue);
    sprite.clothingColorFilter.setActive(true);
}

// Candle tips in the original 64x78 direction frames; the side view overlaps them.
const hanukiaCenters = [32, 31, 24, 35, 22, 33, 26];

// This sheet shares the same gray/white palette across all candles. Recolor by
// candle position as well as source color so each candle gets its own color.
function hanukiaRainbowColor(item, original, x, y, direction) {
    if (item.id !== 'hat/hanukia-bow--colorful' || original === 0x3d3d3d) return undefined;
    if (![0xffffff, 0xaaaaaa, 0x747474, 0x5c5c5c].includes(original)) return undefined;
    const rainbow = [0xf26478, 0xffa64d, 0xf7d65a, 0x73ce66, 0x52cfc1, 0x649cef, 0x9b78e5, 0xe780c3, 0xf26478];
    const center = hanukiaCenters[direction] ?? hanukiaCenters[0];
    const index = Math.max(0, Math.min(8, Math.round((x - center + 8) / 2)));
    const color = y <= 8 ? rainbow[index] : 0xe5b94c;
    const shade = original === 0xffffff ? 1 : (original & 255) / 190;
    return (Math.round((color >> 16) * shade) << 16)
        | (Math.round(((color >> 8) & 255) * shade) << 8)
        | Math.round((color & 255) * shade);
}

function addHanukiaFlames(scene, container, hat) {
    const flames = scene.add.graphics();
    container.add(flames);
    let lastStep = -1;
    const draw = time => {
        const item = getClothingItem(hat.hanukiaItem);
        flames.setVisible(hat.visible && (item?.sourceItem || item?.id) === 'hat/hanukia-bow');
        if (!flames.visible) return;
        flames.setPosition(hat.x, hat.y).setScale(hat.scaleX, hat.scaleY);
        const direction = Number(hat.frame.name) || 0;
        const step = Math.floor(time / 130) % 3;
        const state = `${direction}:${hat.flipX}:${step}`;
        if (state === lastStep) return;
        lastStep = state;
        flames.clear();
        const center = hanukiaCenters[direction] ?? hanukiaCenters[0];
        const offsets = direction === 6 ? [0] : [-8, -6, -4, -2, 0, 2, 4, 6, 8];
        offsets.forEach((offset, index) => {
            const tip = direction === 6 ? 0 : offset === 0 ? 0 : 1;
            const x = center + offset - 32;
            const height = 3 + ((step + index) % 2);
            // Integer rectangles keep the effect crisp, with no glow or blur.
            const pixel = (dx, y, color) => {
                flames.fillStyle(color, 1);
                flames.fillRect(hat.flipX ? -dx - 1 : dx, y - 78, 1, 1);
            };
            for (let row = 1; row <= height; row++) pixel(x, tip - row, row === height ? 0xffa735 : 0xff7734);
            pixel(x, tip - 1, 0xffed91);
            pixel(x + ((step + index) % 2 ? 1 : -1), tip - 2, 0xffbe4d);
        });
    };
    scene.events.on('update', draw);
    flames.once('destroy', () => scene.events.off('update', draw));
    draw(scene.time.now);
    return flames;
}

// Used by local/remote players and both preview windows.
export class ClothingLayers {
    constructor(scene, container, x = 0, y = 24, scale = 1, body = null, gender = 'male') {
        this.scene = scene;
        this.container = container;
        this.x = x;
        this.y = y;
        this.scale = scale;
        this.body = body;
        this.sprites = new Map();
        this.equipped = normalizeEquipment({});
        this.gender = gender === 'female' ? 'female' : 'male';
        if (gender === 'female') {
            this.eyelashes = scene.add.sprite(x, y, 'eyelashes', 0)
                .setOrigin(0.5, 1).setScale(scale);
            container.add(this.eyelashes);
        }
        this.blink = createPlayerBlink(scene, container, body, this.eyelashes);
    }

    setGender(gender) {
        const next = gender === 'female' ? 'female' : 'male';
        if (next === this.gender) return;
        this.gender = next;
        this.blink?.destroy();
        this.eyelashes?.destroy(); this.eyelashes = undefined;
        if (next === 'female') {
            this.eyelashes = this.scene.add.sprite(this.x, this.y, 'eyelashes', 0)
                .setOrigin(0.5, 1).setScale(this.scale);
            this.container.add(this.eyelashes);
        }
        this.blink = createPlayerBlink(this.scene, this.container, this.body, this.eyelashes);
        this.setEquipment(this.equipped);
    }

    setEquipment(equipped) {
        this.equipped = normalizeEquipment(equipped);
        this.body?.setTint(getClothingItem(this.equipped.bodyColor)?.tint ?? 0xffffff);
        for (const slot of clothingSlots) {
            if (slot === 'bodyColor') continue;
            const item = getClothingItem(this.equipped[slot]);
            let sprite = this.sprites.get(slot);
            if (!item) { sprite?.setVisible(false); continue; }
            if (!sprite) {
                sprite = this.scene.add.sprite(this.x, this.y, getClothingTexture(this.scene, item), 0)
                    .setOrigin(0.5, 1).setScale(this.scale);
                this.container.add(sprite);
                this.sprites.set(slot, sprite);
            }
            const texture = getClothingTexture(this.scene, item);
            if (sprite.texture.key !== texture) sprite.setTexture(texture, 0);
            applyClothingColor(this.scene, sprite, item);
            sprite.setVisible(true);
            if (slot === 'hands' && hasCoffeeSteam(item) && !sprite.coffeeSteam) {
                sprite.coffeeSteam = createCoffeeSteam(this.scene, this.container, sprite,
                    () => getClothingItem(this.equipped.hands));
            }
            if (hasCrystalEffect(item) && !sprite.crystalGlow) {
                sprite.crystalGlow = createCrystalSweaterGlow(this.scene, this.container, sprite,
                    () => getClothingItem(this.equipped[slot]));
            }
            if (item.id === 'accessory/red-eyes--dark' && !sprite.eyeGlow) {
                sprite.eyeGlow = createDarkEyeGlow(this.scene, this.container, sprite,
                    () => getClothingItem(this.equipped[slot]));
            }
            if (slot === 'hands' && item.handEffect && !sprite.handGlow) {
                sprite.handGlow = createHandheldGlow(this.scene,this.container,sprite,
                    () => getClothingItem(this.equipped.hands));
            }
            if (slot === 'hat') {
                sprite.hanukiaItem = item.id;
                if ((item.sourceItem || item.id) === 'hat/hanukia-bow' && !this.hanukiaFlames) {
                    this.hanukiaFlames = addHanukiaFlames(this.scene, this.container, sprite);
                }
            }
        }
        this.restoreLayerOrder();
        this.seatedLayerOrder = null;
    }

    restoreLayerOrder() {
        // Restore layer order even when items were equipped in a different order.
        const layerOrder = slot => {
            const item = getClothingItem(this.equipped[slot]);
            if ((item?.sourceItem || item?.id) === 'hands/winter-gloves') {
                return clothingSlots.indexOf('shirt') - 0.5;
            }
            return /necklace\.png$/i.test(item?.path || '')
                ? clothingSlots.indexOf('hair') - 0.5 : clothingSlots.indexOf(slot);
        };
        const drawOrder = [...clothingSlots].sort((a, b) => layerOrder(a) - layerOrder(b));
        for (const slot of drawOrder) {
            const sprite = this.sprites.get(slot);
            if (sprite) this.container.bringToTop(sprite);
        }
        if (this.eyelashes) this.container.bringToTop(this.eyelashes);
        const glasses = this.sprites.get('glasses');
        if (glasses?.visible) this.container.bringToTop(glasses);
        if (this.hanukiaFlames) this.container.bringToTop(this.hanukiaFlames);
    }

    setDancing(active, startedAt = Date.now()) {
        this.dancing = active === true;
        this.danceStartedAt = Number.isFinite(startedAt) ? startedAt : Date.now();
        if (!this.dancing && this.dance) {
            this.dance.restore(); this.dance.update();
        }
    }

    update(direction = 0, facingLeft = false, offsetX = 0, bodyTexture = 'player') {
        if (this.dancing || Number.isFinite(this.jumpStartedAt)) {
            this.dance ||= createPlayerDance(this);
            this.dance.restore();
            direction = 0; facingLeft = false; offsetX = 0; bodyTexture = 'player';
            this.body.setTexture('player', 0).setFlipX(false).setPosition(this.x, this.y);
        }
        this.jumpHeight = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
            ? 0 : jumpPose(this.jumpStartedAt).height;
        const seated = bodyTexture === 'player-sit';
        const hasShoes = Boolean(getClothingItem(this.equipped.shoes));
        const layerMode = seated ? [0, 2, 3].includes(direction) ? 'front' : 'seated' : 'standing';
        if (this.seatedLayerOrder !== layerMode) {
            this.restoreLayerOrder();
            const shoes = this.sprites.get('shoes');
            if (seated && shoes?.visible) {
                const top = this.sprites.get('jacket')?.visible ? this.sprites.get('jacket')
                    : this.sprites.get('shirt')?.visible ? this.sprites.get('shirt') : this.sprites.get('pants');
                if (top) this.container.moveAbove(shoes, top);
            }
            this.seatedLayerOrder = layerMode;
        }
        if (this.eyelashes) {
            this.eyelashes.setFrame(direction).setFlipX(facingLeft);
            this.eyelashes.x = this.x + offsetX * this.scale;
            this.eyelashes.y = this.y + (bodyTexture === 'player-sit' ? 6 * this.scale : 0);
        }
        for (const [slot, sprite] of this.sprites) {
            const item = getClothingItem(this.equipped[slot]);
            if (!item) continue;
            const texture = getClothingTexture(this.scene, item, bodyTexture, hasShoes);
            if (sprite.texture.key !== texture) sprite.setTexture(texture, direction);
            else sprite.setFrame(direction);
            sprite.setFlipX(facingLeft);
            sprite.x = this.x + offsetX * this.scale;
            sprite.y = this.y;
            const raisedDiagonal = hasRaisedDiagonalGrip(item) && [2, 3].includes(direction);
            const cafeGrip = usesCafeHandGrip(item);
            if (item.handheld && !cafeGrip && direction === 2 && !raisedDiagonal) {
                sprite.x += 3 * this.scale;
            } else if (item.handheld && !cafeGrip && [3, 4, 5].includes(direction) && !raisedDiagonal) {
                sprite.x += ([2, 5].includes(direction) ? 6 : -6) * this.scale;
                sprite.y += ([2, 3].includes(direction) ? 6 : -6) * this.scale;
            }
            sprite.setScale(this.scale);
            if (seated && direction === 6 && slot === 'shoes') {
                sprite.x += (facingLeft ? -2 : 2) * this.scale;
            }
            if (item.handheld && !cafeGrip && this.body) {
                if ([1, 4, 5].includes(direction)) this.container.moveBelow(sprite, this.body);
                else this.container.bringToTop(sprite);
            }
        }
        const foregroundKnees = seated && [0, 2, 3].includes(direction) && this.body;
        if (foregroundKnees && !this.seatedKnees) {
            this.seatedKnees = this.scene.add.sprite(this.body.x, this.body.y, getSeatedKneeTexture(this.scene), 0);
            this.container.add(this.seatedKnees);
        }
        this.seatedKnees?.setVisible(Boolean(foregroundKnees));
        this.seatedLegPants?.setVisible(false);
        if (foregroundKnees) {
            this.seatedKnees.setFrame(direction).setPosition(this.body.x, this.body.y)
                .setOrigin(this.body.originX, this.body.originY)
                .setScale(this.body.scaleX, this.body.scaleY).setFlipX(this.body.flipX)
                .setTint(this.body.tintTopLeft).setAlpha(this.body.alpha);
            const top = this.sprites.get('jacket')?.visible ? this.sprites.get('jacket')
                : this.sprites.get('shirt')?.visible ? this.sprites.get('shirt') : this.body;
            this.container.moveAbove(this.seatedKnees, top);
            const pants = this.sprites.get('pants');
            let legTop = this.seatedKnees;
            if (pants?.visible) {
                const texture = getSeatedLegTexture(this.scene, pants.texture.key);
                if (!this.seatedLegPants) {
                    this.seatedLegPants = this.scene.add.sprite(pants.x, pants.y, texture, direction);
                    this.container.add(this.seatedLegPants);
                }
                this.seatedLegPants.setTexture(texture, direction).setVisible(true)
                    .setPosition(pants.x, pants.y).setOrigin(pants.originX, pants.originY)
                    .setScale(pants.scaleX, pants.scaleY).setFlipX(pants.flipX).setAlpha(pants.alpha);
                applyClothingColor(this.scene, this.seatedLegPants, getClothingItem(this.equipped.pants));
                this.container.moveAbove(this.seatedLegPants, this.seatedKnees);
                legTop = this.seatedLegPants;
            }
            const shoes = this.sprites.get('shoes');
            if (shoes?.visible) this.container.moveAbove(shoes, legTop);
        }
        // Repaint just the near arm above the folded thigh. The sleeve and
        // gloves keep their normal position above it; the body stays intact.
        const foregroundArm = seated && direction === 6 && this.body;
        if (foregroundArm && !this.seatedArm) {
            this.seatedArm = this.scene.add.sprite(this.body.x, this.body.y, getSeatedArmTexture(this.scene), 6);
            this.container.add(this.seatedArm);
        }
        this.seatedArm?.setVisible(Boolean(foregroundArm));
        if (foregroundArm) {
            this.seatedArm.setPosition(this.body.x, this.body.y)
                .setOrigin(this.body.originX, this.body.originY)
                .setScale(this.body.scaleX, this.body.scaleY).setFlipX(this.body.flipX)
                .setTint(this.body.tintTopLeft).setAlpha(this.body.alpha);
            const anchor = this.sprites.get('pants') || this.body;
            const armIndex = this.container.getIndex(this.seatedArm);
            const anchorIndex = this.container.getIndex(anchor);
            // moveAbove only moves an object upward; a newly appended arm is
            // already above the shirt. Place it immediately after its anchor
            // so the sleeve and gloves cover it on the very first sit too.
            this.container.moveTo(this.seatedArm, anchorIndex + (armIndex > anchorIndex ? 1 : 0));
        }
        this.dance?.update();
    }
}
