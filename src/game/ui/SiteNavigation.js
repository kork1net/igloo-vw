import { isNativeApp } from '../platform';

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
    if (document.body.classList.contains('phone-site')) {
        for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
            navigation.addEventListener(type, event => event.stopPropagation());
        }
        const toggle = document.createElement('button');
        toggle.type = 'button'; toggle.className = 'mobile-navigation-toggle';
        toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>';
        toggle.setAttribute('aria-label', 'פתיחת תפריט האתר');
        toggle.setAttribute('aria-expanded', 'false');
        const setExpanded = expanded => {
            navigation.classList.toggle('mobile-navigation-open', expanded);
            toggle.setAttribute('aria-expanded', String(expanded));
            toggle.setAttribute('aria-label', expanded ? 'סגירת תפריט האתר' : 'פתיחת תפריט האתר');
            for (const button of navigation.querySelectorAll('[data-view]')) button.tabIndex = expanded ? 0 : -1;
        };
        toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') !== 'true'));
        navigation.addEventListener('click', event => {
            if (event.target.closest('[data-view]')) setExpanded(false);
        });
        navigation.append(toggle); setExpanded(!isNativeApp());
        const drawer = document.createElement('div');
        drawer.className = 'mobile-navigation-drawer';
        drawer.append(navigation);
        return drawer;
    }
    return navigation;
}
