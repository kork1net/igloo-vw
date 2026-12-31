import rankSettings from '../../../shared/rank-settings.json';
import { adminStyle, stylePlayerName } from '../ui/AdminStyle';
import { showChatMessage, updateChatMessage } from '../objects/ChatBubble';
import { showPlayerEmoji } from '../objects/PlayerEmoji';
import { ClothingLayers, normalizeEquipment } from '../items/Clothing';

import { io } from 'socket.io-client';
import { SERVER_URL, saveToken } from './Auth';
import { createAdminBadge } from '../objects/AdminBadge';
import { createModeratorBadge } from '../objects/ModeratorBadge';
import { playChatSound, silenceChatSound } from '../ui/ChatSound';
import { createMinigameBadge, createTradeBadge } from '../objects/MinigameBadge';
import { showPendingAdminGift } from '../ui/AdminGrants';
import { receiveTradeState, closeTradeWindow } from '../ui/TradeWindow';
import { receiveStaffAnnouncement, showNextStaffAnnouncement } from '../ui/StaffAnnouncement';
import { isAllowedChatText, chatTextError } from '../../../shared/chat-text';
import { containsInappropriateText, inappropriateChatError } from '../../../shared/profanity-filter';
import { queueRankUp, showNextRankUp } from '../ui/RankUp';
import { showNewYearGift } from '../ui/NewYearGift';
import { raisePlayerName } from '../objects/PlayerNameLayer';
import { createAfkEffect } from '../objects/AfkEffect';
import { updateJumpShadow } from '../objects/PlayerJump';
import { localMotionStart, rememberMotionStart } from './MotionClock';

