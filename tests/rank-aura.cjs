const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const { EventEmitter } = require('node:events');
class Node extends EventEmitter {
    constructor() { super(); this.scene = true; this.list = []; this.styles = []; }
    add(children) { this.list.push(...(Array.isArray(children) ? children : [children])); return this; }
    addAt(child, index) { this.list.splice(index, 0, child); }
    getIndex(child) { return this.list.indexOf(child); }
    setPosition(x, y) { this.x = x; this.y = y; return this; }
    setVisible(value) { this.visible = value; return this; }
    fillStyle(color, alpha) { this.styles.push({ color, alpha }); }
    fillRect() {}
    clear() { this.styles = []; }
    destroy() { this.emit('destroy'); this.scene = null; }
}
const scene = { events: new EventEmitter(), add: { container: () => new Node(), graphics: () => new Node() },
    tweens: { add: () => ({ stop() {} }) } };
const panel = new Node(), badge = new Node();
Object.assign(badge, { parentContainer: panel, x: 10, y: 20, displayWidth: 80, displayHeight: 80,
    visible: true, frame: { name: 2 }, scaleX: 1, scaleY: 1 });
panel.add(badge);
const context = vm.createContext({ window: { matchMedia: () => ({ matches: false }) } });
vm.runInContext(fs.readFileSync('src/game/ui/RankingEffect.js', 'utf8').replace(/export /g, ''), context);
context.addLevelBadgePulse(scene, badge);
const root = panel.list[0];
assert.equal(root.visible, false, 'Ranks 1-3 have no aura');
badge.frame.name = 3; scene.events.emit('update', 0);
assert.equal(root.visible, true);
const first = root.list[0].styles[0];
assert.equal(first.color, 0xef5054, 'Rank 4 matches its red badge');
badge.frame.name = 6; scene.events.emit('update', 0);
const seventh = root.list[0].styles[0];
assert.equal(seventh.color, 0x9d39ef);
assert(seventh.alpha > first.alpha && seventh.alpha - first.alpha < 0.04, 'Strength increases gently');
badge.frame.name = 1; scene.events.emit('update', 1000);
assert.equal(root.visible, false, 'A changed rank updates the effect on the open card');
panel.emit('destroy');
assert.equal(scene.events.listenerCount('update'), 0, 'Closing removes the update listener');
console.log('PASS: aura starts at rank 4, matching colors, gentle progression, live changes and cleanup');
