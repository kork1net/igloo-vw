import { createButtonPopup } from './ButtonPopup';
import { addButtonHover } from './ButtonHover';
import { createMovementFrameIcon } from './MovementFrame';

export function createMovementMenu(scene, button) {
    const menu = createButtonPopup(scene, button, { width: 308, height: 148 });
    const tile = scene.add.nineslice(-88, 0, 'quest-entry-frame', undefined, 72, 84, 4, 4, 4, 4)
        .setInteractive({ useHandCursor: true }).setData('movementChoice', 'sit');
    // Use the original untinted body, without any equipped clothing layers.
    const icon = scene.add.image(-88, -4, 'player-sit', 0).setVertexRoundMode('full');
    menu.add([tile, icon]);
    addButtonHover(scene, tile, [tile]);
    tile.on('pointerover', () => tile.setTint(0xc8edff));
    tile.on('pointerout', () => tile.clearTint());
    tile.on('pointerdown', async (pointer, localX, localY, event) => {
        event.stopPropagation();
        if (!menu.isOpen || menu.pending) return;
        menu.pending = true;
        menu.setVisible(false);
        scene.sound.play('inventory-click');
        const player = scene.player;
        const state = scene.multiplayer.getLocalState();
        player.moveTarget = null; player.isMoving = false; player.isRunning = false;
        scene.pendingTransition = null;
        // Publish the final position before seating, so the next movement packet
        // cannot accidentally stand up a player who clicked while still walking.
        scene.multiplayer.socket?.emit('playerMove', { ...state, isMoving: false, isRunning: false });
        try {
            const result = await scene.multiplayer.requestInventory('player:sit', {
                active: true, direction: state.direction, facingLeft: state.facingLeft
            });
            if (scene.sys.isActive()) player.setSeated(result.active);
        } catch (error) {
            if (scene.sys.isActive()) { scene.sound.play('hurt-sfx'); scene.showItemNotice(error.message); }
        } finally { menu.pending = false; }
    });
    const danceTile = scene.add.nineslice(0, 0, 'quest-entry-frame', undefined, 72, 84, 4, 4, 4, 4)
        .setInteractive({ useHandCursor: true }).setData('movementChoice', 'dance');
    const dancer = createMovementFrameIcon(scene, 0, -4, 'dance');
    menu.add([danceTile, dancer]);
    addButtonHover(scene, danceTile, [danceTile]);
    danceTile.on('pointerover', () => danceTile.setTint(0xc8edff));
    danceTile.on('pointerout', () => danceTile.clearTint());
    danceTile.on('pointerdown', async (pointer, localX, localY, event) => {
        event.stopPropagation();
        if (!menu.isOpen || menu.pending) return;
        menu.pending = true; menu.setVisible(false);
        scene.sound.play('inventory-click');
        const player = scene.player, state = scene.multiplayer.getLocalState();
        player.moveTarget = null; player.isMoving = false; player.isRunning = false;
        scene.pendingTransition = null;
        scene.multiplayer.socket?.emit('playerMove', { ...state, isMoving: false, isRunning: false });
        try {
            const result = await scene.multiplayer.requestInventory('player:dance', { active: !player.dancing });
            if (scene.sys.isActive()) player.setDancing(result.active, result.startedAt);
        } catch (error) {
            if (scene.sys.isActive()) { scene.sound.play('hurt-sfx'); scene.showItemNotice(error.message); }
        } finally { menu.pending = false; }
    });
    const jumpTile = scene.add.nineslice(88, 0, 'quest-entry-frame', undefined, 72, 84, 4, 4, 4, 4)
        .setInteractive({ useHandCursor: true }).setData('movementChoice', 'jump');
    const jumpShadow = scene.add.ellipse(88, 30, 26, 6, 0x7897a8, 0.3);
    const jumper = createMovementFrameIcon(scene, 88, -12, 'jump');
    menu.add([jumpTile, jumpShadow, jumper]);
    addButtonHover(scene, jumpTile, [jumpTile]);
    jumpTile.on('pointerover', () => jumpTile.setTint(0xc8edff));
    jumpTile.on('pointerout', () => jumpTile.clearTint());
    jumpTile.on('pointerdown', async (pointer, localX, localY, event) => {
        event.stopPropagation();
        if (!menu.isOpen || menu.pending) return;
        menu.pending = true; menu.setVisible(false);
        scene.sound.play('inventory-click');
        const player = scene.player, state = scene.multiplayer.getLocalState();
        player.moveTarget = null; player.isMoving = false; player.isRunning = false;
        scene.pendingTransition = null;
        scene.multiplayer.socket?.emit('playerMove', { ...state, isMoving: false, isRunning: false });
        try {
            const result = await scene.multiplayer.requestInventory('player:jump', {
                active: !Number.isFinite(player.jumpStartedAt), direction: state.direction, facingLeft: state.facingLeft
            });
            if (scene.sys.isActive()) player.setJump(result.startedAt);
        } catch (error) {
            if (scene.sys.isActive()) { scene.sound.play('hurt-sfx'); scene.showItemNotice(error.message); }
        } finally { menu.pending = false; }
    });
    return menu;
}
