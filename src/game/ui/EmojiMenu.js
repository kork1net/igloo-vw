import config from '../../../shared/emojis.json';
import { registerEmojiFrames } from '../objects/PlayerEmoji';
import { addButtonHover } from './ButtonHover';
import { createButtonPopup } from './ButtonPopup';

export function createEmojiMenu(scene, button) {
    registerEmojiFrames(scene);
    const rows = Math.max(2, Math.ceil(config.frames.length / 4));
    const height = rows * 56 + 62;
    const menu = createButtonPopup(scene, button, { width: 254, height });
    const choices = config.frames.map((frame, index) => ({ frame, index }))
        .sort((a, b) => a.frame.x - b.frame.x);
    choices.forEach(({ index }, position) => {
        const row = Math.floor(position / 4);
        const columns = Math.min(4, choices.length - row * 4);
        const px = ((position % 4) - (columns - 1) / 2) * 56, py = (row - (rows - 1) / 2) * 56;
        const tile = scene.add.nineslice(px, py, 'quest-entry-frame', undefined, 48, 48, 4, 4, 4, 4)
            .setInteractive({ useHandCursor: true });
        tile.setData('emojiChoice', index);
        const icon = scene.add.image(px, py, 'emojis', String(index));
        menu.add([tile, icon]);
        addButtonHover(scene, tile, [tile, icon]);
        tile.on('pointerover', () => tile.setTint(0xc8edff));
        tile.on('pointerout', () => tile.clearTint());
        tile.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            if (!menu.isOpen) return;
            scene.multiplayer?.sendEmoji(index);
            scene.sound.play('inventory-click');
            menu.setVisible(false);
        });
    });
    return menu;
}
