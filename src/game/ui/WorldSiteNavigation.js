import { createSiteNavigation } from './SiteNavigation';
import { createMainMenuShop } from './MainMenuShop';
import { createSiteBlog } from './SiteBlog';
import { mountModal } from './AdminGrants';

export function mountWorldSiteNavigation(scene) {
    let closePanel = null;
    const select = view => navigation.querySelectorAll('button').forEach(button => {
        if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    });
    const navigation = createSiteNavigation(view => {
        scene.sound.play('wood-tap-ui');
        closePanel?.(false); closePanel = null;
        select(view);
        if (view === 'play') return;
        const overlay = document.createElement('div');
        overlay.className = 'resident-screen world-site-screen'; overlay.dir = 'rtl';
        const panel = document.createElement('section');
        panel.className = 'resident-dialogue world-site-dialogue';
        panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-label', view === 'shop' ? 'חנות המשחק' : 'הבלוג של איגלו');
        panel.innerHTML = '<button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>';
        const content = view === 'shop' ? createMainMenuShop() : createSiteBlog(scene);
        content.hidden = false; panel.append(content); overlay.append(panel);
        const dismiss = () => {
            scene.sound.play('ui-close'); closePanel?.(); closePanel = null; select('play');
        };
        closePanel = mountModal(scene, overlay, dismiss, 'worldSiteModal');
        overlay.addEventListener('click', event => { if (event.target === overlay) dismiss(); });
    });
    navigation.classList.add('world-site-navigation');
    if (document.body.classList.contains('phone-site')) scene.game.canvas.parentElement.append(navigation);
    else document.body.insertBefore(navigation, document.getElementById('app'));
    document.dispatchEvent(new Event('igloo:navigationchange'));
    select('play');
    scene.events.once('shutdown', () => {
        closePanel?.(false); closePanel = null;
        navigation.remove();
        document.dispatchEvent(new Event('igloo:navigationchange'));
    });
    return navigation;
}
