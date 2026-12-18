import { setWorldDepth } from './WorldDepth';

// Small, code-drawn pixel decorations; positions leave the entrances and central path open.
export function createSquareDecor(scene) {
    const { width, height } = scene.scale;
    const objects = [];
    const colors = {
        outline: 0x416781, wood: 0xc88d60, woodLight: 0xf0bc88,
        snow: 0xf5fcff, ice: 0xb5dceb, metal: 0x88b3cd, leaf: 0x76a39a
    };
    const decoration = (x, y, paint, shadowWidth, slope = 0) => {
        x *= width / 1280;
        y *= height / 720;
        const shadow = scene.add.ellipse(x, y - 2, shadowWidth, 14, 0x668ba7, 0.16).setDepth(0);
        const art = scene.add.graphics({ x, y });
        const rect = (x, y, w, h, color) => {
            art.fillStyle(color, 1);
            if (!slope) { art.fillRect(x, y, w, h); return; }
            // Slant the boards in world space while keeping the legs upright.
            // Two-pixel steps preserve the pixel-art edges without rotating the sprite.
            for (let column = 0; column < w; column += 2) {
                const offset = Math.round((x + column) * slope / 2) * 2;
                art.fillRect(x + column, y + offset, Math.min(2, w - column), h);
            }
        };
        // Rounded corners are stepped on a two-pixel grid, matching the scenery.
        const panel = (x, y, w, h, color, radius = 4) => {
            for (let row = 0; row < h; row += 2) {
                const edge = Math.min(row, h - row - 2);
                const inset = edge < 2 ? radius : edge < 4 ? Math.max(0, radius - 2) : 0;
                rect(x + inset, y + row, w - inset * 2, Math.min(2, h - row), color);
            }
        };
        paint(rect, panel);
        setWorldDepth(art, y, height);
        objects.push(shadow, art);
    };
    const bench = (x, y, slope) => decoration(x, y, (rect, panel) => {
        for (const leg of [-46, 34]) {
            panel(leg, -42, 12, 42, colors.outline);
            rect(leg + 4, -37, 4, 31, colors.metal);
        }
        panel(-62, -76, 124, 38, colors.outline, 6);
        panel(-58, -72, 116, 13, colors.woodLight);
        panel(-58, -55, 116, 13, colors.wood);
        panel(-68, -35, 136, 18, colors.outline, 6);
        panel(-64, -34, 128, 10, colors.woodLight);
        rect(-58, -30, 116, 2, colors.wood);
        // Short arm rests and a visible seat edge give the bench a little perspective.
        for (const arm of [-70, 54]) {
            panel(arm, -47, 16, 9, colors.outline);
            rect(arm + 4, -44, 8, 3, colors.metal);
        }
        panel(-58, -80, 50, 10, colors.ice);
        panel(-54, -83, 38, 10, colors.snow, 6);
        panel(32, -37, 27, 6, colors.snow);
    }, 146, slope);
    const lamp = (x, y) => decoration(x, y, (rect, panel) => {
        panel(-16, -10, 32, 10, colors.outline, 6);
        panel(-11, -15, 22, 9, colors.metal);
        panel(-6, -103, 12, 91, colors.outline);
        rect(-2, -100, 4, 85, colors.metal);
        panel(-22, -141, 44, 40, colors.outline, 6);
        panel(-18, -137, 36, 31, 0xffdfa0);
        panel(-14, -134, 18, 23, 0xfff2c9);
        rect(-2, -137, 4, 31, colors.outline);
        panel(-27, -148, 54, 10, colors.outline, 6);
        panel(-19, -156, 38, 12, colors.outline, 6);
        panel(-23, -151, 46, 8, colors.ice, 6);
        panel(-16, -158, 32, 10, colors.snow, 6);
    }, 44);
    const planter = (x, y) => decoration(x, y, (rect, panel) => {
        panel(-25, -32, 50, 32, colors.outline, 8);
        panel(-21, -28, 42, 24, colors.metal, 6);
        panel(-16, -26, 10, 18, colors.ice);
        panel(-29, -38, 58, 12, colors.outline, 6);
        panel(-25, -36, 50, 6, colors.ice);
        panel(-21, -61, 42, 28, colors.outline, 8);
        panel(-13, -72, 28, 34, colors.outline, 8);
        panel(-17, -58, 34, 22, colors.leaf, 6);
        panel(-9, -68, 20, 29, colors.leaf, 6);
        panel(-12, -72, 26, 10, colors.snow, 6);
        panel(-22, -54, 22, 8, colors.snow);
        panel(6, -46, 16, 8, colors.snow);
    }, 64);
    // Spread individual decorations around the square, leaving door approaches open.
    bench(180, 490, 0.28);
    lamp(405, 370);
    planter(80, 395);
    bench(995, 580, -0.28);
    lamp(815, 400);
    planter(1120, 430);
    return objects;
}
