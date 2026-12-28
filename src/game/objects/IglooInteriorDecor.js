import { getIglooInteriorWallY } from '../../../shared/collision';
import { createIglooWindowStars } from './IglooWindowStars';

// Small, integer-grid artwork matches the existing room decorations. The
// background and furniture are separate so avatars sort around the counter.
export function createIglooInteriorDecor(scene) {
    const colors = { outline: '#3d496f', ice: '#eaf7ff', edge: '#b8d9ee', blue: '#8ab9dd',
        dark: '#314c70', wood: '#65576c', woodLight: '#a08ca7', woodDark: '#353044', purple: '#71639b' };
    function canvas(key, width, height, draw) {
        if (scene.textures.exists(key)) return;
        const texture = scene.textures.createCanvas(key, width, height), ctx = texture.context;
        const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
        const ellipse = (x, y, w, h, color) => {
            // Whole pixels, including the curved edge; no soft antialiased halo.
            for (let row = 0; row < h; row++) {
                const half = Math.sqrt(Math.max(0, 1 - ((row + 0.5 - h / 2) / (h / 2)) ** 2)) * w / 2;
                const left = Math.ceil(x + w / 2 - half), right = Math.floor(x + w / 2 + half);
                rect(left, y + row, right - left, 1, color);
            }
        };
        const panel = (x, y, w, h, fill, edge = colors.outline, radius = 3) => {
            rect(x + radius, y, w - radius * 2, h, edge); rect(x, y + radius, w, h - radius * 2, edge);
            rect(x + radius, y + 2, w - radius * 2, h - 4, fill); rect(x + 2, y + radius, w - 4, h - radius * 2, fill);
        };
        draw({ ctx, rect, ellipse, panel }); texture.refresh();
    }
    canvas('igloo-interior-room', 1280, 720, ({ ctx, rect, ellipse, panel }) => {
        // Keep the existing wall on its original two-pixel drawing grid.
        ctx.imageSmoothingEnabled = false;
        ctx.scale(2, 2);
        rect(0, 0, 640, 360, '#657ca0');
        // The wall wraps down both sides of the room. Curved brick courses
        // and narrower side bricks describe the dome on the same crisp grid.
        const shades = ['#5d739a', '#52658e', '#63789e', '#6d80a5'];
        for (let x = 0; x < 640; x++) {
            const boundary = Math.round(getIglooInteriorWallY(x * 2) / 2);
            const arcX = Math.round(Math.asin((x - 319.5) / 350) * 350);
            for (let y = 0; y < boundary - 4; y++) {
                const distance = boundary - 5 - y, row = Math.floor(distance / 29);
                const brickX = arcX + (row % 2 ? 43 : 0) + 600;
                const column = Math.floor(brickX / 86), localY = distance % 29;
                // Curving the brick layout must not compress the mortar at the
                // sides. Measure each vertical seam in screen pixels instead
                // of the stretched arc coordinates, with no thicker corners.
                const seamArc = column * 86 - (row % 2 ? 43 : 0) - 600;
                const seamX = Math.round(319.5 + Math.sin(seamArc / 350) * 350);
                const nextSeamX = Math.round(319.5 + Math.sin((seamArc + 86) / 350) * 350);
                const localX = x - seamX;
                const joint = localY < 2 || (localX >= 0 && localX < 2)
                    || (x >= nextSeamX && x < nextSeamX + 2);
                const color = joint ? '#344c72' : localY >= 26 && localX >= 5 && localX < 81
                    ? '#899fc0' : shades[(row * 3 + column) % shades.length];
                rect(x, y, 1, 1, color);
            }
            rect(x, boundary - 4, 1, 2, '#2c3e61');
            rect(x, boundary - 2, 1, 2, '#647fa2');
        }
        // Full-room authored artwork is already aligned: draw at native size,
        // preserving transparency over the unchanged curved wall.
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(scene.textures.get('igloo-floor-window').getSourceImage(), 0, 0);
        ctx.drawImage(scene.textures.get('igloo-flags-shelves').getSourceImage(), 0, 0);
        ctx.restore();
    });
    const { width, height } = scene.scale;
    const sx = width / 1280, sy = height / 720;
    const background = scene.add.image(width / 2, height / 2, 'igloo-interior-room').setDisplaySize(width, height).setDepth(-1);
    const windowStars = createIglooWindowStars(scene, sx, sy);
    const furniture = [];
    for (const [key, x, y] of [['igloo-sofa', 251.5, 429], ['igloo-catalog-table', 1049, 418]]) {
        const table = key === 'igloo-catalog-table';
        if (table) {
            // Parallel edges follow the table's perspective, with a wider margin
            // around both side faces and beneath the front edge.
            const shadow = scene.add.graphics().setDepth(0).setScale(sx, sy);
            shadow.fillStyle(0x35415f, .18);
            shadow.fillPoints([{ x: 912, y: 390 }, { x: 961, y: 350 },
                { x: 1187, y: 390 }, { x: 1138, y: 430 }], true);
        } else {
            const shadow = scene.add.graphics().setPosition(0, -43 * sy).setDepth(0).setScale(sx, sy);
            shadow.fillStyle(0x35415f, .18);
            shadow.fillPoints([{ x: 140, y: 451 }, { x: 177, y: 476 },
                { x: 365, y: 426 }, { x: 328, y: 401 }], true);
        }
        const texture = scene.textures.get(key);
        if (table && !texture.has('table')) texture.add('table', 0, 923, 259, 252, 159);
        if (!table && !texture.has('sofa')) texture.add('sofa', 0, 146, 321, 211, 151);
        const image = scene.add.image(x * sx, y * sy, key, table ? 'table' : 'sofa')
            .setOrigin(0.5, 1).setScale(sx, sy);
        furniture.push(image);
    }
    return { background, windowStars, bench: furniture[0], counter: furniture[1] };
}
