

const { Server } = require('socket.io');
const { configureHosting, createGameServer } = require('./hosting.cjs');
const hosting = configureHosting();
const { buildCatalog } = require('../scripts/item-catalog.cjs');
const { Accounts, AccountError, handleAccountSocket } = require('./accounts.cjs');
const accounts = new Accounts(hosting.accountsFile);
const { BetaWhitelist } = require('./beta-whitelist.cjs');
const whitelist = new BetaWhitelist(accounts.filename + '.whitelist.json', {
    maintenance: Boolean(hosting.production && process.env.RENDER_EXTERNAL_URL)
        || process.env.VW_UPDATE_MODE_DEFAULT_ENABLED !== 'false',
    enabled: process.env.VW_WHITELIST_DEFAULT_ENABLED !== 'false'
});
const { clientIp } = require('./client-ip.cjs');
const { Moderation, staff } = require('./moderation.cjs');
const moderation = new Moderation(hosting.dataDirectory
    ? require('node:path').join(hosting.dataDirectory, 'moderation.json')
    : hosting.accountsFile ? hosting.accountsFile + '.moderation.json' : undefined);
const { StaffLog } = require('./staff-log.cjs');
const staffLog = new StaffLog(moderation.filename + '.chatlog.json');
moderation.activityLog = staffLog;
const { getSquareColliders, getShopInteriorColliders, getIglooCenterColliders, getIglooInteriorColliders, resolveMovement } = require('../shared/collision.js');
const rooms = require('../shared/rooms.json');
const { canEnterRoom, roomMovementMargin } = require('../shared/room-access.js');
const { canAutoCompleteQuest } = require('../shared/quest-permissions.js');
const square = require('../shared/square.json');
const emojiConfig = require('../shared/emojis.json');
const squareColliders = getSquareColliders(square);
const shopInteriorColliders = getShopInteriorColliders();
const residentQuests = require('./resident-quests.cjs');
const { QuestGround } = require('./quest-ground.cjs');
const { QuestEditor } = require('./quest-editor.cjs');
const questEditor = new QuestEditor(hosting.questsDirectory);
if (hosting.dataDirectory) questEditor.list('leo');
const { SnowGames } = require('./snow-game.cjs');
const snowGames = new SnowGames();
const { CoffeeGames } = require('./coffee-game.cjs');
const coffeeGames = new CoffeeGames();
const { MagicGames } = require('./magic-game.cjs');
const magicGames = new MagicGames();
const { IceEscapeGames } = require('./ice-escape-game.cjs');
const escapeGames = new IceEscapeGames();
const { catalogAllowedInRoom } = require('../shared/shop-access.js');
const { Rarities } = require('./rarities.cjs');
const rarities = new Rarities(hosting.raritiesFile);
const { Inventories, InventoryError } = require('./inventory.cjs');
const inventories = new Inventories(hosting.playersDirectory);
accounts.recoverDeletion?.(inventories);
const { Coupons } = require('./coupons.cjs');
const coupons = new Coupons(accounts.filename + '.coupons.json', inventories);

let clothingCatalog = buildCatalog();
let catalogUpdatedAt = Date.now();
function getCatalog() {
    // Refresh validation after assets are added while the development server runs.
    if (Date.now() - catalogUpdatedAt > 1000) {
        try { clothingCatalog = buildCatalog(); }
        catch (error) { console.error(error.message); }
        catalogUpdatedAt = Date.now();
    }
    return clothingCatalog;
}

if (process.env.NODE_ENV !== 'test') {
    coupons.syncDefinitions(hosting.couponDefinitionsFile, getCatalog(), !hosting.production);
}

const io = createGameServer(Server, hosting);
io.httpServer?.once('close', () => staffLog.close());

const players = new Map();
const fullMessage = 'המשחק מלא כרגע (20 שחקנים מחוברים). נסו שוב בעוד מעט.';
const isFullFor = user => ![...players.values()].some(player => player.userId === user.id)
    && new Set([...players.values()].map(player => player.userId)).size >= 20;
const entryAccess = user => {
    const access = whitelist.access(user);
    return access.allowed && isFullFor(user) ? { ...access, allowed: false, full: true, message: fullMessage } : access;
};
accounts.onPasswordReset = userId => {
    for (const player of [...players.values()]) if (player.userId === userId) {
        const socket = io.sockets.sockets.get(player.id);
        socket?.emit('authRequired');
        socket?.disconnect(true);
    }
};
const vanishedAdmins = new Set();
const initializedVanishSessions = new Set();
function broadcastPlayer(player, event = 'playerMoved', sender = null) {
    if (player.vanished) {
        if (event === 'playerMoved') io.to(player.id).emit(event, { ...player, serverTime: Date.now() });
        return;
    }
    (sender ? sender.to(player.room) : io.to(player.room)).emit(event, { ...player, serverTime: Date.now() });
}
const adminItemSets = new Map();
const { Trades } = require('./trades.cjs');
const trades = new Trades({ inventory: inventories, getCatalog, getPlayer: id => players.get(id),
    findUser: name => accounts.findUser(name), send: (id, event, data) => io.to(id).emit(event, data),
    updateInventory: pushInventory, onPresenceChange: player => broadcastPlayer(player) });
const tradeTimer = setInterval(() => trades.expire(), 1000);
tradeTimer?.unref?.();
io.httpServer?.once('close', () => clearInterval(tradeTimer));

function pushInventory(user) {
    const inventory = inventories.snapshot(user, getCatalog());
    if (user.isAdmin) adminItemSets.set(user.id, inventory.items.join('|'));
    io.to(`user:${user.id}`).emit('inventoryUpdated', inventory);
    for (const player of players.values()) {
        if (player.userId !== user.id) continue;
        player.equipped = inventory.equipped;
        player.shirt = inventory.equipped.shirt;
        player.level = inventory.level;
        player.rankingPoints = inventory.rankingPoints;
        player.pointsToNextLevel = inventory.pointsToNextLevel;
        broadcastPlayer(player);
    }
    return inventory;
}