class RemotePlayer {
    constructor(scene, data) {
        this.scene = scene;
        this.targetX = data.x ?? 0;
        this.targetY = data.y ?? 0;
        this.directionFrame = Number.isFinite(data.direction)
            ? data.direction
            : 0;
        this.facingLeft = Boolean(data.facingLeft);
        this.isMoving = Boolean(data.isMoving);
        this.seated = data.seated === true;
        this.dancing = data.dancing === true;
        this.danceStartedAt = data.danceStartedAt;
        this.jumpStartedAt = localMotionStart(this, 'jump', data.jumpStartedAt, data.serverTime);
        this.isRunning = Boolean(data.isRunning);
        this.username = data.username || 'Player';
        this.createdAt = data.createdAt || null;
        this.level = Math.max(1, Math.min(rankSettings.maxLevel, data.level || 1));
        this.rankingPoints = data.rankingPoints ?? 0;
        this.pointsToNextLevel = data.pointsToNextLevel ?? 0;
        this.gender = data.gender === 'female' ? 'female' : 'male';
        this.equipped = normalizeEquipment(data.equipped || { shirt: data.shirt });
        this.walkTimer = 0;
        this.walkFrame = 0;

        this.container = scene.add.container(this.targetX, this.targetY);

        const shadow = this.shadow = scene.add.ellipse(0, 16, 42, 12, 0x7897a8, 0.35);
        this.body = scene.add.sprite(0, 24, 'player', this.directionFrame);
        this.body.setOrigin(0.5, 1);

        this.nameText = scene.add.text(0, 37, this.username, {
            fontFamily: 'Rubik, Arial, sans-serif', resolution: 2,
            fontStyle: 'bold',
            fontSize: '17px',
            color: data.isAdmin === true ? adminStyle.text : '#17324d',
            stroke: '#ffffff',
            strokeThickness: 3
        }).setOrigin(0.5);
        stylePlayerName(this.nameText, data.isAdmin);

        this.container.add([shadow, this.body, this.nameText]);
        this.adminBadge = createAdminBadge(scene, this.container, data.isAdmin, { showLabel: true });
        this.isAdmin = data.isAdmin === true;
        this.isModerator = data.isModerator === true;
        this.moderatorBadge = createModeratorBadge(scene, this.container, this.isModerator, { showLabel: true });
        this.minigameBadge = createMinigameBadge(scene, this.container).setVisible(Boolean(data.minigame) && !data.trading);
        this.tradeBadge = createTradeBadge(scene, this.container).setVisible(data.trading === true);
        this.afkBadge = createAfkEffect(scene, this.container).setVisible(data.afk === true);
        this.clothing = new ClothingLayers(scene, this.container, 0, 24, 1, this.body, this.gender);
        this.clothing.setEquipment(this.equipped);
        this.container.setDepth(10);
        raisePlayerName(scene, this.container, this.nameText);
        this.body.setInteractive({ useHandCursor: true, pixelPerfect: true, alphaTolerance: 1 });
        this.body.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            scene.sound.play('wood-tap-ui');
            scene.openPlayerCard(this);
        });
        this.updateAvatar();
    }

    showMessage(message) {
        showChatMessage(this, message);
    }

    setState(data) {
        this.jumpStartedAt = localMotionStart(this, 'jump', data.jumpStartedAt, data.serverTime);
        this.seated = data.seated === true;
        this.dancing = data.dancing === true;
        this.danceStartedAt = data.danceStartedAt;
        if (Object.hasOwn(data, 'createdAt')) this.createdAt = data.createdAt;
        if (['male', 'female'].includes(data.gender)) {
            this.gender = data.gender; this.clothing.setGender(this.gender);
        }
        this.afkBadge.setVisible(data.afk === true);
        if (Number.isInteger(data.level)) this.level = Math.max(1, Math.min(rankSettings.maxLevel, data.level));
        if (Number.isFinite(data.rankingPoints)) this.rankingPoints = data.rankingPoints;
        if (Number.isFinite(data.pointsToNextLevel)) this.pointsToNextLevel = data.pointsToNextLevel;
        this.minigameBadge.setVisible(Boolean(data.minigame) && !data.trading);
        this.tradeBadge.setVisible(data.trading === true);
        this.adminBadge.setVisible(data.isAdmin === true);
        this.isAdmin = data.isAdmin === true;
        this.isModerator = data.isModerator === true;
        this.moderatorBadge.setVisible(this.isModerator && !this.isAdmin);
        stylePlayerName(this.nameText, data.isAdmin);
        this.targetX = data.x ?? this.targetX;
        this.targetY = data.y ?? this.targetY;

        if (data.username) {
            this.username = data.username;
            this.nameText.setText(this.username);
        }

        if (Number.isFinite(data.direction)) {
            this.directionFrame = data.direction;
        }

        if (typeof data.facingLeft === 'boolean') {
            this.facingLeft = data.facingLeft;
        }

        this.isMoving = Boolean(data.isMoving);
        this.isRunning = Boolean(data.isRunning);
        this.equipped = normalizeEquipment(data.equipped || { shirt: data.shirt });
        this.clothing.setEquipment(this.equipped);

        this.updateAvatar();
    }

    updateAvatar() {
        this.clothing.jumpStartedAt = this.jumpStartedAt;
        this.clothing.setDancing(this.dancing, this.danceStartedAt);
        if (!this.isMoving) {
            this.walkTimer = 0;
            this.walkFrame = 0;
            this.body.setTexture(this.seated ? 'player-sit' : 'player', this.directionFrame);
        } else {
            const textures = ['player-walk-1', 'player-walk-2'];
            this.body.setTexture(textures[this.walkFrame], this.directionFrame);
        }

        this.body.setFlipX(this.facingLeft);
        this.body.x = this.directionFrame === 6 ? (this.facingLeft ? -6 : 6) : 0;

        this.clothing.update(this.directionFrame, this.facingLeft, this.body.x, this.body.texture.key);
        updateJumpShadow(this.shadow, this.clothing.jumpHeight || 0);
    }

    update(delta) {
        const dx = this.targetX - this.container.x;
        const dy = this.targetY - this.container.y;

        // Exponential smoothing has the same response at every render rate.
        const blend = 1 - Math.exp(-15 * delta / 1000);
        if (Math.hypot(dx, dy) < 0.1) {
            this.container.setPosition(this.targetX, this.targetY);
        } else {
            this.container.x += dx * blend;
            this.container.y += dy * blend;
        }

        if (!this.isMoving) {
            this.walkTimer = 0;
            this.walkFrame = 0;
        } else {
            const frameDuration = this.isRunning ? 75 : 125;
            this.walkTimer += delta;
            while (this.walkTimer >= frameDuration) {
                this.walkTimer -= frameDuration;
                this.walkFrame = (this.walkFrame + 1) % 2;
            }
        }

        this.updateAvatar();
        updateChatMessage(this);
    }
}

