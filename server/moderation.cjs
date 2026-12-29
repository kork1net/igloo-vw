const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomBytes, createHmac } = require('node:crypto');
const { normalizeIp } = require('./client-ip.cjs');
const config = require('../shared/moderation.json');
const { containsProfanity } = require('./chat-filter.cjs');
const { inappropriateChatError } = require('../shared/profanity-filter.js');
const { isAllowedChatText, chatTextError } = require('../shared/chat-text.js');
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
        this.data = { ...this.data, networkKey: this.data.networkKey || randomBytes(32).toString('hex'),
            networks: this.data.networks || {}, networkBans: this.data.networkBans || {} };
        this.reportTimes = new Map(); this.chatActivity = new Map(); this.messages = [];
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
    muteMessage(id) {
        const until = this.data.sanctions[id]?.muteUntil, now = this.now();
        if (!active(until, now)) return null;
        if (until === -1) return 'הצאט שלך הושתק ללא הגבלת זמן.';
        let remaining = Math.ceil((until - now) / 1000);
        const parts = [];
        for (const [seconds, one, two, plural] of [
            [86400, 'יום אחד', 'יומיים', 'ימים'], [3600, 'שעה אחת', 'שעתיים', 'שעות'],
            [60, 'דקה אחת', 'שתי דקות', 'דקות'], [1, 'שנייה אחת', 'שתי שניות', 'שניות']
        ]) {
            const count = Math.floor(remaining / seconds); remaining %= seconds;
            if (count) parts.push(count === 1 ? one : count === 2 ? two : `${count} ${plural}`);
        }
        return `הצאט שלך הושתק ל-${parts.join(' ו-')}.`;
    }
    networkHash(address) {
        const ip = normalizeIp(address);
        return ip ? createHmac('sha256', this.data.networkKey).update(ip).digest('hex') : null;
    }
    networkBanMessage(address) {
        const key = this.networkHash(address);
        return key && this.data.networkBans[key] ? 'הגישה למשחק מהרשת הזו נחסמה. ניתן לפנות לצוות לבירור.' : null;
    }
    rememberNetwork(userId, address) {
        const key = this.networkHash(address);
        if (!key || this.data.networks[userId]?.key === key) return;
        this.save({ ...this.data, networks: { ...this.data.networks, [userId]: { key, at: this.now() } } });
    }
    networkSanction(actor, target, request, protectedIds = []) {
        if (!actor?.isAdmin || !target || actor.id === target.id || level(actor) <= level(target)) {
            throw Error('אין לכם הרשאה לטפל בשחקן הזה.');
        }
        const { action, reason, confirmed } = request || {};
        if (!['ipban', 'ipunban'].includes(action) || typeof reason !== 'string' || !reason.trim() || reason.length > 300) {
            throw Error('בחרו פעולה והזינו סיבה.');
        }
        const key = action === 'ipunban' ? this.data.sanctions[target.id]?.ipBanKey : this.data.networks[target.id]?.key;
        if (!key) throw Error('אין כתובת רשת שמורה לפעולה הזו. על השחקן להתחבר לאחר עדכון המערכת.');
        if (action === 'ipban') {
            if (confirmed !== true) throw Error('יש לאשר שההרחקה חלה גם על משתמשים אחרים באותה רשת.');
            if ([actor.id, ...protectedIds].some(id => id !== target.id && this.data.networks[id]?.key === key)) {
                throw Error('אי אפשר לחסום כתובת רשת שמשותפת לאיש צוות אחר. השתמשו בהרחקת חשבון רגילה.');
            }
            if (this.data.networkBans[key]) throw Error('כתובת הרשת הזו כבר חסומה.');
        } else if (!this.data.networkBans[key]) throw Error('לא נמצאה הרחקת IP פעילה.');
        const networkBans = { ...this.data.networkBans };
        const audit = { id: randomUUID(), actor: actor.username, actorId: actor.id, target: target.username,
            targetId: target.id, action, until: action === 'ipban' ? -1 : 0, reason: reason.trim(), at: this.now() };
        const sanctions = { ...this.data.sanctions };
        if (action === 'ipban') {
            networkBans[key] = { targetId: target.id, actorId: actor.id, reason: reason.trim(), at: this.now() };
            sanctions[target.id] = { ...sanctions[target.id], banUntil: -1, ipBanKey: key };
        } else delete networkBans[key];
        this.save({ ...this.data, networkBans, sanctions, actions: [...this.data.actions, audit] });
        return sanctions[target.id];
    }
    chat(user, room, message) {
        if (this.banMessage(user.id)) throw Error(this.banMessage(user.id));
        const muted = this.muteMessage(user.id);
        if (muted) throw Error(muted);
        if (typeof message !== 'string' || !message.trim()) throw Error('ההודעה ריקה.');
        const text = message.trim().slice(0, 70);
        if (!isAllowedChatText(message)) throw Error(chatTextError);
        if (containsProfanity(text)) throw Error(inappropriateChatError);
        this.checkChatRepetition(user.id, text);
        this.checkChatFragments(user.id, room, text);
        this.messages = [...this.messages.filter(entry => entry.at > this.now() - 300000),
            { userId: user.id, username: user.username, room, text, at: this.now() }].slice(-200);
        this.activityLog?.record('chat', user, room, text);
        return text;
    }
    checkChatRepetition(id, text) {
        const now = this.now();
        const activity = this.chatActivity.get(id) || { sent: [] };
        this.chatActivity.set(id, activity);
        activity.sent = activity.sent.filter(entry => entry.at > now - 10000).slice(-200);
        const key = text.normalize('NFKC').toLowerCase().replace(/[\p{M}\p{Cf}]/gu, '')
            .replace(/[^\p{L}\p{N}]/gu, '') || text.trim();
        if (activity.sent.filter(entry => entry.key === key).length >= 3) {
            throw Error('ההודעה הזו נשלחה כמה פעמים ברצף. המתינו מעט לפני שליחתה שוב.');
        }
        activity.sent.push({ at: now, key });
    }
    checkChatFragments(id, room, text) {
        const activity = this.chatActivity.get(id);
        const visible = text.replace(/[^\p{L}\p{N}]/gu, '');
        if (!visible.length || visible.length > 3) { activity.fragments = []; return; }
        const now = this.now();
        const recent = (activity.fragments || []).filter(entry => entry.room === room && entry.at > now - 5000).slice(-7);
        if (recent.length && containsProfanity([...recent.map(entry => entry.text), text].join(' '))) {
            activity.fragments = [];
            throw Error(inappropriateChatError);
        }
        activity.fragments = [...recent, { text, room, at: now }];
    }
    report(reporter, target, room, request) {
        if (target?.isAdmin === true) throw Error('לא ניתן לדווח על מנהלים.');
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
            ...this.data.reports.filter(report => report.status === 'resolved').slice(-50).reverse()],
            openCount: this.data.reports.filter(report => report.status === 'open').length,
            actions: this.data.actions.slice(-100).reverse(), sanctions: this.data.sanctions };
    }
    resolve(user, id) {
        if (!staff(user)) throw Error('הגישה זמינה לצוות בלבד.');
        if (!this.data.reports.some(report => report.id === id && report.status !== 'deleted')) throw Error('הדיווח לא נמצא.');
        this.save({ ...this.data, reports: this.data.reports.map(report => report.id === id
            ? { ...report, status: 'resolved', resolvedBy: user.username, resolvedAt: this.now() } : report) });
    }
    deleteReport(user, id) {
        if (!user?.isAdmin) throw Error('מחיקת דיווחים זמינה למנהלים בלבד.');
        const report = this.data.reports.find(report => report.id === id && report.status !== 'deleted');
        if (!report) throw Error('הדיווח לא נמצא.');
        // Retain the record for audit and daily report quotas, but hide it from inboxes.
        this.save({ ...this.data, reports: this.data.reports.map(entry => entry.id === id
            ? { ...entry, status: 'deleted', deletedBy: user.username, deletedAt: this.now() } : entry),
            actions: [...this.data.actions, { id: randomUUID(), action: 'deleteReport', actor: user.username,
                actorId: user.id, target: report.targetName, reportId: id, reason: 'מחיקת דיווח מהרשימה', at: this.now() }] });
    }
    announcement(user, room, request, recipientCount) {
        if (!staff(user)) throw Error('הפעולה זמינה לצוות בלבד.');
        if (!['room', 'all'].includes(request?.scope) || typeof request.message !== 'string'
            || !request.message.trim() || request.message.length > 500 || typeof request.id !== 'string'
            || !/^[a-zA-Z0-9_-]{8,80}$/.test(request.id)) throw Error('בחרו נמענים והזינו הודעה עד 500 תווים.');
        const message = request.message.trim();
        const previous = this.data.actions.findLast(action => action.action === 'announcement'
            && action.actorId === user.id && action.requestId === request.id);
        if (previous) {
            if (previous.scope !== request.scope || previous.message !== message) throw Error('מזהה השליחה כבר בשימוש.');
            return { value: previous, replayed: true };
        }
        const last = this.data.actions.findLast(action => action.action === 'announcement' && action.actorId === user.id);
        if (last && this.now() - last.at < 5000) throw Error('המתינו 5 שניות בין הודעות צוות.');
        const value = { id: randomUUID(), requestId: request.id, action: 'announcement', actorId: user.id,
            actor: user.username, senderRole: user.isAdmin ? 'admin' : 'moderator',
            message, scope: request.scope, room, recipientCount, at: this.now() };
        this.save({ ...this.data, actions: [...this.data.actions, value] });
        return { value, replayed: false };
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
