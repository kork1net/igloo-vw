import { mountModal } from './AdminGrants';
import { createQuestButton } from './QuestButton';
import { hasOpenMinigame } from './NotificationGate';
import settings from '../../../shared/rank-settings.json';

// Match the eight frames in levels-symbols.png, ending with the ice crystal.
const rankColors = ['122, 111, 245', '71, 169, 247', '206, 89, 231',
    '239, 80, 84', '245, 173, 47', '90, 207, 94', '157, 57, 239', '209, 184, 255'];

export function queueRankUp(scene, previous, inventory) {
    if (!Number.isInteger(previous?.level) || !Number.isInteger(inventory?.level)
        || inventory.level <= previous.level || inventory.level > settings.maxLevel) return;
    const userId = scene.registry.get('auth')?.user?.id;
    if (!userId) return;
    const queue = scene.registry.get('rankUpQueue') || [];
    scene.registry.set('rankUpQueue', [...queue.filter(entry => entry.userId === userId),
        { userId, from: previous.level, to: inventory.level }]);
}

export function showNextRankUp(scene) {
    const userId = scene.registry.get('auth')?.user?.id;
    const queue = scene.registry.get('rankUpQueue') || [];
    if (!queue.length) return;
    if (queue[0].userId !== userId) { scene.registry.set('rankUpQueue', []); return; }
    if (!scene.sys.isActive() || !scene.multiplayer?.socket?.connected || !scene.input.enabled
        || hasOpenMinigame(scene) || scene.rankUpModal || scene.inventoryWindow || scene.playerCard
        || scene.activeResident || document.querySelector('.resident-screen:not(.trade-request-screen)')) return;
    const entry = queue[0];
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen rank-up-screen'; overlay.dir = 'rtl';
    overlay.style.setProperty('--rank-rgb', rankColors[entry.to - 1] || rankColors[0]);
    if (entry.to === 8) {
        overlay.style.setProperty('--rank-accent-rgb', '142, 223, 242');
        overlay.classList.add('rank-up-crystal');
    }
    overlay.innerHTML = `<section class="resident-dialogue rank-up-dialogue" role="dialog" aria-modal="true" aria-labelledby="rank-up-title">
        <h2 id="rank-up-title">עליתם דרגה!</h2>
        <div class="rank-up-stage"><div class="rank-up-rays" aria-hidden="true"></div><div class="rank-up-aura"></div><div class="rank-up-sparks" aria-hidden="true"></div></div>
        <p class="rank-up-caption"></p><div class="rank-up-actions"></div>
    </section>`;
    const stage = overlay.querySelector('.rank-up-stage');
    for (const [level, name] of [[entry.from, 'old'], [entry.to, 'new']]) {
        const frame = scene.textures.getFrame('levels-symbols', level - 1);
        const canvas = document.createElement('canvas');
        canvas.width = frame.cutWidth; canvas.height = frame.cutHeight;
        canvas.className = `rank-up-badge rank-up-${name}`;
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `דרגה ${level}`);
        canvas.getContext('2d').drawImage(frame.source.image, frame.cutX, frame.cutY,
            frame.cutWidth, frame.cutHeight, 0, 0, frame.cutWidth, frame.cutHeight);
        stage.append(canvas);
    }
    overlay.querySelector('.rank-up-caption').textContent = `מדרגה ${entry.from} לדרגה ${entry.to}`;
    let closing = false;
    const dismiss = () => {
        if (closing) return;
        closing = true;
        scene.sound.play('ui-close');
        close();
    };
    overlay.querySelector('.rank-up-actions').append(createQuestButton('rank-up-done', dismiss));
    scene.registry.set('rankUpQueue', queue.slice(1));
    const close = mountModal(scene, overlay, dismiss, 'rankUpModal');
    scene.sound.play('levelup-sfx');
}
