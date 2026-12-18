import packages from '../../../server/super-coin-packages.json';
import { createCoinIcon } from './CoinIcon';

// Public preview only. No payment credentials, transactions or wallet credit
// are exposed from the login screen before a real provider is connected.
export function openMainMenuShop(scene, trigger) {
    if (scene.mainMenuShop) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'main-menu-shop game-window'; dialog.dir = 'rtl';
    dialog.setAttribute('aria-labelledby', 'main-menu-shop-title');
    dialog.innerHTML = `<header>
        <div><span class="main-menu-shop-eyebrow">איגלו</span><h2 id="main-menu-shop-title">חנות המשחק</h2></div>
        <button type="button" class="legal-document-close" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        </header>
        <p class="main-menu-shop-intro">סופר קוינס לפריטים מיוחדים בחנות האקסקלוסיבית</p>
        <p class="main-menu-shop-notice" role="status">החנות בהכנה - רכישה בכסף אמיתי עדיין אינה זמינה. המחירים להמחשה ועשויים להשתנות.</p>
        <div class="main-menu-shop-packages"></div>
        <p class="main-menu-shop-footer">אין חיוב ואין הוספת מטבעות בתצוגה זו. רכישה עתידית תדרוש התחברות לחשבון. קטינים נדרשים לאישור הורה או אפוטרופוס.</p>`;
    const grid = dialog.querySelector('.main-menu-shop-packages');
    packages.forEach((pack, index) => {
        const card = document.createElement('section');
        card.className = 'main-menu-shop-package';
        const name = document.createElement('h3');
        name.textContent = ['חבילה קטנה', 'חבילה בינונית', 'חבילה גדולה'][index] || 'חבילת סופר קוינס';
        const amount = document.createElement('strong'); amount.textContent = pack.coins.toLocaleString('he-IL');
        const label = document.createElement('span'); label.textContent = 'סופר קוינס';
        const price = document.createElement('p'); price.className = 'main-menu-shop-price';
        price.textContent = new Intl.NumberFormat('he-IL', { style: 'currency', currency: pack.currency }).format(pack.priceMinor / 100);
        const buy = document.createElement('button');
        buy.type = 'button'; buy.disabled = true; buy.textContent = 'בקרוב';
        card.append(name, createCoinIcon(70, 'superCoins'), amount, label, price, buy);
        grid.append(card);
    });
    document.getElementById('game-container').append(dialog);
    scene.mainMenuShop = dialog;
    const shutdown = () => { dialog.close(); dialog.remove(); scene.mainMenuShop = null; };
    dialog.addEventListener('close', () => {
        scene.events.off('shutdown', shutdown);
        dialog.remove(); scene.mainMenuShop = null;
        if (trigger?.isConnected) trigger.focus();
    }, { once: true });
    dialog.querySelector('.legal-document-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        const box = dialog.getBoundingClientRect();
        if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right
            || event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
    });
    scene.events.once('shutdown', shutdown);
    dialog.showModal();
    dialog.querySelector('.legal-document-close').focus();
}
