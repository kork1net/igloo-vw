function mixAuraColor(from, to, amount) {
    const channel = shift => Math.round(((from >> shift) & 255) * (1 - amount) + ((to >> shift) & 255) * amount);
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function addLevelBadgePulse(scene, badge) {
    addLevelBadgeAura(scene, badge);
    addLevelBadgeShine(scene, badge);
    if (typeof window !== 'undefined'
        && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const amount = { value: 1 }, initialScale = { x: badge.scaleX, y: badge.scaleY };
    const pulse = scene.tweens.add({
        targets: amount,
        value: 1.08,
        onUpdate: () => {
            const base = badge.getData('rankBaseScale');
            badge.setScale((base ?? initialScale.x) * amount.value, (base ?? initialScale.y) * amount.value);
        },
        duration: 1100,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1
    });
    badge.once('destroy', () => pulse.stop());
}

function addLevelBadgeAura(scene, badge) {
    const panel = badge.parentContainer;
    if (!panel) return;
    const root = scene.add.container(badge.x, badge.y);
    panel.addAt(root, panel.getIndex(badge));
    const halo = scene.add.graphics(), sparks = scene.add.graphics();
    root.add([halo, sparks]);
    const colors = [0x7a6ff5, 0x47a9f7, 0xce59e7, 0xef5054, 0xf5ad2f, 0x5acf5e, 0x9d39ef, 0xd1b8ff, 0xff792e, 0xffcf5a];
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    const draw = time => {
        if (disposed || !badge.scene || panel.windowClosing) return;
        const level = badge.getData('rankLevel') || Number(badge.frame.name) + 1;
        root.setPosition(badge.x, badge.y).setVisible(badge.visible && level >= 4);
        root.setData('rankAuraLevel', level).setData('rankAuraStyle', level === 10 ? 'gold-frost' : level === 9 ? 'lava' : 'standard');
        if (level < 4) return;
        halo.clear(); sparks.clear();
        const auraPulse = level === 10 && !reduced ? (Math.sin(time / 720) + 1) / 2 : null;
        halo.setScale(auraPulse === null ? 1 : .88 + auraPulse * .16)
            .setAlpha(auraPulse === null ? 1 : .4 + auraPulse * .6);
        const color = colors[level - 1] || colors.at(-1);
        const accent = level === 10 ? 0xb6edff : level === 9 ? 0xffdb61 : level === 8 ? 0x8edff2 : color;
        const extra = Math.max(0, level - 4);
        const strength = level === 10 ? .28 : level === 9 ? .16 : level >= 8 ? Math.min(.32, .28 + (level - 8) * .02) : Math.min(0.3, 0.10 + extra * 0.012);
        const phase = reduced ? 0 : time / 1400;
        const crystalColor = level === 10
            ? mixAuraColor(0xedaa27, 0xffdc73, reduced ? .5 : (Math.sin(time / 1400) + 1) / 2)
            : level === 9
            ? mixAuraColor(0xc83420, 0xff8b2d, reduced ? .5 : (Math.sin(time / 1600) + 1) / 2)
            : level >= 8 ? mixAuraColor(color, accent, reduced ? 0.5 : (Math.sin(time / 1000) + 1) / 2) : color;
        const viewport = badge.getData('rankViewport');
        const diameter = viewport ? Math.max(viewport.width * badge.scaleX, viewport.height * badge.scaleY)
            : Math.max(badge.displayWidth, badge.displayHeight);
        const radius = diameter / 2 + (level >= 8 ? 3 : 8 + Math.min(8, extra * 0.5));
        for (let layer = 3; layer >= 1; layer--) {
            const size = radius + layer * 3;
            halo.fillStyle(level >= 8 ? crystalColor : layer === 2 ? accent : color,
                strength * (0.45 + (Math.sin(phase) + 1) * 0.12));
            for (let y = -size; y < size; y += 4) {
                const half = Math.floor(Math.sqrt(Math.max(0, size * size - y * y)) / 4) * 4;
                halo.fillRect(-half, Math.round(y / 4) * 4, half * 2, 4);
            }
        }
        if (level === 10) {
            // Golden glints stay close to the crown. Ice droplets and tiny
            // snowflakes fall from its lower edge and dissolve below it.
            for (let i = 0; i < 3; i++) {
                const x = Math.round(Math.sin(i * 2.7) * radius * .65 / 2) * 2;
                const y = Math.round((-.45 + i * .35) * radius / 2) * 2;
                const alpha = reduced ? .55 : Math.max(0, Math.sin(time / 520 + i * 2)) * .85;
                sparks.fillStyle(i % 2 ? 0xffe6a0 : 0xffffff, alpha);
                sparks.fillRect(x - 4, y, 10, 2).fillRect(x, y - 4, 2, 10);
            }
            for (let i = 0; i < 7; i++) {
                const progress = reduced ? (i + .5) / 7 : ((time / (1900 + i * 110)) + i / 7) % 1;
                const drift = reduced ? 0 : Math.sin(time / 750 + i) * 3;
                const x = Math.round((Math.sin(i * 2.4) * radius * .65 + drift) / 2) * 2;
                const y = Math.round((radius * .32 + progress * radius * .85) / 2) * 2;
                const alpha = (1 - progress) * .75;
                sparks.fillStyle(0x95d9f6, alpha * .7).fillRect(x, y - 4, 2, 6);
                sparks.fillStyle(i % 2 ? 0xffffff : 0xd8f5ff, alpha);
                sparks.fillRect(x - 2, y, 6, 2).fillRect(x, y - 2, 2, 6);
            }
            return;
        }
        if (level === 9) {
            // Cinders originate inside the badge and rise, rather than orbiting it.
            for (let i = 0; i < 8; i++) {
                const progress = reduced ? (i + .5) / 8 : ((time / (1800 + i * 90)) + i / 8) % 1;
                const x = Math.round((Math.sin(i * 2.4) * radius * .55 + (reduced ? 0 : Math.sin(time / 750 + i) * 3)) / 2) * 2;
                const y = Math.round((radius * .15 - progress * radius * 1.7) / 2) * 2;
                const alpha = Math.sin(progress * Math.PI) * .7;
                sparks.fillStyle(i % 3 ? 0xff7430 : 0xffce70, alpha).fillRect(x, y, 2, 4);
                sparks.fillStyle(0xd13c25, alpha * .35).fillRect(x, y + 4, 2, 4);
            }
            return;
        }
        const count = level >= 8 ? 5 : Math.min(5, 2 + Math.floor(extra / 4));
        for (let i = 0; i < count; i++) {
            const angle = phase * 0.55 + i * Math.PI * 2 / count;
            const x = Math.round(Math.cos(angle) * radius / 2) * 2;
            const y = Math.round(Math.sin(angle) * radius / 2) * 2;
            const alpha = reduced ? 0.5 : (0.35 + Math.min(0.2, extra * 0.025)) * (0.6 + Math.sin(phase * 2 + i) * 0.4);
            sparks.fillStyle(level >= 8 ? [0xffffff, color, accent][i % 3] : i % 2 ? color : 0xffffff,
                Math.min(0.95, alpha * (level >= 8 ? 1.5 : 1)));
            sparks.fillRect(x - 4, y - 1, 8, 2); sparks.fillRect(x - 1, y - 4, 2, 8);
        }
    };
    const cleanup = () => { disposed = true; scene.events.off('update', draw); };
    panel.once('destroy', cleanup);
    root.once('destroy', cleanup);
    badge.once('destroy', () => { if (!disposed) root.destroy(); });
    scene.events.on('update', draw);
    draw(0);
}

const shinePixels = new WeakMap();
function addLevelBadgeShine(scene, badge) {
    const panel = badge.parentContainer;
    if (!panel) return;
    const shine = scene.add.graphics().setData('rankShine', true);
    panel.addAt(shine, panel.getIndex(badge) + 1);
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
        const visible = badge.visible && badge.getData('rankLevel') === 10 && !panel.windowClosing;
        shine.setVisible(visible);
        if (!visible) return;
        const frame = badge.frame;
        let pixels = shinePixels.get(frame);
        if (!pixels) {
            const canvas = document.createElement('canvas'); canvas.width = frame.cutWidth; canvas.height = frame.cutHeight;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight,
                0, 0, frame.cutWidth, frame.cutHeight);
            const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
            pixels = [];
            for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
                if (data[(y * canvas.width + x) * 4 + 3] > 128) pixels.push({ x, y });
            }
            shinePixels.set(frame, pixels);
        }
        shine.setPosition(badge.x, badge.y).setScale(badge.scaleX, badge.scaleY).setAlpha(badge.alpha);
        shine.clear();
        const phase = reduced ? 1800 : scene.time.now % 5400;
        const sweep = phase / 3800 * (frame.cutWidth + frame.cutHeight + 72) - 36;
        for (const pixel of pixels) {
            const amount = Math.max(0, 1 - Math.abs(pixel.x + pixel.y - sweep) / 24);
            if (!amount) continue;
            const x = (badge.flipX ? frame.cutWidth - pixel.x - 1 : pixel.x) - badge.displayOriginX;
            const y = pixel.y - badge.displayOriginY;
            shine.fillStyle(0xffe7a2, amount * (reduced ? .15 : .65)).fillRect(x, y, 1, 1);
            if (amount > .6) shine.fillStyle(0xffffff, (amount - .6) * (reduced ? .2 : 1.5)).fillRect(x, y, 1, 1);
        }
    };
    scene.events.on('prerender', draw);
    shine.once('destroy', () => scene.events.off('prerender', draw));
    badge.once('destroy', () => shine.destroy());
    draw();
}

