import { requestAccount, saveToken } from '../network/Auth';

export function openAccountRecovery(scene, trigger, username = '', onComplete = () => {}) {
    if (scene.accountRecovery) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'account-recovery-dialog game-window'; dialog.dir = 'rtl';
    dialog.setAttribute('aria-labelledby', 'recovery-title');
    dialog.innerHTML = `
        <button type="button" class="recovery-close" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2 id="recovery-title">שחזור סיסמה</h2>
        <p class="recovery-description"></p>
        <form>
            <fieldset data-recovery-step="0">
                <label>שם משתמש<input name="username" required autocomplete="username" maxlength="20" /></label>
                <label>אימייל לשחזור<input name="email" type="email" required autocomplete="email" maxlength="254" dir="ltr" /></label>
            </fieldset>
            <fieldset data-recovery-step="1" hidden disabled>
                <label>קוד אימות<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required dir="ltr" /></label>
            </fieldset>
            <fieldset data-recovery-step="2" hidden disabled>
                <label>סיסמה חדשה<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></label>
                <label>אימות סיסמה<input name="confirm" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></label>
            </fieldset>
            <p class="recovery-status" role="status" aria-live="polite"></p>
            <button type="submit" class="moderation-button recovery-submit">שליחת קוד אימות</button>
            <button type="button" class="recovery-restart" hidden>שליחת קוד מחדש</button>
        </form>`;
    scene.accountRecovery = dialog;
    document.body.append(dialog);
    const form = dialog.querySelector('form'), status = dialog.querySelector('.recovery-status');
    const submit = dialog.querySelector('.recovery-submit'), restart = dialog.querySelector('.recovery-restart');
    const close = dialog.querySelector('.recovery-close');
    const controller = new AbortController();
    let step = 0, busy = false, active = true, challengeId, resetToken, openingAnimation, resendAt = 0;
    const visibilityButtons = [];
    for (const name of ['password', 'confirm']) {
        const input = form.elements[name], wrapper = document.createElement('span'); wrapper.className = 'password-field';
        const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'password-visibility-toggle';
        toggle.dataset.passwordField = name;
        const fieldName = name === 'password' ? 'הסיסמה החדשה' : 'אימות הסיסמה';
        const sync = () => {
            const visible = input.type === 'text';
            toggle.setAttribute('aria-pressed', String(visible));
            toggle.setAttribute('aria-label', `${visible ? 'הסתרת' : 'הצגת'} ${fieldName}`);
            toggle.querySelector('line').style.display = visible ? '' : 'none';
        };
        toggle.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';
        input.before(wrapper); wrapper.append(input, toggle);
        toggle.addEventListener('click', () => {
            const start = input.selectionStart, end = input.selectionEnd;
            input.type = input.type === 'password' ? 'text' : 'password'; sync();
            input.focus({ preventScroll: true });
            if (start !== null) input.setSelectionRange(start, end);
        });
        sync(); visibilityButtons.push(() => { input.type = 'password'; sync(); });
    }
    const receivedCode = result => {
        challengeId = result.challengeId;
        const seconds = Number.isFinite(result.retryAfterSeconds) ? Math.max(0, result.retryAfterSeconds) : 90;
        resendAt = Date.now() + seconds * 1000;
        form.elements.code.value = '';
    };
    const updateResend = () => {
        const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
        restart.disabled = busy || seconds > 0;
        restart.textContent = seconds ? `שליחת קוד מחדש (${seconds})` : 'שליחת קוד מחדש';
    };
    const resendTimer = setInterval(updateResend, 1000);
    form.elements.username.value = username;
    const render = () => {
        dialog.dataset.step = String(step);
        dialog.querySelectorAll('fieldset').forEach(fieldset => {
            const visible = Number(fieldset.dataset.recoveryStep) === step;
            fieldset.hidden = !visible; fieldset.disabled = busy || !visible;
        });
        dialog.querySelector('.recovery-description').textContent = [
            'הזינו את שם המשתמש ואת האימייל שהוספתם בהרשמה. חשבון ללא אימייל אינו ניתן לשחזור בדרך זו.',
            'אם הפרטים תואמים לחשבון, קוד בן 6 ספרות יישלח לאימייל. הקוד תקף ל-10 דקות. בדקו גם בדואר הזבל.',
            'הקוד אומת. בחרו סיסמה חדשה ואשרו אותה.',
            'הסיסמה עודכנה. החיבורים הקודמים לחשבון נסגרו. אפשר להתחבר עם הסיסמה החדשה.'
        ][step];
        submit.textContent = ['שליחת קוד אימות', 'אימות הקוד', 'עדכון סיסמה', 'חזרה להתחברות'][step];
        submit.disabled = busy; updateResend();
        restart.hidden = step !== 1;
        if (step !== 2) visibilityButtons.forEach(reset => reset());
        close.hidden = step === 3;
    };
    const cleanup = () => {
        if (!active) return;
        active = false; controller.abort();
        clearInterval(resendTimer);
        openingAnimation?.cancel();
        challengeId = resetToken = null;
        form.reset(); scene.events.off('shutdown', cleanup);
        scene.accountRecovery = null; dialog.remove(); trigger?.focus();
    };
    dialog.addEventListener('close', cleanup);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target.closest('button')) {
            if (scene.sound.locked) scene.sound.unlock();
            scene.sound.play('wood-tap-ui');
        }
    });
    restart.addEventListener('click', async () => {
        if (busy || step !== 1 || Date.now() < resendAt) return;
        busy = true; status.textContent = ''; render();
        try {
            const result = await requestAccount('recoveryRequest', { username: form.elements.username.value, email: form.elements.email.value }, controller.signal);
            if (active) { receivedCode(result); status.textContent = result.message; }
        } catch (error) { if (active) status.textContent = error.message; }
        finally { if (active) { busy = false; render(); form.elements.code.focus(); } }
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        if (step === 3) { dialog.close(); onComplete(); return; }
        if (step === 2 && form.elements.password.value !== form.elements.confirm.value) {
            status.textContent = 'הסיסמאות אינן תואמות.'; return;
        }
        const action = ['recoveryRequest', 'recoveryVerify', 'recoveryComplete'][step];
        const payload = step === 0 ? { username: form.elements.username.value, email: form.elements.email.value }
            : step === 1 ? { challengeId, code: form.elements.code.value }
            : { resetToken, password: form.elements.password.value, confirm: form.elements.confirm.value };
        busy = true; status.textContent = ''; render();
        try {
            const result = await requestAccount(action, payload, controller.signal);
            if (!active) return;
            if (step === 0) receivedCode(result);
            if (step === 1) { resetToken = result.resetToken; form.elements.code.value = ''; }
            if (step === 2) { resetToken = null; form.elements.password.value = form.elements.confirm.value = ''; saveToken(null); }
            step++;
        } catch (error) { if (active) status.textContent = error.message; }
        finally {
            if (active) {
                busy = false; render();
                dialog.querySelector('fieldset:not([hidden]) input')?.focus();
            }
        }
    });
    scene.events.once('shutdown', cleanup);
    render(); dialog.showModal(); form.elements.username.focus();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        openingAnimation = dialog.animate([
            { opacity: 0, transform: 'translateY(100vh)' },
            { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        openingAnimation.id = 'recovery-slide-up';
    }
}
