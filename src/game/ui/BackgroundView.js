import { styleStaffButton } from './StaffButtonStyle';
import { anchorMobileHud, isPhone } from './MobileDisplay';

// A local, reversible scenery view. Camera filters avoid fighting avatar,
// name and badge animations that update their own visibility every frame.
export function installBackgroundView(scene) {
    if (!scene.registry.get('auth')?.user?.isAdmin) return;
    const button = scene.add.text(16, scene.scale.height - (isPhone() ? 130 : 92), 'רקע בלבד', {
        fontFamily: 'Rubik, Arial, sans-serif', fontSize: '12px', fontStyle: 'bold'
    }).setOrigin(0, 1).setDepth(100).setScrollFactor(0)
        .setInteractive({ useHandCursor: true }).setData('adminBackgroundButton', true);
    scene.backgroundViewButton = button;
    const frame = styleStaffButton(scene, button, { large: isPhone(), compact: isPhone() });
    anchorMobileHud(scene, [button, frame], { x: button.x, y: button.y, bottom: true, offsetY: -104 });
    scene.addButtonTooltip(button, 'רקע בלבד • F8, Esc או לחיצה כפולה להחזרה', { hideOnPress: true });
    const hidden = new Map();
    let lastTap = null;
    const hide = (object, mask) => {
        if (!hidden.has(object)) {
            const destroyed = () => hidden.delete(object);
            hidden.set(object, { filter: object.cameraFilter, destroyed });
            object.once('destroy', destroyed);
        }
        object.cameraFilter |= mask;
    };
    const scan = () => {
        if (!scene.backgroundViewActive) return;
        const mask = scene.cameras.cameras.reduce((value, camera) => value | camera.id, 0);
        const actors = [scene.player, ...(scene.multiplayer?.remotePlayers.values() || []), ...(scene.residents?.values() || [])];
        const characters = new Set([scene.snowGameEntry]);
        for (const actor of actors) {
            characters.add(actor?.container); characters.add(actor?.nameText); characters.add(actor?.chatBubble);
        }
        const visit = objects => {
            for (const object of objects) {
                const texture = object.texture?.key || '';
                const ui = object.type === 'Text' || object.type === 'DOMElement' || object.depth >= 85
                    || object.scrollFactorX === 0 && object.scrollFactorY === 0;
                const marker = ['in-minigame-symbol', 'quest-mark', 'afk-symbol', 'trade-symbol', 'shop-leave-arrow', 'igloo-leave-arrow'].includes(texture)
                    || object.getData?.('questGroundId') || object.getData?.('spotId') || object.getData?.('hoverOnlyOutline');
                if (characters.has(object) || ui || marker) hide(object, mask);
                if (Array.isArray(object.list)) visit(object.list);
            }
        };
        visit(scene.children.list);
    };
    const setActive = active => {
        if (active === scene.backgroundViewActive) return;
        if (active && (scene.inventoryWindow || scene.playerCard || scene.activeResident
            || scene.snowGame || scene.coffeeGame || scene.magicGame || scene.escapeGame
            || document.querySelector('.resident-screen:not(.trade-request-screen)'))) return;
        scene.backgroundViewActive = active;
        document.body.classList.toggle('admin-background-view', active);
        lastTap = null;
        if (active) {
            for (const popup of scene.buttonPopups || []) popup.setVisible(false);
            if (document.activeElement?.matches('input,textarea,[contenteditable="true"]')) document.activeElement.blur();
            scene.player.moveTarget = null; scene.player.isMoving = false; scene.player.isRunning = false;
            scene.pendingTransition = null;
            const state = scene.multiplayer.getLocalState();
            scene.multiplayer.socket?.emit('playerMove', { ...state, isMoving: false, isRunning: false });
            scene.input.manager.resetCursor();
            scan();
        } else {
            for (const [object, state] of hidden) {
                object.cameraFilter = state.filter;
                object.off('destroy', state.destroyed);
            }
            hidden.clear();
            scene.input.manager.resetCursor();
        }
    };
    scene.backgroundViewActive = false;
    button.on('pointerdown', (pointer, x, y, event) => {
        event.stopPropagation(); setActive(true);
    });
    const keyboard = event => {
        if (!scene.sys.isActive() || event.repeat) return;
        if (event.code !== 'F8' && !(event.key === 'Escape' && scene.backgroundViewActive)) return;
        if (!scene.backgroundViewActive && event.target?.matches?.('input,textarea,[contenteditable="true"]')) return;
        event.preventDefault(); event.stopImmediatePropagation();
        setActive(!scene.backgroundViewActive);
    };
    const pointer = event => {
        if (!scene.backgroundViewActive || event.button > 0) return;
        const bounds = scene.game.canvas.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) return;
        event.preventDefault(); event.stopImmediatePropagation();
        const now = Date.now();
        if (lastTap && now - lastTap.at < 420 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 32) setActive(false);
        else lastTap = { x: event.clientX, y: event.clientY, at: now };
    };
    window.addEventListener('keydown', keyboard, true);
    window.addEventListener('pointerdown', pointer, true);
    scene.events.on('prerender', scan);
    scene.events.once('shutdown', () => {
        setActive(false);
        window.removeEventListener('keydown', keyboard, true);
        window.removeEventListener('pointerdown', pointer, true);
        scene.events.off('prerender', scan);
    });
}
