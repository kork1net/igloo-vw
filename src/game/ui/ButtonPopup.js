export function createButtonPopup(scene, button, { width, height }) {
    const buttonHeight = button.displayHeight;
    const anchor = () => ({ x: button.x, y: button.y - buttonHeight / 2 - 12 - height / 2 });
    const initial = anchor();
    const menu = scene.add.container(initial.x, initial.y).setDepth(150).setScrollFactor(0).setVisible(false);
    const setActualVisible = menu.setVisible.bind(menu);
    let animation = null;
    menu.isOpen = false;
    const frame = scene.add.nineslice(0, 0, 'window-frame', undefined, width, height, 16, 16, 16, 16)
        .setInteractive().on('pointerdown', (pointer, localX, localY, event) => event.stopPropagation());
    menu.add(frame);
    const backdrop = scene.add.graphics();
    const innerHeight = height - 32, innerWidth = width - 32;
    [0xe5f4ff, 0xdeeffb, 0xd1e7f4, 0xbfdcf0].forEach((color, band) => {
        backdrop.fillStyle(color, 1);
        const start = Math.round(innerHeight * band / 4), end = Math.round(innerHeight * (band + 1) / 4);
        backdrop.fillRect(-innerWidth / 2, -innerHeight / 2 + start, innerWidth, end - start);
    });
    menu.add(backdrop);
    const popups = scene.buttonPopups ||= new Set();
    popups.add(menu);
    menu.setVisible = visible => {
        const open = visible === true;
        if (open === menu.isOpen) return menu;
        menu.isOpen = open;
        animation?.stop(); animation = null;
        if (open) for (const other of popups) if (other !== menu) other.setVisible(false);
        menu.setDepth(open ? 151 : 150);
        const target = anchor();
        menu.x = target.x;
        menu.list.forEach(child => {
            if (child === frame || !child.input) return;
            if (open) child.input.enabled = true;
            else {
                // Let Phaser clear its hovered-object list and restore the
                // cursor; toggling input.enabled alone leaves the hand stuck.
                child.disableInteractive(true);
                child.emit('pointerout');
            }
        });
        const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (reduced || !scene.sys.isActive()) {
            menu.setPosition(target.x, target.y).setAlpha(1);
            setActualVisible(open);
            return menu;
        }
        if (open && !menu.visible) {
            menu.setPosition(target.x, target.y + 12).setAlpha(0);
            setActualVisible(true);
        }
        animation = scene.tweens.add({
            targets: menu, y: target.y + (open ? 0 : 12), alpha: open ? 1 : 0,
            duration: open ? 200 : 150, ease: open ? 'Cubic.Out' : 'Cubic.In',
            onComplete: () => { animation = null; if (!menu.isOpen) setActualVisible(false); }
        });
        return menu;
    };
    button.on('pointerdown', (pointer, localX, localY, event) => {
        event.stopPropagation();
        scene.sound.play('wood-tap-ui');
        menu.setVisible(!menu.isOpen);
    });
    const outside = (pointer, objects) => {
        if (!objects.some(object => object === button || object.parentContainer === menu)) menu.setVisible(false);
    };
    const hideForModal = () => {
        if (menu.isOpen && (scene.inventoryWindow || scene.playerCard || scene.activeResident
            || scene.adminModal || scene.tradeModal || scene.snowGame || scene.coffeeGame
            || scene.magicGame || scene.escapeGame || scene.mapModal || scene.rarityManager
            || scene.rankUpModal)) menu.setVisible(false);
    };
    const cleanup = () => {
        animation?.stop();
        scene.input.off('pointerdown', outside);
        scene.events.off('preupdate', hideForModal);
        popups.delete(menu);
    };
    scene.input.on('pointerdown', outside);
    scene.events.on('preupdate', hideForModal);
    scene.events.once('shutdown', cleanup);
    menu.once('destroy', cleanup);
    return menu;
}
