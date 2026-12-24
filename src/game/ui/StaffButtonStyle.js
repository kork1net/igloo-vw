export function styleStaffButton(scene, button, { large = false, compact = false } = {}) {
    // Both controls share exact dimensions, including the active VANISH label.
    const width = compact ? 108 : large ? 128 : 64, height = compact ? 40 : large ? 48 : 24;
    button.setPadding(large ? 8 : 4, large ? 8 : 4);
    button.setStyle({ fontSize: compact ? '16px' : large ? '18px' : '10px', backgroundColor: 'transparent', color: '#214d79', stroke: '#f5fcff', strokeThickness: 1 });
    button.setFixedSize(width, height);
    button.setAlign('center');
    const frame = scene.add.graphics({ x: button.x, y: button.y }).setDepth(99).setScrollFactor(0);
    // Small stepped corners and an ice-blue inset match the game's window frames.
    const panel = (x, y, w, h, color) => {
        frame.fillStyle(color);
        frame.fillRect(x + 3, y, w - 6, h);
        frame.fillRect(x, y + 3, w, h - 6);
    };
    panel(-3, -height, width + 6, height + 6, 0x284f72);
    panel(-2, -height - 2, width + 4, height + 4, 0x44789c);
    panel(0, -height, width, height, 0xc8e8f8);
    frame.fillStyle(0xeaf9ff); frame.fillRect(3, -height + 2, width - 6, 2);
    frame.fillStyle(0x90bfda); frame.fillRect(3, -5, width - 6, 3);
    scene.addButtonHover(button, [button, frame]);
    button.once('destroy', () => frame.destroy());
    return frame;
}
