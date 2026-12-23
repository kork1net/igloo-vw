import { requestAccount } from '../network/Auth';
import { birthDateError, emailError } from '../../../shared/registration-profile';

export function openProfileCompletion(scene, auth, onComplete, onLogout) {
    if (scene.profileCompletion) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'account-recovery-dialog game-window profile-completion-dialog'; dialog.dir = 'rtl';
    dialog.setAttribute('aria-labelledby', 'profile-completion-title');
    dialog.innerHTML = `<h2 id="profile-completion-title">משלימים את פרטי החשבון</h2>
        <p class="recovery-description">לפני שממשיכים לאיגלו, הוסיפו תאריך לידה. אפשר להוסיף גם אימייל לשחזור החשבון.</p>
        <form><label>תאריך לידה<input name="birthDate" type="date" min="1900-01-01" required autocomplete="bday" /></label>
        <label>אימייל לשחזור (לא חובה)<input name="email" type="email" maxlength="254" autocomplete="email" dir="ltr" /></label>
        <p class="recovery-status" role="status" aria-live="polite"></p>
        <button type="submit" class="moderation-button recovery-submit">שמירה והמשך</button>
        <button type="button" class="recovery-restart profile-logout">התנתקות</button></form>`;
    document.body.append(dialog); scene.profileCompletion = dialog;
    const form = dialog.querySelector('form'), status = dialog.querySelector('[role=status]');
    const controller = new AbortController();
    let busy = false, active = true;
    const cleanup = () => {
        active = false; controller.abort(); scene.events.off('shutdown', cleanup);
        scene.profileCompletion = null; dialog.remove();
    };
    dialog.addEventListener('cancel', event => event.preventDefault());
    scene.events.once('shutdown', cleanup);
    dialog.querySelector('.profile-logout').addEventListener('click', () => { cleanup(); onLogout(); });
    form.addEventListener('submit', async event => {
        event.preventDefault(); if (busy) return;
        const error = birthDateError(form.elements.birthDate.value) || emailError(form.elements.email.value);
        if (error) { status.textContent = error; return; }
        busy = true; form.querySelector('[type=submit]').disabled = true;
        try {
            const result = await requestAccount('completeProfile', { token: auth.token, birthDate: form.elements.birthDate.value, email: form.elements.email.value }, controller.signal);
            if (active) { cleanup(); onComplete(result); }
        } catch (error) { if (active) status.textContent = error.message; }
        finally { if (active) { busy = false; form.querySelector('[type=submit]').disabled = false; } }
    });
    dialog.showModal(); form.elements.birthDate.focus();
    requestAccount('profileDetails', { token: auth.token }, controller.signal).then(result => {
        if (active) {
            form.elements.birthDate.value ||= result.birthDate;
            if (result.email) form.elements.email.value = result.email;
            form.elements.email.readOnly = Boolean(result.email);
        }
    }).catch(error => { if (active) status.textContent = error.message; });
}
