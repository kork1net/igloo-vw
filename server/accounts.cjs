const fs = require('node:fs');
const path = require('node:path');
const { registrationNameError } = require('../shared/registration-name.js');
const { characterCreatedAt } = require('../shared/character-age.js');
const { birthDateError, emailError } = require('../shared/registration-profile.js');
const { legalVersions, isMinorBirthDate, registrationConsentError } = require('../shared/registration-consent.js');
const { AccountRecovery, RecoveryError } = require('./account-recovery.cjs');
const { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const deriveKey = promisify(scrypt);
const hashOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const { starterColors } = require('../shared/registration.json');
const adminNames = new Set(require('./admins.json').map(name => name.normalize('NFKC').toLowerCase()));
function publicUser(user) {
    const activationName = (process.env.VW_BOOTSTRAP_ADMIN_USERNAME || '').normalize('NFKC').trim().toLowerCase();
    const activationSecret = process.env.VW_BOOTSTRAP_ADMIN_SECRET || '';
    const activationEnabled = activationName && activationSecret.length >= 32;
    const eligible = Boolean(activationEnabled && user.username.normalize('NFKC').toLowerCase() === activationName);
    const activated = eligible && user.bootstrapAdminHash === createHash('sha256').update(activationSecret).digest('hex');
    const isAdmin = process.env.NODE_ENV === 'production'
        ? (process.env.VW_ADMIN_IDS || '').split(',').map(id => id.trim()).includes(user.id) || Boolean(activated)
        : adminNames.has(user.username.normalize('NFKC').toLowerCase());
    const isModerator = !isAdmin && user.moderator === true;
    return { id: user.id, username: user.username, gender: user.gender === 'female' ? 'female' : 'male', starterColor: user.starterColor || starterColors[0],
        needsProfile: user.profileDetailsVersion !== 1, createdAt: characterCreatedAt(user),
        isAdmin, isModerator, role: isAdmin ? 'admin' : isModerator ? 'moderator' : 'player',
        canActivateAdmin: process.env.NODE_ENV === 'production' && eligible && !isAdmin };
}

class AccountError extends Error {}

class Accounts {
    constructor(filename = path.join(__dirname, 'data/accounts.json'), recoveryOptions) {
        this.filename = filename;
        this.users = new Map();
        this.sessions = new Map();
        this.attempts = new Map();
        this.passwordChanges = new Set();
        this.recovery = new AccountRecovery(this, recoveryOptions);
        if (fs.existsSync(filename)) {
            const data = JSON.parse(fs.readFileSync(filename, 'utf8'));
            for (const user of data.users) this.users.set(user.key, user);
        }
    }

    credentials(data, minNameLength = 3) {
        if (!data || typeof data.username !== 'string' || typeof data.password !== 'string') {
            throw new AccountError('יש להזין שם משתמש וסיסמה.');
        }
        const username = data.username.normalize('NFKC').trim();
        if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(username) || [...username].length < minNameLength) {
            throw new AccountError(`שם המשתמש צריך להכיל ${minNameLength}-20 תווים תקינים.`);
        }
        if (data.password.length < 8 || data.password.length > 128) {
            throw new AccountError('הסיסמה צריכה להכיל 8-128 תווים.');
        }
        return { username, key: username.toLowerCase(), password: data.password };
    }

    limit(address, maximum = 20) {
        const now = Date.now();
        for (const [key, attempt] of this.attempts) {
            if (attempt.until <= now) this.attempts.delete(key);
        }
        const attempt = this.attempts.get(address) || { count: 0, until: now + 60000 };
        if (++attempt.count > maximum) throw new AccountError('יותר מדי ניסיונות. נסו שוב בעוד דקה.');
        this.attempts.set(address, attempt);
    }

    checkName(data) {
        const error = registrationNameError(data?.username);
        if (error) throw new AccountError(error);
        return { available: !this.users.has(data.username.trim().toLowerCase()) };
    }

    checkEmailCapacity(email, excludeId) {
        if (!email) return;
        const count = [...this.users.values()].filter(user => user.id !== excludeId && typeof user.email === 'string' && user.email.trim().toLowerCase() === email).length;
        if (count >= 3) throw new AccountError('אפשר לרשום עד 3 חשבונות עם אותו אימייל. השתמשו באימייל אחר או השאירו את השדה ריק.');
    }

    async register(data) {
        const nameError = registrationNameError(data?.username);
        if (nameError) throw new AccountError(nameError);
        const { username, key, password } = this.credentials(data, 4);
        const dateError = birthDateError(data.birthDate);
        if (dateError) throw new AccountError(dateError);
        const consentError = registrationConsentError(data.legalConsent, data.birthDate);
        if (consentError) throw new AccountError(consentError);
        const email = data.email === undefined ? '' : data.email;
        if (emailError(email)) throw new AccountError(emailError(email));
        const normalizedEmail = email.trim().toLowerCase();
        this.checkEmailCapacity(normalizedEmail);
        const starterColor = data.starterColor ?? starterColors[0];
        const gender = data.gender ?? 'male';
        if (!['male', 'female'].includes(gender)) throw new AccountError('יש לבחור זכר או נקבה.');
        if (!starterColors.includes(starterColor)) throw new AccountError('יש לבחור אחד מארבעת צבעי הפתיחה.');
        if (this.users.has(key)) throw new AccountError('שם המשתמש כבר קיים. בחרו שם אחר.');
        const salt = randomBytes(16).toString('hex');
        const hash = (await deriveKey(password, salt, 64, hashOptions)).toString('hex');
        // Recheck after hashing so simultaneous registrations cannot share a name.
        if (this.users.has(key)) throw new AccountError('שם המשתמש כבר קיים. בחרו שם אחר.');
        const user = { id: randomUUID(), username, key, salt, hash, starterColor, gender, createdAt: new Date().toISOString(),
            birthDate: data.birthDate, profileDetailsVersion: 1, ...(normalizedEmail ? { email: normalizedEmail } : {}),
            legalConsent: { rulesAccepted: true, privacyAccepted: true,
                rulesVersion: legalVersions.rules, privacyVersion: legalVersions.privacy,
                acceptedAt: new Date().toISOString(), source: 'registration',
                guardianDeclared: isMinorBirthDate(data.birthDate),
                guardianVerification: isMinorBirthDate(data.birthDate) ? 'self-declared' : 'not-applicable' } };
        // Hashing yields to other registrations; enforce the cap again before saving.
        this.checkEmailCapacity(normalizedEmail);
        this.users.set(key, user);
        try {
            fs.mkdirSync(path.dirname(this.filename), { recursive: true });
            fs.writeFileSync(this.filename + '.tmp', JSON.stringify({ users: [...this.users.values()] }, null, 2));
            fs.renameSync(this.filename + '.tmp', this.filename);
        } catch (error) { this.users.delete(key); throw error; }
        return this.session(user);
    }

    async login(data) {
        const { key, password } = this.credentials(data);
        const user = this.users.get(key);
        const hash = await deriveKey(password, user?.salt || '0'.repeat(32), 64, hashOptions);
        if (!user || this.users.get(key)?.hash !== user.hash || !timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) {
            throw new AccountError('שם המשתמש או הסיסמה שגויים.');
        }
        return this.session(user);
    }

    session(user) {
        const token = randomBytes(32).toString('hex');
        const now = Date.now();
        for (const [key, session] of this.sessions) {
            if (session.expires <= now) this.sessions.delete(key);
        }
        this.sessions.set(token, { user, expires: now + 24 * 60 * 60 * 1000 });
        return { token, user: publicUser(user) };
    }

    authenticate(token) {
        if (typeof token !== 'string') return null;
        const session = this.sessions.get(token);
        if (!session || session.expires <= Date.now()) {
            this.sessions.delete(token);
            return null;
        }
        return publicUser(session.user);
    }

    logout(token) { this.sessions.delete(token); }

    setCharacterAge(actor, request) {
        if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
        if (!Number.isSafeInteger(request?.days) || request.days < 0 || request.days > 36500) {
            throw new AccountError('הגיל חייב להיות מספר ימים שלם בין 0 ל-36500.');
        }
        const target = this.findUser(request.username);
        if (!target || target.id !== request.userId) throw new AccountError('השחקן השתנה. פתחו את הכרטיס מחדש.');
        const saved = this.users.get(target.username.toLowerCase());
        const before = characterCreatedAt(saved);
        if (request.expectedCreatedAt !== before) throw new AccountError('גיל הדמות השתנה. פתחו את הכרטיס מחדש לפני עריכה.');
        const at = new Date().toISOString();
        const createdAt = new Date(Date.parse(at) - request.days * 86400000).toISOString();
        const history = Array.isArray(saved.ageChangeHistory) ? saved.ageChangeHistory : [];
        const next = { ...saved, createdAt, ageChangeHistory: [...history.slice(-99),
            { actorId: actor.id, actorName: actor.username, before, createdAt, days: request.days, at }] };
        this.persistUser(next);
        return publicUser(next);
    }

    listCharacterAges(actor) {
        if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
        // Match recentRegistrations: saved insertion order is registration
        // order, unlike createdAt which administrators can edit as an age.
        return [...this.users.values()].reverse().map(user => ({ id: user.id, username: user.username,
            createdAt: characterCreatedAt(user) }));
    }

    setCharacterAges(actor, request) {
        if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
        if (request?.confirmed !== true || !Number.isSafeInteger(request.days) || request.days < 0 || request.days > 36500
            || !Array.isArray(request.targets) || !request.targets.length || request.targets.length > this.users.size
            || request.targets.some(target => !target || typeof target.id !== 'string')
            || new Set(request.targets.map(target=>target.id)).size !== request.targets.length
            || typeof request.id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(request.id)) {
            throw new AccountError('בחרו שחקנים וגיל שלם בין 0 ל-36500 ימים ואשרו את השינוי.');
        }
        const signature=createHash('sha256').update(JSON.stringify({ days:request.days,
            targets:[...request.targets].sort((a,b)=>a.id.localeCompare(b.id)) })).digest('hex');
        for (const user of this.users.values()) {
            const previous = user.ageChangeHistory?.find(entry => entry.batchId === request.id);
            if (previous) {
                if(previous.batchSignature!==signature) throw new AccountError('פרטי הבקשה השתנו. פתחו את הרשימה מחדש.');
                return { count: previous.batchCount, createdAt: previous.createdAt, days:request.days, replayed: true };
            }
        }
        const usersById=new Map([...this.users.values()].map(user=>[user.id,user]));
        for(const target of request.targets) {
            const saved=usersById.get(target.id);
            if(!saved || target.createdAt!==characterCreatedAt(saved)) throw new AccountError('פרטי אחד השחקנים השתנו. רעננו את הרשימה ובחרו שוב.');
        }
        const at=new Date().toISOString(), createdAt = new Date(Date.parse(at)-request.days*86400000).toISOString();
        const count = request.targets.length, selected=new Set(request.targets.map(target=>target.id));
        const next = [...this.users.values()].map(user => !selected.has(user.id) ? user : ({ ...user, createdAt,
            ageChangeHistory: [...(user.ageChangeHistory || []).slice(-99), {
                actorId: actor.id, actorName: actor.username, before: characterCreatedAt(user),
                createdAt, days: request.days, at, batchId: request.id, batchCount: count, batchSignature:signature
            }] }));
        // One atomic replacement prevents partially resetting the account list.
        fs.mkdirSync(path.dirname(this.filename), { recursive: true });
        fs.writeFileSync(this.filename + '.tmp', JSON.stringify({ users: next }, null, 2));
        fs.renameSync(this.filename + '.tmp', this.filename);
        this.users = new Map(next.map(user => [user.key, user]));
        for (const session of this.sessions.values()) session.user = this.users.get(session.user.key) || session.user;
        return { count, createdAt, userIds:[...selected], days:request.days, replayed: false };
    }

    setGender(token, data) {
        const user = this.authenticate(token);
        if (!user) throw new AccountError('יש להתחבר שוב.');
        if (!['male', 'female'].includes(data?.gender)) throw new AccountError('יש לבחור זכר או נקבה.');
        const saved = this.users.get(user.username.toLowerCase());
        if (saved.gender !== data.gender) this.persistUser({ ...saved, gender: data.gender });
        return this.authenticate(token);
    }

    profileDetails(token) {
        const user = this.authenticate(token);
        if (!user) throw new AccountError('יש להתחבר שוב.');
        const saved = this.users.get(user.username.toLowerCase());
        return { birthDate: saved.birthDate || '', email: saved.email || '' };
    }

    recoveryEmail(token) {
        const user = this.authenticate(token);
        if (!user) throw new AccountError('יש להתחבר שוב.');
        const saved = this.users.get(user.username.toLowerCase());
        return { email: saved.email || '', locked: Boolean(saved.email) };
    }

    setRecoveryEmail(token, data) {
        const user = this.authenticate(token);
        if (!user) throw new AccountError('יש להתחבר שוב.');
        const saved = this.users.get(user.username.toLowerCase());
        const error = emailError(data?.email);
        if (error || !data.email.trim()) throw new AccountError(error || 'יש להזין כתובת אימייל.');
        const email = data.email.trim().toLowerCase();
        if (saved.email) {
            if (saved.email !== email) throw new AccountError('לא ניתן להחליף אימייל לאחר השמירה. להחלפה יש לפנות להנהלת איגלו.');
            return this.recoveryEmail(token);
        }
        this.checkEmailCapacity(email, user.id);
        this.persistUser({ ...saved, email });
        return { email, locked: true };
    }

    completeProfile(token, data) {
        const user = this.authenticate(token);
        if (!user) throw new AccountError('יש להתחבר שוב.');
        const saved = this.users.get(user.username.toLowerCase());
        if (!user.needsProfile) return publicUser(saved);
        const error = birthDateError(data?.birthDate) || emailError(data?.email ?? '');
        if (error) throw new AccountError(error);
        const email = (data.email || '').trim().toLowerCase();
        if (saved.email && saved.email !== email) throw new AccountError('לא ניתן להחליף אימייל לאחר השמירה. להחלפה יש לפנות להנהלת איגלו.');
        this.checkEmailCapacity(email, user.id);
        const next = { ...saved, birthDate: data.birthDate, profileDetailsVersion: 1 };
        if (email) next.email = email; else delete next.email;
        this.persistUser(next);
        return publicUser(next);
    }

    recoverDeletion(inventories) {
        const journal = this.filename + '.deletion.json';
        if (!fs.existsSync(journal)) return;
        const { id } = JSON.parse(fs.readFileSync(journal, 'utf8'));
        const filename = inventories.filename({ id }), staged = filename + '.deleting';
        if (fs.existsSync(staged)) {
            if ([...this.users.values()].some(user => user.id === id)) fs.renameSync(staged, filename);
            else fs.unlinkSync(staged);
        }
        inventories.profiles.delete(id);
        fs.unlinkSync(journal);
    }

    deleteUser(actor, target, request, inventories) {
        if (!actor?.isAdmin || !target || target.isAdmin || actor.id === target.id) throw new AccountError('ניתן למחוק שחקן רגיל או מפקח בלבד, באמצעות מנהל.');
        if (request?.userId !== target.id || typeof request.confirmUsername !== 'string'
            || request.confirmUsername.trim().toLowerCase() !== target.username.toLowerCase()) throw new AccountError('יש לאשר את שם השחקן המדויק.');
        this.recoverDeletion(inventories);
        const original = fs.readFileSync(this.filename);
        const filename = inventories.filename(target), staged = filename + '.deleting';
        const journal = this.filename + '.deletion.json';
        fs.writeFileSync(journal, JSON.stringify({ id: target.id }));
        let committed = false;
        try {
            if (fs.existsSync(filename)) fs.renameSync(filename, staged);
            fs.writeFileSync(this.filename + '.tmp', JSON.stringify({ users: [...this.users.values()].filter(user => user.id !== target.id) }, null, 2));
            fs.renameSync(this.filename + '.tmp', this.filename);
            committed = true;
            fs.rmSync(filename + '.tmp', { force: true });
            if (fs.existsSync(staged)) fs.unlinkSync(staged);
        } catch (error) {
            if (committed) { fs.writeFileSync(this.filename + '.tmp', original); fs.renameSync(this.filename + '.tmp', this.filename); }
            if (fs.existsSync(staged)) fs.renameSync(staged, filename);
            fs.unlinkSync(journal);
            throw error;
        }
        this.users.delete(target.username.toLowerCase());
        inventories.profiles.delete(target.id);
        this.revokeUserSessions(target.id);
        for (const map of [this.recovery.challenges, this.recovery.grants]) for (const [id, entry] of map) if (entry.userId === target.id) map.delete(id);
        fs.unlinkSync(journal);
    }

    async replacePassword(userId, expectedHash, password) {
        if (this.passwordChanges.has(userId)) throw new AccountError('מתבצע כבר עדכון סיסמה. נסו שוב.');
        this.passwordChanges.add(userId);
        try {
            const salt = randomBytes(16).toString('hex');
            const hash = (await deriveKey(password, salt, 64, hashOptions)).toString('hex');
            const user = [...this.users.values()].find(user => user.id === userId);
            if (!user || user.hash !== expectedHash) throw new AccountError('בקשת השחזור אינה תקפה. בקשו קוד חדש.');
            this.persistUser({ ...user, salt, hash });
            this.revokeUserSessions(userId);
            this.onPasswordReset?.(userId);
        } finally { this.passwordChanges.delete(userId); }
    }

    persistUser(next) {
        fs.mkdirSync(path.dirname(this.filename), { recursive: true });
        fs.writeFileSync(this.filename + '.tmp', JSON.stringify({ users: [...this.users.values()].map(user => user.id === next.id ? next : user) }, null, 2));
        fs.renameSync(this.filename + '.tmp', this.filename);
        this.users.set(next.key, next);
        for (const session of this.sessions.values()) if (session.user.id === next.id) session.user = next;
    }

    setModerator(actor, target, enabled) {
        if (!actor?.isAdmin || !target || target.isAdmin || actor.id === target.id || typeof enabled !== 'boolean') {
            throw new AccountError('רק מנהל יכול לשנות הרשאות מפקח של שחקן רגיל.');
        }
        const key = target.username.normalize('NFKC').toLowerCase();
        const saved = this.users.get(key);
        if (!saved) throw new AccountError('השחקן לא נמצא.');
        this.persistUser({ ...saved, moderator: enabled, staffRoleHistory: [...(saved.staffRoleHistory || []),
            { actorId: actor.id, actorName: actor.username, moderator: enabled, at: Date.now() }] });
        return this.findUser(target.username);
    }

    activateAdmin(token, secret) {
        const identity = this.authenticate(token);
        if (identity?.isAdmin) return identity;
        if (!identity?.canActivateAdmin || typeof secret !== 'string' || secret.length > 256) {
            throw new AccountError('לא ניתן להפעיל הרשאת מנהל עבור החשבון הזה.');
        }
        this.limit(`admin-activation:${identity.id}`);
        const expected = createHash('sha256').update(process.env.VW_BOOTSTRAP_ADMIN_SECRET).digest();
        const received = createHash('sha256').update(secret).digest();
        if (!timingSafeEqual(expected, received)) throw new AccountError('קוד ההפעלה אינו נכון.');
        const key = identity.username.normalize('NFKC').toLowerCase();
        const next = { ...this.users.get(key), bootstrapAdminHash: expected.toString('hex') };
        // Publish the role only after the account file has been replaced successfully.
        this.persistUser(next);
        return publicUser(next);
    }

    revokeUserSessions(userId) {
        for (const [token, session] of this.sessions) {
            if (session.user.id === userId) this.sessions.delete(token);
        }
    }

    recentRegistrations() {
        // Accounts are persisted in registration order; profile updates retain it.
        return [...this.users.values()].slice(-40).reverse().map(user => user.username);
    }

    findUser(username) {
        if (typeof username !== 'string') return null;
        const user = this.users.get(username.normalize('NFKC').trim().toLowerCase());
        return user ? publicUser(user) : null;
    }
}

