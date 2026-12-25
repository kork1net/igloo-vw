// Keep names above scenery/weather, while still below game windows and controls.
export function raisePlayerName(scene, container, name) {
    const offsetX = name.x, offsetY = name.y;
    container.remove(name);
    name.addToDisplayList().setDepth(85);
    const follow = () => {
        name.setPosition(Math.round(container.x + offsetX * container.scaleX),
            Math.round(container.y + offsetY * container.scaleY));
        name.setScale(container.scaleX, container.scaleY);
        name.setAlpha(container.alpha).setVisible(container.visible);
    };
    const destroy = () => name.destroy();
    scene.events.on('prerender', follow);
    container.once('destroy', destroy);
    name.once('destroy', () => {
        scene.events.off('prerender', follow);
        container.off('destroy', destroy);
    });
    follow();
}
