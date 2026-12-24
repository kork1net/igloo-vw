import { isNativeApp } from '../platform';

export function isPhone() {
    return navigator.userAgentData?.mobile === true
        || /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent)
        || (navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches
            && Math.min(screen.width, screen.height) <= 600);
}

// The website is not playable on phones yet; the experimental installed app is.
export const isPhoneBrowser = () => isPhone() && !isNativeApp();

// Ratios work for both the world canvas and HTML minigame canvases.
export function elementPoint(element, clientX, clientY) {
    const rect = element.getBoundingClientRect();
    if (document.body.classList.contains('mobile-world-rotated')) {
        return { x: (clientY - rect.top) / rect.height, y: (rect.right - clientX) / rect.width };
    }
    return { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height };
}

export function installPhonePage() {
    if (!isPhone()) return;
    document.body.classList.add('phone-site');
    document.querySelector('meta[name="viewport"]').content =
        'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    const preventGesture = event => event.preventDefault();
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('touchmove', event => {
        if (event.touches.length > 1) event.preventDefault();
    }, { passive: false });
}

export function mobileWorldLayout(width, height) {
    // Fill the phone viewport edge to edge, without a background gutter.
    const scale = Math.max(0.05, Math.max(width / 1280, height / 720));
    const visibleWidth = Math.min(1280, width / scale);
    const visibleHeight = Math.min(720, height / scale);
    return {
        rotated: false,
        needsLandscape: height > width,
        scale, width: visibleWidth, height: visibleHeight,
        x: (1280 - visibleWidth) / 2, y: (720 - visibleHeight) / 2,
        uiZoom: Math.min(visibleWidth / 1280, visibleHeight / 720)
    };
}

export function mobileCameraScroll(position, scroll, crop, size) {
    // Follow the character through the visible slice, stopping at room edges.
    return Math.max(-crop, Math.min(crop, position - size / 2));
}

export function fitMobileWindow(scene, panel, overlay) {
    if (!scene.mobileWorldView) return;
    const children = panel.list.filter(child => child !== overlay);
    const bounds = children.map(child => child.getBounds?.()).filter(rect => rect?.width > 0 && rect.height > 0);
    if (!bounds.length) return;
    const left = Math.min(...bounds.map(rect => rect.left)), top = Math.min(...bounds.map(rect => rect.top));
    const right = Math.max(...bounds.map(rect => rect.right)), bottom = Math.max(...bounds.map(rect => rect.bottom));
    const content = scene.add.container(0, 0, children);
    panel.add(content);
    panel.mobileWindow = { content, width: right - left, height: bottom - top,
        centerX: (left + right) / 2, centerY: (top + bottom) / 2 };
}

export function anchorMobileHud(scene, objects, { x, y, right = false, bottom = false, offsetY = 0 }) {
    if (!isNativeApp()) return;
    // Containers draw in insertion order, ignoring each child's scene depth.
    // Preserve the original layer order when anchoring text and its background.
    const group = scene.add.container(0, 0, [...objects].sort((a, b) => a.depth - b.depth))
        .setDepth(Math.max(...objects.map(object => object.depth))).setScrollFactor(0);
    scene.mobileHudAnchors ||= new Set();
    const anchor = { group, x, y, right, bottom, offsetY };
    scene.mobileHudAnchors.add(anchor);
    group.once('destroy', () => scene.mobileHudAnchors?.delete(anchor));
}

