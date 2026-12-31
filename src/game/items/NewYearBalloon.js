const shades = new Map([
    [0x005b5d, -.60], [0x008b8f, -.37], [0x009ca2, -.25], [0x00a9ae, -.16],
    [0x30c5ca, -.07], [0x33dce2, 0], [0x55faff, .28], [0xc3fdff, .72]
]);
const bands = [0xff818e, 0xffb373, 0xffe680, 0x9de4ac, 0x8bd8ff, 0xaab3ff, 0xd6a2f3];

// Sample each generated direction independently: walking changes its hand height.
// Recolor only the turquoise material, preserving white numbers and transparency.
export function balloonRainbowColors(item, image, frameWidth, frameHeight) {
    if (item.id !== 'hands/2027balloon--rainbow') return null;
    const bounds = new Map(), rows = new Map();
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
        const i = (y * image.width + x) * 4;
        if (!image.data[i + 3]) continue;
        const frame = `${Math.floor(x / frameWidth)}:${Math.floor(y / frameHeight)}`;
        const row = `${frame}:${y % frameHeight}`;
        rows.set(row, (rows.get(row) || 0) + 1);
    }
    for (const [key, count] of rows) {
        if (count < 4) continue; // Exclude the thin balloon string.
        const parts = key.split(':'), y = Number(parts.pop()), frame = parts.join(':');
        const previous = bounds.get(frame);
        bounds.set(frame, previous ? { top: Math.min(previous.top, y), bottom: Math.max(previous.bottom, y) } : { top: y, bottom: y });
    }
    return (original, x, y) => {
        const shade = shades.get(original);
        const frame = bounds.get(`${Math.floor(x / frameWidth)}:${Math.floor(y / frameHeight)}`);
        const localY = y % frameHeight;
        if (shade === undefined || !frame || localY < frame.top || localY > frame.bottom) return original;
        const band = Math.min(bands.length - 1, Math.floor((localY - frame.top) * bands.length / (frame.bottom - frame.top + 1)));
        const color = bands[band];
        const channel = shift => {
            const value = (color >> shift) & 255;
            return Math.round(shade < 0 ? value * (1 + shade) : value + (255 - value) * shade);
        };
        return (channel(16) << 16) | (channel(8) << 8) | channel(0);
    };
}
