import spots from '../../../shared/quest-find-spots.json';

export function createQuestFind(scene) {
    const objects = new Map();
    let previous, target, pending = false, stopped = false;
    const blocked = () => !scene.input.enabled || scene.activeResident || scene.inventoryWindow || scene.playerCard
        || scene.tradeModal || scene.minigameWindow || scene.snowGame || scene.coffeeGame || scene.magicGame || scene.escapeGame;
    const tick = async () => {
        if (stopped) return;
        const quests = scene.registry.get('inventory')?.quests;
        if (quests !== previous) {
            previous = quests;
            const active = new Map();
            for (const chain of Object.values(quests || {})) {
                const step = chain.started && !chain.completed && chain.steps[chain.claimedSteps];
                const spot = step?.rule === 'find' && !step.ready && spots.find(spot => spot.id === step.findSpot && spot.room === scene.sys.settings.key);
                if (spot) active.set(chain.id, { chainId: chain.id, stepId: step.id, ...spot });
            }
            for (const [key, object] of objects) if (!active.has(key)) { object.destroy(); objects.delete(key); }
            for (const [key, spot] of active) {
                if (objects.get(key)?.getData('spotId') === spot.id) continue;
                objects.get(key)?.destroy();
                const object = scene.add.container(spot.x, spot.y).setDepth(spot.depth ?? 1).setData('spotId', spot.id);
                const art = scene.add.graphics();
                if (spot.art === 'label') {
                    art.fillStyle(0x315078).fillRect(-8, -6, 16, 10);
                    art.fillStyle(0x92c9e5).fillRect(-6, -4, 12, 6);
                    art.fillStyle(0xe4f5ff).fillRect(-3, -2, 5, 1);
                } else if (spot.art === 'spool') {
                    art.fillStyle(0x4a345b).fillRect(-7, -9, 14, 3).fillRect(-7, 2, 14, 3);
                    art.fillStyle(0xb98bda).fillRect(-5, -6, 10, 8);
                    art.fillStyle(0xdab5f4).fillRect(-4, -4, 8, 1);
                    art.fillStyle(0x9872b9).fillRect(5, 1, 9, 1);
                } else if (spot.art === 'soft-glass') {
                    art.fillStyle(0x819eb5).fillRect(-5, -4, 10, 8);
                    art.fillStyle(0xcce6ef).fillRect(-4, -3, 8, 6);
                    art.fillStyle(0xf0f8fc).fillRect(-3, -2, 2, 4);
                } else if (spot.art === 'light-clasp') {
                    art.fillStyle(0x626579).fillRect(-4, -3, 8, 6);
                    art.fillStyle(0xa5a6b3).fillRect(-3, -2, 6, 4);
                    art.fillStyle(0x626579).fillRect(-1, -1, 2, 2);
                } else if (spot.art === 'star-fragment') {
                    // Small ink-like seals blend into the scenery without glow
                    // or a floating marker; their visible pixels remain clickable.
                    art.fillStyle(0x77708c).fillRect(-3, -3, 6, 5);
                    art.fillStyle(0xada3c8).fillRect(-5, -1, 10, 1).fillRect(0, -5, 1, 9);
                    art.fillStyle(0xd4cde0).fillRect(0, -1, 1, 1);
                } else {
                    art.fillStyle(0x7350ab).fillRect(-5, -6, 10, 10);
                    art.fillStyle(0xc9a7ff).fillRect(-7, -2, 14, 2).fillRect(-1, -8, 2, 14);
                    art.fillStyle(0xf1e6ff).fillRect(-1, -2, 2, 2);
                }
                const hidden = spot.art === 'star-fragment';
                const hit = scene.add.rectangle(0, -2, hidden ? 16 : 26, hidden ? 16 : 24, 0xffffff, .001).setInteractive({ useHandCursor: true });
                hit.on('pointerover', () => art.setScale(1.1));
                hit.on('pointerout', () => art.setScale(1));
                hit.on('pointerdown', (pointer, x, y, event) => {
                    event.stopPropagation();
                    if (blocked() || pending) return;
                    target = spot; scene.pendingTransition = null;
                    scene.player.setMoveTarget(spot.x, spot.y, false);
                    scene.showClickMarker(spot.x, spot.y);
                });
                object.add([art, hit]); objects.set(key, object);
            }
            if (target && active.get(target.chainId)?.id !== target.id) target = null;
        }
        if (!target || pending || blocked()) return;
        if (scene.player.moveTarget && Math.hypot(scene.player.moveTarget.x - target.x, scene.player.moveTarget.y - target.y) > 2) { target = null; return; }
        if (Math.hypot(scene.player.container.x - target.x, scene.player.container.y - target.y) > 16) return;
        pending = true;
        const found = target; target = null;
        try {
            await scene.multiplayer.requestInventory('quest:find', { chainId: found.chainId, stepId: found.stepId, spotId: found.id });
            if (!stopped) scene.sound.play('collect', { volume: .35 });
        } catch (error) {
            if (!stopped) scene.showItemNotice(error.message);
        } finally { pending = false; }
    };
    scene.events.on('update', tick);
    scene.events.once('shutdown', () => {
        stopped = true; target = null; scene.events.off('update', tick);
        for (const object of objects.values()) object.destroy();
        objects.clear();
    });
}
