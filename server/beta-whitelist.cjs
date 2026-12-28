const fs = require('node:fs');
const path = require('node:path');

const waitingMessage = 'החשבון שלכם נוצר! איגלו נמצא כרגע בבטא סגורה. הכניסה תתאפשר לאחר אישור הצוות.';

class BetaWhitelist {
    constructor(filename, { enabled = true, maintenance = false, now = Date.now } = {}) {
        this.filename = filename; this.now = now;
        this.data = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8'))
            : { enabled, users: [] };
        if (typeof this.data.enabled !== 'boolean' || !Array.isArray(this.data.users)) throw Error('Invalid beta whitelist');
        this.data.requests ||= [];
        // Apply this release's update lock once, including existing installations.
        // An administrator's choice survives subsequent restarts and deployments.
        if (this.data.updateModeVersion !== 2) {
            this.save({ ...this.data, updateModeVersion: 2, maintenance });
        }
        if (!fs.existsSync(filename)) this.save(this.data);
    }
    save(next) {
        fs.mkdirSync(path.dirname(this.filename), { recursive: true });
        fs.writeFileSync(this.filename + '.tmp', JSON.stringify(next, null, 2));
        fs.renameSync(this.filename + '.tmp', this.filename);
        this.data = next;
    }
    access(user) {
        if (this.data.maintenance && !user?.isAdmin) return {
            enabled: this.data.enabled, maintenance: true, allowed: false,
            message: 'המשחק במצב עדכון - נסו שוב בדקות הקרובות.'
        };
        const allowed = Boolean(user && (user.isAdmin || !this.data.enabled || this.data.users.some(entry => entry.id === user.id)));
        const request = this.data.requests.find(entry => entry.id === user?.id);
        const retryAt = request?.status === 'declined' ? request.reviewedAt + 86400000 : null;
        return { enabled: this.data.enabled, allowed, requestStatus: request?.status || null, retryAt,
            message: allowed ? '' : request?.status === 'pending' ? 'בקשת הכניסה לבטא נשלחה וממתינה לאישור מנהל.'
                : request?.status === 'declined' ? 'בקשת הכניסה לא אושרה כרגע. ניתן לשלוח בקשה נוספת כעבור 24 שעות מההחלטה.' : waitingMessage };
    }
    requestEntry(user) {
        if (!user?.id) throw Error('יש להתחבר לחשבון כדי לשלוח בקשה.');
        const access = this.access(user);
        if (access.maintenance) return access;
        if (access.allowed || access.requestStatus === 'pending') return access;
        if (access.retryAt > this.now()) throw Error('כבר נשלחה בקשה שנבדקה. ניתן לבקש שוב כעבור 24 שעות מההחלטה.');
        this.save({ ...this.data, requests: [...this.data.requests.filter(entry => entry.id !== user.id),
            { id: user.id, username: user.username, status: 'pending', requestedAt: this.now() }] });
        return this.access(user);
    }
    list(actor) {
        if (!actor?.isAdmin) throw Error('ניהול רשימת הבטא זמין למנהלים בלבד.');
        return { enabled: this.data.enabled, maintenance: this.data.maintenance, users: [...this.data.users].sort((a, b) => a.username.localeCompare(b.username, 'he')),
            requests: this.data.requests.filter(entry => entry.status === 'pending').sort((a, b) => a.requestedAt - b.requestedAt) };
    }
    update(actor, request, findUser) {
        this.list(actor);
        if (request?.action === 'setMaintenance' && typeof request.enabled === 'boolean') {
            this.save({ ...this.data, maintenance: request.enabled });
        } else if (request?.action === 'setEnabled' && typeof request.enabled === 'boolean') {
            this.save({ ...this.data, enabled: request.enabled });
        } else if (['add', 'remove', 'decline'].includes(request?.action)) {
            const target = findUser(request.username);
            if (!target) throw Error('המשתמש לא נמצא. יש ליצור חשבון לפני שמוסיפים אותו לרשימה.');
            if (request.action === 'decline') {
                if (!this.data.requests.some(entry => entry.id === target.id && entry.status === 'pending')) throw Error('הבקשה כבר טופלה.');
                this.save({ ...this.data, requests: this.data.requests.map(entry => entry.id === target.id
                    ? { ...entry, status: 'declined', reviewedAt: this.now(), reviewedBy: actor.username } : entry) });
                return this.list(actor);
            }
            const users = this.data.users.filter(entry => entry.id !== target.id);
            if (request.action === 'add') users.push({ id: target.id, username: target.username,
                approvedBy: actor.username, approvedAt: this.now() });
            this.save({ ...this.data, users, requests: request.action === 'add'
                ? this.data.requests.filter(entry => entry.id !== target.id) : this.data.requests });
        } else throw Error('פעולה לא תקינה.');
        return this.list(actor);
    }
}
module.exports = { BetaWhitelist, waitingMessage };
