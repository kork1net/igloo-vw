export function createSiteNavigation(onNavigate) {
    const navigation = document.createElement('nav');
    navigation.className = 'site-navigation'; navigation.dir = 'rtl';
    navigation.setAttribute('aria-label', 'תפריט האתר');
    navigation.innerHTML = '<img class="site-navigation-logo" src="assets/logo.png" alt="איגלו" /><div class="site-navigation-buttons"></div>';
    const links = [
        { view: 'play', label: 'שחק', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l12-7z"/></svg>' },
        { view: 'shop', label: 'חנות', icon: '<img src="assets/ui/super-coin-symbol.png" alt="" />' },
        { view: 'blog', label: 'בלוג', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/></svg>' }
    ];
    for (const link of links) {
        const button = document.createElement('button'); button.type = 'button';
        button.dataset.view = link.view;
        button.className = link.view === 'shop' ? 'account-store-button' : '';
        button.innerHTML = `${link.icon}<span>${link.label}</span>`;
        button.addEventListener('click', () => onNavigate(link.view));
        navigation.querySelector('.site-navigation-buttons').append(button);
    }
    return navigation;
}
