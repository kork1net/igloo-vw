import StartGame from './game/main';
import { installPhonePage } from './game/ui/MobileDisplay';
import { installAutoUpdate } from './game/network/AutoUpdate';
import { isNativeApp } from './game/platform';

document.addEventListener('contextmenu', event => event.preventDefault(), { capture: true });

document.addEventListener('DOMContentLoaded', async () => {
    if (isNativeApp()) document.body.classList.add('native-app');
    installPhonePage();
    // Hosted native previews receive the same deployments as the website.
    // Bundled capacitor:// clients cannot update by reloading their local files.
    const hostedClient = ['https:', 'http:'].includes(window.location.protocol);
    if (import.meta.env.PROD && hostedClient) installAutoUpdate(__IGLOO_BUILD_VERSION__);

    // Canvas text must be created after both regular and bold font faces are ready.
    try {
        await Promise.all([
            document.fonts.load('400 16px Rubik'),
            document.fonts.load('700 16px Rubik')
        ]);
    } catch (error) {
        console.warn('Unable to load Rubik; using the fallback font.', error);
    }

    StartGame('game-container');

});
