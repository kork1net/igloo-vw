const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('src/game/objects/MinigameBadge.js', 'utf8').replaceAll('export function ', 'function ');
function fixture(options = {}, reduced = false) {
    const tweens = [];
    const badge = { width: 64, height: 40, visible: true,
        setOrigin() { return this; }, setVisible(value) { this.visible = value; return this; },
        setScale(value) { this.scaleX = this.scaleY = value; return this; },
        setAlpha(value) { this.alpha = value; return this; },
        once(event, callback) { this.destroy = callback; return this; } };
    const scene = { add: { image: () => badge }, tweens: { add(config) {
        const tween = { config, stopped: false, stop() { this.stopped = true; } };
        tweens.push(tween); return tween;
    } } };
    const context = vm.createContext({ window: { matchMedia: () => ({ matches: reduced }) } });
    vm.runInContext(source, context);
    context.createMinigameBadge(scene, { add() {} }, 'in-minigame-symbol', options);
    return { badge, tweens };
}
for (const bottomY of [-62, -78, -160]) {
    const { badge, tweens } = fixture({ bottomY });
    const expectedY = bottomY - 10;
    assert.equal(badge.y, expectedY);
    badge.setVisible(true); badge.setVisible(true);
    assert.equal(tweens.length, 1, 'Repeated presence must not restart animation');
    tweens[0].config.onComplete();
    assert.equal(tweens[1].config.y.from, expectedY);
    assert.equal(tweens[1].config.y.to, expectedY - 6);
    badge.setVisible(false); badge.setVisible(false);
    assert.equal(tweens.length, 3);
    assert.equal(badge.visible, true, 'Keep rendering until disappearance ends');
    assert.equal(tweens[2].config.y, undefined, 'Disappearance must not move vertically');
    tweens[2].config.onComplete(); assert.equal(badge.visible, false);
    badge.setVisible(true); assert.equal(badge.y, expectedY);
    badge.setVisible(false); const interrupted = tweens.at(-1);
    badge.setVisible(true); assert.equal(interrupted.stopped, true);
    interrupted.config.onComplete(); assert.equal(badge.visible, true);
    badge.destroy(); assert.equal(tweens.at(-1).stopped, true);
}
const reduced = fixture({}, true);
reduced.badge.setVisible(true).setVisible(false);
assert.equal(reduced.tweens.length, 0);
assert.equal(reduced.badge.visible, false);
console.log('PASS: badge heights, bounded hover, show/hide transitions, repeated packets, interruptions, cleanup and reduced motion');
