import { registrationNameError } from '../../../shared/registration-name';
import { birthDateError, emailError } from '../../../shared/registration-profile';
import { requestAccount } from '../network/Auth';
import { legalVersions, isMinorBirthDate, registrationConsentError } from '../../../shared/registration-consent';

export function createRegistrationWizard(root, { onStepChange = () => {} } = {}) {
    const form = root.querySelector('form');
    const status = root.querySelector('.account-status');
    const nameStatus = root.querySelector('.registration-name-status');
    const username = form.elements.username;
    let step = 0, currentMode, busy = false;
    let nameTimer, nameController, pendingName, cachedName, stepAnimation, generation = 0, active = true, advancing = false;
    const nameValue = () => username.value.trim();
    const displayNameStatus = (text, state = '') => {
        nameStatus.textContent = text; nameStatus.dataset.state = state;
    };
    const checkName = async () => {
        const name = nameValue();
        if (registrationNameError(name)) { displayNameStatus(registrationNameError(name), 'error'); return false; }
        if (cachedName?.name === name && Date.now() - cachedName.at < 10000) return cachedName.available;
        if (pendingName?.name === name) return pendingName.promise;
        nameController?.abort(); nameController = new AbortController();
        const revision = ++generation;
        displayNameStatus('בודקים את השם...', 'checking');
        const promise = requestAccount('checkName', { username: name }, nameController.signal).then(result => {
            if (!active || revision !== generation || nameValue() !== name) return false;
            cachedName = { name, available: result.available, at: Date.now() };
            displayNameStatus(result.available ? 'השם פנוי' : 'שם המשתמש כבר קיים. בחרו שם אחר.', result.available ? 'available' : 'error');
            return result.available === true;
        }).catch(error => {
            if (active && revision === generation) displayNameStatus(error.message, 'error');
            return false;
        }).finally(() => { if (revision === generation) pendingName = null; });
        pendingName = { name, promise };
        return promise;
    };
    username.addEventListener('input', () => {
        clearTimeout(nameTimer); generation++; nameController?.abort(); pendingName = cachedName = null;
        displayNameStatus('');
        if (currentMode !== 'register' || step !== 1 || !nameValue()) return;
        const error = registrationNameError(nameValue());
        if (error) { displayNameStatus(error, 'error'); return; }
        nameTimer = setTimeout(() => { void checkName(); }, 400);
    });
    const birthDate = form.elements.birthDate;
    const consentDetails = () => ({ rulesAccepted: form.elements.documentsAccepted.checked,
        privacyAccepted: form.elements.documentsAccepted.checked,
        guardianDeclared: form.elements.guardianDeclared.checked,
        rulesVersion: legalVersions.rules, privacyVersion: legalVersions.privacy });
    birthDate.addEventListener('input', () => { form.elements.guardianDeclared.checked = false; });
    const now = new Date();
    birthDate.max = new Date(Date.UTC(now.getUTCFullYear() - 5, now.getUTCMonth(), now.getUTCDate())).toISOString().slice(0, 10);
    const configure = (mode = currentMode, pending = busy) => {
        if (mode !== currentMode) {
            step = 0;
            if (mode === 'register') for (const name of ['documentsAccepted', 'guardianDeclared']) {
                form.elements[name].checked = false;
            }
        }
        currentMode = mode; busy = pending;
        const registering = mode === 'register';
        root.dataset.registrationStep = registering ? String(step + 1) : '';
        const show = (selector, visible) => { root.querySelector(selector).hidden = !visible; };
        show('.registration-progress', registering);
        show('.registration-intro', registering && step === 0);
        show('.account-credentials', !registering || step === 1);
        show('.registration-appearance', registering && step === 0);
        show('.registration-email', registering && step === 2);
        const consentStep = registering && step === 2;
        const minor = isMinorBirthDate(birthDate.value);
        show('.registration-consent', consentStep);
        show('.registration-guardian', consentStep && minor);
        for (const name of ['documentsAccepted', 'guardianDeclared']) {
            const enabled = consentStep && (name !== 'guardianDeclared' || minor);
            form.elements[name].disabled = busy || !enabled;
            form.elements[name].required = enabled;
        }
        show('.account-birth-date', registering && step === 1);
        show('.account-confirm', registering && step === 1);
        show('.account-forgot', mode === 'login');
        show('.registration-preview', registering && step !== 1);
        show('.registration-preview-name', registering && step === 2);
        show('.registration-name-status', registering && step === 1);
        show('.registration-back', registering && step > 0);
        show('.registration-next', registering && step < 2);
        show('.account-submit', !registering || step === 2);
        for (const name of ['username', 'password', 'confirm', 'birthDate', 'email']) {
            const enabled = registering ? (name === 'email' ? step === 2 : step === 1) : ['username', 'password'].includes(name);
            form.elements[name].disabled = busy || !enabled;
        }
        form.elements.birthDate.required = registering;
        root.querySelectorAll('.registration-progress li').forEach((item, index) => {
            if (index === step) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
            item.classList.toggle('is-complete', index < step);
        });
        if (registering) root.querySelector('.account-hint').textContent = [
            '',
            'שם משתמש: 4-12 תווים. סיסמה: לפחות 8 תווים.',
            'האימייל אינו חובה. הוא ישמש לשחזור החשבון אם תשכחו את הסיסמה. לילדים מומלץ להשתמש באימייל של הורה באישורו.'
        ][step];
    };
    const go = index => {
        stepAnimation?.cancel();
        step = index; status.textContent = ''; configure();
        onStepChange();
        const layout = root.querySelector('.account-layout');
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            stepAnimation = layout.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
                { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
            stepAnimation.id = 'registration-step-transition';
        }
        if (index === 1) form.elements.username.focus();
        if (index === 2) form.elements.email.focus();
    };
    const validate = (includeEmail = false) => {
        const error = registrationNameError(form.elements.username.value)
            || (form.elements.password.value.length < 8 ? 'הסיסמה צריכה להכיל לפחות 8 תווים.' : '')
            || (form.elements.password.value !== form.elements.confirm.value ? 'הסיסמאות אינן תואמות.' : '')
            || birthDateError(birthDate.value);
        if (error) { if (step !== 1) go(1); status.textContent = error; return false; }
        const emailProblem = includeEmail && emailError(form.elements.email.value);
        if (emailProblem) { status.textContent = emailProblem; return false; }
        const consentProblem = includeEmail && registrationConsentError(consentDetails(), birthDate.value);
        if (consentProblem) { status.textContent = consentProblem; return false; }
        return true;
    };
    root.querySelector('.registration-back').addEventListener('click', () => { if (!busy && step > 0) go(step - 1); });
    return {
        configure,
        async handleStepSubmit() {
            if (step >= 2) return false;
            if (advancing) return true;
            if (step === 0) { go(1); return true; }
            if (!validate()) return true;
            advancing = true;
            clearTimeout(nameTimer);
            const name = nameValue();
            const next = root.querySelector('.registration-next');
            next.disabled = true;
            try {
                if (await checkName() && active && currentMode === 'register' && step === 1 && nameValue() === name) go(2);
            } finally { advancing = false; if (active) next.disabled = busy; }
            return true;
        },
        validate: () => validate(true),
        details: () => ({ birthDate: birthDate.value, email: form.elements.email.value.trim(), legalConsent: consentDetails() }),
        destroy() { active = false; generation++; clearTimeout(nameTimer); nameController?.abort(); stepAnimation?.cancel(); }
    };
}
