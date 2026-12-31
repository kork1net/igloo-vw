const fs = require('node:fs');
const path = require('node:path');
const { normalizeEquipment } = require('../scripts/item-catalog.cjs');
const economy = require('./economy.json');
const shopCatalogFile = path.join(__dirname, 'shop-catalog.json');
const { starterColors } = require('../shared/registration.json');
const WHITE = 'body-color/white';
const { maxItemQuantity } = require('../shared/inventory-rules.json');
const { rewards, config: snowConfig } = require('./snow-game.cjs');
const { coffeeRewards } = require('./coffee-game.cjs');
const { magicRewards } = require('./magic-game.cjs');
const { escapeRewards } = require('./ice-escape-game.cjs');
const { rankForPoints } = require('./ranks.cjs');
const rankRewards = require('../shared/rank-rewards.json');
const rankSuperCoinRewards = require('../shared/rank-supercoin-rewards.json');
const rooms = require('../shared/rooms.json');
const { canEnterRoom } = require('../shared/room-access.js');
const { canAutoCompleteQuest } = require('../shared/quest-permissions.js');
const { chain, questView, activeQuestStep } = require('./quests.cjs');
const residentQuests = require('./resident-quests.cjs');
const cupSearch = require('../shared/cup-search.json');
const findSpots = require('../shared/quest-find-spots.json');
const newYearGift = require('../shared/new-year-gift.json');
const { isBalloonCatalogActive, balloonCatalogEndsAt } = require('../shared/shop-access.js');
const { randomInt } = require('node:crypto');

class InventoryError extends Error {}

class Inventories {
    constructor(directory = path.join(__dirname, 'data/players')) {
        this.directory = path.resolve(directory);
        this.profiles = new Map();
        this.tradeRecoveryNeeded = true;
        this.recoverTrades();
    }

