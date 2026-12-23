const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const math = Object.create(Math);
const source = fs.readFileSync('src/game/objects/Player.js', 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace('export class Player', 'class Player');
const context = vm.createContext({ Math: math, PhaserMath: { Clamp: (n, a, b) => Math.max(a, Math.min(b, n)) },
    updateChatMessage() {} });
vm.runInContext(source + '\nthis.Player = Player;', context);
function player() {
    const p = Object.create(context.Player.prototype);
    Object.assign(p, { speed: 220, runSpeed: 380, isRunning: false, movementMargin: 25,
        scene: { scale: { width: 1280, height: 720 } }, moveTarget: { x: 1000, y: 500 },
        container: { x: 500, y: 500, setPosition(x, y) { this.x = x; this.y = y; } },
        updateDirection() {}, updateAnimation() {} });
    return p;
}
const normal = player(); normal.update(100);
math.hypot = (...args) => Math.hypot(...args) * 0.25;
const hooked = player(); hooked.update(100);
assert.equal(hooked.container.x, normal.container.x);
assert.equal(hooked.container.x, 522);
console.log('PASS: replacing global Math.hypot does not accelerate local movement');
const { resolveMovement, getSquareColliders, getShopInteriorColliders } = require('../shared/collision.js');
context.resolveMovement = resolveMovement;
const square = getSquareColliders(require('../shared/square.json'));
for (const x of [95, 335, 590, 840, 1145, 1255]) {
    const p = player(); p.scene.colliders = square;
    p.container.x = Math.max(25, x - 80); p.container.y = 200;
    p.setMoveTarget(x, 25);
    assert.ok(p.moveTarget.y > 25, 'A click in the sky must target the reachable snow edge');
    let frames = 0;
    while (p.moveTarget && frames++ < 300) p.update(1000 / 60);
    assert.ok(frames < 300, 'Movement stops promptly at the snow edge');
    for (let i = 0; i < 60; i++) { p.update(1000 / 60); assert.equal(p.isMoving, false, 'No walking animation while standing at the edge'); }
}
const interior = player(); interior.scene.colliders = getShopInteriorColliders(); interior.setMoveTarget(640, 65);
assert.equal(interior.moveTarget.y, 65, 'Interior movement/collision behavior is unchanged');
console.log('PASS: sky clicks stop at the uneven snow edge without walking in place; interior targets unchanged');
