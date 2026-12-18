const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const config = require('../shared/emojis.json');
const code = fs.readFileSync('src/game/objects/PlayerEmoji.js', 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
const { showPlayerEmoji } = vm.runInNewContext(code + '\n({ showPlayerEmoji })', {
    config, window: { matchMedia: () => ({ matches: false }) }
});
const tweens = [], images = [];
const scene = {
    events: new EventEmitter(), textures: { get: () => ({ has: () => true }) },
    add: { image: () => {
        const image = { height: 32, setDepth() { return this; }, setScale() { return this; },
            setAlpha() { return this; }, setData() {}, setPosition(x, y) { this.x = x; this.y = y; },
            destroy() { this.destroyed = true; } };
        images.push(image); return image;
    } },
    tweens: { add: options => {
        const tween = { ...options, stop() { this.stopped = true; } };
        tweens.push(tween); return tween;
    } },
    time: { delayedCall: () => ({ remove() {} }) }
};
const owner = { scene, container: Object.assign(new EventEmitter(), { x: 100, y: 200 }) };
showPlayerEmoji(owner, 0);
assert.equal(images[0].y, 116);
owner.chatBubble = {}; owner.bubbleOffsetY = -113; owner.bubbleHeight = 80;
scene.events.emit('postupdate');
const rise = tweens.at(-1);
assert.equal(rise.duration, 450);
assert.equal(rise.y, -176.6, 'Emoji bottom leaves a gap above the full bubble');
assert.equal(images[0].y, 116, 'Position changes through a tween rather than teleporting');
rise.targets.y = rise.y;
owner.container.x = 140; owner.container.y = 220;
scene.events.emit('postupdate');
assert.equal(images[0].x, 140);
assert.ok(Math.abs(images[0].y - 43.4) < 0.001);
owner.chatBubble = null;
scene.events.emit('postupdate');
const fall = tweens.at(-1);
assert.equal(rise.stopped, true);
assert.equal(fall.y, -84, 'Bubble disappearance returns emoji above the player');
fall.targets.y = fall.y;
scene.events.emit('postupdate');
assert.equal(images[0].y, 136);
owner.chatBubble = {}; owner.bubbleHeight = 40; owner.bubbleOffsetY = -93;
showPlayerEmoji(owner, 1);
assert.equal(images[0].destroyed, true);
assert.equal(fall.stopped, true);
assert.equal(tweens.findLast(tween => typeof tween.y === 'number').y, -136.6);
scene.events.emit('shutdown');
assert.equal(images[1].destroyed, true);
assert.equal(scene.events.listenerCount('postupdate'), 0);
console.log('PASS: emoji rises above bubble, slides back, follows movement, handles replacement and cleans up');
