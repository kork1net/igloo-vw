import { mountModal } from './AdminGrants';
import { hasOpenMinigame } from './NotificationGate';
import { elementPoint } from './MobileDisplay';
import { createWorldMapAmbience } from './WorldMapAmbience';
import { worldMapSize, worldMapRegions, worldMapLocations, mapRegionState, mapRegionBounds } from '../../../shared/world-map';

export function preloadWorldMap(scene) {
    for (const name of ['MapIsland', 'MapSeaAndSky', 'MapSeaBeneathIsland', 'MapShip', 'MapBorder', 'pointer']) {
        if (!scene.textures.exists(`world-map-${name}`)) scene.load.image(`world-map-${name}`, `assets/map/${name}.png`);
    }
}

export function openWorldMap(scene) {
    if (scene.mapModal || hasOpenMinigame(scene) || scene.tradeModal || !scene.multiplayer?.socket?.connected) return;
    scene.emojiMenu?.setVisible(false); scene.closePlayerCard(false);
    const overlay = document.createElement('div'); overlay.className = 'resident-screen world-map-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue world-map-dialogue" role="dialog" aria-modal="true" aria-label="מפת איגלו">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <div class="world-map-stage">
            <img class="world-map-sea" src="assets/map/MapSeaAndSky.png" alt="" draggable="false" />
            <canvas class="world-map-atmosphere" width="617" height="368" aria-hidden="true"></canvas>
            <div class="world-map-floating-island">
                <img class="world-map-island-art" src="assets/map/MapIsland.png" alt="מפת האי" draggable="false" />
                <div class="world-map-regions" aria-label="בחירת אזור"></div>
                <div class="world-map-pointer"><img src="assets/map/pointer.png" alt="" draggable="false" /></div>
            </div>
            <img class="world-map-waterline" src="assets/map/MapSeaBeneathIsland.png" alt="" draggable="false" />
            <img class="world-map-ship" src="assets/map/MapShip.png" alt="ספינה" draggable="false" />
            <img class="world-map-border" src="assets/map/MapBorder.png" alt="" draggable="false" />
            <div id="world-map-tooltip" class="world-map-tooltip" role="status" hidden><strong></strong><span></span></div>
        </div>
    </section>`;
    const stage = overlay.querySelector('.world-map-stage'), tooltip = overlay.querySelector('.world-map-tooltip');
    const stopAmbience = createWorldMapAmbience(overlay.querySelector('.world-map-atmosphere'));
    const stopEffects = () => { stopAmbience(); scene.events.off('shutdown', stopEffects); };
    scene.events.once('shutdown', stopEffects);
    const user = () => scene.registry.get('auth')?.user;
    const location = worldMapLocations[scene.sys.settings.key] || worldMapLocations.Game;
    const marker = overlay.querySelector('.world-map-pointer');
    marker.style.left = `${location.x / worldMapSize.width * 100}%`;
    marker.style.top = `${location.y / worldMapSize.height * 100}%`;
    marker.dataset.room = scene.sys.settings.key;
    marker.setAttribute('role', 'img'); marker.setAttribute('aria-label', `אתם כאן - ${location.name}`);
    let closing = false, closeModal, hoveredRegion = null;
    const hideTip = () => { tooltip.hidden = true; };
    const showTip = (region, event) => {
        const status = mapRegionState(region, user(), scene.sys.settings.key), bounds = mapRegionBounds(region);
        const keepPosition = !event && !tooltip.hidden && tooltip.dataset.region === region.id;
        tooltip.querySelector('strong').textContent = status === 'coming-soon' ? 'בקרוב...' : region.name;
        tooltip.querySelector('span').textContent = status === 'restricted' ? 'למנהלים בלבד' : '';
        tooltip.dataset.state = status; tooltip.dataset.region = region.id;
        if (keepPosition) return;
        const position = event?.clientX !== undefined ? elementPoint(stage, event.clientX, event.clientY)
            : { x: (bounds.left + bounds.width / 2) / worldMapSize.width, y: (bounds.top + bounds.height / 2) / worldMapSize.height };
        tooltip.style.left = `${Math.max(12, Math.min(88, position.x * 100))}%`;
        tooltip.style.top = `${Math.max(5, Math.min(82, position.y * 100 + 4))}%`;
        tooltip.hidden = false;
    };
    const dismiss = () => {
        if (closing) return; closing = true; hideTip(); stopEffects(); scene.sound.play('ui-close'); closeModal();
    };
    for (const region of worldMapRegions) {
        const button = document.createElement('button'), bounds = mapRegionBounds(region);
        const status = mapRegionState(region, user(), scene.sys.settings.key);
        button.type = 'button'; button.className = 'world-map-hotspot';
        button.dataset.region = region.id; button.dataset.state = status;
        if (region.room) button.dataset.room = region.room;
        button.setAttribute('aria-label', `${region.name}${status === 'coming-soon' ? ' - בקרוב...' : status === 'restricted' ? ' - למנהלים בלבד' : status === 'current' ? ' - אתם כאן' : ''}`);
        if (status !== 'available') button.setAttribute('aria-disabled', 'true');
        button.setAttribute('aria-describedby', 'world-map-tooltip');
        Object.assign(button.style, { left: `${bounds.left / worldMapSize.width * 100}%`, top: `${bounds.top / worldMapSize.height * 100}%`,
            width: `${bounds.width / worldMapSize.width * 100}%`, height: `${bounds.height / worldMapSize.height * 100}%`,
            clipPath: `polygon(${region.points.map(([x,y]) => `${(x - bounds.left) / bounds.width * 100}% ${(y - bounds.top) / bounds.height * 100}%`).join(',')})` });
        button.addEventListener('pointerenter', event => { hoveredRegion = region.id; showTip(region, event); });
        button.addEventListener('pointermove', event => { hoveredRegion = region.id; showTip(region, event); });
        button.addEventListener('pointerleave', () => { if (hoveredRegion === region.id) hoveredRegion = null; hideTip(); });
        button.addEventListener('focus', () => { if (hoveredRegion !== region.id) showTip(region); });
        button.addEventListener('blur', () => { if (hoveredRegion === null && tooltip.dataset.region === region.id) hideTip(); });
        button.addEventListener('click', () => {
            if (closing || overlay.inert) return;
            if (mapRegionState(region, user(), scene.sys.settings.key) !== 'available') { showTip(region); return; }
            closing = true; hideTip(); stopEffects(); scene.sound.play('wood-tap-ui');
            closeModal(false, () => {
                if (scene.sys.isActive() && scene.multiplayer.socket.connected) scene.scene.start(region.room, { fromMap: true });
            });
        });
        overlay.querySelector('.world-map-regions').append(button);
    }
    stage.addEventListener('pointerleave', () => { hoveredRegion = null; hideTip(); });
    closeModal = mountModal(scene, overlay, dismiss, 'mapModal');
    return overlay;
}