    filename(user) {
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(user.id)) throw new Error('Invalid player ID');
        return path.join(this.directory, `${user.id}.json`);
    }

    newProfile(user, revision = 0) {
        const starterColor = starterColors.includes(user.starterColor) ? user.starterColor : WHITE;
        return { version: 2, items: [starterColor], quantities: { [starterColor]: 1 },
            equipped: { bodyColor: starterColor }, currency: economy.startingCurrency, superCoins: 0,
            purchasedItems: [], rankRewardsThrough: 1, revision };
    }

    resetPlayer(user, admin, request, catalog) {
        if (!admin.isAdmin) throw new InventoryError('הפעולה זמינה למנהלים בלבד.');
        if (typeof request?.id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(request.id)) {
            throw new InventoryError('בקשת איפוס לא תקינה.');
        }
        if (typeof request.confirmUsername !== 'string'
            || request.confirmUsername.normalize('NFKC').trim().toLowerCase() !== user.username.normalize('NFKC').toLowerCase()) {
            throw new InventoryError('לאישור האיפוס יש להקליד את שם השחקן שנבחר.');
        }
        const previous = this.load(user);
        const history = previous.adminResetHistory || [];
        if (history.some(entry => entry.id === request.id && entry.adminId === admin.id)) {
            return { reset: false, inventory: this.snapshot(user, catalog) };
        }
        const profile = this.newProfile(user, (previous.revision || 0) + 1);
        // Keep receipts without pending notices so retrying an old gift cannot restore wiped balances.
        profile.adminGrants = (previous.adminGrants || []).map(gift => ({ ...gift, acknowledged: true }));
        profile.couponReceipts = previous.couponReceipts || {};
        profile.seasonalGifts = Object.fromEntries(Object.entries(previous.seasonalGifts || {})
            .map(([id, gift]) => [id, { ...gift, acknowledged: true }]));
        profile.adminResetHistory = [...history, { id: request.id, adminId: admin.id, at: Date.now() }];
        this.persist(user, profile);
        return { reset: true, inventory: this.snapshot(user, catalog) };
    }

    editPlayerItem(user, admin, request, catalog) {
        if (!admin?.isAdmin) throw new InventoryError('הפעולה זמינה למנהלים בלבד.');
        if (user.isAdmin) throw new InventoryError('למנהלים יש תמיד את כל הפריטים בכמות אינסופית.');
        if (!catalog.items.some(item => item.id === request?.itemId) || !Number.isSafeInteger(request.quantity)
            || request.quantity < 0 || request.quantity > maxItemQuantity) throw new InventoryError('בחרו פריט וכמות בין 0 ל-20.');
        const profile = this.load(user);
        if (request.revision !== (profile.revision || 0)) throw new InventoryError('התיק השתנה מאז שנפתח. רעננו לפני שינוי נוסף.');
        const quantities = this.quantities(profile);
        if (request.quantity) quantities[request.itemId] = request.quantity; else delete quantities[request.itemId];
        const equipped = { ...profile.equipped };
        for (const [slot, id] of Object.entries(equipped)) if (id === request.itemId && !request.quantity) equipped[slot] = null;
        this.persist(user, { ...profile, items: Object.keys(quantities), quantities, equipped, revision: (profile.revision || 0) + 1 });
        return this.snapshot(user, catalog);
    }

    load(user) {
        if (this.tradeRecoveryNeeded) this.recoverTrades();
        if (this.profiles.has(user.id)) return this.profiles.get(user.id);
        const filename = this.filename(user);
        let profile;
        if (fs.existsSync(filename)) {
            profile = JSON.parse(fs.readFileSync(filename, 'utf8'));
            if (!Array.isArray(profile.items) || !profile.equipped
                || !Number.isSafeInteger(profile.currency) || profile.currency < 0) {
                throw new Error('Invalid saved player inventory');
            }
        } else {
            profile = this.newProfile(user);
            this.persist(user, profile);
        }
        this.profiles.set(user.id, profile);
        return profile;
    }

    persist(user, profile) {
        if (this.tradeRecoveryNeeded) this.recoverTrades();
        const filename = this.filename(user);
        fs.mkdirSync(this.directory, { recursive: true });
        fs.writeFileSync(filename + '.tmp', JSON.stringify(profile, null, 2));
        fs.renameSync(filename + '.tmp', filename);
        // Publish only after the atomic file replacement succeeds.
        this.profiles.set(user.id, profile);
    }

    quantities(profile) {
        const legacy = {};
        for (const id of profile.items) legacy[id] = (legacy[id] || 0) + 1;
        return Object.fromEntries(Object.entries(legacy).map(([id, count]) => {
            const quantity = profile.quantities?.[id] ?? count;
            if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error('Invalid item quantity');
            return [id, quantity];
        }));
    }

    addItem(profile, itemId) {
        const quantities = this.quantities(profile);
        quantities[itemId] = (quantities[itemId] || 0) + 1;
        if (quantities[itemId] > maxItemQuantity) throw new InventoryError(`אפשר להחזיק עד ${maxItemQuantity} עותקים מכל פריט.`);
        if (!Number.isSafeInteger(quantities[itemId])) throw new InventoryError('כמות הפריט חורגת מהמותר.');
        return { version: 2, items: Object.keys(quantities), quantities };
    }

    grantNewYearGift(user, catalog, now = Date.now()) {
        if (!Number.isFinite(now) || now >= Date.parse(newYearGift.endsAt)
            || !catalog.items.some(item => item.id === newYearGift.itemId)) return;
        const profile = this.load(user);
        if (profile.seasonalGifts?.[newYearGift.id]) return;
        const pending = !user.isAdmin && (this.quantities(profile)[newYearGift.itemId] || 0) >= maxItemQuantity;
        const itemChange = pending
            ? { pendingQuestItems: [...new Set([...(profile.pendingQuestItems || []), newYearGift.itemId])] }
            : user.isAdmin ? {} : this.addItem(profile, newYearGift.itemId);
        this.persist(user, { ...profile, ...itemChange,
            seasonalGifts: { ...profile.seasonalGifts, [newYearGift.id]: {
                id: newYearGift.id, itemId: newYearGift.itemId, awardedAt: now, acknowledged: false
            } }, revision: (profile.revision || 0) + 1 });
    }

    acknowledgeSeasonalGift(user, id) {
        if (id !== newYearGift.id) throw new InventoryError('מתנת אירוע לא תקינה.');
        const profile = this.load(user), gift = profile.seasonalGifts?.[id];
        if (!gift || gift.acknowledged) return;
        this.persist(user, { ...profile, seasonalGifts: { ...profile.seasonalGifts,
            [id]: { ...gift, acknowledged: true } }, revision: (profile.revision || 0) + 1 });
    }

    snapshot(user, catalog) {
        let profile = this.load(user);
        const level = rankForPoints(profile.rankingPoints || 0, user.isAdmin).level;
        const awarded = profile.rankRewardsThrough || 1;
        const earned = Object.entries(rankRewards).filter(([rank]) => Number(rank) > awarded && Number(rank) <= level);
        if (earned.length) {
            const coins = earned.reduce((sum, [, amount]) => sum + amount, 0);
            const specialCoins = earned.reduce((sum, [rank]) => sum + (rankSuperCoinRewards[rank] || 0), 0);
            const currency = profile.currency + coins;
            const superCoins = (profile.superCoins || 0) + specialCoins;
            if (!Number.isSafeInteger(currency)) throw new InventoryError('יתרת המטבעות חורגת מהמותר.');
            if (!Number.isSafeInteger(superCoins)) throw new InventoryError('יתרת הסופר קוינס חורגת מהמותר.');
            const notice = { id: `rank-${awarded}-${level}`, from: awarded, to: level, coins,
                ...(specialCoins ? { superCoins: specialCoins } : {}),
                retroactive: profile.rankRewardsThrough === undefined };
            profile = { ...profile, currency, superCoins, rankRewardsThrough: level,
                rankRewardNotices: [...(profile.rankRewardNotices || []), notice], revision: (profile.revision || 0) + 1 };
            this.persist(user, profile);
        } else if (profile.rankRewardsThrough === undefined) {
            profile = { ...profile, rankRewardsThrough: 1 };
            this.persist(user, profile);
        }
        const rewardAliases = { 'hands/field-notebook': 'hands/notebook',
            'hands/star-atlas': 'hands/atlas',
            'hat/prism-crown': 'hat/minsara-crown',
            'hat/aurora-beanie': 'hat/aurora-hat',
            'hands/explorer-compass': 'hands/compass',
            'accessory/night-watch-pin': 'hands/flashlight',
            'hat/frost-goggles': 'accessory/binoculars-glasses',
            'accessory/crystal-amulet-necklace': 'accessory/amethyst-necklace' };
        if (profile.pendingQuestItems?.some(id => rewardAliases[id])) {
            profile = { ...profile, pendingQuestItems: [...new Set(profile.pendingQuestItems.map(
                id => rewardAliases[id] || id))], revision: (profile.revision || 0) + 1 };
            this.persist(user, profile);
        }
        const pending = profile.pendingQuestItems || [];
        for (const id of pending) {
            if (user.isAdmin || !catalog.items.some(item => item.id === id)
                || (this.quantities(profile)[id] || 0) >= maxItemQuantity) continue;
            profile = { ...profile, ...this.addItem(profile, id),
                pendingQuestItems: profile.pendingQuestItems.filter(value => value !== id),
                revision: (profile.revision || 0) + 1 };
            this.persist(user, profile);
        }
        const known = new Set(catalog.items.map(item => item.id));
        const items = user.isAdmin ? [...known]
            : [...new Set(profile.items)].filter(id => known.has(id));
        const owned = new Set(items);
        const equipped = normalizeEquipment(profile.equipped, catalog);
        for (const slot of Object.keys(equipped)) {
            if (!owned.has(equipped[slot])) equipped[slot] = null;
        }
        if (!equipped.bodyColor) {
            equipped.bodyColor = owned.has(WHITE) ? WHITE
                : catalog.items.find(item => item.slot === 'bodyColor' && owned.has(item.id))?.id || null;
        }
        const rankingPoints = profile.rankingPoints || 0;
        const superCoins = profile.superCoins ?? 0;
        if (!Number.isSafeInteger(superCoins) || superCoins < 0) throw new Error('Invalid super coin balance');
        const quantities = this.quantities(profile);
        return { lastRoom: rooms.includes(profile.lastRoom) && canEnterRoom(user, profile.lastRoom) ? profile.lastRoom : 'Game',
            items, quantities: Object.fromEntries(items.map(id => [id, user.isAdmin ? null : quantities[id]])),
            unlimitedItems: user.isAdmin === true, maxItemQuantity, equipped, currency: profile.currency, superCoins, revision: profile.revision || 0,
            rankingPoints, ...rankForPoints(rankingPoints, user.isAdmin), snowBest: profile.snowBest || 0,
            rankRewardNotices: profile.rankRewardNotices || [],
            seasonalGifts: Object.values(profile.seasonalGifts || {}).filter(gift => !gift.acknowledged)
                .map(gift => ({ ...gift, pending: (profile.pendingQuestItems || []).includes(gift.itemId) })),
            adminGifts: (profile.adminGrants || []).filter(gift => !gift.acknowledged),
            secrets: { cafePictureCup: Boolean(profile.secrets?.['cafe-picture-cup']) },
            quests: Object.fromEntries(Object.entries({ [chain.id]: questView(profile, user, catalog, equipped),
                ...residentQuests.views(profile, user) }).map(([id, quest]) => [id, { ...quest,
                unread: !quest.started && !quest.completed && !(profile.seenQuestChains || []).includes(id) }])) };
    }

    acknowledgeRankReward(user, id) {
        if (typeof id !== 'string') throw new InventoryError('פרס דרגה לא תקין.');
        const profile = this.load(user);
        if (!(profile.rankRewardNotices || []).some(notice => notice.id === id)) return;
        this.persist(user, { ...profile, rankRewardNotices: profile.rankRewardNotices.filter(notice => notice.id !== id),
            revision: (profile.revision || 0) + 1 });
    }

    claimCafeSecret(user, catalog) {
        const itemId = 'hands/coffee-cup', key = 'cafe-picture-cup';
        const profile = this.load(user);
        if (profile.secrets?.[key]) return { claimed: false, itemId };
        if (!catalog.items.some(item => item.id === itemId)) throw new InventoryError('פריט הפרס אינו זמין כרגע.');
        this.persist(user, { ...profile, ...(!user.isAdmin ? this.addItem(profile, itemId) : {}),
            secrets: { ...profile.secrets, [key]: true }, revision: (profile.revision || 0) + 1 });
        return { claimed: true, itemId };
    }

    rememberRoom(user, room) {
        if (!rooms.includes(room) || !canEnterRoom(user, room)) throw new InventoryError('Invalid room');
        const profile = this.load(user);
        if (profile.lastRoom !== room) this.persist(user, { ...profile, lastRoom: room });
    }

    equip(user, itemId, shouldEquip, catalog) {
        const item = catalog.items.find(item => item.id === itemId);
        const inventory = this.snapshot(user, catalog);
        if (!item || !inventory.items.includes(itemId)) {
            throw new InventoryError('הפריט אינו בבעלותך.');
        }
        const equipped = { ...inventory.equipped,
            [item.slot]: shouldEquip ? itemId : item.slot === 'bodyColor' ? inventory.equipped.bodyColor : null };
        if (JSON.stringify(equipped) === JSON.stringify(inventory.equipped)) return inventory;
        const profile = this.load(user);
        this.persist(user, { ...profile, equipped, revision: inventory.revision + 1 });
        return this.snapshot(user, catalog);
    }

    purchase(user, itemId, catalog, catalogId = 'main') {
        const offer = this.shopCatalog(catalog, catalogId).find(item => item.id === itemId);
        if (!offer) {
            throw new InventoryError('הפריט אינו זמין לרכישה.');
        }
        const inventory = this.snapshot(user, catalog);
        if (user.isAdmin) throw new InventoryError('למנהלים כבר יש כמות אינסופית מכל הפריטים.');
        const currency = offer.currency || 'currency';
        if (inventory[currency] < offer.price) {
            const error = new InventoryError('אין לך מספיק מטבעות.');
            if (currency === 'superCoins') error.message = 'אין לכם מספיק סופר קוינס.';
            error.code = 'INSUFFICIENT_FUNDS';
            throw error;
        }
        const profile = this.load(user);
        const previousPurchases = profile.purchasedItems || profile.items.filter(id => id !== (user.starterColor || WHITE));
        this.persist(user, { ...profile, ...this.addItem(profile, itemId),
            purchasedItems: [...new Set([...previousPurchases, itemId])],
            quests: residentQuests.advance(profile, 'purchaseNew', 1, residentQuests.capture(profile)),
            [currency]: inventory[currency] - offer.price, revision: inventory.revision + 1 });
        return this.snapshot(user, catalog);
    }

    readQuest(user, chainId, catalog) {
        const quest = this.snapshot(user, catalog).quests[chainId];
        if (!quest) throw new InventoryError('שרשרת המשימות אינה זמינה.');
        if (!quest.unread) return;
        const profile = this.load(user);
        this.persist(user, { ...profile, seenQuestChains: [...new Set([...(profile.seenQuestChains || []), chainId])],
            revision: (profile.revision || 0) + 1 });
    }

    acceptQuest(user, chainId, catalog) {
        if (chainId !== chain.id) return this.residentQuestAction(user, chainId, catalog);
        const profile = this.load(user);
        if (profile.quests?.[chain.id]?.started) return this.snapshot(user, catalog);
        this.persist(user, { ...profile, quests: { ...profile.quests,
            [chain.id]: { started: true, claimed: 0, claimedIds: [], completed: false } }, revision: (profile.revision || 0) + 1 });
        return this.snapshot(user, catalog);
    }

    claimQuest(user, chainId, stepId, catalog, adminComplete = false) {
        if (adminComplete && !canAutoCompleteQuest(user)) throw new InventoryError('אין הרשאה להשלמה אוטומטית.');
        if (chainId !== chain.id) return this.residentQuestAction(user, chainId, catalog, stepId, adminComplete);
        if (chainId !== chain.id) throw new InventoryError('שרשרת משימות לא קיימת.');
        const inventory = this.snapshot(user, catalog);
        const view = inventory.quests[chain.id];
        const step = view.steps[view.claimedSteps];
        if (!view.started || !step || step.id !== stepId || (!step.ready && !adminComplete)) {
            throw new InventoryError('יש להשלים את המשימה הנוכחית לפני קבלת הפרס.');
        }
        if (step.itemReward && !catalog.items.some(item => item.id === step.itemReward)) {
            throw new InventoryError('פריט הפרס אינו זמין כרגע. נסו שוב מאוחר יותר.');
        }
        const profile = this.load(user);
        this.persist(user, { ...profile,
            currency: profile.currency + step.coins,
            rankingPoints: (profile.rankingPoints || 0) + step.rankingPoints,
            ...(step.itemReward && !user.isAdmin ? this.addItem(profile, step.itemReward) : {}),
            quests: { ...profile.quests, [chain.id]: { ...profile.quests?.[chain.id], started: true, claimed: view.claimedSteps + 1,
                claimedIds: [...view.claimedIds, step.id], completed: view.claimedSteps + 1 === chain.steps.length } },
            revision: inventory.revision + 1 });
        return this.snapshot(user, catalog);
    }

    residentQuestAction(user, chainId, catalog, stepId, adminComplete = false) {
        if (adminComplete && !canAutoCompleteQuest(user)) throw new InventoryError('אין הרשאה להשלמה אוטומטית.');
        const definition = residentQuests.chains.find(entry => entry.id === chainId);
        const profile = this.load(user);
        const view = residentQuests.views(profile, user)[chainId];
        if (!definition || !view) throw new InventoryError('המשימה עדיין אינה זמינה בדרגה שלכם.');
        if (stepId === undefined) {
            if (view.started) return this.snapshot(user, catalog);
            this.persist(user, { ...profile, quests: { ...profile.quests,
                [chainId]: { started: true, claimed: 0, claimedIds: [], progress: {} } }, revision: (profile.revision || 0) + 1 });
        } else {
            const step = view.steps[view.claimedSteps];
            if (!view.started || !step || step.id !== stepId || (!step.ready && !adminComplete)) throw new InventoryError('יש להשלים את הבקשה הנוכחית תחילה.');
            if (step.itemReward && !step.rewardPending && !catalog.items.some(item => item.id === step.itemReward)) {
                throw new InventoryError('פריט הפרס אינו זמין כרגע. נסו שוב מאוחר יותר.');
            }
            this.persist(user, { ...profile, currency: profile.currency + step.coins,
                rankingPoints: (profile.rankingPoints || 0) + step.rankingPoints,
                ...(step.itemReward && !user.isAdmin ? catalog.items.some(item => item.id === step.itemReward)
                    ? this.addItem(profile, step.itemReward) : {
                        pendingQuestItems: [...new Set([...(profile.pendingQuestItems || []), step.itemReward])]
                    } : {}),
                quests: { ...profile.quests, [chainId]: { ...profile.quests[chainId], claimed: view.claimedSteps + 1,
                    ...(definition.steps[view.claimedSteps + 1]?.rule === 'search' ? {
                        search: { target: randomInt(cupSearch.spots.length), checked: [] }
                    } : {}),
                    claimedIds: [...view.claimedIds, step.id] } },
                revision: (profile.revision || 0) + 1 });
        }
        return this.snapshot(user, catalog);
    }

    searchQuestSpot(user, spotId, player, catalog) {
        const profile = this.load(user);
        const definition = residentQuests.chains.find(entry => entry.id === cupSearch.chainId);
        const step = definition && residentQuests.currentStage(profile, definition);
        const saved = profile.quests?.[cupSearch.chainId];
        const spot = cupSearch.spots.find(entry => entry.id === spotId);
        if (!step || step.id !== cupSearch.stepId || !saved.search || !spot
            || player?.room !== cupSearch.room || player.minigame
            || Math.hypot(player.x - spot.x, player.y - spot.y) > 38) {
            throw new InventoryError('התקרבו לנקודת חיפוש פעילה בחנות.');
        }
        if (saved.progress?.[step.id] >= step.target || saved.search.checked.includes(spotId)) {
            throw new InventoryError('כבר בדקתם את המקום הזה.');
        }
        const found = cupSearch.spots[saved.search.target].id === spotId;
        this.persist(user, { ...profile, quests: { ...profile.quests, [cupSearch.chainId]: {
            ...saved, search: { ...saved.search, checked: [...saved.search.checked, spotId] },
            progress: { ...saved.progress, [step.id]: found ? 1 : 0 }
        } }, revision: (profile.revision || 0) + 1 });
        return { inventory: this.snapshot(user, catalog), found };
    }

    findQuestItem(user, request, player, catalog) {
        const profile = this.load(user);
        const definition = residentQuests.chains.find(chain => chain.id === request?.chainId);
        const step = definition && residentQuests.currentStage(profile, definition);
        const spot = findSpots.find(spot => spot.id === request?.spotId);
        if (!step || step.id !== request?.stepId || step.rule !== 'find' || step.findSpot !== spot?.id
            || !player || player.room !== spot.room || player.minigame
            || Math.hypot(player.x - spot.x, player.y - spot.y) > 38) {
            throw new InventoryError('התקרבו לחפץ של המשימה הפעילה.');
        }
        const saved = profile.quests[definition.id];
        if ((!step.progressVersion || saved.progressVersions?.[step.id] === step.progressVersion)
            && (saved.progress?.[step.id] || 0) >= step.target) return;
        const quests = residentQuests.advance(profile, 'find', 1, { [definition.id]: step.id });
        this.persist(user, { ...profile, quests, revision: (profile.revision || 0) + 1 });
    }

    questStages(user) {
        const profile = this.load(user);
        const step = activeQuestStep(profile);
        return { ...residentQuests.capture(profile), ...(step ? { [chain.id]: step.id } : {}) };
    }

    collectQuestItem(user, chainId, stepId, catalog) {
        const profile = this.load(user);
        const definition = residentQuests.chains.find(entry => entry.id === chainId);
        const step = definition && residentQuests.currentStage(profile, definition);
        if (!step || step.id !== stepId || step.rule !== 'collect') throw new InventoryError('האיסוף אינו פעיל.');
        const quests = residentQuests.advance(profile, 'collect', 1, { [chainId]: stepId });
        this.persist(user, { ...profile, quests, revision: (profile.revision || 0) + 1 });
        return this.snapshot(user, catalog);
    }

    currentQuestStep(user) {
        return activeQuestStep(this.load(user))?.id || null;
    }

    rollQuestDrop(chanceBps) {
        return Number.isSafeInteger(chanceBps) && chanceBps > 0 && chanceBps <= 10000
            && randomInt(10000) < chanceBps;
    }

    rewardSnow(user, round) {
        if (round.elapsed < snowConfig.duration && !round.finishedEarly) throw new InventoryError('הסיבוב עדיין לא הסתיים.');
        const profile = this.load(user);
        if (profile.lastSnowRound?.id === round.id) return profile.lastSnowRound;
        const earned = rewards(round.score, round.catches);
        const step = activeQuestStep(profile);
        let quests = profile.quests;
        if (step?.rule === 'snow' && round.questStepId === step.id) {
            const progress = profile.quests[chain.id];
            quests = { ...profile.quests, [chain.id]: { ...progress, snowScores: {
                ...progress.snowScores, [step.id]: Math.max(progress.snowScores?.[step.id] || 0, round.score)
            } } };
        }
        let itemChange = {};
        let questItem = null;
        if (round.elapsed >= snowConfig.duration && !round.finishedEarly) {
            const drop = Object.values(residentQuests.views(profile, user)).find(view => {
                const current = view.steps[view.claimedSteps];
                return view.started && !view.completed && current?.rule === 'snowDrop' && !current.ready
                    && round.questStages?.[view.id] === current.id;
            });
            if (drop) {
                const current = drop.steps[drop.claimedSteps];
                // Store the decision on the server round before persistence, so
                // retries after a disk error never grant another random draw.
                round.questDropRolls ||= {};
                const key = `${drop.id}:${current.id}:${current.progressVersion || 0}`;
                const saved = quests[drop.id];
                const previousAttempts = saved.dropAttempts?.[key];
                const attempts = (Number.isSafeInteger(previousAttempts) && previousAttempts >= 0 ? previousAttempts : 0) + 1;
                quests = { ...quests, [drop.id]: { ...saved, dropAttempts: { ...saved.dropAttempts, [key]: attempts } } };
                const guaranteed = Number.isSafeInteger(current.dropGuaranteedAfter)
                    && current.dropGuaranteedAfter > 0 && attempts >= current.dropGuaranteedAfter;
                if (!Object.hasOwn(round.questDropRolls, key)) round.questDropRolls[key] = guaranteed || this.rollQuestDrop(current.dropChanceBps);
                if (round.questDropRolls[key]) {
                    const pending = !user.isAdmin && (this.quantities(profile)[current.dropItemId] || 0) >= maxItemQuantity;
                    if (pending) itemChange = { pendingQuestItems: [...new Set([...(profile.pendingQuestItems || []), current.dropItemId])] };
                    else if (!user.isAdmin) itemChange = this.addItem(profile, current.dropItemId);
                    quests = residentQuests.advance({ ...profile, quests }, 'snowDrop', 1, round.questStages);
                    questItem = { itemId: current.dropItemId, pending };
                }
            }
        }
        const rankingPoints = (profile.rankingPoints || 0) + earned.rankingPoints;
        const result = { id: round.id, score: round.score, ...earned,
            ...(questItem ? { questItem } : {}),
            totalRankingPoints: rankingPoints, ...rankForPoints(rankingPoints, user.isAdmin),
            best: Math.max(profile.snowBest || 0, round.score) };
        this.persist(user, { ...profile, ...itemChange, currency: profile.currency + earned.coins,
            rankingPoints, snowBest: result.best, lastSnowRound: result,
            quests: residentQuests.advance({ ...profile, quests: residentQuests.advance({ ...profile, quests }, 'snowTotal', round.score, round.questStages) },
                'snowScore', round.score, round.questStages, true),
            revision: (profile.revision || 0) + 1 });
        return result;
    }

    rewardCoffee(user, round) {
        if (!round.finished) throw new InventoryError('המשחק עדיין לא הסתיים.');
        const profile = this.load(user);
        if (profile.lastCoffeeRound?.id === round.id) return profile.lastCoffeeRound;
        const earned = coffeeRewards(round.score, round.orders,
            Number.isFinite(round.finishedAt) && Number.isFinite(round.startedAt)
                ? Math.max(0, round.finishedAt - round.startedAt) : 0);
        const rankingPoints = (profile.rankingPoints || 0) + earned.rankingPoints;
        const result = { id: round.id, score: round.score, orders: round.orders, ...earned };
        const step = activeQuestStep(profile);
        let quests = profile.quests;
        if (step?.rule === 'coffee' && round.questStages?.[chain.id] === step.id) {
            const progress = profile.quests[chain.id];
            quests = { ...quests, [chain.id]: { ...progress, coffeeScores: {
                ...progress.coffeeScores, [step.id]: Math.max(progress.coffeeScores?.[step.id] || 0, round.score)
            } } };
        }
        quests = residentQuests.advance({ ...profile, quests }, 'coffeeOrders', round.orders, round.questStages);
        quests = residentQuests.advance({ ...profile, quests }, 'coffeeOrdersRun', round.orders, round.questStages, true);
        quests = residentQuests.advance({ ...profile, quests }, 'coffeeScore', round.score, round.questStages, true);
        this.persist(user, { ...profile, currency: profile.currency + earned.coins,
            rankingPoints, coffeeBest: Math.max(profile.coffeeBest || 0, profile.lastCoffeeRound?.score || 0, round.score), lastCoffeeRound: result,
            quests, revision: (profile.revision || 0) + 1 });
        return result;
    }

    rewardMagic(user, round) {
        if (!round.finished) throw new InventoryError('המשחק עדיין לא הסתיים.');
        const profile = this.load(user);
        if (profile.lastMagicRound?.id === round.id) return profile.lastMagicRound;
        const result = { id: round.id, score: round.score, ...magicRewards(round.rewardUnits) };
        let quests = residentQuests.advance(profile, 'magicTotal', round.score, round.questStages);
        quests = residentQuests.advance({ ...profile, quests }, 'magicScore', round.score, round.questStages, true);
        quests = residentQuests.advance({ ...profile, quests }, 'magicSolved', round.solved || 0, round.questStages);
        quests = residentQuests.advance({ ...profile, quests }, 'magicSolvedRun', round.solved || 0, round.questStages, true);
        this.persist(user, { ...profile, currency: profile.currency + result.coins,
            quests,
            rankingPoints: (profile.rankingPoints || 0) + result.rankingPoints,
            magicBest: Math.max(profile.magicBest || 0, profile.lastMagicRound?.score || 0, round.score),
            lastMagicRound: result, revision: (profile.revision || 0) + 1 });
        return result;
    }

    rewardIceEscape(user, round) {
        if (!round.finished) throw new InventoryError('המשחק עדיין לא הסתיים.');
        const profile = this.load(user);
        if (profile.lastIceEscapeGemRound?.id === round.id) return profile.lastIceEscapeGemRound;
        const result = { id: round.id, score: round.score, survivedMs: round.elapsed, gemsCollected: round.gemsCollected,
            ...escapeRewards(round.score) };
        let quests = residentQuests.advance(profile, 'escapeGems', round.gemsCollected, round.questStages);
        quests = residentQuests.advance({ ...profile, quests }, 'escapeScore', round.score, round.questStages, true);
        quests = residentQuests.advance({ ...profile, quests }, 'escapeSurvival', Math.floor(round.elapsed / 1000), round.questStages, true);
        this.persist(user, { ...profile, currency: profile.currency + result.coins,
            quests,
            rankingPoints: (profile.rankingPoints || 0) + result.rankingPoints,
            escapeGemBest: Math.max(profile.escapeGemBest || 0, round.score), lastIceEscapeGemRound: result,
            revision: (profile.revision || 0) + 1 });
        return result;
    }

    leaderboard(users, game) {
        const fields = { snow: ['snowBest', 'lastSnowRound'], coffee: ['coffeeBest', 'lastCoffeeRound'],
            magic: ['magicBest', 'lastMagicRound'], escape: ['escapeGemBest', 'lastIceEscapeGemRound'] };
        if (!Object.hasOwn(fields, game)) throw new InventoryError('המשחק אינו קיים.');
        const [bestKey, lastKey] = fields[game];
        const entries = [];
        for (const user of users) {
            // Unplayed accounts need no new profile files just to read a table.
            if (!this.profiles.has(user.id) && !fs.existsSync(this.filename(user))) continue;
            const profile = this.load(user);
            const scores = [profile[bestKey], profile[lastKey]?.score].filter(score => Number.isSafeInteger(score) && score > 0);
            if (scores.length) entries.push({ username: user.username, score: Math.max(...scores) });
        }
        entries.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username, 'he'));
        return entries.slice(0, 10).map((entry, index) => ({ rank: index + 1, ...entry }));
    }

    recoverTrades() {
        const directory = path.join(this.directory, 'trade-transactions');
        if (fs.existsSync(directory)) for (const entry of fs.readdirSync(directory).filter(name => name.endsWith('.json'))) {
            const filename = path.join(directory, entry);
            const saved = JSON.parse(fs.readFileSync(filename, 'utf8'));
            if (!['prepared', 'committed'].includes(saved.phase) || saved.users.length !== 2) throw new Error('Invalid trade journal');
            const profiles = saved.phase === 'committed' ? saved.after : saved.before;
            saved.users.forEach((user, index) => {
                this.writeTradeProfile(user, profiles[index]);
                this.profiles.delete(user.id);
            });
            fs.unlinkSync(filename);
        }
        this.tradeRecoveryNeeded = false;
    }

    writeTradeProfile(user, profile) {
        const filename = this.filename(user);
        fs.writeFileSync(filename + '.tmp', JSON.stringify(profile, null, 2));
        fs.renameSync(filename + '.tmp', filename);
    }

    validateTradeOffer(user, recipient, items, catalog) {
        if (!Array.isArray(items) || items.length > 6
            || items.some(id => typeof id !== 'string')) throw new InventoryError('אפשר להציע עד שישה עותקים בהחלפה.');
        const inventory = this.snapshot(user, catalog);
        const owned = new Set(inventory.items);
        const offered = {};
        for (const id of items) {
            if (!owned.has(id)) throw new InventoryError('אחד הפריטים אינו בבעלותכם.');
            if (!user.isAdmin && (id === WHITE || id === (user.starterColor || WHITE))) throw new InventoryError('אי אפשר להחליף את צבע ההתחלה.');
            offered[id] = (offered[id] || 0) + 1;
            if (!user.isAdmin && offered[id] > inventory.quantities[id]) throw new InventoryError('אין ברשותכם מספיק עותקים מהפריט.');
        }
    }

    exchange(users, offers, catalog, id) {
        if (users.length !== 2 || users[0].id === users[1].id || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw new InventoryError('החלפה לא תקינה.');
        users.forEach((user, index) => this.validateTradeOffer(user, users[1 - index], offers[index], catalog));
        if (!offers.some(items => items.length)) throw new InventoryError('בחרו לפחות פריט אחד להחלפה.');
        const before = users.map(user => this.load(user));
        const after = before.map((profile, index) => {
            if (users[index].isAdmin) return { ...profile, revision: (profile.revision || 0) + 1 };
            const quantities = this.quantities(profile);
            for (const item of offers[index]) quantities[item]--;
            for (const item of offers[1 - index]) {
                quantities[item] = (quantities[item] || 0) + 1;
                if (quantities[item] > maxItemQuantity) throw new InventoryError(`לא ניתן להשלים את ההחלפה: ${users[index].username} יכול להחזיק עד ${maxItemQuantity} עותקים מכל פריט.`);
                if (!Number.isSafeInteger(quantities[item])) throw new InventoryError('כמות הפריט חורגת מהמותר.');
            }
            for (const item of Object.keys(quantities)) if (!quantities[item]) delete quantities[item];
            return { ...profile,
                version: 2, items: Object.keys(quantities), quantities,
                equipped: Object.fromEntries(Object.entries(profile.equipped).map(([slot, item]) => [slot, item && !quantities[item] ? null : item])),
                revision: (profile.revision || 0) + 1
            };
        });
        const directory = path.join(this.directory, 'trade-transactions');
        const filename = path.join(directory, `${id}.json`);
        const journal = { phase: 'prepared', users: users.map(user => ({ id: user.id })), before, after };
        fs.mkdirSync(directory, { recursive: true });
        const writeJournal = () => {
            fs.writeFileSync(filename + '.tmp', JSON.stringify(journal));
            fs.renameSync(filename + '.tmp', filename);
        };
        writeJournal();
        this.tradeRecoveryNeeded = true;
        try {
            users.forEach((user, index) => this.writeTradeProfile(user, after[index]));
            journal.phase = 'committed'; writeJournal();
        } catch (error) {
            // A prepared journal restores BOTH original inventories, even after a crash.
            try { this.recoverTrades(); } catch { /* Keep the journal; block reads until recovery succeeds. */ }
            throw error;
        }
        users.forEach((user, index) => this.profiles.set(user.id, after[index]));
        try { fs.unlinkSync(filename); this.tradeRecoveryNeeded = false; } catch { /* Replay committed state before the next read. */ }
    }

    validateGrant(sender, request) {
        if (sender.isAdmin !== true) throw new InventoryError('הפעולה זמינה למנהלים בלבד.');
        if (!request || typeof request.id !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(request.id)
            || !['add', 'remove'].includes(request.operation ?? 'add')
            || (request.operation === 'remove' && request.scope === 'room')
            || !['currency', 'rankingPoints', 'both', 'superCoins', 'item'].includes(request.kind)
            || (request.kind === 'item' && ((request.operation ?? 'add') !== 'add'
                || request.scope === 'room' || request.amount !== 1 || typeof request.itemId !== 'string'))
            || !Number.isSafeInteger(request.amount) || request.amount < 1 || request.amount > 1000000
            || (request.kind === 'both' && (!Number.isSafeInteger(request.rankingAmount)
                || request.rankingAmount < 1 || request.rankingAmount > 1000000))) {
            throw new InventoryError('בחרו סוג מתנה וסכום שלם בין 1 ל־1,000,000.');
        }
    }

    grant(user, sender, request, catalog) {
        this.validateGrant(sender, request);
        const operation = request.operation ?? 'add';
        const rankingAmount = request.kind === 'both' ? request.rankingAmount : 0;
        const profile = this.load(user);
        const history = profile.adminGrants || [];
        const previous = history.find(gift => gift.id === request.id && gift.senderId === sender.id);
        if (previous) {
            if ((previous.operation ?? 'add') !== operation || previous.kind !== request.kind || previous.amount !== request.amount
                || (previous.rankingAmount || 0) !== rankingAmount
                || previous.itemId !== request.itemId) throw new InventoryError('מזהה הבקשה כבר שימש למתנה אחרת.');
            return previous;
        }
        if (request.kind === 'item') {
            if (!catalog?.items.some(item => item.id === request.itemId)) throw new InventoryError('הפריט לא נמצא.');
            const gift = { id: request.id, senderId: sender.id, senderName: sender.username,
                kind: 'item', itemId: request.itemId, amount: 1, operation: 'add', createdAt: Date.now(), acknowledged: false };
            const items = user.isAdmin ? {} : this.addItem(profile, request.itemId);
            this.persist(user, { ...profile, ...items, adminGrants: [...history, gift], revision: (profile.revision || 0) + 1 });
            return gift;
        }
        const money = ['currency', 'both'].includes(request.kind) ? request.amount : 0;
        const superAmount = request.kind === 'superCoins' ? request.amount : 0;
        const superCoins = operation === 'remove' ? -Math.min(profile.superCoins || 0, superAmount) : superAmount;
        const superTotal = (profile.superCoins || 0) + superCoins;
        const points = request.kind === 'both' ? rankingAmount : request.kind === 'rankingPoints' ? request.amount : 0;
        const currency = operation === 'remove' ? -Math.min(profile.currency, money) : money;
        const rankingPoints = operation === 'remove' ? -Math.min(profile.rankingPoints || 0, points) : points;
        const moneyTotal = profile.currency + currency;
        const rankingTotal = (profile.rankingPoints || 0) + rankingPoints;
        if (!Number.isSafeInteger(moneyTotal) || !Number.isSafeInteger(rankingTotal)) throw new InventoryError('היתרה חורגת מהסכום המותר.');
        const gift = { id: request.id, senderId: sender.id, senderName: sender.username,
            kind: request.kind, amount: request.amount, rankingAmount, currency, rankingPoints, superCoins,
            operation, createdAt: Date.now(), acknowledged: operation === 'remove' };
        if (!Number.isSafeInteger(superTotal)) throw new InventoryError('Invalid super coin balance');
        this.persist(user, { ...profile, currency: moneyTotal, superCoins: superTotal, rankingPoints: rankingTotal, adminGrants: [...history, gift],
            revision: (profile.revision || 0) + 1 });
        return gift;
    }

    grantRoom(sender, room, request, recipients, onGranted) {
        this.validateGrant(sender, request);
        if (request.operation === 'remove') throw new InventoryError('ניתן להפחית יתרה משחקן מסוים בלבד.');
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(sender.id)) throw new InventoryError('מנהל לא תקין.');
        const directory = path.join(this.directory, 'admin-grant-batches');
        const filename = path.join(directory, `${sender.id}-${request.id}.json`);
        const details = { room, kind: request.kind, amount: request.amount,
            rankingAmount: request.kind === 'both' ? request.rankingAmount : 0 };
        let batch;
        if (fs.existsSync(filename)) {
            batch = JSON.parse(fs.readFileSync(filename, 'utf8'));
            if (JSON.stringify(batch.details) !== JSON.stringify(details)) throw new InventoryError('מזהה הבקשה כבר שימש למתנה אחרת.');
        } else {
            batch = { details, recipients: [...new Map(recipients.map(user => [user.id, user])).values()] };
            // Freeze room membership before crediting anyone, including across restarts/retries.
            fs.mkdirSync(directory, { recursive: true });
            fs.writeFileSync(filename + '.tmp', JSON.stringify(batch));
            fs.renameSync(filename + '.tmp', filename);
        }
        for (const recipient of batch.recipients) {
            const gift = this.grant(recipient, sender, request);
            onGranted?.(recipient, gift);
        }
        return batch.recipients.length;
    }

    rewardCoupon(user, code, catalog) {
        const profile = this.load(user);
        if (profile.couponReceipts?.[code.id]) return profile.couponReceipts[code.id];
        const earned = { code: code.code, coins: code.rewards.currency, rankingPoints: code.rewards.rankingPoints,
            superCoins: code.rewards.superCoins, itemId: code.rewards.itemId };
        let next = { ...profile };
        if (earned.itemId) {
            if (!catalog.items.some(item => item.id === earned.itemId)) throw new InventoryError('הפריט שבקוד אינו זמין כרגע.');
            if (!user.isAdmin) next = { ...next, ...this.addItem(profile, earned.itemId) };
        }
        for (const [key, amount] of [['currency', earned.coins], ['rankingPoints', earned.rankingPoints], ['superCoins', earned.superCoins]]) {
            next[key] = (profile[key] || 0) + amount;
            if (!Number.isSafeInteger(next[key])) throw new InventoryError('היתרה חורגת מהמותר.');
        }
        this.persist(user, { ...next, couponReceipts: { ...profile.couponReceipts, [code.id]: earned }, revision: (profile.revision || 0) + 1 });
        return earned;
    }

    acknowledgeGift(user, id, senderId) {
        const profile = this.load(user);
        const gifts = profile.adminGrants || [];
        const gift = gifts.find(entry => entry.id === id && entry.senderId === senderId);
        if (!gift) throw new InventoryError('המתנה לא נמצאה.');
        if (gift.acknowledged) return;
        this.persist(user, { ...profile,
            adminGrants: gifts.map(entry => entry === gift ? { ...entry, acknowledged: true } : entry),
            revision: (profile.revision || 0) + 1 });
    }

    shopCatalog(catalog, catalogId = 'main') {
        if (!['main', 'hair', 'colors', 'exclusive', 'wizard', 'cafe', 'balloons'].includes(catalogId)) throw new InventoryError('קטלוג לא תקין.');
        if (catalogId === 'balloons') {
            if (!isBalloonCatalogActive()) return [];
            const stock = JSON.parse(fs.readFileSync(path.join(__dirname, 'balloons-catalog.json'), 'utf8'));
            return stock.filter(id => catalog.items.some(item => item.id === id))
                .map(id => ({ id, price: 1, currency: 'superCoins', limitedUntil: balloonCatalogEndsAt }));
        }
        // Read the explicit allowlist again so newly approved items do not wait
        // for a server restart. Unlisted assets still never go on sale.
        const filename = catalogId === 'main' ? shopCatalogFile
            : path.join(__dirname, catalogId === 'cafe' ? 'cafe-catalog.json' : catalogId === 'wizard' ? 'wizard-catalog.json' : catalogId === 'exclusive' ? 'exclusive-catalog.json' : catalogId === 'hair' ? 'hair-catalog.json' : 'color-catalog.json');
        const price = catalogId === 'hair' ? economy.hairPrice
            : catalogId === 'colors' ? economy.colorPrice : catalogId === 'exclusive' ? economy.exclusivePrice : economy.itemPrice;
        const shopItems = JSON.parse(fs.readFileSync(filename, 'utf8'));
        return catalog.items.filter(item => shopItems.includes(item.id))
            .map(item => ({ id: item.id, price: catalogId === 'exclusive' ? price : economy.itemPrices?.[item.id]
                ?? (catalogId === 'cafe' ? economy.cafePrice : catalogId === 'wizard' ? economy.wizardPrices[item.slot] ?? price : price),
                ...(catalogId === 'exclusive' ? { currency: 'superCoins' } : {}) }));
    }


}

module.exports = { Inventories, InventoryError };
