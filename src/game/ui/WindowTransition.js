import { fitMobileWindow } from './MobileDisplay';
import { suspendWorldChat } from './ChatInputLock';

const reducedMotion = () => typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isolatedWindows = new WeakSet();

function enableTouchButtons(overlay) {
    let press;
    const activated = new WeakMap();
    overlay.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch') return;
        const button = event.target.closest('button');
        press = button && !button.disabled ? { button, id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    });
    overlay.addEventListener('pointermove', event => {
        if (press && (Math.abs(event.clientX - press.x) > 10 || Math.abs(event.clientY - press.y) > 10)) press = null;
    });
    overlay.addEventListener('pointercancel', () => { press = null; });
    overlay.addEventListener('pointerup', event => {
        const tap = press; press = null;
        if (!tap || event.pointerId !== tap.id || event.target.closest('button') !== tap.button
            || Math.abs(event.clientX - tap.x) > 10 || Math.abs(event.clientY - tap.y) > 10
            || !tap.button.isConnected || tap.button.disabled || tap.button.closest('[inert]')) return;
        // Activate in the touch gesture itself. Do not depend on a compatibility
        // mouse click, which mobile browsers may suppress after canvas dragging.
        event.preventDefault();
        activated.set(tap.button, performance.now());
        tap.button.click();
    });
    overlay.addEventListener('click', event => {
        const button = event.target.closest('button');
        const at = button && activated.get(button);
        if (event.isTrusted && (event.detail > 0 || event.pointerType === 'touch')
            && at !== undefined && performance.now() - at < 700) {
            event.preventDefault(); event.stopImmediatePropagation();
        }
    }, true);
}

function isolateWindowEvents(overlay) {
    if (isolatedWindows.has(overlay)) return;
    isolatedWindows.add(overlay);
    // Phaser also processes compatibility mouse/touch events on window. Stopping
    // pointerdown alone still lets mousedown reach inventory items under a dialog.
    // Bubble listeners keep native controls, text selection and scrolling working.
    const stop = event => event.stopPropagation();
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel',
        'mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchend', 'touchmove',
        'touchcancel', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown', 'keyup', 'keypress']) {
        overlay.addEventListener(type, stop, { passive: true });
    }
}

export function openWindow(scene, panel, overlay, animate = true) {
    panel.windowOverlay = overlay;
    panel.once('destroy', suspendWorldChat(scene));
    fitMobileWindow(scene, panel, overlay);
    panel.once('destroy', () => panel.windowTween?.stop());
    if (!animate || reducedMotion()) return;
    panel.y = -scene.scale.height;
    overlay.y = scene.scale.height / 2 - panel.y;
    panel.windowTween = scene.tweens.add({
        targets: panel, y: 0, duration: 380, ease: 'Back.Out',
        onUpdate: () => { overlay.y = scene.scale.height / 2 - panel.y; }
    });
}

export function closeWindow(scene, panel, animate = true) {
    if (!panel || panel.windowClosing) return;
    panel.windowClosing = true;
    panel.windowTween?.stop();
    if (!animate || !scene.sys.isActive() || reducedMotion()) {
        panel.destroy();
        return;
    }
    // The backdrop stays in place and blocks clicks until the window has left.
    const disable = child => {
        if (child === panel.windowOverlay) return;
        child.disableInteractive();
        child.list?.forEach(disable);
    };
    panel.list.forEach(disable);
    panel.windowTween = scene.tweens.add({
        targets: panel, y: scene.scale.height, duration: 280, ease: 'Back.In',
        onUpdate: () => {
            if (panel.windowOverlay) panel.windowOverlay.y = scene.scale.height / 2 - panel.y;
        },
        onComplete: () => panel.destroy()
    });
}

export function openHtmlWindow(overlay) {
    // Native dialogs use real screen pixels, outside the scaled/cropped map.
    // Otherwise viewport-based minigame sizes are scaled down a second time.
    if (document.body.classList.contains('native-app') && document.body.classList.contains('mobile-world')) {
        document.body.append(overlay);
        if (!isolatedWindows.has(overlay)) enableTouchButtons(overlay);
    }
    isolateWindowEvents(overlay);
    // Scroll the contents rather than the frame, so corner buttons can protrude.
    const dialog = overlay.querySelector('[role="dialog"]');
    if (dialog.getAttribute('aria-modal') === 'true' && !overlay.releaseWorldChat) {
        const scene = document.querySelector('.game-chat-input')?.phaser?.scene;
        overlay.releaseWorldChat = suspendWorldChat(scene);
    }
    if (!dialog.querySelector(':scope > .window-content')) {
        const content = document.createElement('div');
        content.className = 'window-content';
        for (const child of [...dialog.childNodes]) {
            if (child.nodeType !== 1 || !child.classList.contains('resident-close')) content.append(child);
        }
        dialog.append(content);
    }
    if (reducedMotion()) return;
    overlay.windowAnimation = overlay.querySelector('[role="dialog"]').animate([
        { transform: 'translateY(-100vh)' },
        { transform: 'translateY(12px)', offset: 0.8 },
        { transform: 'translateY(0)' }
    ], { duration: 380, easing: 'ease-out' });
}

export function closeHtmlWindow(overlay, onComplete, animate = true) {
    const finish = () => {
        if (overlay.windowClosed) return;
        overlay.windowClosed = true;
        overlay.remove();
        overlay.releaseWorldChat?.();
        onComplete();
    };
    if (!animate || reducedMotion()) {
        overlay.windowAnimation?.cancel();
        finish();
        return;
    }
    if (overlay.windowClosing) return;
    overlay.windowClosing = true;
    const dialog = overlay.querySelector('[role="dialog"]');
    const from = getComputedStyle(dialog).transform;
    overlay.windowAnimation?.cancel();
    dialog.inert = true;
    overlay.windowAnimation = dialog.animate([
        { transform: from },
        { transform: 'translateY(-8px)', offset: 0.2 },
        { transform: 'translateY(100vh)' }
    ], { duration: 280, easing: 'ease-in', fill: 'forwards' });
    overlay.windowAnimation.onfinish = finish;
}