function handleAccountSocket(socket, accounts, inventoryForUser = () => undefined, accessForUser = () => undefined) {
    for (const action of ['profileDetails', 'completeProfile']) {
        socket.on(`auth:${action}`, (data, reply) => {
            if (typeof reply !== 'function') return;
            try {
                accounts.limit(`profile:${socket.data?.clientIp || socket.handshake.address}`);
                if (action === 'profileDetails') { reply({ ok: true, ...accounts.profileDetails(data?.token) }); return; }
                const user = accounts.completeProfile(data?.token, data);
                reply({ ok: true, token: data.token, user, inventory: inventoryForUser(user), access: accessForUser(user) });
            } catch (error) { reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לשמור את הפרטים. נסו שוב.' }); }
        });
    }
    socket.on('auth:checkName', (data, reply) => {
        if (typeof reply !== 'function') return;
        try {
            accounts.limit(`name:${socket.data?.clientIp || socket.handshake.address}`, 60);
            reply({ ok: true, ...accounts.checkName(data) });
        } catch (error) {
            reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לבדוק את השם כרגע.' });
        }
    });
    for (const [action, method] of [['recoveryRequest', 'request'], ['recoveryVerify', 'verify'], ['recoveryComplete', 'complete']]) {
        socket.on(`auth:${action}`, async (data, reply) => {
            if (typeof reply !== 'function') return;
            try {
                const result = await accounts.recovery[method](data, socket.data?.clientIp || socket.handshake.address);
                reply({ ok: true, ...result });
            } catch (error) {
                reply({ ok: false, error: error instanceof RecoveryError || error instanceof AccountError
                    ? error.message : 'לא ניתן להשלים את שחזור הסיסמה כרגע. נסו שוב.' });
            }
        });
    }
    for (const action of ['register', 'login']) {
        socket.on(`auth:${action}`, async (data, reply) => {
            if (typeof reply !== 'function') return;
            try {
                accounts.limit(socket.data?.clientIp || socket.handshake.address);
                const result = await accounts[action](data);
                reply({ ok: true, ...result, inventory: inventoryForUser(result.user), access: accessForUser(result.user) });
            } catch (error) {
                if (!(error instanceof AccountError)) console.error('Account operation failed:', error.code || error.name);
                reply({ ok: false, error: error instanceof AccountError ? error.message : 'אירעה תקלה בשמירת החשבון. נסו שוב.' });
            }
        });
    }
    socket.on('auth:resume', (token, reply) => {
        if (typeof reply !== 'function') return;
        const user = accounts.authenticate(token);
        if (!user) { reply({ ok: false, error: 'החיבור פג. יש להתחבר שוב.' }); return; }
        try { reply({ ok: true, token, user, inventory: inventoryForUser(user), access: accessForUser(user) }); }
        catch (error) { reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לטעון את תיק החפצים. נסו שוב.' }); }
    });
}

module.exports = { Accounts, AccountError, handleAccountSocket };
