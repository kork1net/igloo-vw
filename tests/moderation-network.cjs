const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: connect } = require('socket.io-client');
const { Accounts } = require('../server/accounts.cjs');
const registrationFixture = { users: new Map(Array.from({ length: 60 }, (_, index) =>
    [String(index), { username: `Player${index}`, hash: 'private', salt: 'private' }])) };
assert.deepEqual(Accounts.prototype.recentRegistrations.call(registrationFixture),
    Array.from({ length: 40 }, (_, index) => `Player${59 - index}`));
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-staff-network-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: path.join(directory, 'data'), VW_PORT: '0' });
const { io } = require('../server/index.cjs');
const clients = [];
const client = auth => {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, reconnection: false, transports: ['websocket'] });
    clients.push(socket); return socket;
};
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(`Timeout: ${name}`)), 4000);
    socket.once(name, data => { clearTimeout(timer); resolve(data); });
});
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(4000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
    const account = client({ account: true }); await event(account, 'connect');
    for (const username of ['בולבול', 'זיןענק']) {
        const nameCheck = await request(account, 'auth:checkName', { username });
        assert.equal(nameCheck.ok, false, 'Obscene compounds rejected by live name availability endpoint');
        const registration = await request(account, 'auth:register', {
            legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'moderation-test-password'
        });
        assert.equal(registration.ok, false, 'Direct registration cannot bypass the name filter');
    }
    const register = async username => {
        const result = await request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'moderation-test-password' });
        assert.equal(result.ok, true); return result;
    };
    const adminAuth = await register('Koko'), modAuth = await register('ModTest');
    const publicAuthor = await request(account, 'blog:author', { postId: 'welcome-to-igloo' });
    assert.equal(publicAuthor.ok, true);
    assert.deepEqual(Object.keys(publicAuthor.author).sort(), ['equipped', 'gender', 'username']);
    assert.equal(publicAuthor.author.username, 'Koko');
    assert.equal(publicAuthor.author.equipped.bodyColor, 'body-color/white');
    assert.equal((await request(account, 'blog:author', { postId: 'unknown', username: 'ModTest' })).ok, false);
    const reporterAuth = await register('ReporterTest'), targetAuth = await register('TargetTest');
    let admin = client({ token: adminAuth.token, room: 'Game' });
    const adminPlayers = await event(admin, 'currentPlayers');
    assert.equal(adminPlayers[admin.id].vanished, true, 'Admins start hidden');
    let mod = client({ token: modAuth.token, room: 'Game' }); await event(mod, 'currentPlayers');
    const reporter = client({ token: reporterAuth.token, room: 'Game', player: { isAdmin: true, isModerator: true } });
    const reporterPlayers = await event(reporter, 'currentPlayers');
    assert.equal(reporterPlayers[reporter.id].isModerator, false);
    assert.equal(reporterPlayers[admin.id], undefined, 'Hidden admin is absent from room snapshots');
    assert.equal((await request(admin, 'admin:vanish', { active: false })).ok, true);
    const adminRoom = client({ token: adminAuth.token, room: 'Shop' });
    const nextRoom = await event(adminRoom, 'currentPlayers');
    assert.equal(nextRoom[adminRoom.id].vanished, false, 'Room changes preserve the session choice');
    adminRoom.disconnect();
    const nextLogin = await request(account, 'auth:login', { username: 'Koko', password: 'moderation-test-password' });
    assert.equal(nextLogin.ok, true);
    const newAdminSession = client({ token: nextLogin.token, room: 'Game' });
    const newSessionPlayers = await event(newAdminSession, 'currentPlayers');
    assert.equal(newSessionPlayers[newAdminSession.id].vanished, true, 'New login starts hidden again');
    admin = newAdminSession;
    let target = client({ token: targetAuth.token, room: 'Game' }); await event(target, 'currentPlayers');
    const action = { username: 'TargetTest', action: 'mute', minutes: 5, reason: 'flood' };
    assert.equal((await request(reporter, 'staff:inbox', {})).ok, false);
    assert.equal((await request(reporter, 'staff:recentRegistrations', {})).ok, false);
    assert.equal((await request(reporter, 'admin:onlinePlayers', {})).ok, false);
    const online = await request(admin, 'admin:onlinePlayers', {});
    assert.equal(online.ok, true);
    assert.deepEqual(online.players.map(player => player.username).sort(), ['Koko','ModTest','ReporterTest','TargetTest']);
    assert.equal(online.players.find(player => player.username === 'Koko').vanished, true);
    for (const player of online.players) assert.deepEqual(Object.keys(player).sort(), ['room','username','vanished']);
    assert.deepEqual(await request(admin, 'staff:recentRegistrations', {}), {
        ok: true, usernames: ['TargetTest', 'ReporterTest', 'ModTest', 'Koko']
    });
    const itemGift = { id: 'network-item-gift', scope: 'player', username: 'TargetTest', kind: 'item', itemId: 'body-color/blue', amount: 1 };
    assert.equal((await request(reporter, 'admin:grant', itemGift)).ok, false);
    assert.equal((await request(admin, 'admin:grant', itemGift)).ok, false);
    const inventoryView = await request(admin, 'admin:playerInventory', { username: 'TargetTest' });
    assert.equal((await request(admin, 'admin:editPlayerItem', { username: 'TargetTest', userId: targetAuth.user.id,
        itemId: itemGift.itemId, quantity: 1, revision: inventoryView.targetInventory.revision })).ok, true);
    const giftedAccount = await request(account, 'auth:resume', targetAuth.token);
    assert.equal(giftedAccount.inventory.quantities[itemGift.itemId], 1);
    assert.equal(giftedAccount.inventory.adminGifts.length, 0);
    assert.equal((await request(reporter, 'staff:sanction', action)).ok, false);
    assert.equal((await request(reporter, 'staff:role', { username: 'ModTest', enabled: true })).ok, false);
    const promoted = event(mod, 'roleUpdated');
    assert.equal((await request(admin, 'staff:role', { username: 'ModTest', enabled: true })).ok, true);
    const role = await promoted;
    assert.equal(role.user.role, 'moderator'); assert.equal(role.user.isAdmin, false);
    assert.equal(role.inventory.unlimitedItems, false); assert.equal(role.inventory.level, 1);
    assert.deepEqual(role.inventory.items, ['body-color/white']);
    assert.equal(role.inventory.quests['leo-welcome'].started, false);
    assert.deepEqual((await request(mod, 'staff:recentRegistrations', {})).usernames,
        ['TargetTest', 'ReporterTest', 'ModTest', 'Koko']);
    mod.disconnect();
    mod = client({ token: modAuth.token, room: 'Game' });
    const modPlayers = await event(mod, 'currentPlayers');
    assert.equal(modPlayers[mod.id].isModerator, true);
    const moderatorOnline = await request(mod, 'admin:onlinePlayers', {});
    assert.equal(moderatorOnline.ok, true, 'Moderators can query the online list');
    assert.deepEqual(moderatorOnline.players, (await request(admin, 'admin:onlinePlayers', {})).players);
    const visitorAuth = await register('VisitorTest');
    const visitor = client({ token: visitorAuth.token, room: 'Cafe' }); await event(visitor, 'currentPlayers');
    assert.equal((await request(admin, 'admin:onlinePlayers', {})).players.find(player => player.username === 'VisitorTest').room, 'Cafe');
    assert.equal((await request(mod, 'admin:onlinePlayers', {})).players.find(player => player.username === 'VisitorTest').room, 'Cafe');
    visitor.disconnect(); await sleep(100);
    assert.equal((await request(admin, 'admin:onlinePlayers', {})).players.some(player => player.username === 'VisitorTest'), false);
    for (const [name, data] of [
        ['admin:grant', { id: 'forged-grant', username: 'ModTest', kind: 'currency', amount: 10 }],
        ['admin:items', {}], ['admin:vanish', { active: true }],
        ['quest:adminComplete', { chainId: 'leo-welcome', stepId: 'meet-rani' }],
        ['staff:role', { username: 'TargetTest', enabled: true }],
        ['staff:sanction', { ...action, username: 'Koko' }],
        ['staff:sanction', { ...action, action: 'ban', minutes: 0 }]
    ]) assert.equal((await request(mod, name, data)).ok, false, name);
    const received = [];
    for (const message of ['😀', '🇮🇱', 'Привет', 'مرحبا', '你好', 'a'.repeat(70) + '😀']) {
        const result = await request(reporter, 'chatMessage', message);
        assert.equal(result.ok, false, 'Direct socket requests also reject emoji and other scripts');
        assert.ok(result.error.includes('אימוג׳ים'));
    }
    reporter.on('chatMessage', data => received.push(data.message));
    for (const message of ['בולבול', 'זיןענק', 'f**k', '5h1t123', 'אתה ממש אפס', 'אני אהרוג אותך', 'מ1ניאק']) {
        const result = await request(target, 'chatMessage', message);
        assert.equal(result.ok, false, `Server rejects obfuscated abuse: ${message}`);
    }
    assert.equal((await request(target, 'chatMessage', 'שלום חברים')).ok, true);
    assert.equal((await request(target, 'chatMessage', 'hello again')).ok, true, 'Consecutive messages need no minimum delay');
    assert.equal((await request(target, 'chatMessage', 'מ.נ.י.א.ק')).ok, false);
    assert.equal((await request(target, 'chatMessage', 'מנ יא ק')).ok, false);
    assert.equal((await request(target, 'chatMessage', 'fu ck')).ok, false);
    await sleep(30);
    assert.deepEqual(received, ['שלום חברים', 'hello again']);
    assert.equal((await request(target, 'chatMessage', 'fu')).ok, true);
    assert.equal((await request(target, 'chatMessage', 'ck')).ok, false, 'Split completion is rejected');
    assert.equal((await request(target, 'chatMessage', 'אפשר כוס קפה')).ok, true);
    await sleep(30);
    assert.deepEqual(received.slice(2), ['fu', 'אפשר כוס קפה'], 'Rejected messages never reach peers');
    assert.equal((await request(reporter, 'player:report', { username: 'ReporterTest', reason: 'abuse', details: 'self' })).ok, false);
    const notice = event(mod, 'staff:notification');
    assert.equal((await request(reporter, 'player:report', { username: 'TargetTest', reason: 'abuse', details: '<script>report</script>' })).ok, true);
    assert.equal((await notice).openCount, 1);
    assert.equal((await request(reporter, 'staff:inbox', {})).ok, false);
    const inbox = await request(mod, 'staff:inbox', {});
    assert.equal(inbox.reports.length, 1);
    assert.equal(inbox.reports[0].reporterName, 'ReporterTest');
    assert.equal(inbox.reports[0].context[0].text, 'שלום חברים');
    assert.equal((await request(reporter, 'player:report', { username: 'TargetTest', reason: 'spam', details: 'repeated' })).ok, false);
    const muteNotice=event(target,'moderation:notice');
    assert.equal((await request(mod, 'staff:sanction', action)).ok, true);
    assert.equal((await muteNotice).message,'הצאט שלך הושתק ל-5 דקות.');
    assert.equal((await request(target, 'chatMessage', 'hello')).ok, false);
    const secondTarget = client({ token: targetAuth.token, room: 'Shop' }); await event(secondTarget, 'currentPlayers');
    target = secondTarget;
    assert.equal((await request(secondTarget, 'chatMessage', 'bypass')).ok, false);
    assert.equal((await request(mod, 'staff:sanction', { ...action, action: 'unmute' })).ok, true);
    await sleep(1000);
    assert.equal((await request(target, 'chatMessage', 'אפשר לדבר')).ok, true);
    const disconnected = event(target, 'disconnect');
    assert.equal((await request(mod, 'staff:sanction', { ...action, action: 'ban' })).ok, true);
    await disconnected;
    const bannedLogin = await request(account, 'auth:login', { username: 'TargetTest', password: 'moderation-test-password' });
    assert.equal(bannedLogin.ok, false); assert.match(bannedLogin.error, /מורחק/);
    assert.equal((await request(mod, 'staff:sanction', { ...action, action: 'unban' })).ok, true);
    assert.equal((await request(account, 'auth:login', { username: 'TargetTest', password: 'moderation-test-password' })).ok, true);
    assert.equal((await request(mod, 'staff:resolve', { id: inbox.reports[0].id })).ok, true);
    assert.equal((await request(admin, 'staff:inbox', {})).openCount, 0);
    assert.equal((await request(admin, 'staff:role', { username: 'ModTest', enabled: false })).ok, true);
    assert.equal((await request(mod, 'staff:inbox', {})).ok, false);
    assert.equal((await request(mod, 'admin:onlinePlayers', {})).ok, false, 'Removing staff role immediately revokes online-list access');
    assert.equal((await request(mod, 'staff:sanction', action)).ok, false);
    const { Accounts } = require('../server/accounts.cjs');
    const saved = new Accounts(path.join(directory, 'data/accounts.json'));
    assert.equal(saved.findUser('ModTest').isModerator, false);
    assert.equal(saved.users.get('modtest').staffRoleHistory.length, 2);
    console.log('PASS: moderator privileges, no admin perks, forged roles, private reports, chat filtering, cross-tab mute, ban/login denial, unban, demotion and durable audit');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect()); await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
