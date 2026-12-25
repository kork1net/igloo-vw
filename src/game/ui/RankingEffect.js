function mixAuraColor(from, to, amount) {
    const channel = shift => Math.round(((from >> shift) & 255) * (1 - amount) + ((to >> shift) & 255) * amount);
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function addLevelBadgePulse(scene, badge) {
    addLevelBadgeAura(scene, badge);
    if (typeof window !== 'undefined'
        && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const pulse = scene.tweens.add({
        targets: badge,
        scaleX: badge.scaleX * 1.08,
        scaleY: badge.scaleY * 1.08,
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
    const colors = [0x7a6ff5, 0x47a9f7, 0xce59e7, 0xef5054, 0xf5ad2f, 0x5acf5e, 0x9d39ef, 0xd1b8ff];
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    const draw = time => {
        if (disposed || !badge.scene || panel.windowClosing) return;
        const level = Number(badge.frame.name) + 1;
        root.setPosition(badge.x, badge.y).setVisible(badge.visible && level >= 4);
        if (level < 4) return;
        halo.clear(); sparks.clear();
        const color = colors[level - 1] || colors.at(-1);
        const accent = level === 8 ? 0x8edff2 : color;
        const extra = Math.max(0, level - 4);
        const strength = level === 8 ? 0.28 : Math.min(0.3, 0.10 + extra * 0.012);
        const phase = reduced ? 0 : time / 1400;
        const crystalColor = level === 8 ? mixAuraColor(color, accent, reduced ? 0.5 : (Math.sin(time / 1000) + 1) / 2) : color;
        const radius = Math.max(badge.displayWidth, badge.displayHeight) / 2 + (level === 8 ? 3 : 8 + Math.min(8, extra * 0.5));
        for (let layer = 3; layer >= 1; layer--) {
            const size = radius + layer * 3;
            halo.fillStyle(level === 8 ? crystalColor : layer === 2 ? accent : color,
                strength * (0.45 + (Math.sin(phase) + 1) * 0.12));
            for (let y = -size; y < size; y += 4) {
                const half = Math.floor(Math.sqrt(Math.max(0, size * size - y * y)) / 4) * 4;
                halo.fillRect(-half, Math.round(y / 4) * 4, half * 2, 4);
            }
        }
        const count = level === 8 ? 5 : Math.min(5, 2 + Math.floor(extra / 4));
        for (let i = 0; i < count; i++) {
            const angle = phase * 0.55 + i * Math.PI * 2 / count;
            const x = Math.round(Math.cos(angle) * radius / 2) * 2;
            const y = Math.round(Math.sin(angle) * radius / 2) * 2;
            const alpha = reduced ? 0.5 : (0.35 + Math.min(0.2, extra * 0.025)) * (0.6 + Math.sin(phase * 2 + i) * 0.4);
            sparks.fillStyle(level === 8 ? [0xffffff, color, accent][i % 3] : i % 2 ? color : 0xffffff,
                Math.min(0.95, alpha * (level === 8 ? 1.5 : 1)));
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