export default class Multiplayer {
    constructor(scene) {
        this.scene = scene;
        this.socket = null;
        this.remotePlayers = new Map();
        this.sendElapsed = 0;
        this.lastSentState = null;
        this.backgroundControlled = false;
    }

    sendChatMessage(message) {
        if (typeof message !== 'string') return Promise.resolve(false);
        const text = message.trim().slice(0, 70);
        if (!text || !this.socket?.connected || this.chatSending) return Promise.resolve(false);
        if (!isAllowedChatText(message)) {
            this.lastChatError = chatTextError;
            this.scene.showItemNotice(chatTextError);
            this.scene.sound.play('hurt-sfx');
            return Promise.resolve(false);
        }
        if (containsInappropriateText(text)) {
            this.lastChatError = inappropriateChatError;
            this.scene.showItemNotice(inappropriateChatError);
            this.scene.sound.play('hurt-sfx');
            return Promise.resolve(false);
        }
        this.chatSending = true;
        return new Promise(resolve => {
            this.socket.timeout(5000).emit('chatMessage', text, (error, result) => {
                this.chatSending = false;
                if (!this.scene.sys.isActive()) { resolve(false); return; }
                if (error || !result?.ok) {
                    this.lastChatError = result?.error || 'לא ניתן לשלוח את ההודעה כרגע.';
                    this.scene.showItemNotice(this.lastChatError);
                    this.scene.sound.play('hurt-sfx'); resolve(false); return;
                }
                this.lastChatError = '';
                this.scene.player.showMessage(result.message);
                playChatSound(this.scene); resolve(true);
            });
        });
    }

    sendEmoji(emoji) {
        if (this.socket?.connected) this.socket.emit('playerEmoji', { emoji });
    }

    syncLocalProfile() {
        if (!this.socket?.connected || !this.scene.player) return;

        const inventory = this.scene.registry.get('inventory') || {};
        const equipped = inventory.equipped || {};

        this.socket.emit('playerProfile', {
            username: this.scene.player.username,
            equipped: normalizeEquipment(equipped),
            shirt: equipped.shirt || null
        });
    }

    applyInventory(inventory) {
        if (!inventory || !Array.isArray(inventory.items) || !inventory.equipped) return;
        const previous = this.scene.registry.get('inventory');
        if (JSON.stringify(previous) === JSON.stringify(inventory)) return;
        queueRankUp(this.scene, previous, inventory);
        this.scene.registry.set('inventory', inventory);
        if (!this.scene.sys.isActive()) return;
        this.scene.player?.setEquipment(inventory.equipped);
        for (const resident of this.scene.residents?.values() || []) resident.refreshQuestMarker();
        this.scene.activeResident?.refreshQuests();
        if (this.scene.inventoryWindow) {
            this.scene.inventoryWindow.destroy();
            this.scene.inventoryWindow = null;
            this.scene.openInventory(this.scene.inventoryPage, false);
        }
    }

