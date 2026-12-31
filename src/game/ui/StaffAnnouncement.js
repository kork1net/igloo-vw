import { mountModal } from './AdminGrants';
import { createQuestButton } from './QuestButton';
import { createTradeAvatar } from './TradeImages';
import { createStaffAnnouncementBadge } from './StaffAnnouncementBadge';
import { hasOpenMinigame } from './NotificationGate';

export function receiveStaffAnnouncement(scene, message) {
    if (!message || typeof message.id !== 'string' || typeof message.sender !== 'string'
        || typeof message.message !== 'string' || !['admin', 'moderator'].includes(message.role)) return;
    const seen = scene.registry.get('seenStaffAnnouncements') || [];
    if (seen.includes(message.id)) return;
    scene.registry.set('seenStaffAnnouncements', [...seen, message.id].slice(-100));
    scene.registry.set('staffAnnouncements', [...(scene.registry.get('staffAnnouncements') || []), message]);
    showNextStaffAnnouncement(scene);
}

export function showNextStaffAnnouncement(scene) {
    if (scene.rankUpModal) return;
    if (scene.backgroundViewActive || hasOpenMinigame(scene) || scene.adminModal || scene.staffAnnouncementModal || scene.staffAnnouncementClosing || !scene.sys.isActive()) return;
    const message = scene.registry.get('staffAnnouncements')?.[0];
    if (!message) return;
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen staff-announcement-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue staff-announcement-dialogue" role="dialog" aria-modal="true" aria-labelledby="staff-announcement-title">
        <h2 id="staff-announcement-title"></h2>
        <div class="staff-announcement-content">
            <div class="staff-announcement-portrait"></div>
            <p class="staff-announcement-message"></p>
        </div>
        <div class="staff-announcement-actions"></div>
    </section>`;
    overlay.querySelector('h2').textContent = `${message.role === 'admin' ? 'המנהל' : 'המפקח'} ${message.sender} מוסר:`;
    overlay.querySelector('.staff-announcement-message').textContent = message.message;
    const avatar = createTradeAvatar(scene, {
        username: message.sender,
        gender: message.appearance?.gender,
        equipped: message.appearance?.equipped || {},
    });
    avatar.className = 'staff-announcement-avatar';
    overlay.querySelector('.staff-announcement-portrait').append(avatar);
    const badge = createStaffAnnouncementBadge(scene, message.role);
    overlay.querySelector('.staff-announcement-portrait').append(badge.canvas);
    let close;
    const dismiss = () => {
        if (scene.staffAnnouncementClosing) return;
        scene.staffAnnouncementClosing = true;
        scene.registry.set('staffAnnouncements', (scene.registry.get('staffAnnouncements') || []).slice(1));
        scene.sound.play('ui-close');
        close(true, () => {
            badge.stop();
            scene.staffAnnouncementClosing = false;
            showNextStaffAnnouncement(scene);
        });
    };
    overlay.querySelector('.staff-announcement-actions').append(createQuestButton('close', dismiss));
    close = mountModal(scene, overlay, dismiss, 'staffAnnouncementModal');
}
