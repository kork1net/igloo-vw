import { mountModal } from './AdminGrants';
import { audioSettings } from './AudioSettings';
import { emailError } from '../../../shared/registration-profile';

export function restoreVolume(sound) {
    audioSettings(sound);
}

export function openSettings(scene) {
    if (scene.settingsModal) return;
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen settings-screen';
    overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue settings-dialogue" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2 id="settings-title">הגדרות</h2>
        <div class="settings-audio-buttons"></div>
    </section>`;
    const audio = audioSettings(scene.sound);
    for (const [category, label, icon] of [
        ['music', 'מוזיקת רקע', '<path d="M9 18V6l11-3v12M9 9l11-3"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>'],
        ['effects', 'אפקטים קוליים', '<path d="M4 9h4l5-4v14l-5-4H4zM17 8q5 4 0 8M20 5q7 7 0 14"/>']
    ]) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'settings-audio-toggle'; button.dataset.audio = category;
        button.innerHTML = `<span class="settings-audio-icon"><svg viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg></span><span class="settings-audio-label"></span><span class="settings-audio-state"></span>`;
        button.querySelector('.settings-audio-label').textContent = label;
        const render = () => {
            button.setAttribute('aria-pressed', String(audio.preferences[category]));
            button.querySelector('.settings-audio-state').textContent = audio.preferences[category] ? 'פעיל' : 'כבוי';
        };
        button.addEventListener('click', () => {
            audio.toggle(category); render(); scene.sound.play('wood-tap-ui');
        });
        render(); overlay.querySelector('.settings-audio-buttons').append(button);
    }
    let close;
    let activating = false;
    let savingEmail = false;
    const emailForm = document.createElement('form'); emailForm.className = 'settings-recovery-email';
    emailForm.innerHTML = `<h3>אימייל לשחזור החשבון</h3>
        <label>כתובת אימייל<input type="email" name="email" maxlength="254" required autocomplete="email" dir="ltr" disabled /></label>
        <p class="settings-email-note">לאחר שמירת האימייל לא ניתן להחליף אותו דרך המשחק. להחלפה יהיה צורך לפנות להנהלת איגלו.</p>
        <button type="submit" disabled>שמירת אימייל</button><p role="status" aria-live="polite">טוען את פרטי החשבון...</p>`;
    const emailInput = emailForm.elements.email, emailSubmit = emailForm.querySelector('button');
    const emailStatus = emailForm.querySelector('[role=status]');
    const showEmail = result => {
        emailInput.value = result.email; emailInput.disabled = false; emailInput.readOnly = result.locked;
        emailSubmit.hidden = result.locked; emailSubmit.disabled = result.locked;
        emailForm.dataset.locked = String(result.locked);
        emailStatus.textContent = result.locked ? 'האימייל שמור בחשבון ומשמש לשחזור סיסמה.' : '';
    };
    emailForm.addEventListener('submit', async event => {
        event.preventDefault(); if (savingEmail || emailInput.readOnly) return;
        const error = emailError(emailInput.value);
        if (error) { emailStatus.textContent = error; return; }
        savingEmail = true; emailInput.disabled = true; emailSubmit.disabled = true; emailStatus.textContent = 'שומר אימייל...';
        try {
            const result = await scene.multiplayer.requestInventory('account:setRecoveryEmail', { email: emailInput.value });
            if (overlay.isConnected) { showEmail(result); scene.sound.play('wood-tap-ui'); }
        } catch (error) {
            if (overlay.isConnected) { emailStatus.textContent = error.message; emailInput.disabled = false; emailSubmit.disabled = false; scene.sound.play('hurt-sfx'); }
        } finally { savingEmail = false; }
    });
    overlay.querySelector('section').append(emailForm);
    if (scene.registry.get('auth')?.user?.canActivateAdmin) {
        const form = document.createElement('form');
        form.className = 'settings-admin-activation';
        form.innerHTML = `<label>הפעלת הרשאת מנהל<input type="password" name="secret" required minlength="32" maxlength="256" autocomplete="off" placeholder="קוד ההפעלה שהגדרתם ב־Render" /></label>
            <button type="submit">הפעלת מנהל</button><p role="status" aria-live="polite"></p>`;
        const secret = form.elements.secret;
        const status = form.querySelector('p');
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (activating) return;
            activating = true;
            const code = secret.value;
            secret.value = '';
            const button = form.querySelector('button');
            button.disabled = true;
            status.textContent = 'מפעילים...';
            try {
                const result = await scene.multiplayer.requestInventory('admin:activate', { secret: code });
                if (!overlay.isConnected || !scene.sys.isActive()) return;
                scene.registry.set('auth', { ...scene.registry.get('auth'), user: result.user });
                close(false);
                scene.scene.restart();
            } catch (error) {
                if (overlay.isConnected) { status.textContent = error.message; scene.sound.play('hurt-sfx'); }
            } finally { activating = false; button.disabled = false; }
        });
        overlay.querySelector('section').append(form);
        scene.events.once('shutdown', () => { secret.value = ''; });
    }
    const dismiss = () => {
        if (activating || savingEmail) return;
        scene.sound.play('ui-close');
        close();
    };
    close = mountModal(scene, overlay, dismiss, 'settingsModal');
    scene.multiplayer.requestInventory('account:recoveryEmail', {}).then(result => {
        if (overlay.isConnected) showEmail(result);
    }).catch(error => { if (overlay.isConnected) emailStatus.textContent = error.message; });
    overlay.addEventListener('click', event => { if (event.target === overlay) dismiss(); });
    return overlay;
}
