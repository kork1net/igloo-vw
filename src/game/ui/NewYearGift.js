import { showSecretReward } from './SecretReward';
import { hasOpenMinigame } from './NotificationGate';

export function showNewYearGift(scene) {
    const gift = scene.registry.get('inventory')?.seasonalGifts?.find(entry => entry.id === 'new-year-2027');
    if (!gift || scene.backgroundViewActive || !scene.sys.isActive() || !scene.multiplayer?.socket?.connected
        || !scene.input.enabled || hasOpenMinigame(scene) || scene.inventoryWindow || scene.playerCard
        || scene.activeResident || document.querySelector('.resident-screen')) return;
    showSecretReward(scene, {
        claimed: true, itemId: gift.itemId,
        title: 'איגלו מאחל לכם שנת 2027 שמחה!',
        description: gift.pending
            ? 'בלון 2027 טורקיז נשמר עבורכם! פנו מקום בתיק כדי לקבל אותו. שנה חדשה ומלאת הרפתקאות!'
            : 'בלון 2027 טורקיז נוסף לחשבונכם! שנה חדשה ומלאת הרפתקאות!',
        className: 'new-year-gift-screen', ownerKey: 'newYearGiftModal',
        onConfirm: () => scene.multiplayer.requestInventory('event:ackGift', { id: gift.id })
    });
    scene.sound.play('achievement-sfx');
}
