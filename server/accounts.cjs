const fs = require('node:fs');
const path = require('node:path');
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
        isAdmin, isModerator, role: isAdmin ? 'admin' : isModerator ? 'moderator' : 'player',
        canActivateAdmin: process.env.NODE_ENV === 'production' && eligible && !isAdmin };
}

class AccountError extends Error {}

class Accounts {
    constructor(filename = path.join(__dirname, 'data/accounts.json')) {
        this.filename = filename;
        this.users = new Map();
        this.sessions = new Map();
        this.attempts = new Map();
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

    limit(address) {
        const now = Date.now();
        for (const [key, attempt] of this.attempts) {
            if (attempt.until <= now) this.attempts.delete(key);
        }
        const attempt = this.attempts.get(address) || { count: 0, until: now + 60000 };
        if (++attempt.count > 20) throw new AccountError('יותר מדי ניסיונות. נסו שוב בעוד דקה.');
        this.attempts.set(address, attempt);
    }

    async register(data) {
        if (typeof data?.username === 'string' && !/^[A-Za-zא-ת0-9]+$/u.test(data.username.trim())) {
            throw new AccountError('שם המשתמש יכול להכיל אותיות בעברית ובאנגלית בלבד וספרות, ללא מקפים או סימנים.');
        }
        const { username, key, password } = this.credentials(data, 4);
        const starterColor = data.starterColor ?? starterColors[0];
        const gender = data.gender ?? 'male';
        if (!['male', 'female'].includes(gender)) throw new AccountError('יש לבחור זכר או נקבה.');
        if (!starterColors.includes(starterColor)) throw new AccountError('יש לבחור אחד מארבעת צבעי הפתיחה.');
        if (this.users.has(key)) throw new AccountError('שם המשתמש כבר קיים. בחרו שם אחר.');
        const salt = randomBytes(16).toString('hex');
        const hash = (await deriveKey(password, salt, 64, hashOptions)).toString('hex');
        // Recheck after hashing so simultaneous registrations cannot share a name.
        if (this.users.has(key)) throw new AccountError('שם המשתמש כבר קיים. בחרו שם אחר.');
        const user = { id: randomUUID(), username, key, salt, hash, starterColor, gender };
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
        if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) {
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
        return [...this.users.values()].slice(-20).reverse().map(user => user.username);
    }

    findUser(username) {
        if (typeof username !== 'string') return null;
        const user = this.users.get(username.normalize('NFKC').trim().toLowerCase());
        return user ? publicUser(user) : null;
    }
}

function handleAccountSocket(socket, accounts, inventoryForUser = () => undefined, accessForUser = () => undefined) {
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