    applyCreatedAt(createdAt) {
        if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt))) return;
        const auth = this.scene.registry.get('auth');
        if (!auth?.user || auth.user.createdAt === createdAt) return;
        this.scene.registry.set('auth', { ...auth, user: { ...auth.user, createdAt } });
    }

    applyGender(gender) {
        if (!['male', 'female'].includes(gender)) return;
        const auth = this.scene.registry.get('auth');
        if (auth?.user?.gender === gender && this.scene.player?.gender === gender) return;
        this.scene.registry.set('auth', { ...auth, user: { ...auth.user, gender } });
        this.scene.player?.setGender(gender);
    }

    async requestJump(active, state) {
        const player = this.scene.player;
        const previous = { jump: player.jumpStartedAt, seated: player.seated,
            dancing: player.dancing, danceStartedAt: player.clothing.danceStartedAt };
        const predicted = active ? Date.now() : null;
        const pending = player.pendingJump = {};
        player.setJump(predicted);
        try {
            const result = await this.requestInventory('player:jump', {
                active, direction: state.direction, facingLeft: state.facingLeft
            });
            if (this.scene.sys.isActive() && player.pendingJump === pending
                && player.jumpStartedAt === predicted && !player.moveTarget && !player.isMoving) {
                // Keep the immediate local takeoff when the server confirms it.
                if (active) rememberMotionStart(player, 'jump', result.startedAt, predicted);
                player.setJump(result.startedAt, result.serverTime);
            } else {
                this.lastSentState = null;
                // Walking may already have ended before a slow start request
                // reached the server. Explicitly cancel that obsolete motion.
                if (active && Number.isFinite(result.startedAt) && this.scene.sys.isActive()) {
                    await this.requestInventory('player:jump', { active: false });
                }
            }
            return result;
        } catch (error) {
            if (this.scene.sys.isActive() && player.pendingJump === pending
                && player.jumpStartedAt === predicted && !player.moveTarget && !player.isMoving) {
                player.setJump(previous.jump);
                player.setSeated(previous.seated);
                player.setDancing(previous.dancing, previous.danceStartedAt);
            }
            throw error;
        } finally {
            if (player.pendingJump === pending) player.pendingJump = null;
        }
    }

    requestInventory(event, data) {
        return new Promise((resolve, reject) => {
            if (!this.socket?.connected) { reject(new Error('אין חיבור לשרת המשחק.')); return; }
            this.socket.timeout(5000).emit(event, data, (error, result) => {
                if (error) { reject(new Error('לא התקבלה תשובה מהשרת. נסו שוב.')); return; }
                if (!result?.ok) {
                    const failure = new Error(result?.error || 'הפעולה נכשלה.');
                    failure.code = result?.code;
                    reject(failure); return;
                }
                // Admin inspection/editing concerns the selected player, never
                // the local player, including responses from an older server.
                if (event !== 'admin:playerInventory' && event !== 'admin:editPlayerItem') this.applyInventory(result.inventory);
                resolve(result);
            });
        });
    }

    connect() {
        this.scene.events.once('create', () => {
            this.scene.staffAnnouncementClosing = false;
            showNextStaffAnnouncement(this.scene);
        });
        this.onVisibilityChange = () => { silenceChatSound(this.scene.sound); this.syncVisibility(); };
        document.addEventListener('visibilitychange', this.onVisibilityChange);
        this.socket = io(SERVER_URL, {
            auth: (callback) => callback({
                token: this.scene.registry.get('auth')?.token,
                room: this.scene.sys.settings.key,
                player: this.getLocalState()
            })
        });

        // DOM listeners also cover HTML windows and minigames above the canvas.
        this.lastActivitySent = -Infinity;
        this.onActivity = () => {
            if (!this.socket?.connected || document.hidden) return;
            const now = performance.now();
            if (!this.scene.player?.afk && now - this.lastActivitySent < 1000) return;
            this.lastActivitySent = now;
            this.socket.emit('player:activity');
        };
        this.activityEvents = ['pointermove', 'pointerdown', 'keydown', 'input', 'wheel'];
        for (const event of this.activityEvents) {
            document.addEventListener(event, this.onActivity, { capture: true, passive: true });
        }

        this.socket.on('authRequired', () => this.leaveAccount());
        this.socket.on('accountReset', () => this.leaveAccount());
        this.socket.on('accessDenied', data => {
            this.scene.registry.set('accessNotice', data.message);
            this.leaveAccount();
        });
        this.socket.on('moderation:notice', data => this.scene.showItemNotice(data.message));
        this.socket.on('staff:announcement', data => receiveStaffAnnouncement(this.scene, data));
        this.socket.on('staff:notification', data => {
            this.scene.staffButton?.setText(`צוות (${data.openCount})`);
        });
        this.socket.on('roleUpdated', data => {
            this.scene.registry.set('auth', { ...this.scene.registry.get('auth'), user: data.user });
            this.applyInventory(data.inventory);
            this.scene.scene.restart();
        });
        this.socket.on('account:ageUpdated', data => this.applyCreatedAt(data?.createdAt));
        this.socket.on('inventoryUpdated', inventory => this.applyInventory(inventory));
        this.socket.on('trade:state', state => receiveTradeState(this.scene, state));
        this.socket.on('trade:closed', result => closeTradeWindow(this.scene, result));
        this.socket.on('disconnect', () => closeTradeWindow(this.scene, { reason: 'ההחלפה בוטלה בעקבות ניתוק.', id: this.scene.tradeWindow?.state.id }));
        this.socket.on('snow:update', state => this.scene.snowGame?.applyState(state));
        this.socket.on('snow:error', message => this.scene.snowGame?.error(message));
        this.socket.on('itemRaritiesUpdated', values => {
            this.scene.registry.set('itemRarities', values);
            this.scene.tradeWindow?.render();
            if (this.scene.sys.isActive() && this.scene.inventoryWindow) {
                this.scene.inventoryWindow.destroy();
                this.scene.inventoryWindow = null;
                this.scene.openInventory(this.scene.inventoryPage, false);
            }
        });
        this.socket.on('inventoryError', message => this.scene.showItemNotice(message));

        this.socket.on('disconnect', () => {
            for (const player of this.remotePlayers.values()) player.container.destroy();
            this.remotePlayers.clear();
            this.lastSentState = null;
        });

        this.socket.on('connect', () => {
            console.log('Connected to multiplayer server:', this.socket.id);
            this.syncLocalProfile();
            if (document.hidden) this.syncVisibility();
            else this.backgroundControlled = false;
            if (this.scene.snowGame && !this.scene.snowGame.closing) this.requestInventory('minigame:presence', { game: 'snow-catch', active: true }).catch(() => {});
        });

        this.socket.on('backgroundState', state => this.applyBackgroundState(state));
        this.socket.on('playerCorrection', state => {
            if (this.backgroundControlled) return;
            this.applyBackgroundState(state);
            this.lastSentState = null;
        });

        this.socket.on('currentPlayers', (players) => {
            this.applyCreatedAt(players[this.socket.id]?.createdAt);
            this.applyGender(players[this.socket.id]?.gender);
            this.scene.setVanishState(players[this.socket.id]?.vanished === true);
            this.scene.player.setAdmin(players[this.socket.id]?.isAdmin, players[this.socket.id]?.isModerator);
            this.scene.player.setMinigame(players[this.socket.id]?.minigame);
            this.scene.player.setTrading(players[this.socket.id]?.trading);
            this.scene.player.setAfk(players[this.socket.id]?.afk);
            this.scene.player.setSeated(players[this.socket.id]?.seated);
            this.scene.player.setDancing(players[this.socket.id]?.dancing, players[this.socket.id]?.danceStartedAt);
            this.scene.player.setJump(players[this.socket.id]?.jumpStartedAt, players[this.socket.id]?.serverTime);
            for (const [id, data] of Object.entries(players)) {
                if (id !== this.socket.id) {
                    this.addRemotePlayer(id, data);
                }
            }
        });

        this.socket.on('vanishState', state => this.scene.setVanishState(state.active === true));

        this.socket.on('playerJoined', (data) => {
            if (data.id !== this.socket.id) {
                this.addRemotePlayer(data.id, data);
            }
        });

        this.socket.on('playerMoved', (data) => {
            if (!data || !data.id) return;
            if (data.id === this.socket.id) {
                this.applyCreatedAt(data.createdAt);
                this.applyGender(data.gender);
                this.scene.player.setMinigame(data.minigame);
                this.scene.player.setTrading(data.trading);
                this.scene.player.setAfk(data.afk);
                if (!this.scene.player.pendingJump) {
                    this.scene.player.setSeated(data.seated);
                    this.scene.player.setDancing(data.dancing, data.danceStartedAt);
                    this.scene.player.setJump(data.jumpStartedAt, data.serverTime);
                }
                return;
            }

            if (!this.remotePlayers.has(data.id)) {
                this.addRemotePlayer(data.id, data);
            }

            this.remotePlayers.get(data.id)?.setState(data);
        });

        this.socket.on('chatMessage', (data) => {
            if (!data || typeof data.message !== 'string' || !data.message.trim()) return;
            this.remotePlayers.get(data.id)?.showMessage(data.message);
            playChatSound(this.scene);
        });
        this.socket.on('playerEmoji', data => {
            if (!data || typeof data.id !== 'string') return;
            const owner = data.id === this.socket.id ? this.scene.player : this.remotePlayers.get(data.id);
            showPlayerEmoji(owner, data.emoji);
        });

        this.socket.on('playerLeft', (id) => {
            const player = this.remotePlayers.get(id);

            if (player) {
                player.container.destroy();
                this.remotePlayers.delete(id);
            }
        });

        this.scene.events.once('shutdown', () => {
            this.disconnect();
        });
    }

    addRemotePlayer(id, data) {
        if (this.remotePlayers.has(id)) {
            this.remotePlayers.get(id)?.setState(data);
            return;
        }

        const player = new RemotePlayer(this.scene, data);
        player.id = id;
        this.remotePlayers.set(id, player);
    }

    getLocalState() {
        const player = this.scene.player;
        const inventory = this.scene.registry.get('inventory');
        return {
            x: player.container.x,
            y: player.container.y,
            username: player.username,
            equipped: normalizeEquipment(inventory?.equipped),
            shirt: inventory?.equipped?.shirt || null,
            direction: player.currentDirectionFrame,
            facingLeft: player.facingLeft,
            isMoving: player.isMoving,
            isRunning: player.isRunning
        };
    }

    applyBackgroundState(state) {
        const player = this.scene.player;
        if (!player.pendingJump) {
            player.setSeated(state.seated);
            player.setDancing(state.dancing, state.danceStartedAt);
            player.setJump(state.jumpStartedAt, state.serverTime);
        }
        player.container.setPosition(state.x, state.y);
        player.currentDirectionFrame = state.direction;
        player.facingLeft = state.facingLeft;
        player.isMoving = state.isMoving;
        player.isRunning = state.isRunning;
        if (!state.isMoving) player.moveTarget = null;
        player.updateAnimation(0, state.isMoving);
    }

    syncVisibility() {
        if (!this.socket?.connected) return;
        const player = this.scene.player;
        if (document.hidden) {
            // Released keys can be missed after switching tabs. Keep click destinations.
            Object.values(player.cursors)
                .forEach(key => key.reset());
            if (player.moveTarget) {
                player.updateDirection(player.moveTarget.x - player.container.x,
                    player.moveTarget.y - player.container.y);
            }
            this.backgroundControlled = true;
            this.socket.emit('playerBackground', {
                hidden: true,
                state: this.getLocalState(),
                target: player.moveTarget
            });
        } else if (this.backgroundControlled) {
            // Wait for the final server position before resuming local simulation.
            this.socket.emit('playerBackground', { hidden: false }, state => {
                this.applyBackgroundState(state);
                this.lastSentState = null;
                this.backgroundControlled = false;
                // Visibility may have changed again while waiting for the response.
                if (document.hidden) this.syncVisibility();
            });
        }
    }

    update(delta) {
        showNewYearGift(this.scene);
        showNextRankUp(this.scene);
        showNextStaffAnnouncement(this.scene);
        showPendingAdminGift(this.scene);
        for (const remotePlayer of this.remotePlayers.values()) {
            remotePlayer.update(delta);
        }
        if (!this.socket?.connected || !this.scene.player || this.backgroundControlled) return;

        this.sendElapsed += delta;
        const state = this.getLocalState();
        const previous = this.lastSentState;
        // Send starts, stops, turns and clothing changes immediately; positions at 20 Hz.
        const changed = !previous || ['username', 'shirt', 'direction', 'facingLeft',
            'isMoving', 'isRunning'].some(key => state[key] !== previous[key]);
        const clothingChanged = !previous || JSON.stringify(state.equipped) !== JSON.stringify(previous.equipped);
        const moved = !previous || state.x !== previous.x || state.y !== previous.y;
        if (changed || clothingChanged || (moved && this.sendElapsed >= 50)) {
            this.socket.emit('playerMove', state);
            this.lastSentState = state;
            this.sendElapsed = 0;
        }
    }

    disconnect() {
        for (const event of this.activityEvents || []) document.removeEventListener(event, this.onActivity, true);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.socket?.disconnect();
        this.socket = null;

        for (const player of this.remotePlayers.values()) {
            player.container.destroy();
        }

        this.remotePlayers.clear();
    }

    leaveAccount() {
        saveToken(null);
        this.scene.registry.remove('staffAnnouncements');
        this.scene.registry.remove('seenStaffAnnouncements');
        this.scene.registry.remove('auth');
        this.scene.registry.remove('inventory');
        this.scene.scene.start('MainMenu');
    }

    logout() {
        if (this.socket?.connected) {
            this.socket.timeout(2000).emit('auth:logout', () => this.leaveAccount());
        } else this.leaveAccount();
    }
}
