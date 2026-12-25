import config from '../../../shared/cup-search.json';

function questionTexture(scene) {
    const key = 'cup-search-pixel-question';
    if (scene.textures.exists(key)) return key;
    const glyph = ['01110', '11011', '00011', '00110', '00100', '00000', '00100'];
    const pixels = [];
    glyph.forEach((row, y) => [...row].forEach((value, x) => {
        if (value === '1') pixels.push({ x: 6 + x * 3, y: 6 + y * 3, row: y });
    }));
    const art = scene.add.graphics();
    art.fillStyle(0x435b75);
    for (const pixel of pixels) art.fillRect(pixel.x - 3, pixel.y - 3, 9, 9);
    const colors = [0xfff6c5, 0xffed9c, 0xffe78a, 0xffdc72, 0xffd261, 0xffc956, 0xffbd49];
    for (const pixel of pixels) art.fillStyle(colors[pixel.row]).fillRect(pixel.x, pixel.y, 3, 3);
    art.generateTexture(key, 27, 33);
    art.destroy();
    scene.textures.get(key).setFilter(0);
    return key;
}

export function createCupSearch(scene) {
    const markers = new Map();
    let target = null, pending = false, stopped = false;
    const current = () => {
        const chain = scene.registry.get('inventory')?.quests?.[config.chainId];
        const step = chain?.started && !chain.completed && chain.steps[chain.claimedSteps];
        return step?.id === config.stepId && !step.ready ? step : null;
    };
    const blocked = () => !scene.input.enabled || scene.activeResident || scene.inventoryWindow
        || scene.playerCard || scene.adminModal || scene.tradeModal || scene.snowGame || scene.coffeeGame;
    for (const spot of config.spots) {
        const marker = scene.add.image(spot.x, spot.y - 24, questionTexture(scene))
            .setData('cupSearchSpot', spot.id).setOrigin(0.5).setDepth(20)
            .setVisible(false).setInteractive({ useHandCursor: true });
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            const float = scene.tweens.add({
                targets: marker, y: spot.y - 27,
                duration: 1100, ease: 'Sine.InOut', yoyo: true, repeat: -1
            });
            marker.once('destroy', () => float.remove());
        }
        marker.on('pointerover', () => marker.setTint(0xffe9aa));
        marker.on('pointerout', () => marker.clearTint());
        marker.on('pointerdown', (pointer, x, y, event) => {
            event.stopPropagation();
            if (blocked() || pending || !current()) return;
            target = spot;
            scene.pendingTransition = null;
            scene.player.setMoveTarget(spot.x, spot.y, false);
            scene.showClickMarker(spot.x, spot.y);
        });
        markers.set(spot.id, marker);
    }
    const tick = async () => {
        const step = current();
        for (const [id, marker] of markers) marker.setVisible(Boolean(step && !step.checkedSpots.includes(id)));
        if (!step || step.checkedSpots.includes(target?.id)) target = null;
        if (!target || pending || blocked()) return;
        const move = scene.player.moveTarget;
        if (move && Math.hypot(move.x - target.x, move.y - target.y) > 2) { target = null; return; }
        if (Math.hypot(scene.player.container.x - target.x, scene.player.container.y - target.y) > 16) return;
        pending = true;
        const spot = target;
        target = null;
        try {
            const result = await scene.multiplayer.requestInventory('quest:search', { spotId: spot.id });
            if (stopped) return;
            scene.sound.play('inventory-click');
            scene.showItemNotice(result.found ? 'מצאתם את הספל הכחול! חזרו לרני.' : 'הספל לא כאן. נסו נקודת חיפוש אחרת.');
        } catch (error) {
            if (!stopped) scene.showItemNotice(error.message);
        } finally { pending = false; }
    };
    scene.events.on('update', tick);
    scene.events.once('shutdown', () => {
        stopped = true;
        scene.events.off('update', tick);
        for (const marker of markers.values()) marker.destroy();
    });
}
