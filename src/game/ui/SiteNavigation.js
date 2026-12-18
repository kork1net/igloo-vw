export function createSiteNavigation(onNavigate) {
    const navigation = document.createElement('nav');
    navigation.className = 'site-navigation'; navigation.dir = 'rtl';
    navigation.setAttribute('aria-label', 'תפריט האתר');
    navigation.innerHTML = '<img class="site-navigation-logo" src="assets/logo.png" alt="איגלו" /><div class="site-navigation-buttons"></div>';
    const links = [
        { view: 'play', label: 'שחק' },
        { view: 'shop', label: 'חנות' },
        { view: 'blog', label: 'בלוג' }
    ];
    for (const link of links) {
        const button = document.createElement('button'); button.type = 'button';
        button.dataset.view = link.view;
        button.className = link.view === 'shop' ? 'account-store-button' : '';
        button.textContent = link.label;
        button.addEventListener('click', () => onNavigate(link.view));
        navigation.querySelector('.site-navigation-buttons').append(button);
    }
    return navigation;
}
