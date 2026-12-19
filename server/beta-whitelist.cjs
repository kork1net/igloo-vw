const fs = require('node:fs');
const path = require('node:path');

const waitingMessage = 'החשבון שלכם נוצר! איגלו נמצא כרגע בבטא סגורה. הכניסה תתאפשר לאחר אישור הצוות.';

class BetaWhitelist {
    constructor(filename, { enabled = true, now = Date.now } = {}) {
        this.filename = filename; this.now = now;
        this.data = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8'))
            : { enabled, users: [] };
        if (typeof this.data.enabled !== 'boolean' || !Array.isArray(this.data.users)) throw Error('Invalid beta whitelist');
        if (!fs.existsSync(filename)) this.save(this.data);
    }
    save(next) {
        fs.mkdirSync(path.dirname(this.filename), { recursive: true });
        fs.writeFileSync(this.filename + '.tmp', JSON.stringify(next, null, 2));
        fs.renameSync(this.filename + '.tmp', this.filename);
        this.data = next;
    }
    access(user) {
        const allowed = Boolean(user && (user.isAdmin || !this.data.enabled || this.data.users.some(entry => entry.id === user.id)));
        return { enabled: this.data.enabled, allowed, message: allowed ? '' : waitingMessage };
    }
    list(actor) {
        if (!actor?.isAdmin) throw Error('ניהול רשימת הבטא זמין למנהלים בלבד.');
        return { enabled: this.data.enabled, users: [...this.data.users].sort((a, b) => a.username.localeCompare(b.username, 'he')) };
    }
    update(actor, request, findUser) {
        this.list(actor);
        if (request?.action === 'setEnabled' && typeof request.enabled === 'boolean') {
            this.save({ ...this.data, enabled: request.enabled });
        } else if (['add', 'remove'].includes(request?.action)) {
            const target = findUser(request.username);
            if (!target) throw Error('המשתמש לא נמצא. יש ליצור חשבון לפני שמוסיפים אותו לרשימה.');
            const users = this.data.users.filter(entry => entry.id !== target.id);
            if (request.action === 'add') users.push({ id: target.id, username: target.username,
                approvedBy: actor.username, approvedAt: this.now() });
            this.save({ ...this.data, users });
        } else throw Error('פעולה לא תקינה.');
        return this.list(actor);
    }
}
module.exports = { BetaWhitelist, waitingMessage };