io.on('connection', (socket) => {
    const address = clientIp(socket);
    socket.data ||= {};
    socket.data.clientIp = address;
    if (socket.handshake.auth?.account === true) {
        socket.on('beta:status', (request, reply) => {
            if (typeof reply === 'function') reply({ ok: true, enabled: whitelist.data.enabled });
        });
        socket.on('auth:requestBeta', (request, reply) => {
            if (typeof reply !== 'function') return;
            try {
                const user = accounts.authenticate(request?.token);
                if (!user) throw Error('החיבור פג. התחברו שוב כדי לשלוח בקשה.');
                const denied = moderation.networkBanMessage(address) || moderation.banMessage(user.id);
                if (denied) throw Error(denied);
                reply({ ok: true, access: whitelist.requestEntry(user) });
            } catch (error) { reply({ ok: false, error: error.code ? 'לא ניתן לשמור את הבקשה כרגע. נסו שוב.' : error.message }); }
        });
        socket.on('auth:activateAdmin', (request, reply) => {
            if (typeof reply !== 'function') return;
            try {
                const identity = accounts.authenticate(request?.token);
                if (!identity) throw Error('Authentication required');
                const denied = moderation.networkBanMessage(address) || moderation.banMessage(identity.id);
                if (denied) throw Error(denied);
                const user = accounts.activateAdmin(request.token, request?.secret);
                reply({ ok: true, token: request.token, user, inventory: inventories.snapshot(user, getCatalog()), access: whitelist.access(user) });
            } catch { reply({ ok: false, error: 'הפעלת הרשאת המנהל נכשלה. בדקו את הקוד ונסו שוב.' }); }
        });
        socket.use((packet, next) => {
            if (['auth:register', 'auth:login', 'auth:resume', 'auth:checkName'].includes(packet[0])) {
                const denied = moderation.networkBanMessage(address);
                if (denied) {
                    const reply = packet.at(-1);
                    if (typeof reply === 'function') reply({ ok: false, error: denied });
                    return;
                }
            }
            next();
        });
        socket.on('blog:author', (request, reply) => {
            if (typeof reply !== 'function') return;
            const post = require('../shared/blog-posts.json').posts.find(post => post.published === true && post.id === request?.postId);
            const author = post && accounts.findUser(post.author);
            if (!author) { reply({ ok: false, error: 'פרטי הכותב אינם זמינים כרגע.' }); return; }
            try {
                const profile = inventories.snapshot(author, getCatalog());
                // Only published authors' public appearance, never wallets, quests,
                // account IDs, connection state or moderation data.
                reply({ ok: true, author: { username: author.username, gender: author.gender, equipped: profile.equipped } });
            } catch { reply({ ok: false, error: 'לא ניתן לטעון את תמונת הכותב.' }); }
        });
        handleAccountSocket(socket, accounts, user => {
            const banned = moderation.banMessage(user.id);
            if (banned) throw new AccountError(banned);
            moderation.rememberNetwork(user.id, address);
            return inventories.snapshot(user, getCatalog());
        }, entryAccess);
        return;
    }
    const token = socket.handshake.auth?.token;
    const user = accounts.authenticate(token);
    if (!user) {
        socket.emit('authRequired');
        socket.disconnect(true);
        return;
    }
    const room = rooms.includes(socket.handshake.auth?.room) ? socket.handshake.auth.room : 'Game';
    if (!canEnterRoom(user, room)) {
        socket.emit('accessDenied', { message: 'האזור החדש פתוח כרגע למנהלים בלבד.' });
        socket.disconnect(true); return;
    }
    if (user.needsProfile) {
        socket.emit('accessDenied', { message: 'יש להשלים תאריך לידה ופרטי חשבון במסך ההתחברות.' });
        socket.disconnect(true); return;
    }
    if (isFullFor(user)) {
        socket.emit('accessDenied', { message: fullMessage }); socket.disconnect(true); return;
    }
    const denied = moderation.networkBanMessage(address) || moderation.banMessage(user.id)
        || (!whitelist.access(user).allowed && whitelist.access(user).message);
    if (denied) {
        socket.emit('accessDenied', { message: denied });
        socket.disconnect(true); return;
    }
    try { moderation.rememberNetwork(user.id, address); }
    catch { socket.emit('accessDenied', { message: 'לא ניתן לשמור את החיבור. נסו שוב בעוד רגע.' }); socket.disconnect(true); return; }
    // The newest world connection owns the account, including on room changes.
    for (const previous of [...players.values()]) {
        if (previous.userId !== user.id) continue;
        const oldSocket = io.sockets.sockets.get(previous.id);
        oldSocket?.emit('accessDenied', { message: 'החשבון התחבר במקום אחר, ולכן החיבור הזה נסגר.' });
        oldSocket?.disconnect(true);
    }
    socket.use((packet, next) => {
        if (!accounts.authenticate(token)) {
            socket.emit('authRequired');
            socket.disconnect(true);
            return;
        }
        if (!canEnterRoom(accounts.authenticate(token), room)) {
            socket.emit('accessDenied', { message: 'האזור החדש פתוח כרגע למנהלים בלבד.' });
            socket.disconnect(true); return;
        }
        const access = whitelist.access(accounts.authenticate(token));
        if (!access.allowed) {
            socket.emit('accessDenied', { message: access.message }); socket.disconnect(true); return;
        }
        next();
    });
    console.log('Player connected:', socket.id);
    socket.on('minigame:leaderboard', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            accounts.limit(`leaderboard:${user.id}`, 30);
            reply({ ok: true, game: request?.game, entries: inventories.leaderboard(accounts.users.values(), request?.game) });
        } catch (error) {
            reply({ ok: false, error: error instanceof AccountError || error instanceof InventoryError
                ? error.message : 'לא ניתן לטעון את טבלת המובילים כרגע.' });
        }
    });
    socket.on('account:setGender', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            accounts.limit(`gender-settings:${user.id}`);
            const updated = accounts.setGender(token, request);
            user.gender = updated.gender;
            const player = players.get(socket.id);
            if (player) { player.gender = updated.gender; broadcastPlayer(player); }
            reply({ ok: true, user: updated });
        } catch (error) { reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לשמור את השינוי כרגע. נסו שוב.' }); }
    });
    for (const [event, method] of [['account:recoveryEmail', 'recoveryEmail'], ['account:setRecoveryEmail', 'setRecoveryEmail']]) {
        socket.on(event, (request, reply) => {
            if (typeof reply !== 'function') return;
            try {
                accounts.limit(`email-settings:${user.id}`);
                reply({ ok: true, ...accounts[method](token, request) });
            } catch (error) { reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לשמור את האימייל כרגע. נסו שוב.' }); }
        });
    }
    socket.on('admin:activate', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            const activated = accounts.activateAdmin(token, request?.secret);
            reply({ ok: true, user: activated, inventory: inventories.snapshot(activated, getCatalog()) });
        } catch {
            reply({ ok: false, error: 'הפעלת ההרשאה נכשלה. בדקו את הקוד ונסו שוב.' });
        }
    });

    const roomColliders = room === 'Game' ? squareColliders
        : room === 'IglooCenter' ? getIglooCenterColliders()
            : room === 'IglooInterior' ? getIglooInteriorColliders() : shopInteriorColliders;
    socket.join(room);
    socket.join(`user:${user.id}`);
    if (staff(user)) socket.join('staff');
    const notifyStaff = () => io.to('staff').emit('staff:notification', {
        openCount: moderation.data.reports.filter(report => report.status === 'open').length
    });
    if (staff(user)) socket.emit('staff:notification', {
        openCount: moderation.data.reports.filter(report => report.status === 'open').length
    });
    const staffRequest = handler => (request, reply) => {
        if (typeof reply !== 'function') return;
        try { reply({ ok: true, ...handler(accounts.authenticate(token), request) }); }
        catch (error) { reply({ ok: false, error: error.message || 'הפעולה נכשלה.' }); }
    };
    socket.on('player:report', staffRequest((actor, request) => {
        const target = accounts.findUser(request?.username);
        if (!target || ![...players.values()].some(player => player.userId === target.id && player.room === room && !player.vanished)) {
            throw Error('השחקן אינו נמצא בחדר.');
        }
        moderation.report(actor, target, room, request); notifyStaff(); return {};
    }));
    socket.on('staff:inbox', staffRequest(actor => ({ ...moderation.inbox(actor),
        updateMode: actor.isAdmin ? whitelist.data.maintenance : undefined,
        moderators: actor.isAdmin ? [...accounts.users.values()].map(user => accounts.findUser(user.username))
            .filter(user => user.isModerator).map(user => user.username) : [] })));
    socket.on('staff:chatlog', staffRequest((actor, request) => staffLog.list(actor, request?.before)));
    socket.on('admin:couponList', staffRequest(actor => ({ codes: coupons.list(actor) })));
    socket.on('admin:couponCreate', staffRequest((actor, request) => ({ codes: coupons.create(actor, request, getCatalog()) })));
    socket.on('admin:couponDisable', staffRequest((actor, request) => ({ codes: coupons.disable(actor, request?.id) })));
    socket.on('staff:recentRegistrations', staffRequest(actor => {
        if (!staff(actor)) throw Error('הפעולה זמינה לצוות בלבד.');
        return { usernames: accounts.recentRegistrations() };
    }));
    socket.on('admin:onlinePlayers', staffRequest(actor => {
        if (!staff(actor)) throw Error('הפעולה זמינה לצוות בלבד.');
        const online = new Map([...players.values()].map(player => [player.userId, {
            username: player.username, room: player.room, vanished: player.vanished === true
        }]));
        return { players: [...online.values()].sort((a, b) => a.username.localeCompare(b.username, 'he')) };
    }));
    socket.on('staff:resolve', staffRequest((actor, request) => {
        moderation.resolve(actor, request?.id); notifyStaff(); return {};
    }));
    socket.on('staff:deleteReport', staffRequest((actor, request) => {
        moderation.deleteReport(actor, request?.id); notifyStaff(); return {};
    }));
    socket.on('admin:whitelist', staffRequest(actor => whitelist.list(actor)));
    socket.on('admin:updateWhitelist', staffRequest((actor, request) => {
        const result = whitelist.update(actor, request, name => accounts.findUser(name));
        for (const player of [...players.values()]) {
            const access = whitelist.access(accounts.findUser(player.username));
            if (access.allowed) continue;
            const client = io.sockets.sockets.get(player.id);
            client?.emit('accessDenied', { message: access.message }); client?.disconnect(true);
        }
        return result;
    }));
    socket.on('staff:announce', staffRequest((actor, request) => {
        const recipients = [...players.values()].filter(player => request?.scope === 'all' || player.room === room);
        const result = moderation.announcement(actor, room, request, recipients.length);
        if (!result.replayed) {
            const message = result.value;
            const profile = inventories.snapshot(actor, getCatalog());
            const payload = { id: message.id, sender: message.actor, role: message.senderRole,
                message: message.message, at: message.at,
                appearance: { gender: actor.gender, equipped: profile.equipped } };
            for (const player of recipients) io.to(player.id).emit('staff:announcement', payload);
        }
        return { announcementId: result.value.id, recipientCount: result.value.recipientCount };
    }));
    socket.on('staff:sanction', staffRequest((actor, request) => {
        const target = accounts.findUser(request?.username);
        const sanction = ['ipban', 'ipunban'].includes(request?.action)
            ? moderation.networkSanction(actor, target, request,
                [...accounts.users.values()].map(user => accounts.findUser(user.username)).filter(staff).map(user => user.id))
            : moderation.sanction(actor, target, request);
        io.to(`user:${target.id}`).emit('moderation:notice', { message: request.action === 'mute'
            ? moderation.muteMessage(target.id) : request.action === 'unmute' ? 'ההשתקה שלכם בוטלה.' : 'מצב ההרחקה עודכן.' });
        if (request.action === 'ban' || request.action === 'ipban') {
            trades.cancelForUser(target.id);
            accounts.revokeUserSessions(target.id);
            io.to(`user:${target.id}`).emit('accessDenied', { message: moderation.banMessage(target.id) });
            io.in(`user:${target.id}`).disconnectSockets(true);
            if (request.action === 'ipban') for (const player of [...players.values()]) {
                const connection = io.sockets.sockets.get(player.id);
                const networkDenied = moderation.networkBanMessage(connection?.data.clientIp);
                if (!networkDenied) continue;
                trades.cancelForUser(player.userId); accounts.revokeUserSessions(player.userId);
                connection?.emit('accessDenied', { message: networkDenied }); connection?.disconnect(true);
            }
        }
        return { sanction };
    }));
    socket.on('staff:role', staffRequest((actor, request) => {
        const target = accounts.findUser(request?.username);
        const updated = accounts.setModerator(actor, target, request?.enabled);
        trades.cancelForUser(updated.id);
        io.in(`user:${updated.id}`).socketsLeave('staff');
        for (const player of players.values()) if (player.userId === updated.id) {
            player.isModerator = updated.isModerator; player.role = updated.role; broadcastPlayer(player);
        }
        io.to(`user:${updated.id}`).emit('roleUpdated', { user: updated, inventory: inventories.snapshot(updated, getCatalog()) });
        return {};
    }));
    const initial = socket.handshake.auth?.player || {};
    let startingPosition = {
        x: Number.isFinite(initial.x) ? initial.x : 640,
        y: Number.isFinite(initial.y) ? initial.y : 360
    };
    if (roomColliders.length) startingPosition = resolveMovement(startingPosition, startingPosition, roomColliders);
    let inventory;
    try {
        inventories.rememberRoom(user, room);
        inventories.grantNewYearGift(user, getCatalog());
        inventory = inventories.snapshot(user, getCatalog());
    }
    catch (error) {
        console.error('Cannot load player inventory:', error.code || error.name);
        socket.emit('inventoryError', 'לא ניתן לטעון את תיק החפצים.');
        socket.disconnect(true);
        return;
    }
    if (user.isAdmin === true && !initializedVanishSessions.has(token)) {
        initializedVanishSessions.add(token);
        vanishedAdmins.add(user.id);
        // A newly authenticated admin session also hides any existing tabs.
        for (const player of players.values()) {
            if (player.userId !== user.id || player.vanished) continue;
            player.vanished = true;
            trades.cancelForSocket(player.id);
            io.to(player.room).except(player.id).emit('playerLeft', player.id);
            io.to(player.id).emit('vanishState', { active: true });
        }
    }
    players.set(socket.id, {
        id: socket.id,
        room,
        x: startingPosition.x,
        y: startingPosition.y,
        userId: user.id,
        username: user.username,
        createdAt: user.createdAt,
        gender: user.gender === 'female' ? 'female' : 'male',
        isAdmin: user.isAdmin === true,
        isModerator: user.isModerator === true,
        role: user.role || (user.isAdmin ? 'admin' : 'player'),
        vanished: user.isAdmin === true && vanishedAdmins.has(user.id),
        equipped: inventory.equipped,
        level: inventory.level,
        rankingPoints: inventory.rankingPoints,
        pointsToNextLevel: inventory.pointsToNextLevel,
        shirt: inventory.equipped.shirt,
        direction: 0,
        facingLeft: false,
        isRunning: false,
        isMoving: false,
        minigame: null,
        afk: false,
        seated: false,
        dancing: false,
        danceStartedAt: null,
        jumpStartedAt: null,
        trading: false
    });
    socket.emit('inventoryUpdated', inventory);
    socket.emit('itemRaritiesUpdated', rarities.snapshot());
    const setMinigame = game => {
        const player = players.get(socket.id);
        if (!player || player.minigame === game) return;
        player.minigame = game;
        if (game) trades.cancelForUser(user.id);
        broadcastPlayer(player);
    };
    socket.on('minigame:presence', (request, reply) => {
        if (typeof reply !== 'function') return;
        const validGame = room === 'Game' && request?.game === 'snow-catch'
            || room === 'Cafe' && request?.game === 'coffee-memory'
            || room === 'IglooInterior' && request?.game === 'limit-magic'
            || room === 'IglooCenter' && request?.game === 'ice-escape';
        if (!validGame || typeof request.active !== 'boolean') {
            reply({ ok: false, error: 'משחקון לא תקין.' }); return;
        }
        setMinigame(request.active ? request.game : null);
        reply({ ok: true });
    });
    let snowTimer = null;
    const stopSnowTimer = () => { if (snowTimer) clearInterval(snowTimer); snowTimer = null; };
    const snowState = () => {
        const round = snowGames.get(user.id, socket.id);
        let state = round.snapshot();
        if (state.phase === 'finished') {
            if (!round.result) {
                round.result = inventories.rewardSnow(user, round);
                pushInventory(user);
            }
            state = round.snapshot();
            stopSnowTimer();
        }
        return state;
    };
    for (const action of ['snow:start', 'snow:state', 'snow:finish', 'snow:cancel']) {
        socket.on(action, (request, reply) => {
            if (typeof reply !== 'function') return;
            if (room !== 'Game') { reply({ ok: false, error: 'המשחק זמין בכיכר הראשית בלבד.' }); return; }
            try {
                if (action === 'snow:finish') {
                    const round = snowGames.get(user.id, socket.id);
                    if (request?.id !== round.id) throw new Error('הסיבוב אינו פעיל.');
                    round.finish();
                    stopSnowTimer();
                }
                if (action === 'snow:cancel') {
                    if (request?.id && snowGames.get(user.id, socket.id).id !== request.id) {
                        reply({ ok: true }); return;
                    }
                    snowGames.cancel(user.id, socket.id);
                    stopSnowTimer();
                    setMinigame(null);
                    reply({ ok: true });
                    return;
                }
                if (action === 'snow:start') {
                    const round = snowGames.start(user.id, socket.id);
                    if (round.questStepId === undefined) round.questStepId = inventories.currentQuestStep(user);
                    if (round.questStages === undefined) round.questStages = inventories.questStages(user);
                    setMinigame('snow-catch');
                    stopSnowTimer();
                    snowTimer = setInterval(() => {
                        try { socket.emit('snow:update', snowState()); }
                        catch { socket.emit('snow:error', 'לא ניתן לשמור את התוצאה. לחצו על בדיקת תוצאה כדי לנסות שוב.'); stopSnowTimer(); }
                    }, 100);
                    snowTimer.unref?.();
                }
                reply({ ok: true, state: snowState() });
            } catch (error) { reply({ ok: false, error: error.code ? 'לא ניתן לשמור את התוצאה. נסו שוב.' : error.message }); }
        });
    }
    socket.on('snow:input', request => {
        try {
            const round = snowGames.get(user.id, socket.id);
            if (request?.id === round.id) round.input(request.x);
        } catch { /* A stale input from a closed round is ignored. */ }
    });
    socket.on('disconnect', () => { stopSnowTimer(); snowGames.cancel(user.id, socket.id); });
    for (const action of ['coffee:start', 'coffee:state', 'coffee:choose', 'coffee:clear', 'coffee:finish', 'coffee:cancel']) {
        socket.on(action, (request, reply) => {
            if (typeof reply !== 'function') return;
            if (room !== 'Cafe') { reply({ ok: false, error: 'המשחק זמין בבית הקפה בלבד.' }); return; }
            try {
                if (action === 'coffee:cancel') {
                    coffeeGames.cancel(user.id, socket.id); setMinigame(null);
                    reply({ ok: true }); return;
                }
                const round = action === 'coffee:start' ? coffeeGames.start(user.id, socket.id)
                    : coffeeGames.get(user.id, socket.id);
                if (round.questStages === undefined) round.questStages = inventories.questStages(user);
                if (action !== 'coffee:start' && request?.id !== round.id) throw new Error('המשחק אינו פעיל.');
                if (action === 'coffee:choose') coffeeGames.choose(user.id, socket.id, request.ingredient);
                if (action === 'coffee:clear') round.clear();
                if (action === 'coffee:finish') round.finish();
                let state = round.snapshot();
                if (state.phase === 'finished' && !round.result) {
                    round.result = inventories.rewardCoffee(user, round); pushInventory(user);
                    state = round.snapshot();
                }
                setMinigame(state.phase === 'finished' ? null : 'coffee-memory');
                reply({ ok: true, state });
            } catch (error) { reply({ ok: false, error: error.code ? 'לא ניתן לשמור את התוצאה. נסו שוב.' : error.message }); }
        });
    }
    socket.on('disconnect', () => coffeeGames.cancel(user.id, socket.id));
    let magicTimer;
    const stopMagicTimer = () => { if (magicTimer) clearInterval(magicTimer); magicTimer = null; };
    const magicState = () => {
        const round = magicGames.get(user.id, socket.id);
        const state = round.snapshot();
        if (round.finished && !round.result) {
            round.result = inventories.rewardMagic(user, round); pushInventory(user);
        }
        setMinigame(round.finished ? null : 'limit-magic');
        if (round.finished) stopMagicTimer();
        return { ...state, result: round.result };
    };
    for (const action of ['start', 'state', 'rotate', 'fire', 'next', 'finish', 'cancel']) {
        socket.on(`magic:${action}`, (request, reply) => {
            if (typeof reply !== 'function') return;
            if (room !== 'IglooInterior') { reply({ ok: false, error: 'המשחק זמין בתוך האיגלו של לימיט בלבד.' }); return; }
            try {
                if (action === 'cancel') {
                    const current = magicGames.rounds.get(user.id);
                    if (current?.owner === socket.id && current.id === request?.id) {
                        magicGames.cancel(user.id, socket.id); stopMagicTimer(); setMinigame(null);
                    }
                    reply({ ok: true }); return;
                }
                const round = action === 'start' ? magicGames.start(user.id, socket.id) : magicGames.get(user.id, socket.id);
                if (round.questStages === undefined) round.questStages = inventories.questStages(user);
                if (action !== 'start' && request?.id !== round.id) throw new Error('המשחק אינו פעיל.');
                if (!['start', 'state'].includes(action)) round.act(action, request);
                const state = magicState();
                if (action === 'start' && !round.finished && !magicTimer) {
                    magicTimer = setInterval(() => {
                        try { socket.emit('magic:update', magicState()); }
                        catch { stopMagicTimer(); socket.emit('magic:error', 'לא ניתן לשמור את התוצאה. בדקו את מצב המשחק כדי לנסות שוב.'); }
                    }, 250);
                    magicTimer.unref?.();
                }
                reply({ ok: true, state });
            } catch (error) { reply({ ok: false, error: error.code ? 'לא ניתן לשמור את התוצאה. נסו שוב.' : error.message }); }
        });
    }
    socket.on('disconnect', () => { stopMagicTimer(); magicGames.cancel(user.id, socket.id); });
    let escapeTimer;
    const stopIceEscapeTimer = () => { if (escapeTimer) clearInterval(escapeTimer); escapeTimer = null; };
    const escapeState = () => {
        const round = escapeGames.get(user.id, socket.id), state = round.snapshot();
        if (round.finished && !round.result) { round.result = inventories.rewardIceEscape(user, round); pushInventory(user); }
        setMinigame(round.finished ? null : 'ice-escape');
        if (round.finished) stopIceEscapeTimer();
        return { ...state, result: round.result };
    };
    for (const action of ['start', 'state', 'finish', 'cancel']) {
        socket.on(`escape:${action}`, (request, reply) => {
            if (typeof reply !== 'function') return;
            if (room !== 'IglooCenter') { reply({ ok: false, error: 'המשחק זמין בלב האי בלבד.' }); return; }
            try {
                accounts.limit(`escape-actions:${user.id}`, 120);
                if (action === 'cancel') {
                    const current = escapeGames.rounds.get(user.id);
                    if (current?.owner === socket.id && current.id === request?.id) {
                        escapeGames.cancel(user.id, socket.id); stopIceEscapeTimer(); setMinigame(null);
                    }
                    reply({ ok: true }); return;
                }
                const round = action === 'start' ? escapeGames.start(user.id, socket.id) : escapeGames.get(user.id, socket.id);
                if (round.questStages === undefined) round.questStages = inventories.questStages(user);
                if (action !== 'start' && round.id !== request?.id) throw Error('המשחק אינו פעיל.');
                if (action === 'finish') round.finish();
                const state = escapeState();
                if (action === 'start' && !round.finished && !escapeTimer) {
                    escapeTimer = setInterval(() => {
                        try {
                            const state = escapeState();
                            socket.emit('escape:update', state);
                        } catch { stopIceEscapeTimer(); socket.emit('escape:error', 'לא ניתן לשמור את התוצאה. לחצו על בדיקת תוצאה כדי לנסות שוב.'); }
                    }, 40);
                    escapeTimer.unref?.();
                }
                reply({ ok: true, state });
            } catch (error) { reply({ ok: false, error: error.code ? 'לא ניתן לשמור את התוצאה כרגע.' : error.message }); }
        });
    }
    socket.on('escape:input', request => {
        try {
            if (room !== 'IglooCenter') return;
            const round = escapeGames.get(user.id, socket.id);
            if (round.id !== request?.id) return;
            const now = performance.now();
            const budget = socket.data.escapeInputBudget;
            if (!budget || now - budget.startedAt >= 1000) socket.data.escapeInputBudget = { startedAt: now, count: 1 };
            else if (++budget.count > 80) return;
            round.input(request); idlePresence.activity();
        } catch { /* Stale or malformed pointer packets cannot change a round. */ }
    });
    socket.on('disconnect', () => { stopIceEscapeTimer(); escapeGames.cancel(user.id, socket.id); });
    for (const action of ['admin:quests', 'admin:saveQuest']) {
        socket.on(action, (request, reply) => {
            if (typeof reply !== 'function') return;
            if (!accounts.authenticate(token)?.isAdmin) {
                reply({ ok: false, error: 'הפעולה זמינה למנהלים בלבד.' }); return;
            }
            try {
                if (residentQuests.residentRooms[request?.residentId] !== room) throw Error('פתחו את חלון התושב בחדר שלו.');
                const quests = action === 'admin:saveQuest' ? questEditor.save(request.residentId, request)
                    : questEditor.list(request.residentId);
                reply({ ok: true, quests });
                if (action === 'admin:saveQuest') {
                    const updated = new Set();
                    for (const player of players.values()) {
                        if (updated.has(player.userId)) continue;
                        updated.add(player.userId);
                        const recipient = accounts.findUser(player.username);
                        if (recipient) {
                            try { pushInventory(recipient); }
                            catch (error) { console.error('Cannot refresh quests for player:', error.code || error.name); }
                        }
                    }
                }
            } catch (error) { reply({ ok: false, error: error.code ? 'לא ניתן לשמור את המשימות. נסו שוב.' : error.message }); }
        });
    }
    for (const action of ['admin:items', 'admin:setItemRarity']) {
        socket.on(action, (request, reply) => {
            if (typeof reply !== 'function') return;
            if (!accounts.authenticate(token)?.isAdmin) {
                reply({ ok: false, error: 'הפעולה זמינה למנהלים בלבד.' });
                return;
            }
            try {
                const catalog = getCatalog();
                if (action === 'admin:setItemRarity') {
                    const values = rarities.set(request?.itemId, request?.rarity, catalog);
                    io.to('Game').emit('itemRaritiesUpdated', values);
                    io.to('Shop').emit('itemRaritiesUpdated', values);
                    io.to('Cafe').emit('itemRaritiesUpdated', values);
                    io.to('IglooCenter').emit('itemRaritiesUpdated', values);
                    io.to('IglooInterior').emit('itemRaritiesUpdated', values);
                    reply({ ok: true, rarities: values });
                } else {
                    const values = rarities.snapshot();
                    reply({ ok: true, items: catalog.items.map(item => ({
                        id: item.id, name: item.name, rarity: values[item.id] || 'C'
                    })) });
                }
            } catch (error) {
                reply({ ok: false, error: error.code ? 'לא ניתן לשמור את השינוי. נסו שוב.' : error.message });
            }
        });
    }
    if (user.isAdmin) adminItemSets.set(user.id, inventory.items.join('|'));

    for (const action of ['request', 'respond', 'offer', 'confirm', 'cancel']) {
        socket.on(`trade:${action}`, (request, reply) => {
            if (typeof reply !== 'function') return;
            try {
                let id;
                if (action === 'request') id = trades.request(socket.id, request?.targetId);
                else if (action === 'cancel') trades.cancel(socket.id, request?.id);
                else trades[action](socket.id, request);
                reply({ ok: true, ...(id ? { id } : {}) });
            } catch (error) {
                reply({ ok: false, error: error instanceof InventoryError ? error.message : 'לא ניתן לשמור את ההחלפה. הפריטים לא הועברו. נסו שוב.' });
            }
        });
    }

    socket.on('admin:resetPlayer', (request, reply) => {
        if (typeof reply !== 'function') return;
        const manager = accounts.authenticate(token);
        if (!manager?.isAdmin) { reply({ ok: false, error: 'הפעולה זמינה למנהלים בלבד.' }); return; }
        try {
            const recipient = accounts.findUser(request?.username);
            if (!recipient) throw new InventoryError('לא נמצא שחקן בשם הזה.');
            if (request.userId && request.userId !== recipient.id) throw new InventoryError('השחקן השתנה. פתחו את חלון האיפוס מחדש.');
            const result = inventories.resetPlayer(recipient, manager, request, getCatalog());
            if (result.reset) {
                trades.cancelForUser(recipient.id);
                accounts.revokeUserSessions(recipient.id);
            }
            reply({ ok: true, username: recipient.username });
            if (result.reset) {
                io.to(`user:${recipient.id}`).emit('accountReset');
                io.in(`user:${recipient.id}`).disconnectSockets(true);
            }
        } catch (error) {
            reply({ ok: false, error: error instanceof InventoryError ? error.message : 'לא ניתן לשמור את האיפוס. נסו שוב.' });
        }
    });

    socket.on('admin:playerInventory', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            if (!accounts.authenticate(token)?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
            const target = accounts.findUser(request?.username);
            if (!target) throw new AccountError('השחקן לא נמצא.');
            const inventory = inventories.snapshot(target, getCatalog());
            reply({ ok: true, user: target, targetInventory: { items: inventory.items, quantities: inventory.quantities, equipped: inventory.equipped,
                currency: inventory.currency, rankingPoints: inventory.rankingPoints, superCoins: inventory.superCoins,
                unlimitedItems: inventory.unlimitedItems, revision: inventory.revision }, catalog: getCatalog().items.map(({ id, name, slot }) => ({ id, name, slot })) });
        } catch (error) { reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לפתוח את תיק השחקן.' }); }
    });
    socket.on('admin:setCharacterAge', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            const actor = accounts.authenticate(token);
            if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
            accounts.limit(`admin-age:${actor.id}`, 30);
            const updated = accounts.setCharacterAge(actor, request);
            for (const player of players.values()) if (player.userId === updated.id) {
                player.createdAt = updated.createdAt;
                broadcastPlayer(player);
            }
            io.to(`user:${updated.id}`).emit('account:ageUpdated', { createdAt: updated.createdAt });
            reply({ ok: true, user: updated });
        } catch (error) {
            reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לשמור את גיל הדמות כרגע.' });
        }
    });
    socket.on('admin:characterAgeList', staffRequest(actor => ({ users: accounts.listCharacterAges(actor) })));
    socket.on('admin:setCharacterAges', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            const actor = accounts.authenticate(token);
            if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
            const result = accounts.setCharacterAges(actor, request);
            if (!result.replayed) for (const player of players.values()) {
                if (!result.userIds.includes(player.userId)) continue;
                player.createdAt = result.createdAt;
                broadcastPlayer(player);
                io.to(`user:${player.userId}`).emit('account:ageUpdated', { createdAt: result.createdAt });
            }
            reply({ ok: true, ...result });
        } catch (error) {
            reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן לשמור את גילאי השחקנים כרגע.' });
        }
    });
    socket.on('admin:editPlayerItem', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            const actor = accounts.authenticate(token);
            if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
            const target = accounts.findUser(request?.username);
            if (!target || target.id !== request.userId) throw new AccountError('השחקן השתנה. פתחו את הכרטיס מחדש.');
            trades.cancelForUser(target.id);
            inventories.editPlayerItem(target, actor, request, getCatalog());
            const inventory = pushInventory(target);
            reply({ ok: true, targetInventory: { items: inventory.items, quantities: inventory.quantities, equipped: inventory.equipped,
                currency: inventory.currency, rankingPoints: inventory.rankingPoints, superCoins: inventory.superCoins,
                unlimitedItems: inventory.unlimitedItems, revision: inventory.revision } });
        } catch (error) { reply({ ok: false, error: error instanceof AccountError || error instanceof InventoryError ? error.message : 'לא ניתן לשמור את השינוי.' }); }
    });
    socket.on('admin:deletePlayer', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            const actor = accounts.authenticate(token), target = accounts.findUser(request?.username);
            if (!actor?.isAdmin) throw new AccountError('הפעולה זמינה למנהלים בלבד.');
            if (!target) throw new AccountError('השחקן לא נמצא.');
            accounts.deleteUser(actor, target, request, inventories);
            trades.cancelForUser(target.id);
            snowGames.rounds.delete(target.id); coffeeGames.rounds.delete(target.id); magicGames.rounds.delete(target.id); escapeGames.rounds.delete(target.id);
            io.to(`user:${target.id}`).emit('accountReset');
            io.in(`user:${target.id}`).disconnectSockets(true);
            if (whitelist.data.users.some(entry => entry.id === target.id) || whitelist.data.requests.some(entry => entry.id === target.id)) {
                whitelist.save({ ...whitelist.data, users: whitelist.data.users.filter(entry => entry.id !== target.id), requests: whitelist.data.requests.filter(entry => entry.id !== target.id) });
            }
            reply({ ok: true, username: target.username });
        } catch (error) { reply({ ok: false, error: error instanceof AccountError ? error.message : 'לא ניתן למחוק את השחקן כרגע.' }); }
    });

    socket.on('admin:grant', (request, reply) => {
        if (typeof reply !== 'function') return;
        if (!accounts.authenticate(token)?.isAdmin) { reply({ ok: false, error: 'הפעולה זמינה למנהלים בלבד.' }); return; }
        try {
            if (request?.kind === 'item') throw new InventoryError('הוספת פריטים מתבצעת דרך עריכת תיק השחקן.');
            if (request?.scope === 'room') {
                const recipients = [...players.values()].filter(player => player.room === room)
                    .map(player => accounts.findUser(player.username)).filter(Boolean);
                const recipientCount = inventories.grantRoom(user, room, request, recipients, recipient => pushInventory(recipient));
                reply({ ok: true, scope: 'room', recipientCount });
                return;
            }
            if (request?.scope && request.scope !== 'player') throw new InventoryError('בחרו למי לשלוח את המתנה.');
            const recipient = accounts.findUser(request?.username);
            if (!recipient) throw new InventoryError('לא נמצא שחקן בשם הזה.');
            const gift = inventories.grant(recipient, user, request, getCatalog());
            pushInventory(recipient);
            reply({ ok: true, gift, username: recipient.username });
        } catch (error) {
            reply({ ok: false, error: error instanceof InventoryError ? error.message : 'לא ניתן לשמור את המתנה. נסו שוב.' });
        }
    });

    const inventoryAction = (action, acknowledge) => {
        if (typeof acknowledge !== 'function') return;
        try {
            action();
            acknowledge({ ok: true, inventory: pushInventory(user) });
        } catch (error) {
            if (!(error instanceof InventoryError)) console.error('Inventory save failed:', error.code || error.name);
            acknowledge({ ok: false, code: error instanceof InventoryError ? error.code : undefined, error: error instanceof InventoryError
                ? error.message : 'לא ניתן לשמור את השינוי. נסו שוב.' });
        }
    };
    socket.on('coupon:redeem', (request, reply) => {
        if (typeof reply !== 'function') return;
        let redemption;
        inventoryAction(() => { redemption = coupons.redeem(user, request?.code, getCatalog()); },
            result => reply({ ...result, ...(result.ok ? { redemption } : {}) }));
    });
    socket.on('cafe:secretCup', (request, reply) => {
        if (typeof reply !== 'function') return;
        let secretReward;
        inventoryAction(() => {
            if (room !== 'Cafe') throw new InventoryError('הספל נמצא בבית הקפה.');
            secretReward = inventories.claimCafeSecret(user, getCatalog());
        }, result => reply({ ...result, ...(result.ok ? { secretReward } : {}) }));
    });
    socket.on('admin:ackGift', (request, reply) => inventoryAction(
        () => inventories.acknowledgeGift(user, request?.id, request?.senderId), reply));
    socket.on('rank:ackReward', (request, reply) => inventoryAction(
        () => inventories.acknowledgeRankReward(user, request?.id), reply));
    socket.on('event:ackGift', (request, reply) => inventoryAction(
        () => inventories.acknowledgeSeasonalGift(user, request?.id), reply));
    const questGround = new QuestGround(roomColliders, resolveMovement);
    socket.on('quest:search', (request, reply) => {
        if (typeof reply !== 'function') return;
        try {
            const result = inventories.searchQuestSpot(user, request?.spotId, players.get(socket.id), getCatalog());
            pushInventory(user);
            reply({ ok: true, ...result });
        } catch (error) { reply({ ok: false, error: error.message }); }
    });
    socket.on('quest:find', (request, reply) => inventoryAction(() => {
        inventories.findQuestItem(user, request, players.get(socket.id), getCatalog());
    }, reply));
    for (const action of ['quest:ground', 'quest:collect']) {
        socket.on(action, (request, reply) => {
            if (typeof reply !== 'function') return;
            try {
                const quests = inventories.snapshot(user, getCatalog()).quests;
                if (action === 'quest:collect') {
                    questGround.collect(request?.id, players.get(socket.id), quests, item =>
                        inventories.collectQuestItem(user, item.chainId, item.stepId, getCatalog()));
                    pushInventory(user);
                }
                reply({ ok: true, ground: questGround.list(inventories.snapshot(user, getCatalog()).quests) });
            } catch (error) { reply({ ok: false, error: error.message }); }
        });
    }

    for (const action of ['quest:read', 'quest:accept', 'quest:claim', 'quest:adminComplete']) {
        socket.on(action, (request, reply) => {
            if (typeof reply !== 'function') return;
            let questReward;
            inventoryAction(() => {
                if (action === 'quest:adminComplete' && !canAutoCompleteQuest(accounts.authenticate(token))) {
                    throw new InventoryError('אין הרשאה להשלמה אוטומטית.');
                }
                const quest = inventories.snapshot(user, getCatalog()).quests?.[request?.chainId];
                try { residentQuests.assertResident(quest, room); }
                catch (error) { throw new InventoryError(error.message); }
                if (action === 'quest:read') inventories.readQuest(user, request?.chainId, getCatalog());
                else if (action === 'quest:accept') inventories.acceptQuest(user, request?.chainId, getCatalog());
                else {
                    const step = inventories.snapshot(user, getCatalog()).quests?.[request?.chainId]?.steps?.find(entry => entry.id === request?.stepId);
                    inventories.claimQuest(user, request?.chainId, request?.stepId, getCatalog(), action === 'quest:adminComplete');
                    questReward = { coins: step.coins, rankingPoints: step.rankingPoints, itemId: step.itemReward || null,
                        itemName: step.itemRewardName,
                        pendingItem: Boolean(step.rewardPending && !getCatalog().items.some(item => item.id === step.itemReward)) };
                }
            }, result => reply({ ...result, ...(result.ok && questReward ? { questReward } : {}) }));
        });
    }
    socket.on('inventory:equip', (request, acknowledge) => inventoryAction(() => {
        if (!request || typeof request.itemId !== 'string' || typeof request.equip !== 'boolean') {
            throw new InventoryError('בקשת לבישה לא תקינה.');
        }
        inventories.equip(user, request.itemId, request.equip, getCatalog());
    }, acknowledge));
    socket.on('shop:purchase', (request, acknowledge) => inventoryAction(() => {
        if (!catalogAllowedInRoom(room, request?.catalogId ?? 'main')) throw new InventoryError('הקטלוג אינו זמין בחדר הזה.');
        if (typeof request?.itemId !== 'string') throw new InventoryError('פריט לא תקין.');
        inventories.purchase(user, request.itemId, getCatalog(), request?.catalogId ?? 'main');
    }, acknowledge));
    socket.on('shop:catalog', (request, acknowledge) => {
        if (typeof acknowledge !== 'function') return;
        if (!catalogAllowedInRoom(room, request?.catalogId ?? 'main')) { acknowledge({ ok: false, error: 'הקטלוג אינו זמין בחדר הזה.' }); return; }
        try {
            const catalogId = request?.catalogId ?? 'main';
            acknowledge({ ok: true, catalogId, items: inventories.shopCatalog(getCatalog(), catalogId),
                inventory: inventories.snapshot(user, getCatalog()) });
        } catch { acknowledge({ ok: false, error: 'לא ניתן לטעון את הקטלוג.' }); }
    });

    socket.emit('currentPlayers', Object.fromEntries(
        [...players].filter(([id, player]) => player.room === room && (!player.vanished || id === socket.id))
            .map(([id, player]) => [id, { ...player, serverTime: Date.now() }])
    ));

    broadcastPlayer(players.get(socket.id), 'playerJoined', socket);
    staffLog.record('join', user, room);

    const idlePresence = require('./idle-presence.cjs').createIdlePresence(active => {
        const player = players.get(socket.id);
        if (!player) return;
        player.afk = active;
        broadcastPlayer(player);
    });
    socket.on('player:activity', () => idlePresence.activity());

    socket.on('admin:afk', (request, reply) => {
        if (typeof reply !== 'function') return;
        if (!accounts.authenticate(token)?.isAdmin || typeof request?.active !== 'boolean') {
            reply({ ok: false, error: '?????? ????? ??????? ????.' }); return;
        }
        const player = players.get(socket.id);
        if (!player) { reply({ ok: false, error: '????? ???? ????? ????.' }); return; }
        idlePresence.manual(request.active);
        reply({ ok: true, active: player.afk });
    });

    socket.on('player:sit', (request, reply) => {
        if (typeof reply !== 'function') return;
        if (!accounts.authenticate(token) || typeof request?.active !== 'boolean'
            || request.direction !== undefined && (!Number.isInteger(request.direction) || request.direction < 0 || request.direction > 6)
            || request.facingLeft !== undefined && typeof request.facingLeft !== 'boolean') {
            reply({ ok: false, error: 'בקשת ישיבה לא תקינה.' }); return;
        }
        const player = players.get(socket.id);
        if (!player) { reply({ ok: false, error: 'השחקן אינו מחובר.' }); return; }
        if (request.direction !== undefined) player.direction = request.direction;
        if (request.facingLeft !== undefined) player.facingLeft = request.facingLeft;
        player.seated = request.active;
        player.jumpStartedAt = null;
        player.dancing = false;
        player.danceStartedAt = null;
        player.isMoving = false;
        player.isRunning = false;
        if (background) background.target = null;
        broadcastPlayer(player);
        reply({ ok: true, active: player.seated });
    });

    socket.on('player:dance', (request, reply) => {
        if (typeof reply !== 'function') return;
        if (!accounts.authenticate(token) || typeof request?.active !== 'boolean') {
            reply({ ok: false, error: 'בקשת תנועה לא תקינה.' }); return;
        }
        const player = players.get(socket.id);
        if (!player) { reply({ ok: false, error: 'השחקן אינו מחובר.' }); return; }
        player.dancing = request.active;
        player.jumpStartedAt = null;
        player.danceStartedAt = request.active ? Date.now() : null;
        if (request.active) player.seated = false;
        player.isMoving = false; player.isRunning = false;
        if (background) background.target = null;
        broadcastPlayer(player);
        reply({ ok: true, active: player.dancing, startedAt: player.danceStartedAt });
    });

    socket.on('player:jump', (request, reply) => {
        if (typeof reply !== 'function') return;
        if (!accounts.authenticate(token) || !request || typeof request !== 'object' || Array.isArray(request)
            || request.active !== undefined && typeof request.active !== 'boolean'
            || request.direction !== undefined && (!Number.isInteger(request.direction) || request.direction < 0 || request.direction > 6)
            || request.facingLeft !== undefined && typeof request.facingLeft !== 'boolean') {
            reply({ ok: false, error: 'בקשת קפיצה לא תקינה.' }); return;
        }
        const player = players.get(socket.id);
        if (!player) { reply({ ok: false, error: 'השחקן אינו מחובר.' }); return; }
        if (request.active === false) {
            player.jumpStartedAt = null;
            broadcastPlayer(player);
        } else if (player.jumpStartedAt === null) {
            if (request.direction !== undefined) player.direction = request.direction;
            if (request.facingLeft !== undefined) player.facingLeft = request.facingLeft;
            // Keep a stable phase for every loop and for late room observers.
            player.jumpStartedAt = Date.now();
            player.seated = false; player.dancing = false; player.danceStartedAt = null;
            player.isMoving = false; player.isRunning = false;
            if (background) background.target = null;
            broadcastPlayer(player);
        }
        reply({ ok: true, startedAt: player.jumpStartedAt, serverTime: Date.now() });
    });

    socket.on('admin:vanish', (request, reply) => {
        if (typeof reply !== 'function') return;
        if (!accounts.authenticate(token)?.isAdmin || typeof request?.active !== 'boolean') {
            reply({ ok: false, error: 'הפעולה זמינה למנהלים בלבד.' }); return;
        }
        if (request.active) vanishedAdmins.add(user.id);
        else vanishedAdmins.delete(user.id);
        for (const player of players.values()) {
            if (player.userId !== user.id || player.vanished === request.active) continue;
            player.vanished = request.active;
            if (request.active) io.to(player.room).emit('playerLeft', player.id);
            else broadcastPlayer(player, 'playerJoined');
            io.to(player.id).emit('vanishState', { active: request.active });
        }
        if (request.active) trades.cancelForUser(user.id);
        reply({ ok: true, active: request.active });
    });

    socket.on('playerProfile', (profile = {}) => {
        if (!profile || typeof profile !== 'object') return;
        const player = players.get(socket.id);
        if (!player) return;

        broadcastPlayer(player, 'playerMoved', socket);
    });

    let lastEmojiAt = -Infinity;
    socket.on('playerEmoji', request => {
        if (players.get(socket.id)?.vanished) return;
        if (!players.has(socket.id) || !Number.isInteger(request?.emoji)
            || request.emoji < 0 || request.emoji >= emojiConfig.frames.length) return;
        const now = Date.now();
        if (now - lastEmojiAt < emojiConfig.cooldown) return;
        lastEmojiAt = now;
        io.to(room).emit('playerEmoji', { id: socket.id, emoji: request.emoji });
    });

    socket.on('chatMessage', (message, reply) => {
        try {
            if (players.get(socket.id)?.vanished || !players.has(socket.id)) throw Error('אי אפשר לשלוח הודעה כרגע.');
            const text = moderation.chat(accounts.authenticate(token), room, message);
            socket.to(room).emit('chatMessage', { id: socket.id, message: text });
            if (typeof reply === 'function') reply({ ok: true, message: text });
        } catch (error) {
            if (typeof reply === 'function') reply({ ok: false, error: error.message });
            else socket.emit('chatError', { message: error.message });
        }
    });

    // A bounded distance budget absorbs packet jitter without allowing an idle
    // client to bank seconds of movement or gain speed by sending more packets.
    let movementAt = performance.now();
    let movementCredit = 24;
    const updatePosition = (position) => {
        const player = players.get(socket.id);
        if (!player) return;

        if (!Number.isFinite(position?.x) || !Number.isFinite(position?.y)) return;

        const now = performance.now();
        const elapsed = Math.max(0, now - movementAt) / 1000;
        movementAt = now;
        const speed = player.isRunning || position.isRunning === true ? 380 : 220;
        movementCredit = Math.min(24 + speed * 0.25, movementCredit + elapsed * speed);
        const margin = roomMovementMargin(room);
        const requestedX = Math.max(margin, Math.min(1280 - margin, position.x));
        const requestedY = Math.max(margin, Math.min(720 - margin, position.y));
        const dx = requestedX - player.x, dy = requestedY - player.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0.01 || position.isMoving === true) {
            player.seated = false; player.dancing = false; player.danceStartedAt = null; player.jumpStartedAt = null;
        }
        const ratio = distance > movementCredit ? movementCredit / distance : 1;
        const limited = { x: player.x + dx * ratio, y: player.y + dy * ratio };
        const bounded = {
            x: Math.max(margin, Math.min(1280 - margin, limited.x)),
            y: Math.max(margin, Math.min(720 - margin, limited.y))
        };
        const destination = roomColliders.length ? resolveMovement(player, bounded, roomColliders) : bounded;
        movementCredit = Math.max(0, movementCredit - Math.hypot(destination.x - player.x, destination.y - player.y));
        player.x = destination.x;
        player.y = destination.y;
        player.direction = Number.isInteger(position.direction) && position.direction >= 0 && position.direction <= 6 ? position.direction : player.direction;
        player.facingLeft = Boolean(position.facingLeft);
        player.isMoving = Boolean(position.isMoving);
        player.isRunning = Boolean(position.isRunning);

        if (Math.hypot(position.x - player.x, position.y - player.y) > 0.01) {
            socket.emit('playerCorrection', { ...player, serverTime: Date.now() });
        }

        broadcastPlayer(player, 'playerMoved', socket);
    };

    let background = null;
    const advanceBackground = () => {
        if (!background) return;
        const player = players.get(socket.id);
        const now = performance.now();
        const delta = Math.max(0, now - background.updatedAt) / 1000;
        background.updatedAt = now;
        movementAt = now;
        movementCredit = 0;
        const target = background.target;
        const previous = { x: player.x, y: player.y };
        if (target) {
            player.seated = false;
            player.dancing = false; player.danceStartedAt = null;
            player.jumpStartedAt = null;
            const dx = target.x - player.x;
            const dy = target.y - player.y;
            const distance = Math.hypot(dx, dy);
            const step = (player.isRunning ? 380 : 220) * delta;
            if (distance <= step) {
                player.x = target.x;
                player.y = target.y;
                background.target = null;
                player.isMoving = false;
                player.isRunning = false;
            } else {
                player.x += dx / distance * step;
                player.y += dy / distance * step;
                player.isMoving = true;
            }
        } else {
            player.isMoving = false;
            player.isRunning = false;
        }
        if (roomColliders.length) {
            const resolved = resolveMovement(previous, player, roomColliders);
            player.x = resolved.x;
            player.y = resolved.y;
            if (target && delta > 0 && Math.hypot(player.x - previous.x, player.y - previous.y) < 0.01) {
                background.target = null;
                player.isMoving = false;
                player.isRunning = false;
            }
        }
        broadcastPlayer(player, 'playerMoved', socket);
        socket.emit('backgroundState', { ...player, serverTime: Date.now() });
    };

    socket.on('playerMove', position => {
        if (!background) updatePosition(position);
    });

    socket.on('playerBackground', (request, acknowledge) => {
        if (!request || typeof request.hidden !== 'boolean') return;
        if (request.hidden) {
            if (background) { advanceBackground(); return; }
            if (!Number.isFinite(request.state?.x) || !Number.isFinite(request.state?.y)) return;
            updatePosition(request.state);
            const target = request.target;
            const movementMargin = roomMovementMargin(room);
            background = {
                updatedAt: performance.now(),
                target: Number.isFinite(target?.x) && Number.isFinite(target?.y)
                    ? { x: Math.max(movementMargin, Math.min(1280 - movementMargin, target.x)),
                        y: Math.max(movementMargin, Math.min(720 - movementMargin, target.y)) } : null
            };
            if (background.target) {
                const skyline = roomColliders.filter(wall => wall.type === 'skyline');
                if (skyline.length) background.target = resolveMovement(background.target, background.target, skyline);
            }
            advanceBackground();
        } else {
            advanceBackground();
            background = null;
            if (typeof acknowledge === 'function') acknowledge({ ...players.get(socket.id) });
        }
    });

    const backgroundTimer = setInterval(() => {
        idlePresence.tick();
        if (background?.target) advanceBackground();
    }, 50);

    socket.on('disconnect', () => {
        trades.cancelForSocket(socket.id);
        staffLog.record('leave', user, room);
        clearInterval(backgroundTimer);
        players.delete(socket.id);
        if (![...players.values()].some(player => player.userId === user.id)) adminItemSets.delete(user.id);
        if (!vanishedAdmins.has(user.id)) io.to(room).emit('playerLeft', socket.id);

        console.log('Player disconnected:', socket.id);
    });

    socket.on('auth:logout', (acknowledge) => {
        trades.cancelForSocket(socket.id);
        accounts.logout(token);
        if (typeof acknowledge === 'function') acknowledge();
        else socket.disconnect(true);
    });
});

// Admin ownership is derived from the current catalog, never copied into every account file.
const catalogTimer = setInterval(() => {
    const checked = new Set();
    for (const player of players.values()) {
        if (!player.isAdmin || checked.has(player.userId)) continue;
        checked.add(player.userId);
        const user = { id: player.userId, username: player.username, isAdmin: true };
        try {
            const inventory = inventories.snapshot(user, getCatalog());
            if (inventory.items.join('|') !== adminItemSets.get(user.id)) pushInventory(user);
        } catch (error) { console.error('Cannot refresh admin inventory:', error.code || error.name); }
    }
}, 1000);
catalogTimer?.unref?.();

module.exports = { io };
