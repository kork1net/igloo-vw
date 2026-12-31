import { mountModal } from './AdminGrants';
import { createQuestButton } from './QuestButton';
import { hasOpenMinigame } from './NotificationGate';
import settings from '../../../shared/rank-settings.json';
import { createCoinIcon } from './CoinIcon';
import { rankSymbol, rankSymbolDisplaySize, rankSymbolViewport } from '../../../shared/rank-symbol';

// Colors follow the rank symbols across both sprite sheets.
const rankColors = ['122, 111, 245', '71, 169, 247', '206, 89, 231',
    '239, 80, 84', '245, 173, 47', '90, 207, 94', '157, 57, 239', '209, 184, 255', '255, 121, 46', '255, 207, 90'];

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
    if (scene.backgroundViewActive) return;
    const userId = scene.registry.get('auth')?.user?.id;
    if (scene.rankUpModal) return;
    const inventory = scene.registry.get('inventory');
    const storedQueue = scene.registry.get('rankUpQueue') || [];
    let queue = storedQueue.filter(entry => entry.to <= inventory?.level);
    if (queue.length !== storedQueue.length) scene.registry.set('rankUpQueue', queue);
    const reward = inventory?.rankRewardNotices?.[0];
    if (reward && userId) {
        const to = reward.retroactive ? inventory.level : reward.to;
        queue = [{ ...reward, to, userId }, ...queue.filter(entry => entry.userId === userId && entry.to > reward.to)];
    }
    if (!queue.length) return;
    if (queue[0].userId !== userId) { scene.registry.set('rankUpQueue', []); return; }
    if (!scene.sys.isActive() || !scene.multiplayer?.socket?.connected || !scene.input.enabled
        || hasOpenMinigame(scene) || scene.rankUpModal || scene.inventoryWindow || scene.playerCard
        || scene.activeResident || document.querySelector('.resident-screen:not(.trade-request-screen)')) return;
    const entry = queue[0];
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen rank-up-screen'; overlay.dir = 'rtl';
    overlay.style.setProperty('--rank-rgb', rankColors[entry.to - 1] || rankColors[0]);
    if (entry.to === 9) overlay.classList.add('rank-up-ember', 'rank-up-lava');
    if (entry.to === 10) overlay.classList.add('rank-up-gold-frost');
    if (entry.to >= 8) {
        overlay.style.setProperty('--rank-accent-rgb', entry.to === 10 ? '182, 237, 255' : entry.to === 9 ? '255, 219, 97' : '142, 223, 242');
        if (entry.to === 8) overlay.classList.add('rank-up-crystal');
    }
    overlay.innerHTML = `<section class="resident-dialogue rank-up-dialogue" role="dialog" aria-modal="true" aria-labelledby="rank-up-title">
        <h2 id="rank-up-title">עליתם דרגה!</h2>
        <div class="rank-up-stage"><div class="rank-up-rays" aria-hidden="true"></div><div class="rank-up-aura"></div><div class="rank-up-sparks" aria-hidden="true"></div></div>
        <p class="rank-up-caption"></p><div class="rank-up-actions"></div>
    </section>`;
    const stage = overlay.querySelector('.rank-up-stage');
    if (entry.retroactive) {
        overlay.querySelector('h2').textContent = `ברכות על היותכם בדרגה ${entry.to}!`;
        overlay.classList.add('rank-reward-retroactive');
    }
    const badges = entry.retroactive ? [[entry.to, 'new']] : [[entry.from, 'old'], [entry.to, 'new']];
    for (const [level, name] of badges) {
        const symbol = rankSymbol(level);
        const frame = scene.textures.getFrame(symbol.texture, symbol.frame);
        const viewport = rankSymbolViewport(level);
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        canvas.className = `rank-up-badge rank-up-${name}`;
        if (level >= 9) {
            const size = rankSymbolDisplaySize(level, 184);
            canvas.style.width = `${size}px`; canvas.style.height = `${size}px`;
        }
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `דרגה ${level}`);
        canvas.getContext('2d').drawImage(frame.source.image, frame.cutX + viewport.x, frame.cutY + viewport.y,
            viewport.width, viewport.height, 0, 0, viewport.width, viewport.height);
        stage.append(canvas);
        if (level === 10 && name === 'new') {
            const shine = document.createElement('span');
            shine.className = 'rank-up-badge rank-up-new rank-up-gold-shine';
            shine.setAttribute('aria-hidden', 'true');
            shine.style.width = canvas.style.width; shine.style.height = canvas.style.height;
            shine.style.maskImage = `url("${canvas.toDataURL()}")`;
            shine.style.webkitMaskImage = shine.style.maskImage;
            stage.append(shine);
        }
    }
    overlay.querySelector('.rank-up-caption').textContent = entry.retroactive
        ? 'כל פרסי הדרגות שהגעתם אליהן מחכים לכם!' : `מדרגה ${entry.from} לדרגה ${entry.to}`;
    if (entry.coins) {
        const prize = document.createElement('p'); prize.className = 'rank-reward-coins';
        prize.append(createCoinIcon(48), document.createTextNode(`${entry.coins.toLocaleString('he-IL')} מטבעות נוספו לחשבונכם`));
        overlay.querySelector('.rank-up-caption').after(prize);
    }
    if (entry.superCoins) {
        const prize = document.createElement('p'); prize.className = 'rank-reward-coins rank-reward-supercoins';
        prize.append(createCoinIcon(48, 'superCoins'), document.createTextNode(entry.superCoins === 1
            ? 'סופר קוין אחד נוסף לחשבונכם' : `${entry.superCoins.toLocaleString('he-IL')} סופר קוינס נוספו לחשבונכם`));
        overlay.querySelector('.rank-up-actions').before(prize);
    }
    let closing = false;
    const dismiss = async () => {
        if (closing) return;
        closing = true;
        if (entry.id) {
            try { await scene.multiplayer.requestInventory('rank:ackReward', { id: entry.id }); }
            catch (error) {
                closing = false;
                overlay.querySelector('.rank-up-caption').textContent = error.message;
                return;
            }
        }
        scene.sound.play('ui-close');
        close();
    };
    overlay.querySelector('.rank-up-actions').append(createQuestButton('rank-up-done', dismiss));
    scene.registry.set('rankUpQueue', queue.slice(1));
    const close = mountModal(scene, overlay, dismiss, 'rankUpModal');
    scene.sound.play(entry.retroactive ? 'achievement-sfx' : 'levelup-sfx');
}
