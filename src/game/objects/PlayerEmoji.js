import config from '../../../shared/emojis.json';

export function registerEmojiFrames(scene) {
    const texture = scene.textures.get('emojis');
    config.frames.forEach((frame, index) => {
        const name = String(index), existing = texture.has(name) ? texture.get(name) : null;
        if (existing && existing.cutX === frame.x && existing.cutY === 0
            && existing.cutWidth === frame.width && existing.cutHeight === 32) return;
        if (existing) texture.remove(name);
        texture.add(name, 0, frame.x, 0, frame.width, 32);
    });
}

export function showPlayerEmoji(owner, index) {
    if (!owner || !Number.isInteger(index) || !config.frames[index]) return;
    registerEmojiFrames(owner.scene);
    owner.emojiCleanup?.();
    const scene = owner.scene;
    // Above both the raised name layer (85) and speech bubbles (86).
    const image = scene.add.image(0, 0, 'emojis', String(index)).setDepth(87).setScale(1.1);
    image.setData('playerEmoji', index);
    const motion = { offset: 0, y: -84 };
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let destination = -84;
    let positionTween;
    const update = () => {
        const target = owner.chatBubble
            ? Math.min(-84, owner.bubbleOffsetY - owner.bubbleHeight / 2 - image.height * 1.1 / 2 - 6)
            : -84;
        if (target !== destination) {
            destination = target;
            positionTween?.stop();
            if (reduced) motion.y = target;
            else positionTween = scene.tweens.add({ targets: motion, y: target,
                duration: 450, ease: 'Sine.easeInOut' });
        }
        image.setPosition(owner.container.x, owner.container.y + motion.y + motion.offset);
    };
    update();
    scene.events.on('postupdate', update);
    const tweens = [];
    let timer;
    const cleanup = () => {
        timer?.remove();
        positionTween?.stop();
        tweens.forEach(tween => tween.stop());
        scene.events.off('postupdate', update);
        scene.events.off('shutdown', cleanup);
        owner.container.off('destroy', cleanup);
        image.destroy();
        if (owner.emojiCleanup === cleanup) owner.emojiCleanup = null;
    };
    owner.emojiCleanup = cleanup;
    owner.container.once('destroy', cleanup);
    scene.events.once('shutdown', cleanup);
    if (!reduced) {
        image.setScale(0.2).setAlpha(0);
        tweens.push(scene.tweens.add({ targets: image, scaleX: 1.1, scaleY: 1.1, alpha: 1,
            duration: 280, ease: 'Back.easeOut' }));
        tweens.push(scene.tweens.add({ targets: motion, offset: -4, duration: 850,
            ease: 'Sine.easeInOut', yoyo: true, repeat: -1 }));
    }
    timer = scene.time.delayedCall(config.duration, () => {
        if (reduced) cleanup();
        else tweens.push(scene.tweens.add({ targets: image, alpha: 0, scaleX: 0.75, scaleY: 0.75,
            duration: 250, ease: 'Sine.easeIn', onComplete: cleanup }));
    });
}