export function mountMobileWorld(scene) {
    if (!isPhone()) return;
    const parent = scene.game.canvas.parentElement;
    const oldStyle = parent.getAttribute('style');
    const input = scene.game.input;
    const transformPointer = input.transformPointer;
    const worldCamera = scene.cameras.main;
    const uiCamera = scene.cameras.add(0, 0, 1280, 720).setName('mobile-ui');
    const filters = new Map();
    const syncCameras = () => {
        const view = scene.mobileWorldView;
        if (view) {
            for (const anchor of scene.mobileHudAnchors || []) {
                if (anchor.layout === view) continue;
                const padding = 4 / view.scale;
                const edgeX = anchor.right ? 1280 - view.x - padding : view.x + padding;
                const edgeY = anchor.bottom ? 720 - view.y - padding : view.y + padding;
                anchor.group.setPosition(640 + (edgeX - 640) / view.uiZoom - anchor.x,
                    360 + (edgeY - 360) / view.uiZoom - anchor.y + anchor.offsetY);
                anchor.layout = view;
            }
        }
        // Keep fixed controls/windows on a separate camera so only scenery is
        // cropped. New inventory, card and emoji windows are covered as well.
        const objects = new Set(scene.children.list);
        for (const object of objects) {
            if (!filters.has(object)) filters.set(object, object.cameraFilter);
            const ui = object.depth >= 90;
            const filter = filters.get(object) | (ui ? worldCamera.id : uiCamera.id);
            if (object.cameraFilter !== filter) object.cameraFilter = filter;
            if (view && object.windowOverlay && object.mobileWindowLayout !== view) {
                // Canvas windows use the UI camera; their backdrop must span the
                // visible map rather than inherit the smaller window/UI footprint.
                const backdrop = object.windowOverlay;
                const width = view.width / view.uiZoom + 4;
                const height = view.height / view.uiZoom + 4;
                if (backdrop.width !== width || backdrop.height !== height) backdrop.setSize(width, height);
                const window = object.mobileWindow;
                if (window) {
                    const padding = 24 / view.scale / view.uiZoom;
                    const scale = Math.min((width - padding) / window.width, (height - padding) / window.height);
                    window.content.setScale(scale).setPosition(640 - window.centerX * scale, 360 - window.centerY * scale);
                }
                object.mobileWindowLayout = view;
            }
        }
        for (const object of filters.keys()) if (!objects.has(object)) filters.delete(object);
        if (view && scene.player) {
            worldCamera.setScroll(
                mobileCameraScroll(scene.player.container.x, worldCamera.scrollX, view.x, 1280),
                mobileCameraScroll(scene.player.container.y + 24, worldCamera.scrollY, view.y, 720)
            );
        }
    };
    // One pass after scene updates also covers windows created during this frame.
    scene.events.on('prerender', syncCameras);
    const landscapeNotice = document.createElement('div');
    landscapeNotice.className = 'mobile-landscape-notice'; landscapeNotice.hidden = true;
    landscapeNotice.dir = 'rtl'; landscapeNotice.setAttribute('role', 'status');
    landscapeNotice.innerHTML = '<span class="mobile-landscape-icon" aria-hidden="true"></span><strong>סובבו את הטלפון לרוחב</strong><p>כדי לשחק בנוחות, החזיקו את הטלפון במצב אופקי.</p>';
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchmove', 'keydown', 'keyup']) {
        landscapeNotice.addEventListener(type, event => event.stopPropagation());
    }
    document.body.append(landscapeNotice);
    let stableViewport;
    let releaseTimer;
    let holdKeyboard = false;
    const editing = () => document.activeElement?.matches(
        'input:not([readonly]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]'
    );
    const update = () => {
        const viewport = window.visualViewport;
        const current = {
            width: viewport?.width || window.innerWidth,
            height: viewport?.height || window.innerHeight,
            left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0
        };
        // The keyboard may resize/pan the visual viewport and even reverse its
        // aspect ratio. Keep the last unobstructed geometry until it is closed.
        if (!stableViewport || (!editing() && !holdKeyboard)) stableViewport = current;
        const { width, height, left, top } = stableViewport;
        const view = mobileWorldLayout(width, height);
        const { rotated, scale, needsLandscape } = view;
        scene.mobileWorldView = view;
        uiCamera.setZoom(view.uiZoom);
        worldCamera.setScroll(Math.max(-view.x, Math.min(view.x, worldCamera.scrollX)),
            Math.max(-view.y, Math.min(view.y, worldCamera.scrollY)));
        landscapeNotice.hidden = !needsLandscape;
        document.body.classList.add('mobile-world');
        document.body.classList.toggle('mobile-world-needs-landscape', needsLandscape);
        document.body.classList.toggle('mobile-world-rotated', rotated);
        Object.assign(parent.style, {
            position: 'fixed', width: '1280px', height: '720px',
            left: `${left + width / 2}px`,
            top: `${top + height / 2}px`,
            transform: `translate(-50%, -50%) rotate(${rotated ? 90 : 0}deg) scale(${scale})`,
            transformOrigin: 'center center'
        });
        for (const [name, value] of Object.entries({ left: view.x, top: view.y, width: view.width, height: view.height })) {
            parent.style.setProperty(`--mobile-view-${name}`, `${value}px`);
        }
        parent.style.setProperty('--mobile-view-inset', '0px');
        document.dispatchEvent(new Event('igloo:navigationchange'));
    };
    const focus = () => {
        if (!editing()) return;
        clearTimeout(releaseTimer);
        holdKeyboard = true;
    };
    const blur = () => {
        clearTimeout(releaseTimer);
        // Wait for the keyboard's closing animation, rather than briefly fitting
        // the whole world into the space above a disappearing keyboard.
        releaseTimer = setTimeout(() => { holdKeyboard = false; update(); }, 650);
    };
    const rotate = () => {
        if (editing()) document.activeElement.blur();
        holdKeyboard = false;
        stableViewport = null;
        update();
    };
    input.transformPointer = function (pointer, pageX, pageY, wasMove) {
        const point = elementPoint(scene.game.canvas, pageX - window.scrollX, pageY - window.scrollY);
        const previous = pointer.prevPosition, position = pointer.position;
        previous.x = position.x; previous.y = position.y;
        const x = point.x * scene.scale.width, y = point.y * scene.scale.height;
        const smoothing = wasMove ? pointer.smoothFactor : 0;
        position.x = smoothing ? x * smoothing + previous.x * (1 - smoothing) : x;
        position.y = smoothing ? y * smoothing + previous.y * (1 - smoothing) : y;
    };
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    window.addEventListener('orientationchange', rotate);
    document.addEventListener('fullscreenchange', rotate);
    document.addEventListener('webkitfullscreenchange', rotate);
    update();
    scene.events.once('shutdown', () => {
        window.removeEventListener('resize', update);
        window.visualViewport?.removeEventListener('resize', update);
        window.visualViewport?.removeEventListener('scroll', update);
        document.removeEventListener('focusin', focus);
        document.removeEventListener('focusout', blur);
        window.removeEventListener('orientationchange', rotate);
        document.removeEventListener('fullscreenchange', rotate);
        document.removeEventListener('webkitfullscreenchange', rotate);
        clearTimeout(releaseTimer);
        scene.events.off('prerender', syncCameras);
        for (const [object, filter] of filters) object.cameraFilter = filter;
        filters.clear();
        scene.cameras.remove(uiCamera);
        scene.mobileWorldView = null;
        scene.mobileHudAnchors?.clear();
        input.transformPointer = transformPointer;
        document.body.classList.remove('mobile-world', 'mobile-world-rotated', 'mobile-world-needs-landscape');
        landscapeNotice.remove();
        if (oldStyle === null) parent.removeAttribute('style');
        else parent.setAttribute('style', oldStyle);
        document.dispatchEvent(new Event('igloo:navigationchange'));
    });
}

