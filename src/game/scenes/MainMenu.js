import { Scene } from 'phaser';
import { requestAccount, savedToken, saveToken } from '../network/Auth';
import registration from '../../../shared/registration.json';
import { registrationNameError } from '../../../shared/registration-name';
import rooms from '../../../shared/rooms.json';
import { getClothingItem } from '../items/Clothing';
import { createSnowOverlay } from '../ui/Snow';
import { openLegalDocument } from '../ui/LegalDocuments';
import { createMainMenuShop } from '../ui/MainMenuShop';
import { createSiteBlog } from '../ui/SiteBlog';
import { createSiteNavigation } from '../ui/SiteNavigation';
import { createRegistrationWizard } from '../ui/RegistrationWizard';
import { openAccountRecovery } from '../ui/AccountRecovery';
import { openProfileCompletion } from '../ui/ProfileCompletion';
import { createSocialLinks } from '../ui/SocialLinks';
import { isPhoneBrowser as isPhone } from '../ui/MobileDisplay';

export class MainMenu extends Scene {
    constructor() { super('MainMenu'); }

    create() {
        this.cameras.main.setBackgroundColor(0xd8f1ff);
        document.body.style.backgroundColor = '#d8f1ff';
        document.getElementById('game-container').style.backgroundColor = '#d8f1ff';

        const root = document.createElement('section');
        root.className = 'account-panel';
        root.dir = 'rtl';
        root.innerHTML = `
            <header><img class="account-logo" src="assets/logo.png" alt="IGLOO" /></header>
            <div class="account-tabs" role="tablist" aria-label="כניסה למשחק">
                <button type="button" role="tab" data-mode="login">התחברות</button>
                <button type="button" role="tab" data-mode="register">הרשמה</button>
            </div>
            <ol class="registration-progress" hidden aria-label="שלבי הרשמה">
                <li>הדמות שלכם</li><li>פרטי החשבון</li><li>אימייל לשחזור</li>
            </ol>
            <div class="account-layout"><form>
                <div class="registration-intro" hidden><h2>מתחילים עם הדמות שלכם</h2></div>
                <div class="account-credentials">
                <label class="account-username">שם משתמש<input name="username" autocomplete="username" required
                    minlength="3" maxlength="20" placeholder="איך קוראים לכם באיגלו?" />
                    <span class="registration-name-status" role="status" aria-live="polite" hidden></span></label>
                <label>סיסמה<input name="password" type="password" required
                    minlength="8" maxlength="128" /></label>
                <label class="account-confirm" hidden>אימות סיסמה<input name="confirm" type="password"
                    autocomplete="new-password" minlength="8" maxlength="128" /></label>
                <label class="account-birth-date" hidden>תאריך לידה<input name="birthDate" type="date" min="1900-01-01" autocomplete="bday" /></label>
                </div>
                <div class="registration-email" hidden>
                    <h2>כמעט סיימנו!</h2>
                    <label>אימייל לשחזור (לא חובה)<input name="email" type="email" autocomplete="email" maxlength="254" dir="ltr" placeholder="name@example.com" /></label>
                </div>
                <button type="button" class="account-forgot">שכחתי סיסמה</button>
                <p class="account-hint"></p>
                <p class="account-status" role="status" aria-live="polite"></p>
                <div class="account-beta-request" hidden>
                    <button class="moderation-button beta-request-send" type="button">בקשת כניסה לבטא</button>
                </div>
                <div class="account-beta-owner" hidden>
                    <label>הפעלת הרשאת מנהל<input name="ownerSecret" type="password" autocomplete="off" maxlength="256" placeholder="קוד ההפעלה שהוגדר בשרת" /></label>
                    <button class="moderation-button" type="button">הפעלת מנהל</button>
                </div>
                <button class="account-submit" type="submit"><img alt="" draggable="false" /></button>
                <button class="moderation-button registration-next" type="submit" hidden>המשך</button>
                <button class="registration-back" type="button" hidden>חזרה לשלב הקודם</button>
            </form>
            <aside class="registration-preview" hidden aria-label="תצוגה מקדימה של השחקן">
                <span class="registration-preview-title">השחקן שלכם</span>
                <div class="registration-avatar">
                    <canvas width="160" height="195" aria-label="הדמות בצבע שנבחר"></canvas>
                    <span class="registration-preview-name"></span>
                </div>
                <div class="registration-appearance"><p>בחרו צבע</p>
                <div class="starter-colors" role="group" aria-label="צבעי פתיחה"></div>
                <fieldset class="registration-gender">
                    <legend>בחרו מגדר</legend>
                    <label><input type="radio" name="gender" value="male" checked /> זכר</label>
                    <label><input type="radio" name="gender" value="female" /> נקבה</label>
                </fieldset>
                </div>
            </aside></div>
            <nav class="account-legal" aria-label="מידע על המשחק">
                <button type="button" data-document="rules">כללי המשחק</button>
                <button type="button" data-document="privacy">מדיניות פרטיות</button>
            </nav>`;
        if (isPhone()) root.querySelectorAll('.account-tabs [data-mode]').forEach(tab => tab.remove());
        root.querySelector('.registration-intro').append(root.querySelector('.registration-appearance'));
        const footer = document.createElement('footer'); footer.className = 'account-footer';
        const legalLinks = root.querySelector('.account-legal');
        legalLinks.before(footer); footer.append(legalLinks);
        root.append(createSocialLinks(this));
        // Keep form text at browser resolution, independent of the pixel-art zoom.
        const overlay = document.createElement('div');
        overlay.className = 'account-screen';
        const shop = createMainMenuShop();
        const blog = createSiteBlog(this);
        const mobilePlay = document.createElement('section');
        mobilePlay.className = 'mobile-play-coming'; mobilePlay.hidden = true; mobilePlay.dir = 'rtl';
        mobilePlay.innerHTML = '<span class="mobile-play-phone" aria-hidden="true"></span><h2>המשחק יגיע בקרוב לטלפון!</h2><p>בינתיים אפשר לבקר בחנות ולקרוא את הבלוג.<br />להרשמה ולמשחק, היכנסו לאיגלו מהמחשב.</p><div class="mobile-play-updates"><p>עקבו אחרינו בטיקטוק וביוטיוב והישארו מעודכנים!</p></div>';
        const mobileSocials = createSocialLinks(this);
        mobileSocials.classList.add('mobile-play-social');
        mobilePlay.querySelector('.mobile-play-updates').append(mobileSocials);
        root.querySelector('.account-layout').after(shop, blog, mobilePlay);
        const navigation = createSiteNavigation(view => {
            if (this.sound.locked) this.sound.unlock();
            this.sound.play('wood-tap-ui');
            setMode(view === 'play' ? (isPhone() ? 'mobile' : lastAuthMode) : view);
        });
        const pageContent = document.createElement('div');
        pageContent.className = 'site-page-content';
        pageContent.append(root);
        overlay.append(navigation, pageContent);
        createSnowOverlay(overlay);
        document.getElementById('game-container').append(overlay);
        const form = root.querySelector('form');
        const username = form.elements.username;
        const password = form.elements.password;
        const confirm = form.elements.confirm;
        const status = root.querySelector('.account-status');
        const submit = root.querySelector('.account-submit');
        const tabs = [...root.querySelectorAll('[data-mode]')];
        const wizard = createRegistrationWizard(root, { onStepChange: () => fitEntryPanel() });
        root.querySelector('.account-forgot').addEventListener('click', event => {
            openAccountRecovery(this, event.currentTarget, username.value, () => {
                setMode('login'); status.textContent = 'הסיסמה עודכנה. התחברו עם הסיסמה החדשה.';
            });
        });
        root.querySelectorAll('[data-document]').forEach(button => {
            button.addEventListener('click', () => openLegalDocument(this, button.dataset.document, button));
        });
        const controller = new AbortController();
        let active = true;
        let busy = false;
        let mode = 'login';
        let lastAuthMode = 'login';
        let modeAnimations = [];
        let fitFrame;
        let entryBounds;
        let entryResizeAnimation;
        const fitEntryPanel = () => {
            if (!active || root.classList.contains('account-switching')) return;
            if (!['login', 'register'].includes(mode)) {
                entryResizeAnimation?.cancel(); entryBounds = null; root.style.zoom = '1'; return;
            }
            const previous = entryResizeAnimation?.playState === 'running' ? root.getBoundingClientRect() : entryBounds;
            const padding = getComputedStyle(pageContent);
            const height = pageContent.clientHeight - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom) - 12;
            const width = pageContent.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight) - 12;
            // Measure the same unscaled layout every time. Measuring an already
            // zoomed panel can change text wrapping and make ResizeObserver
            // alternate between two sizes when the beta notice is visible.
            const transform = root.style.getPropertyValue('transform');
            const priority = root.style.getPropertyPriority('transform');
            root.style.setProperty('transform', 'none', 'important');
            root.style.zoom = '1';
            const scale = Math.min(1, height / Math.max(root.offsetHeight, root.scrollHeight + 8), width / root.offsetWidth);
            if (scale > 0) root.style.zoom = String(Math.floor(scale * 1000) / 1000);
            const next = root.getBoundingClientRect();
            if (transform) root.style.setProperty('transform', transform, priority);
            else root.style.removeProperty('transform');
            const changed = entryBounds && ['left', 'top', 'width', 'height'].some(key => Math.abs(entryBounds[key] - next[key]) > 0.5);
            entryBounds = next;
            if (changed && previous?.width && previous.height && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                entryResizeAnimation?.cancel();
                const zoom = Number(root.style.zoom) || 1;
                // Animate only the visual transform; layout/fit measurements stay stable.
                entryResizeAnimation = root.animate([
                    { transformOrigin: '0 0', transform: `translate(${(previous.left - next.left) / zoom}px, ${(previous.top - next.top) / zoom}px) scale(${previous.width / next.width}, ${previous.height / next.height})` },
                    { transformOrigin: '0 0', transform: 'none' }
                ], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
                entryResizeAnimation.id = 'entry-panel-resize';
            }
            pageContent.scrollTop = 0;
        };
        const fitObserver = new ResizeObserver(() => {
            cancelAnimationFrame(fitFrame);
            fitFrame = requestAnimationFrame(fitEntryPanel);
        });
        fitObserver.observe(pageContent);
        fitObserver.observe(root);
        const messageObserver = new MutationObserver(() => fitEntryPanel());
        messageObserver.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
        document.fonts.ready.then(() => { if (active) fitEntryPanel(); });
        let starterColor = registration.starterColors[0];
        const preview = root.querySelector('.registration-preview');
        const previewName = root.querySelector('.registration-preview-name');
        const canvas = preview.querySelector('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const image = new Image();
        const eyelashesImage = new Image();
        const genderControls = [...root.querySelectorAll('input[name="gender"]')];
        const selectedGender = () => genderControls.find(input => input.checked).value;
        const drawPreview = () => {
            if (!image.complete || !image.naturalWidth) return;
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.imageSmoothingEnabled = false;
            context.drawImage(image, 0, 0, 64, 78, 0, 0, canvas.width, canvas.height);
            const tint = getClothingItem(starterColor)?.tint ?? 0xffffff;
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            for (let i = 0; i < pixels.data.length; i += 4) {
                pixels.data[i] *= ((tint >> 16) & 255) / 255;
                pixels.data[i + 1] *= ((tint >> 8) & 255) / 255;
                pixels.data[i + 2] *= (tint & 255) / 255;
            }
            context.putImageData(pixels, 0, 0);
            if (selectedGender() === 'female' && eyelashesImage.complete && eyelashesImage.naturalWidth) {
                context.drawImage(eyelashesImage, 0, 0, 64, 78, 0, 0, canvas.width, canvas.height);
            }
        };
        image.onload = drawPreview;
        image.src = 'assets/characters/player.png';
        eyelashesImage.onload = drawPreview;
        eyelashesImage.src = 'assets/characters/eyelashes.png';
        genderControls.forEach(input => input.addEventListener('change', drawPreview));
        const updatePreviewName = () => {
            previewName.textContent = username.value.normalize('NFKC').trim() || 'שם השחקן שלכם';
        };
        username.addEventListener('input', updatePreviewName);
        username.addEventListener('input', () => username.setCustomValidity(mode === 'register' && username.value ? registrationNameError(username.value) : ''));
        updatePreviewName();
        const colorButtons = registration.starterColors.map(id => {
            const item = getClothingItem(id);
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.starterColor = id;
            button.className = 'starter-color';
            button.title = item.name;
            button.setAttribute('aria-label', item.name);
            button.setAttribute('aria-pressed', String(id === starterColor));
            button.style.setProperty('--starter-color', `#${item.tint.toString(16).padStart(6, '0')}`);
            button.addEventListener('click', () => {
                starterColor = id;
                colorButtons.forEach(control => control.setAttribute('aria-pressed', String(control === button)));
                drawPreview();
            });
            root.querySelector('.starter-colors').append(button);
            return button;
        });

        const setBusy = value => {
            busy = value;
            root.setAttribute('aria-busy', String(value));
            for (const control of root.querySelectorAll('input, button')) {
                if (!shop.contains(control)) control.disabled = value;
            }
            navigation.querySelectorAll('button').forEach(button => { button.disabled = value; });
            confirm.disabled = value || mode !== 'register';
            submit.setAttribute('aria-label', value ? 'מתחברים…' : mode === 'login' ? 'כניסה לעולם' : 'יצירת שחקן');
            const buttonImage = submit.querySelector('img');
            const source = mode === 'login' ? 'assets/ui/enter-world.png' : 'assets/ui/create-player.png';
            if (buttonImage.getAttribute('src') !== source) buttonImage.src = source;
            buttonImage.width = mode === 'login' ? 270 : 238;
            buttonImage.height = 86;
            wizard.configure(mode, value);
        };
        const setMode = value => {
            if (isPhone() && ['login', 'register'].includes(value)) value = 'mobile';
            if (busy || root.dataset.mode === value) return;
            const previousBounds = root.getBoundingClientRect();
            entryResizeAnimation?.cancel(); entryBounds = null;
            const previousZoom = Number(root.style.zoom) || 1;
            const logo = root.querySelector('.account-logo');
            const previousLogoStyle = getComputedStyle(logo);
            const previousLogo = { width: previousLogoStyle.width, height: previousLogoStyle.height };
            const wasVisible = Boolean(root.dataset.mode);
            modeAnimations.forEach(animation => animation.cancel());
            modeAnimations = [];
            root.classList.remove('account-switching');
            mode = value;
            if (['login', 'register'].includes(mode)) lastAuthMode = mode;
            root.dataset.mode = mode;
            const register = mode === 'register';
            const shopping = mode === 'shop';
            const blogging = mode === 'blog';
            const mobile = mode === 'mobile';
            root.querySelector('.account-layout').hidden = shopping || blogging || mobile;
            root.querySelector('.account-tabs').hidden = shopping || blogging || mobile;
            shop.hidden = !shopping;
            blog.hidden = !blogging;
            mobilePlay.hidden = !mobile;
            pageContent.scrollTop = 0;
            const view = shopping ? 'shop' : blogging ? 'blog' : 'play';
            navigation.querySelectorAll('button').forEach(button => {
                if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
                else button.removeAttribute('aria-current');
            });
            username.minLength = register ? 4 : 3;
            username.maxLength = register ? 12 : 20;
            username.setCustomValidity(register && username.value ? registrationNameError(username.value) : '');
            if (register) {
                username.pattern = '[A-Za-zא-ת0-9]{4,12}';
                username.title = '4-12 תווים: אותיות בעברית ובאנגלית וספרות. אין לבחור רק מספרים או לחזור על אותה אות בלבד.';
            } else {
                username.removeAttribute('pattern');
                username.removeAttribute('title');
            }
            preview.hidden = !register;
            for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
            root.querySelector('.account-confirm').hidden = !register;
            confirm.required = register;
            password.autocomplete = register ? 'new-password' : 'current-password';
            password.value = confirm.value = '';
            status.textContent = '';
            root.querySelector('.account-hint').textContent = register
                ? 'שם: 4-20 אותיות בעברית ובאנגלית או ספרות, ללא מקפים או סימנים. סיסמה: לפחות 8 תווים.'
                : '';
            setBusy(false);
            fitEntryPanel();
            if (!wasVisible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const nextBounds = root.getBoundingClientRect();
            const nextZoom = Number(root.style.zoom) || 1;
            const nextLogoStyle = getComputedStyle(logo);
            const nextLogo = { width: nextLogoStyle.width, height: nextLogoStyle.height };
            const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
            root.classList.add('account-switching');
            const resize = root.animate([
                { width: `${previousBounds.width / previousZoom}px`, height: `${previousBounds.height / previousZoom}px` },
                { width: `${nextBounds.width / nextZoom}px`, height: `${nextBounds.height / nextZoom}px` }
            ], { duration: 520, easing });
            modeAnimations.push(resize);
            modeAnimations.push(logo.animate([
                { ...previousLogo, maxHeight: previousLogo.height },
                { ...nextLogo, maxHeight: nextLogo.height }
            ], { duration: 520, easing }));
            resize.finished.then(() => {
                root.classList.remove('account-switching'); fitEntryPanel();
            }).catch(() => {});
            const direction = register ? -1 : 1;
            const reveal = (element, distance, delay) => {
                modeAnimations.push(element.animate([
                    { opacity: 0, transform: `translateY(10px) translateX(${direction * distance}px)` },
                    { opacity: 1, transform: 'translateY(0) translateX(0)' }
                ], { duration: 440, delay, easing, fill: 'backwards' }));
            };
            reveal(shopping ? shop : blogging ? blog : mobile ? mobilePlay : form, 18, 45);
            if (register) reveal(preview, 32, 110);
        };
        let pendingBetaAccount;
        username.addEventListener('input', () => {
            pendingBetaAccount = null;
            root.querySelector('.account-beta-request').hidden = true;
            root.querySelector('.account-beta-owner').hidden = true;
        });
        const updateBetaRequest = access => {
            const send = root.querySelector('.beta-request-send');
            send.hidden = access.requestStatus === 'pending' || access.retryAt > Date.now();
            root.querySelector('.account-beta-request').hidden = send.hidden;
        };
        const enterGame = result => {
            saveToken(result.token);
            if (isPhone()) {
                this.registry.set('auth', result);
                this.registry.set('inventory', result.inventory);
                setBusy(false);
                setMode('mobile');
                return;
            }
            if (result.user.needsProfile) {
                setBusy(false);
                openProfileCompletion(this, result, enterGame, () => { saveToken(null); password.value = ''; setBusy(false); });
                return;
            }
            if (result.access?.full) {
                setBusy(false); setMode('login');
                username.value = result.user.username; status.textContent = result.access.message;
                root.querySelector('.account-beta-request').hidden = true;
                root.querySelector('.account-beta-owner').hidden = true;
                return;
            }
            if (result.access?.allowed === false) {
                setBusy(false); setMode('login');
                pendingBetaAccount = result;
                username.value = result.user.username;
                password.value = confirm.value = '';
                status.textContent = result.access.message;
                root.querySelector('.account-beta-owner').hidden = !result.user.canActivateAdmin;
                updateBetaRequest(result.access);
                return;
            }
            this.registry.set('auth', result);
            this.registry.set('inventory', result.inventory);
            const room = rooms.includes(result.inventory?.lastRoom) ? result.inventory.lastRoom : 'Game';
            this.scene.start(room, { fromRoom: 'MainMenu' });
        };
        root.querySelector('.beta-request-send').addEventListener('click', async () => {
            if (busy || !pendingBetaAccount) return;
            setBusy(true);
            try {
                const result = await requestAccount('requestBeta', { token: pendingBetaAccount.token }, controller.signal);
                if (!active) return;
                if (result.access.allowed) {
                    enterGame(await requestAccount('resume', pendingBetaAccount.token, controller.signal)); return;
                }
                pendingBetaAccount.access = result.access;
                status.textContent = result.access.message; updateBetaRequest(result.access);
            } catch (error) { if (active) status.textContent = error.message; }
            finally { if (active) setBusy(false); }
        });
        root.querySelector('.account-beta-owner button').addEventListener('click', async () => {
            if (busy || !pendingBetaAccount) return;
            setBusy(true);
            try {
                const result = await requestAccount('activateAdmin', { token: pendingBetaAccount.token,
                    secret: form.elements.ownerSecret.value }, controller.signal);
                form.elements.ownerSecret.value = '';
                if (active) enterGame(result);
            } catch (error) { if (active) { status.textContent = error.message; setBusy(false); } }
        });
        tabs.forEach(tab => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
        const openRegistration = () => setMode('register');
        this.events.on('site:register', openRegistration);
        root.addEventListener('click', event => {
            const button = event.target.closest('button');
            if (!button || button.disabled) return;
            if (this.sound.locked) this.sound.unlock();
            this.sound.play('wood-tap-ui');
        });
        root.addEventListener('keydown', event => event.stopPropagation());
        root.addEventListener('pointerdown', event => event.stopPropagation());
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (isPhone()) { setMode('mobile'); return; }
            if (busy || !['login', 'register'].includes(mode)) return;
            if (mode === 'register' && await wizard.handleStepSubmit()) return;
            if (mode === 'register' && !wizard.validate()) return;
            if (mode === 'register' && password.value !== confirm.value) {
                status.textContent = 'הסיסמאות אינן תואמות.';
                return;
            }
            setBusy(true);
            status.textContent = '';
            try {
                const result = await requestAccount(mode, { username: username.value, password: password.value,
                    ...(mode === 'register' ? { starterColor, gender: selectedGender(), ...wizard.details() } : {}) }, controller.signal);
                if (active) enterGame(result);
            } catch (error) {
                if (active) { status.textContent = error.message; setBusy(false); }
            }
        });
        this.events.once('shutdown', () => {
            active = false;
            this.events.off('site:register', openRegistration);
            fitObserver.disconnect();
            messageObserver.disconnect(); entryResizeAnimation?.cancel();
            cancelAnimationFrame(fitFrame);
            modeAnimations.forEach(animation => animation.cancel());
            controller.abort();
            wizard.destroy();
            image.onload = null;
            eyelashesImage.onload = null;
            password.value = confirm.value = '';
            form.elements.ownerSecret.value = '';
            overlay.remove();
        });
        setMode(isPhone() ? 'mobile' : 'login');
        const accessNotice = this.registry.get('accessNotice');
        if (accessNotice) { status.textContent = accessNotice; this.registry.remove('accessNotice'); }
        const token = savedToken();
        if (token && !isPhone()) {
            setBusy(true);
            requestAccount('resume', token, controller.signal).then(result => {
                if (active) enterGame(result);
            }).catch(error => {
                if (active) { saveToken(null); status.textContent = error.message; setBusy(false); }
            });
        }
    }
}
