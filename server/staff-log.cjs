const fs = require('node:fs');
const path = require('node:path');
const retentionMs = 12 * 60 * 60 * 1000;
const maxEntries = 20000;

class StaffLog {
    constructor(filename, now = Date.now) {
        this.filename = filename; this.now = now; this.timer = null;
        const saved = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8')) : {};
        this.entries = saved.entries || []; this.serial = saved.serial || 0;
        if (this.prune()) this.schedule();
        this.cleanup = setInterval(() => { if (this.prune()) this.schedule(); }, 60000);
        this.cleanup.unref?.();
    }
    prune() {
        const length = this.entries.length;
        this.entries = this.entries.filter(entry => entry.at > this.now() - retentionMs).slice(-maxEntries);
        return length !== this.entries.length;
    }
    record(type, user, room, text) {
        if (!['chat', 'join', 'leave'].includes(type)) return;
        this.entries.push({ id: ++this.serial, at: this.now(), type, username: user.username,
            room, ...(type === 'chat' ? { text } : {}) });
        this.prune(); this.schedule();
    }
    list(actor, before) {
        if (!actor?.isAdmin && !actor?.isModerator) throw Error('הפעולה זמינה לצוות בלבד.');
        if (before !== undefined && (!Number.isSafeInteger(before) || before < 1)) throw Error('עמוד לא תקין.');
        if (this.prune()) this.schedule();
        const entries = this.entries.filter(entry => before === undefined || entry.id < before);
        return { entries: entries.slice(-200).reverse(), hasMore: entries.length > 200, retentionHours: retentionMs / 3600000 };
    }
    schedule() {
        if (this.timer) return;
        this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 1000);
        this.timer.unref?.();
    }
    flush() {
        this.prune();
        try {
            fs.mkdirSync(path.dirname(this.filename), { recursive: true });
            fs.writeFileSync(this.filename + '.tmp', JSON.stringify({ serial: this.serial, entries: this.entries }));
            fs.renameSync(this.filename + '.tmp', this.filename);
        } catch (error) { console.error('Staff log save failed:', error.code || error.name); }
    }
    close() { clearInterval(this.cleanup); clearTimeout(this.timer); this.flush(); }
}
module.exports = { StaffLog, retentionMs, maxEntries };
