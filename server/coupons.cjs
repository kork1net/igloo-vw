const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { InventoryError } = require('./inventory.cjs');

class Coupons {
    constructor(filename, inventories, clock = Date.now) {
        this.filename = filename; this.inventories = inventories; this.clock = clock;
        this.attempts = new Map();
        this.data = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8')) : { codes: [] };
        // Reconcile interrupted commits before accepting new redemptions.
        let changed = false;
        for (const code of this.data.codes) for (const [userId, claim] of Object.entries(code.claims)) {
            if (claim.status !== 'pending') continue;
            const profileFile = inventories.filename({ id: userId });
            const receipt = fs.existsSync(profileFile) && JSON.parse(fs.readFileSync(profileFile, 'utf8')).couponReceipts?.[code.id];
            if (receipt) claim.status = 'complete'; else delete code.claims[userId];
            changed = true;
        }
        if (changed) this.save(this.data);
    }
    save(data) {
        fs.mkdirSync(path.dirname(this.filename), { recursive: true });
        fs.writeFileSync(this.filename + '.tmp', JSON.stringify(data, null, 2), { mode: 0o600 });
        fs.renameSync(this.filename + '.tmp', this.filename);
        this.data = data;
    }
    admin(user) { if (user?.isAdmin !== true) throw new InventoryError('ניהול קודים זמין למנהלים בלבד.'); }
    normalize(code) {
        if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{3,32}$/.test(code.trim())) throw new InventoryError('קוד לא תקין.');
        return code.trim().toUpperCase();
    }
    list(user) {
        this.admin(user);
        return this.data.codes.map(({ claims, ...code }) => ({ ...code,
            redeemedCount: Object.keys(claims).length,
            expired: code.expiresAt !== null && code.expiresAt <= this.clock() }));
    }
    definition(request, catalog, allowExpired = false) {
        const text = this.normalize(request?.code);
        const rewards = {};
        for (const key of ['currency', 'rankingPoints', 'superCoins']) {
            const value = request.rewards?.[key] ?? 0;
            if (!Number.isSafeInteger(value) || value < 0 || value > 1000000) throw new InventoryError('כמות הפרס צריכה להיות מספר שלם בין 0 ל-1,000,000.');
            rewards[key] = value;
        }
        rewards.itemId = request.rewards?.itemId || null;
        if (rewards.itemId && !catalog.items.some(item => item.id === rewards.itemId)) throw new InventoryError('הפריט לא נמצא.');
        if (!rewards.itemId && !Object.values(rewards).some(value => typeof value === 'number' && value > 0)) throw new InventoryError('בחרו לפחות פרס אחד.');
        const expiresAt = request.expiresAt ?? null, maxRedemptions = request.maxRedemptions ?? null;
        if (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt < 0 || (!allowExpired && expiresAt <= this.clock()))) throw new InventoryError('בחרו מועד תפוגה עתידי.');
        if (maxRedemptions !== null && (!Number.isSafeInteger(maxRedemptions) || maxRedemptions < 1 || maxRedemptions > 1000000)) throw new InventoryError('מגבלת המימושים צריכה להיות בין 1 ל-1,000,000.');
        return { code: text, rewards, expiresAt, maxRedemptions };
    }
    create(user, request, catalog) {
        this.admin(user);
        const definition = this.definition(request, catalog);
        if (this.data.codes.some(code => code.code === definition.code)) throw new InventoryError('כבר קיים קוד בשם הזה.');
        const code = { id: randomUUID(), ...definition,
            active: true, createdAt: this.clock(), createdBy: user.username, claims: {} };
        this.save({ codes: [...this.data.codes, code] });
        this.exportDefinitions();
        return this.list(user);
    }
    disable(user, id) {
        this.admin(user);
        if (!this.data.codes.some(code => code.id === id)) throw new InventoryError('הקוד לא נמצא.');
        this.save({ codes: this.data.codes.map(code => code.id === id ? { ...code, active: false } : code) });
        this.exportDefinitions();
        return this.list(user);
    }
    exportDefinitions() {
        if (!this.definitionsFile) return;
        const definitions = { version: 1, codes: this.data.codes.map(({ id, code, rewards, expiresAt, maxRedemptions, active }) =>
            ({ id, code, rewards, expiresAt, maxRedemptions, active })) };
        const content = JSON.stringify(definitions, null, 2) + '\n';
        if (fs.existsSync(this.definitionsFile) && fs.readFileSync(this.definitionsFile, 'utf8') === content) return;
        fs.mkdirSync(path.dirname(this.definitionsFile), { recursive: true });
        fs.writeFileSync(this.definitionsFile + '.tmp', content);
        fs.renameSync(this.definitionsFile + '.tmp', this.definitionsFile);
    }
    syncDefinitions(filename, catalog, publish = false) {
        const saved = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8')) : { version: 1, codes: [] };
        if (saved.version !== 1 || !Array.isArray(saved.codes)) throw new Error('Invalid coupon definitions');
        const next = structuredClone(this.data), names = new Set(), ids = new Set();
        let changed = false;
        for (const entry of saved.codes) {
            const definition = this.definition(entry, catalog, true);
            if (typeof entry.id !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(entry.id)
                || typeof entry.active !== 'boolean' || names.has(definition.code) || ids.has(entry.id)) throw new Error('Invalid or duplicate coupon definition');
            names.add(definition.code); ids.add(entry.id);
            const existing = next.codes.find(code => code.code === definition.code);
            if (existing) {
                // Never overwrite live rewards, limits, identities or redemption
                // history. A cancellation can travel forward, never backwards.
                if (!entry.active && existing.active) { existing.active = false; changed = true; }
                continue;
            }
            if (next.codes.some(code => code.id === entry.id)) throw new Error('Conflicting coupon definition ID');
            next.codes.push({ id: entry.id, ...definition, active: entry.active,
                createdAt: this.clock(), createdBy: 'הגדרות האתר', claims: {} });
            changed = true;
        }
        if (changed) this.save(next);
        this.definitionsFile = publish ? filename : null;
        this.exportDefinitions();
    }
    redeem(user, text, catalog) {
        const now = this.clock();
        for (const [id, record] of this.attempts) if (now - record.at >= 60000) this.attempts.delete(id);
        const attempts = this.attempts.get(user.id) || { at: now, count: 0 };
        this.attempts.set(user.id, attempts);
        if (++attempts.count > 10) throw new InventoryError('ניסיתם יותר מדי קודים. נסו שוב בעוד דקה.');
        const normalized = this.normalize(text);
        let code = this.data.codes.find(code => code.code === normalized);
        if (!code) throw new InventoryError('הקוד לא נמצא.');
        if (code.claims[user.id]?.status === 'complete') return { replayed: true };
        if (!code.claims[user.id]) {
            if (!code.active) throw new InventoryError('הקוד אינו פעיל.');
            if (code.expiresAt !== null && code.expiresAt <= now) throw new InventoryError('תוקף הקוד פג.');
            if (code.maxRedemptions !== null && Object.keys(code.claims).length >= code.maxRedemptions) throw new InventoryError('כל המימושים של הקוד נוצלו.');
            const next = structuredClone(this.data);
            next.codes.find(entry => entry.id === code.id).claims[user.id] = { status: 'pending', at: now };
            this.save(next);
            code = this.data.codes.find(entry => entry.id === code.id);
        }
        let credited = false;
        try {
            const earned = this.inventories.rewardCoupon(user, code, catalog);
            credited = true;
            const next = structuredClone(this.data);
            next.codes.find(entry => entry.id === code.id).claims[user.id].status = 'complete';
            this.save(next);
            return { replayed: false, earned };
        } catch (error) {
            if (!credited) {
                const next = structuredClone(this.data);
                delete next.codes.find(entry => entry.id === code.id).claims[user.id];
                try { this.save(next); } catch { /* Recovery releases an uncredited reservation on restart. */ }
            }
            throw error;
        }
    }
}
module.exports = { Coupons };