export function addRankingEffect(scene, panel, x, y, level) {
    const tweens = [];
    const color = level >= 3 ? 0xd4b8ff : 0xb5eaff;
    const pointsHalo = scene.add.graphics().setPosition(x + 45, y + 210);
    pointsHalo.fillStyle(0xc5efff, 0.16);
    pointsHalo.fillRect(-58, -18, 116, 36);
    pointsHalo.fillRect(-48, -24, 96, 48);
    panel.add(pointsHalo);

    const reducedMotion = typeof window !== 'undefined'
        && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    tweens.push(scene.tweens.add({
        targets: pointsHalo, alpha: 0.35,
        duration: 1300, ease: 'Sine.easeInOut', yoyo: true, repeat: -1
    }));
    const positions = [[8, 181], [128, 185], [137, 227]];
    positions.forEach(([dx, dy], index) => {
        const star = scene.add.graphics().setPosition(x + dx, y + dy).setAlpha(0);
        star.fillStyle(index % 2 ? color : 0xf3fbff, 1);
        star.fillRect(-1, -5, 2, 10);
        star.fillRect(-5, -1, 10, 2);
        panel.add(star);
        tweens.push(scene.tweens.add({
            targets: star, alpha: 0.85, y: star.y - 5,
            duration: 650 + index * 90, delay: index * 180, repeatDelay: 400,
            ease: 'Sine.easeInOut', yoyo: true, repeat: -1
        }));
    });
    // Inventory is rebuilt on category changes and server updates as well as closed.
    panel.once('destroy', () => tweens.forEach(tween => tween.stop()));
}
