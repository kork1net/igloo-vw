// Seven authored 46x41 cells: five cracking stages, freeze, speed.
export function createIceEscapeArtwork(source) {
    const width = 46, height = 41;
    const tiles = Array.from({ length: 5 }, (_, stage) => Array.from({ length: 21 }, (_, shade) => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
        context.drawImage(source, stage * width, 0, width, height, 0, 0, width, height);
        context.globalCompositeOperation = 'source-atop';
        context.fillStyle = `rgba(12,35,62,${shade / 20 * .4})`;
        context.fillRect(0, 0, width, height);
        return canvas;
    }));
    const frozenTiles = tiles.map(shades => shades.map(tile => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(tile, 0, 0);
        context.globalCompositeOperation = 'source-atop';
        context.fillStyle = 'rgba(77,211,255,0.55)';
        context.fillRect(0, 0, width, height);
        return canvas;
    }));
    return {
        tile(context, x, y, progress = 0, frozen = false) {
            const value = Math.max(0, Math.min(1, progress));
            const frames = frozen ? frozenTiles : tiles;
            context.drawImage(frames[Math.min(4, Math.floor(value * 5))][Math.round(value * 20)], x + 1, y + 4, 54, 48);
        },
        pickup(context, index, x, y) {
            context.drawImage(source, index * width, 0, width, height, Math.round(x - width / 2), Math.round(y - height / 2), width, height);
        }
    };
}
