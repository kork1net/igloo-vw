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