export function mountMobileChat(scene, input, sendMessage) {
    if (!isPhone()) return;
    // Native phone keyboards remain upright even when the world is CSS-rotated.
    // Compose outside that stage so typing does not rotate or shrink the map.
    input.readOnly = true;
    input.setAttribute('aria-label', 'פתיחת הצ׳אט');
    const composer = document.createElement('form');
    composer.className = 'mobile-chat-composer'; composer.dir = 'rtl'; composer.hidden = true;
    composer.innerHTML = '<input class="mobile-chat-text" type="text" aria-label="הודעה בצ׳אט" placeholder="כתבו הודעה..." autocomplete="off" enterkeyhint="send" />';
    const field = composer.querySelector('input');
    field.maxLength = input.maxLength;
    document.body.append(composer);
    const position = () => {
        const viewport = window.visualViewport;
        composer.style.left = `${viewport?.offsetLeft || 0}px`;
        composer.style.top = `${(viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight) - composer.offsetHeight - 6}px`;
        composer.style.width = `${viewport?.width || window.innerWidth}px`;
    };
    const close = () => {
        if (composer.hidden) return;
        input.value = field.value;
        composer.hidden = true;
        if (composer.contains(document.activeElement)) document.activeElement.blur();
    };
    const open = event => {
        event.preventDefault(); event.stopPropagation();
        if (input.disabled || !scene.chatInput?.visible || !scene.input.enabled) return;
        field.value = input.value;
        composer.hidden = false;
        position();
        field.focus({ preventScroll: true });
    };
    input.addEventListener('pointerdown', open);
    input.addEventListener('igloo:chatblocked', close);
    field.addEventListener('input', () => { input.value = field.value; });
    composer.addEventListener('submit', async event => {
        event.preventDefault();
        if (input.disabled) return;
        input.value = field.value;
        await sendMessage();
        if (!composer.hidden) field.value = input.value;
    });
    field.addEventListener('blur', close);
    field.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); close(); }
    });
    const outside = event => {
        if (composer.hidden || composer.contains(event.target) || event.target === input) return;
        close();
        if (event.target === scene.game.canvas) {
            event.preventDefault(); event.stopPropagation();
        }
    };
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown', 'keyup']) {
        composer.addEventListener(type, event => event.stopPropagation());
    }
    document.addEventListener('pointerdown', outside, true);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    scene.events.once('shutdown', () => {
        close(); composer.remove();
        input.removeEventListener('pointerdown', open);
        input.removeEventListener('igloo:chatblocked', close);
        document.removeEventListener('pointerdown', outside, true);
        window.visualViewport?.removeEventListener('resize', position);
        window.visualViewport?.removeEventListener('scroll', position);
    });
}
