import { addHoverOutline } from '../ui/HoverOutline';
import { addButtonHover } from '../ui/ButtonHover';

export function createWizardCatalogBook(scene) {
    const sx = scene.scale.width / 1280, sy = scene.scale.height / 720;
    const texture = scene.textures.get('igloo-catalog-book');
    if (!texture.has('book')) texture.add('book', 0, 993, 208, 112, 62);
    const container = scene.add.container(1049 * sx, 239 * sy).setScale(sx, sy).setDepth(20);
    const aura = scene.add.graphics(); container.add(aura);
    const book = scene.add.image(0, 0, 'igloo-catalog-book', 'book')
        .setInteractive({ pixelPerfect: true, alphaTolerance: 128, useHandCursor: true });
    container.add(book);
    const outline = addHoverOutline(scene, book);
    addButtonHover(scene, book, [book, outline]);
    const label = scene.add.text(0, 55, 'קטלוג המכשף', {
        fontFamily: 'Rubik, Arial', fontSize: '19px', fontStyle: 'bold', resolution: 2,
        color: '#e2d5ff', stroke: '#303b61', strokeThickness: 3
    }).setOrigin(.5);
    container.add(label);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const float = reduced ? null : scene.tweens.add({ targets: container, y: 233 * sy,
        duration: 1600, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    const draw = () => {
        const time = reduced ? 0 : scene.time.now;
        const pulse = (Math.sin(time / 600) + 1) / 2;
        aura.clear();
        for (const [size, alpha] of [[12, .06], [7, .09], [3, .12]]) {
            aura.fillStyle(0xa36aff, alpha + pulse * .035);
            aura.fillRoundedRect(-56 - size, -24 - size, 112 + size * 2, 48 + size * 2, 12);
        }
        for (let i = 0; i < 10; i++) {
            const angle = time / 2200 + i * Math.PI / 5;
            const x = Math.round(Math.cos(angle) * (65 + i % 2 * 5));
            const y = Math.round(Math.sin(angle) * 37);
            const alpha = .2 + .8 * Math.max(0, Math.sin(time / 370 + i * 1.7));
            aura.fillStyle(i % 3 ? 0xd5acff : 0xffffff, alpha);
            aura.fillRect(x - 2, y, 5, 1).fillRect(x, y - 2, 1, 5);
        }
    };
    scene.events.on('update', draw);
    container.once('destroy', () => { scene.events.off('update', draw); float?.stop(); });
    book.on('pointerdown', (pointer, x, y, event) => {
        event?.stopPropagation(); scene.sound.play('wood-tap-ui'); scene.openShopCatalog('wizard');
    });
    draw(); return { container, book, label };
}
