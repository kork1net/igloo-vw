const { randomBytes, randomInt, createHash, createHmac, timingSafeEqual } = require('node:crypto');
const { emailError } = require('../shared/registration-profile.js');
const { createRecoveryMailer } = require('./recovery-email.cjs');
class RecoveryError extends Error {}
const invalidCode = 'הקוד אינו תקין או שפג תוקפו. אפשר לבקש קוד חדש.';
const digest = value => createHash('sha256').update(value).digest('hex');

class AccountRecovery {
    constructor(accounts, { mailer = createRecoveryMailer(), clock = Date.now } = {}) {
        this.accounts = accounts; this.mailer = mailer; this.now = clock;
        this.secret = randomBytes(32);
        this.challenges = new Map(); this.grants = new Map(); this.limits = new Map();
    }
    prune() {
        const now = this.now();
        for (const map of [this.challenges, this.grants, this.limits]) {
            for (const [key, value] of map) if (value.expires <= now) map.delete(key);
        }
    }
    limit(key, count, duration) {
        if (!this.limits.has(key) && this.limits.size >= 30000) throw new RecoveryError('השירות עמוס כרגע. נסו שוב מאוחר יותר.');
        const entry = this.limits.get(key) || { count: 0, expires: this.now() + duration };
        if (entry.count >= count) throw new RecoveryError(`נשלחו יותר מדי בקשות שחזור. נסו שוב בעוד ${Math.max(1, Math.ceil((entry.expires - this.now()) / 1000))} שניות.`);
        entry.count++; this.limits.set(key, entry);
    }
    request(data, address) {
        this.prune();
        if (!this.mailer.enabled) throw new RecoveryError('שחזור באמצעות אימייל עדיין אינו זמין. אפשר לפנות להנהלת איגלו.');
        const username = typeof data?.username === 'string' ? data.username.normalize('NFKC').trim().toLowerCase() : '';
        const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
        if (!username || username.length > 40 || !email || emailError(email)) throw new RecoveryError('יש להזין שם משתמש וכתובת אימייל תקינה.');
        const pair = digest(username + '\n' + email);
        if (this.challenges.size + this.grants.size >= 10000 || this.limits.size >= 30000) throw new RecoveryError('השירות עמוס כרגע. נסו שוב מאוחר יותר.');
        const budgets = [[`pair:cooldown:${pair}`, 1, 90000], [`ip:request:${address}`, 60, 15 * 60000],
            [`pair:burst:${pair}`, 10, 60000], [`pair:request:${pair}`, 30, 60 * 60000],
            [`email:request:${digest(email)}`, 60, 60 * 60000], ['global:request', 120, 60000]];
        // Check every budget before counting the request. Rejected retries must
        // not consume another budget or extend the waiting period.
        for (const [key, count] of budgets) {
            const entry = this.limits.get(key);
            if (entry?.count >= count) {
                const seconds = Math.max(1, Math.ceil((entry.expires - this.now()) / 1000));
                throw new RecoveryError(key.startsWith('pair:cooldown:')
                    ? `יש להמתין עוד ${seconds} שניות לפני שליחת קוד חדש.`
                    : `נשלחו יותר מדי קודי אימות. נסו שוב בעוד ${seconds} שניות.`);
            }
        }
        for (const [key, count, duration] of budgets) this.limit(key, count, duration);
        for (const [id, entry] of this.challenges) if (entry.pair === pair) this.challenges.delete(id);
        const user = this.accounts.users.get(username);
        const matched = user?.email === email;
        const id = randomBytes(32).toString('hex');
        const code = String(randomInt(0, 1000000)).padStart(6, '0');
        const entry = { pair, userId: matched ? user.id : null, passwordHash: matched ? user.hash : null,
            codeHash: createHmac('sha256', this.secret).update(id + ':' + code).digest(), attempts: 0, expires: this.now() + 10 * 60000 };
        this.challenges.set(id, entry);
        // Respond identically and without waiting for email delivery, whether or
        // not the supplied account/email pair exists. Never return or log a code.
        if (matched) {
            this.delivery = Promise.resolve().then(() => this.mailer.send({ email, code, id })).catch(() => {
                if (this.challenges.get(id) === entry) this.challenges.delete(id);
                console.error('Recovery email delivery failed');
            });
        }
        return { challengeId: id, retryAfterSeconds: 90, message: 'אם הפרטים תואמים לחשבון עם אימייל, יישלח אליו קוד אימות. בדקו גם בדואר הזבל והשתמשו בקוד האחרון שנשלח.' };
    }
    verify(data, address) {
        this.prune(); this.limit(`ip:verify:${address}`, 30, 15 * 60000);
        const entry = this.challenges.get(data?.challengeId);
        if (!entry) throw new RecoveryError(invalidCode);
        entry.attempts++;
        const code = typeof data.code === 'string' && /^\d{6}$/.test(data.code) ? data.code : '';
        const hash = createHmac('sha256', this.secret).update(data.challengeId + ':' + code).digest();
        if (entry.attempts >= 5) this.challenges.delete(data.challengeId);
        if (!entry.userId || !code || !timingSafeEqual(hash, entry.codeHash)) throw new RecoveryError(invalidCode);
        this.challenges.delete(data.challengeId);
        const resetToken = randomBytes(32).toString('hex');
        this.grants.set(digest(resetToken), { userId: entry.userId, passwordHash: entry.passwordHash, expires: this.now() + 5 * 60000 });
        return { resetToken };
    }
    async complete(data, address) {
        this.prune(); this.limit(`ip:complete:${address}`, 10, 15 * 60000);
        if (typeof data?.resetToken !== 'string' || !/^[a-f0-9]{64}$/.test(data.resetToken)) throw new RecoveryError(invalidCode);
        const key = digest(data.resetToken), grant = this.grants.get(key);
        if (!grant) throw new RecoveryError(invalidCode);
        if (typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 128) throw new RecoveryError('הסיסמה צריכה להכיל 8-128 תווים.');
        if (data.password !== data.confirm) throw new RecoveryError('הסיסמאות אינן תואמות.');
        this.grants.delete(key);
        await this.accounts.replacePassword(grant.userId, grant.passwordHash, data.password);
        for (const map of [this.challenges, this.grants]) for (const [id, entry] of map) if (entry.userId === grant.userId) map.delete(id);
        return { message: 'הסיסמה עודכנה. אפשר להתחבר עם הסיסמה החדשה.' };
    }
}
module.exports = { AccountRecovery, RecoveryError };
