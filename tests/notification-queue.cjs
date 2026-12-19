const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');

class Element {
    constructor() { this.dataset = {}; this.style = {}; this.children = []; this.nodes = new Map(); this.isConnected = true; }
    querySelector(key) { if (!this.nodes.has(key)) this.nodes.set(key, new Element()); return this.nodes.get(key); }
    append(...nodes) { this.children.push(...nodes); }
    remove() { this.isConnected = false; }
    setAttribute() {}
    addEventListener() {}
}
let mounted = 0;
const context = vm.createContext({
    document: { createElement: () => new Element() }, Set, Map,
    hasOpenMinigame: require('../src/game/ui/NotificationGate.js').hasOpenMinigame,
    createQuestButton: (action, callback) => Object.assign(new Element(), { action, callback }),
    createCoinIcon: () => new Element(), createRankingIcon: () => new Element(),
    createTradeAvatar: () => new Element(), createStaffAnnouncementBadge: () => ({ canvas: new Element(), stop() {} })
});
const load = filename => vm.runInContext(fs.readFileSync(filename, 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/export /g, ''), context);
load('src/game/ui/AdminGrants.js');
context.mountModal = (scene, overlay, dismiss, owner = 'adminModal') => {
    mounted++; scene[owner] = overlay;
    const close = (animate, done) => { overlay.remove(); scene[owner] = null; done?.(); };
    overlay.dismiss = close; return close;
};
load('src/game/ui/StaffAnnouncement.js');
const registry = new Map([['inventory', { adminGifts: [{ id: 'gift', senderId: 'admin', senderName: 'Admin', currency: 5 }] }]]);
const scene = { registry, sys: { isActive: () => true }, sound: { play() {} }, multiplayer: {
    socket: { connected: true }, requestInventory: async () => { registry.set('inventory', { adminGifts: [] }); return {}; }
} };
(async () => {
    scene.snowGame = { state: { phase: 'playing' } };
    for (const id of ['first', 'second']) context.receiveStaffAnnouncement(scene, { id, sender: 'Admin', role: 'admin', message: id });
    assert.equal(registry.get('staffAnnouncements').length, 2);
    for (const key of ['snowGame', 'coffeeGame', 'coffeeModal', 'minigameWindow']) {
        scene.snowGame = null;
        scene[key] = { state: { phase: 'finished' }, windowClosing: true };
        context.showNextStaffAnnouncement(scene); context.showPendingAdminGift(scene);
        assert.equal(mounted, 0, 'No popup while any minigame window is open, including results/closing');
        scene[key] = null;
    }
    context.showNextStaffAnnouncement(scene); context.showPendingAdminGift(scene);
    assert.equal(mounted, 1); assert.ok(scene.staffAnnouncementModal); assert.ok(!scene.adminModal);
    assert.equal(registry.get('inventory').adminGifts.length, 1, 'Deferring a gift must not acknowledge it');
    scene.staffAnnouncementModal.querySelector('.staff-announcement-actions').children[0].callback();
    assert.equal(mounted, 2, 'Queued announcements are displayed in order');
    assert.equal(scene.staffAnnouncementModal.querySelector('.staff-announcement-message').textContent, 'second');
    scene.staffAnnouncementModal.querySelector('.staff-announcement-actions').children[0].callback();
    assert.equal(registry.get('staffAnnouncements').length, 0);
    context.showPendingAdminGift(scene); assert.equal(mounted, 3); assert.ok(scene.adminModal);
    const done = scene.adminModal.querySelector('.admin-grant-content').children.find(child => child.action === 'ack-admin-gift');
    await done.callback(); assert.equal(registry.get('inventory').adminGifts.length, 0);
    context.showNextStaffAnnouncement(scene); context.showPendingAdminGift(scene); assert.equal(mounted, 3, 'No duplicate popup');
    console.log('PASS: notifications defer through minigame play/results/closing, queue resumes on exit, messages serialize and gifts acknowledge once');
})().catch(error => { console.error(error); process.exitCode = 1; });
