import { clothingSlots, getClothingItem } from '../items/Clothing';
import { requestBlogAuthor } from '../network/Auth';
import { createExpandedHandSheet } from '../items/ExpandedHandSheet';
import { balloonRainbowColors } from '../items/NewYearBalloon';

function loadImage(path) {
    return new Promise((resolve, reject) => {
        const image = new Image(); image.onload = () => resolve(image); image.onerror = reject;
        image.src = path;
    });
}

async function layer(item, fallback) {
    let image = await loadImage(item?.path || fallback);
    if (item?.handheld) {
        const body = await loadImage('assets/characters/player.png');
        image = createExpandedHandSheet(image, body,
            Array.from({ length: 7 }, (_, direction) => ({ cutX: direction * 64, cutY: 0 })), body, { cutX: 0, cutY: 0 });
    }
    const canvas = document.createElement('canvas');
    canvas.width = item?.frameWidth || 64; canvas.height = item?.frameHeight || 78;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    if (item?.tint !== undefined || item?.palette) {
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const rainbow = balloonRainbowColors(item, pixels, canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
            const key = '#' + [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]]
                .map(channel => channel.toString(16).padStart(2, '0')).join('');
            const striped = rainbow?.(parseInt(key.slice(1), 16), (i / 4) % canvas.width, Math.floor(i / 4 / canvas.width));
            const replacement = striped === undefined ? item.palette?.[key] : '#' + striped.toString(16).padStart(6, '0');
            if (replacement) {
                const color = parseInt(replacement.slice(1), 16);
                pixels.data[i] = color >> 16; pixels.data[i + 1] = (color >> 8) & 255; pixels.data[i + 2] = color & 255;
            }
            if (item.tint !== undefined) {
                pixels.data[i] *= ((item.tint >> 16) & 255) / 255;
                pixels.data[i + 1] *= ((item.tint >> 8) & 255) / 255;
                pixels.data[i + 2] *= (item.tint & 255) / 255;
            }
        }
        context.putImageData(pixels, 0, 0);
    }
    if (item?.hue) {
        const copy = document.createElement('canvas'); copy.width = canvas.width; copy.height = canvas.height;
        copy.getContext('2d').drawImage(canvas, 0, 0);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.filter = `hue-rotate(${item.hue}deg)`; context.drawImage(copy, 0, 0);
    }
    return canvas;
}

export function createBlogAuthorPortrait(post, signal) {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 92;
    canvas.className = 'blog-author-portrait'; canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `הדמות של ${post.author || 'כותב הפוסט'}`);
    const draw = async author => {
        const equipment = author?.equipped || {};
        const layers = [layer(getClothingItem(equipment.bodyColor), 'assets/characters/player.png')];
        for (const slot of clothingSlots) {
            if (slot === 'bodyColor' || slot === 'glasses') continue;
            const item = getClothingItem(equipment[slot]); if (item) layers.push(layer(item));
        }
        if (author?.gender === 'female') layers.push(layer(null, 'assets/characters/eyelashes.png'));
        const glasses = getClothingItem(equipment.glasses); if (glasses) layers.push(layer(glasses));
        const images = await Promise.all(layers);
        if (signal.aborted) return;
        const context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
        context.clearRect(0, 0, canvas.width, canvas.height);
        images.forEach(image => context.drawImage(image,
            (128 - image.width * 2) / 2, 156 - image.height * 2, image.width * 2, image.height * 2));
        canvas.dataset.loaded = 'true';
    };
    requestBlogAuthor(post.id, signal).then(result => draw(result.author))
        .catch(() => { if (!signal.aborted) draw(null).catch(() => {}); });
    return canvas;
}
