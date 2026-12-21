import packages from '../../../server/super-coin-packages.json';
import { createCoinIcon } from './CoinIcon';

// Public preview only. No payment credentials, transactions or wallet credit
// are exposed from the login screen before a real provider is connected.
export function createMainMenuShop() {
    const dialog = document.createElement('section');
    dialog.className = 'main-menu-shop'; dialog.dir = 'rtl';
    dialog.id = 'account-shop'; dialog.hidden = true;
    dialog.setAttribute('role', 'tabpanel');
    dialog.setAttribute('aria-labelledby', 'main-menu-shop-title');
    dialog.innerHTML = `<header>
        <div><h2 id="main-menu-shop-title">חנות המשחק</h2></div>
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
        const coins = document.createElement('div'); coins.className = 'main-menu-shop-coins';
        const icon = createCoinIcon(78, 'superCoins');
        if (pack.id === 'medium') {
            icon.classList.add('super-coin-middle');
            icon.style.width = '142px'; icon.style.height = 'auto'; icon.style.aspectRatio = '116 / 95';
            const image = icon.querySelector('img');
            image.src = 'assets/ui/MiddlePack.png';
            image.alt = 'שק סופר קוינס';
            image.width = 116; image.height = 95;
        }
        if (pack.id === 'large') {
            icon.classList.add('super-coin-bag');
            icon.style.width = '148px'; icon.style.height = 'auto';
            icon.style.maxWidth = '100%'; icon.style.aspectRatio = '91 / 77';
            const image = icon.querySelector('img');
            image.src = 'assets/ui/bag-of-supercoins.png';
            image.alt = 'שק סופר קוינס';
            image.width = 91; image.height = 77;
        }
        coins.append(icon);
        card.dataset.package = pack.id;
        card.append(name, coins, amount, label, price, buy);
        grid.append(card);
    });
    return dialog;
}
