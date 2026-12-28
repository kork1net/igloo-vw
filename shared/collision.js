import shopInterior from './shop.json' with { type: 'json' };
import squareSkyline from './square-skyline.json' with { type: 'json' };
import iglooInterior from './igloo-interior.json' with { type: 'json' };

export function getIglooInteriorColliders(width = 1280, height = 720) {
    return [{ type: 'skyline', points: iglooInterior.wallCurve.map(([x, y]) => [
        x * width / iglooInterior.width, y * height / iglooInterior.height]) },
        ...iglooInterior.furniture.map(wall => ({ left: wall.left * width / iglooInterior.width,
            right: wall.right * width / iglooInterior.width, top: wall.top * height / iglooInterior.height,
            bottom: wall.bottom * height / iglooInterior.height }))];
}

export function getIglooInteriorWallY(x) {
    return snowHeight(iglooInterior.wallCurve, x);
}

export function getIglooCenterColliders(width = 1280, height = 720) {
    return [{ type: 'skyline', points: [[0, 161], [32, 153], [80, 163], [185, 164],
        [259, 172], [310, 163], [380, 139], [438, 127], [480, 127], [575, 153],
        [680, 156], [820, 150], [872, 159], [940, 132], [995, 127], [1055, 151],
        [1130, 172], [1165, 172], [1205, 150], [1245, 150], [1280, 167]]
        .map(([x, y]) => [x * width / 1280, y * height / 720]) },
        // Solid footprint of the dome and the projecting doorway. Players can
        // walk behind the building, but cannot cross its base or enter the art.
        // Follow the visible snow base; the resolver already adds a small feet
        // margin, so no extra avatar-height buffer is needed in front of it.
        ...[{ left: 396, right: 884, top: 335, bottom: 408 },
            { left: 550, right: 770, top: 335, bottom: 430 }].map(wall => ({
            left: wall.left * width / 1280, right: wall.right * width / 1280,
            top: wall.top * height / 720, bottom: wall.bottom * height / 720
        }))];
}

export function getShopInteriorColliders(width = 1280, height = 720) {
    // Use the same proportional cover as Shop's background. The feet cannot
    // cross the bottom of the wooden baseboard into the wall artwork.
    const scale = Math.max(width / shopInterior.backgroundWidth, height / shopInterior.backgroundHeight);
    const floorY = (height - shopInterior.backgroundHeight * scale) / 2 + shopInterior.floorY * scale;
    return [{ left: -width, right: width * 2, top: -height, bottom: floorY }];
}

export function getShopColliders(square) {
    const shop = square.shop;
    const left = square.width * shop.xRatio - shop.width * shop.scale / 2;
    const top = shop.y - shop.height * shop.scale * (1 - shop.depthRatio);
    // The doorway is solid too. Entry happens by clicking the door and reaching
    // its approach point outside the wall, never by walking through the artwork.
    return [{ left: left + shop.wallLeft * shop.scale,
        right: left + shop.wallRight * shop.scale, top,
        bottom: shop.y - (shop.height - (shop.floorY ?? shop.height)) * shop.scale }];
}

export function getSquareColliders(square) {
    return [...getShopColliders(square),
        ...(square.cafe ? getShopColliders({ ...square, shop: square.cafe }) : []),
        { type: 'skyline', points: squareSkyline.points.map(([x, y]) => [
            x * square.width / squareSkyline.width,
            y * (square.height ?? squareSkyline.height) / squareSkyline.height
        ]) }];
}

function snowHeight(points, x) {
    let low = 0, high = points.length - 1;
    while (low + 1 < high) {
        const middle = (low + high) >> 1;
        if (points[middle][0] <= x) low = middle;
        else high = middle;
    }
    const [leftX, leftY] = points[low], [rightX, rightY] = points[high];
    const t = Math.max(0, Math.min(1, (x - leftX) / (rightX - leftX)));
    return leftY + (rightY - leftY) * t;
}

export function resolveMovement(from, to, colliders = []) {
    if (!colliders.length) return { x: to.x, y: to.y };
    // Test a small footprint around the feet, not the head or the entire sprite.
    const skylines = colliders.filter(wall => wall.type === 'skyline');
    const walls = colliders.filter(wall => wall.type !== 'skyline').map(wall => ({ left: wall.left - 12,
        right: wall.right + 12, top: wall.top - 4, bottom: wall.bottom + 4 }));
    const minimumFeetY = x => {
        let minimum = -Infinity;
        for (const { points } of skylines) {
            let height = Math.max(snowHeight(points, x - 12), snowHeight(points, x + 12));
            for (const [pointX, pointY] of points) {
                if (pointX > x + 12) break;
                if (pointX >= x - 12) height = Math.max(height, pointY);
            }
            // Include the feet footprint and the one-pixel tracing tolerance.
            minimum = Math.max(minimum, height + 5);
        }
        return minimum;
    };
    const inside = (x, y, wall) => x > wall.left && x < wall.right && y > wall.top && y < wall.bottom;
    let x = from.x, y = from.y + 24;
    // Recover safely if a new collider was placed around a standing player.
    for (const wall of walls) {
        if (!inside(x, y, wall)) continue;
        const edges = [
            { distance: x - wall.left, x: wall.left, y },
            { distance: wall.right - x, x: wall.right, y },
            { distance: y - wall.top, x, y: wall.top },
            { distance: wall.bottom - y, x, y: wall.bottom }
        ];
        const edge = edges.sort((a, b) => a.distance - b.distance)[0];
        x = edge.x; y = edge.y;
    }
    y = Math.max(y, minimumFeetY(x));
    const dx = to.x - from.x, dy = to.y - from.y;
    const steps = Math.max(1, Math.min(1024, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2)));
    for (let i = 0; i < steps; i++) {
        const nextX = x + dx / steps;
        const alongSnow = Math.max(y, minimumFeetY(nextX));
        if (!walls.some(wall => inside(nextX, alongSnow, wall))) {
            x = nextX;
            y = alongSnow;
        }
        const nextY = Math.max(y + dy / steps, minimumFeetY(x));
        if (!walls.some(wall => inside(x, nextY, wall))) y = nextY;
    }
    return { x, y: y - 24 };
}
