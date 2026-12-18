const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const config = require('../shared/moderation.json');
const { containsProfanity } = require('./chat-filter.cjs');
const staff = user => user?.isAdmin === true || user?.isModerator === true;
const level = user => user?.isAdmin ? 2 : user?.isModerator ? 1 : 0;
const active = (until, now) => until === -1 || until > now;
const reportDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit'
});

class Moderation {
    constructor(filename = path.join(__dirname, 'data/moderation.json'), now = Date.now) {
        this.filename = filename; this.now = now;
        this.data = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8'))
            : { reports: [], sanctions: {}, actions: [] };
        this.reportTimes = new Map(); this.chatTimes = new Map(); this.messages = [];
    }
    save(next) {
        fs.mkdirSync(path.dirname(this.filename), { recursive: true });
        fs.writeFileSync(this.filename + '.tmp', JSON.stringify(next, null, 2));
        fs.renameSync(this.filename + '.tmp', this.filename);
        this.data = next;
    }
    banMessage(id) {
        const sanction = this.data.sanctions[id];
        if (!active(sanction?.banUntil, this.now())) return null;
        return sanction.banUntil === -1 ? 'החשבון מורחק מהמשחק ללא הגבלת זמן.'
            : `החשבון מורחק עד ${new Date(sanction.banUntil).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}.`;
    }
    chat(user, room, message) {
        if (this.banMessage(user.id)) throw Error(this.banMessage(user.id));
        const sanction = this.data.sanctions[user.id];
        if (active(sanction?.muteUntil, this.now())) throw Error('הצ׳אט שלכם מושתק כרגע.');
        if (typeof message !== 'string' || !message.trim()) throw Error('ההודעה ריקה.');
        const text = message.trim().slice(0, 100);
        if (containsProfanity(text)) throw Error('ההודעה מכילה מילים שאינן מתאימות לצ׳אט. נסו לנסח אותה אחרת.');
        if (this.now() - (this.chatTimes.get(user.id) ?? -Infinity) < 500) throw Error('חכו רגע בין הודעות.');
        this.chatTimes.set(user.id, this.now());
        this.messages = [...this.messages.filter(entry => entry.at > this.now() - 300000),
            { userId: user.id, username: user.username, room, text, at: this.now() }].slice(-200);
        return text;
    }
    report(reporter, target, room, request) {
        if (!target || reporter.id === target.id || !config.reasons.some(reason => reason.id === request?.reason)
            || typeof request.details !== 'string' || request.details.length > 1000 || !request.details.trim()) throw Error('בחרו סיבה והוסיפו תיאור קצר.');
        const now = this.now();
        const day = reportDay.format(now);
        const dailyTargets = new Set(this.data.reports
            .filter(report => report.reporterId === reporter.id && reportDay.format(report.createdAt) === day)
            .map(report => report.targetId));
        if (dailyTargets.has(target.id)) throw Error('כבר דיווחתם על השחקן הזה היום. אפשר לדווח עליו שוב מחר.');
        if (dailyTargets.size >= 10) throw Error('אפשר לדווח על עד 10 שחקנים ביום. תוכלו לשלוח דיווחים נוספים מחר.');
        if (this.now() - (this.reportTimes.get(reporter.id) ?? -Infinity) < 60000) throw Error('אפשר לשלוח דיווח נוסף בעוד דקה.');
        const report = { id: randomUUID(), reporterId: reporter.id, reporterName: reporter.username,
            targetId: target.id, targetName: target.username, room, reason: request.reason,
            details: request.details.trim(), createdAt: this.now(), status: 'open',
            context: this.messages.filter(entry => entry.room === room && entry.at > this.now() - 300000).slice(-15) };
        this.save({ ...this.data, reports: [...this.data.reports, report] });
        this.reportTimes.set(reporter.id, this.now()); return report.id;
    }
    inbox(user) {
        if (!staff(user)) throw Error('הגישה זמינה לצוות בלבד.');
        return { reports: [...this.data.reports.filter(report => report.status === 'open').reverse(),
            ...this.data.reports.filter(report => report.status !== 'open').slice(-50).reverse()],
            openCount: this.data.reports.filter(report => report.status === 'open').length,
            actions: this.data.actions.slice(-100).reverse(), sanctions: this.data.sanctions };
    }
    resolve(user, id) {
        if (!staff(user)) throw Error('הגישה זמינה לצוות בלבד.');
        if (!this.data.reports.some(report => report.id === id)) throw Error('הדיווח לא נמצא.');
        this.save({ ...this.data, reports: this.data.reports.map(report => report.id === id
            ? { ...report, status: 'resolved', resolvedBy: user.username, resolvedAt: this.now() } : report) });
    }
    sanction(actor, target, request) {
        if (!staff(actor) || !target || actor.id === target.id || level(actor) <= level(target)) throw Error('אין לכם הרשאה לטפל בשחקן הזה.');
        const { action, minutes, reason } = request || {};
        if (!['mute', 'unmute', 'ban', 'unban'].includes(action) || typeof reason !== 'string'
            || !reason.trim() || reason.length > 300) throw Error('בחרו פעולה והזינו סיבה.');
        if (['mute', 'ban'].includes(action) && (!config.durations.some(duration => duration.minutes === minutes)
            || (minutes === 0 && !actor.isAdmin))) throw Error('בחרו משך זמן תקין.');
        const until = action.startsWith('un') ? 0 : minutes === 0 ? -1 : this.now() + minutes * 60000;
        const record = { ...(this.data.sanctions[target.id] || {}),
            [action.includes('mute') ? 'muteUntil' : 'banUntil']: until };
        const audit = { id: randomUUID(), actor: actor.username, actorId: actor.id, target: target.username,
            targetId: target.id, action, until, reason: reason.trim(), at: this.now() };
        this.save({ ...this.data, sanctions: { ...this.data.sanctions, [target.id]: record },
            actions: [...this.data.actions, audit] });
        return record;
    }
}
module.exports = { Moderation, staff };
