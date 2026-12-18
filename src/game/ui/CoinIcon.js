export function createCoinIcon(size = 24, currency = 'currency') {
    const icon = document.createElement('img');
    icon.src = currency === 'superCoins' ? 'assets/ui/super-coin-symbol.png' : 'assets/ui/coin-symbol.png';
    icon.alt = 'מטבעות';
    icon.className = 'coin-icon';
    if (currency === 'superCoins') icon.alt = 'סופר קוינס';
    icon.width = size;
    icon.height = Math.round(size * 50 / 48);
    if (currency === 'superCoins') {
        const effect = document.createElement('span');
        effect.className = 'super-coin-effect';
        effect.style.width = `${size}px`;
        effect.style.height = `${icon.height}px`;
        const sheen = document.createElement('span');
        sheen.className = 'super-coin-sheen';
        sheen.setAttribute('aria-hidden', 'true');
        effect.append(icon, sheen);
        for (let i = 0; i < 6; i++) {
            const sparkle = document.createElement('span');
            sparkle.className = 'super-coin-sparkle';
            sparkle.style.setProperty('--sparkle-index', i);
            sparkle.setAttribute('aria-hidden', 'true');
            effect.append(sparkle);
        }
        return effect;
    }
    return icon;
}
