import rankSettings from '../../../shared/rank-settings.json';
import { rankSymbolSheets } from '../../../shared/rank-symbol';
import { createRankBadge, setRankBadge } from '../ui/RankBadge';
import { createCharacterAgeLabel } from '../ui/CharacterAge';
import { openSettings } from '../ui/Settings';
import { addSuperCoinEffect } from '../ui/SuperCoinEffect';
import { openActiveQuests } from '../ui/ActiveQuests';
import { addHoverOutline } from '../ui/HoverOutline';
import { getClothingItem, normalizeEquipment, loadClothing, ClothingLayers, getClothingTexture, applyClothingColor, inventoryCategories } from '../items/Clothing';
import { Scene } from 'phaser';
import { Player } from '../objects/Player';
import { createAdminBadge } from '../objects/AdminBadge';
import { createModeratorBadge } from '../objects/ModeratorBadge';
import { openReport, openStaffInbox } from '../ui/Moderation';
import { compareItems, compareInventoryItems } from '../../../shared/item-order';
import { openCoupon } from '../ui/Coupons';
import { mountMobileWorld, mountMobileChat, anchorMobileHud, isPhone } from '../ui/MobileDisplay';
import { mountWorldSiteNavigation } from '../ui/WorldSiteNavigation';
import Multiplayer from '../network/Multiplayer';
import { showLoadingScreen } from '../ui/LoadingScreen';
import { addButtonHover } from '../ui/ButtonHover';
import { styleStaffButton } from '../ui/StaffButtonStyle';
import { toggleGameFullscreen } from '../ui/Fullscreen';
import { openWindow, closeWindow } from '../ui/WindowTransition';
import { openRarityManager } from '../ui/RarityManager';
import { layoutItemIcon } from '../ui/ItemIcon';
import { addInventoryBackdrop } from '../ui/InventoryBackdrop';
import { addGameFrame } from '../ui/GameFrame';
import { addItemRarityEffect } from '../ui/ItemRarityEffect';
import { addRankingEffect, addLevelBadgePulse } from '../ui/RankingEffect';
import { openAdminGrants } from '../ui/AdminGrants';
import { createEmojiMenu } from '../ui/EmojiMenu';
import { createMovementMenu } from '../ui/MovementMenu';
import { openPurchaseConfirmation } from '../ui/PurchaseConfirmation';
import { createQuestGround } from '../objects/QuestGround';
import { createQuestFind } from '../objects/QuestFind';
import { createDarkEyeGlow } from '../items/DarkEyeGlow';
import { createCrystalSweaterGlow, hasCrystalEffect } from '../items/CrystalSweaterGlow';
import { catalogAllowedInRoom } from '../../../shared/shop-access';
import { openWorldMap, preloadWorldMap } from '../ui/WorldMap';
import { installBackgroundView } from '../ui/BackgroundView';

export class BaseRoom extends Scene {
    constructor(key) {
        super(key);
    }

    createPlayer(x, y, username = 'Player1') {
        username = this.registry.get('auth')?.user?.username || username;

        if (!this.registry.has('inventory')) {
            this.registry.set('inventory', {
                items: ['body-color/white'],
                equipped: {
                    bodyColor: 'body-color/white'
                },
                currency: 0
            });
        }

        const inventory = this.registry.get('inventory');
        inventory.equipped = normalizeEquipment(inventory.equipped);
        if (!inventory.equipped.bodyColor && getClothingItem('body-color/white')) {
            inventory.equipped.bodyColor = 'body-color/white';
        }
        this.registry.set('inventory', inventory);
        this.catalogOpen = false;
        this.inventoryActionPending = false;
        this.catalogLoading = false;

        this.player = new Player(this, x, y, username);
        this.multiplayer = new Multiplayer(this);
        this.multiplayer.connect();
        mountMobileWorld(this);
        mountWorldSiteNavigation(this);
        createQuestGround(this);
        createQuestFind(this);

        this.player.setEquipment(inventory.equipped);
        this.pendingTransition = null;
        this.lastGroundClickTime = -Infinity;
        this.lastGroundClickX = 0;
        this.lastGroundClickY = 0;

        // Shared mouse movement
        this.input.on('pointerdown', (pointer, gameObjects) => {
            if (this.snowGame || this.activeResident || this.adminModal || this.tradeModal) return;
            if (gameObjects.length > 0) return;

            const now = this.time.now;
            const ground = this.mobileWorldView
                ? this.cameras.main.getWorldPoint(pointer.x, pointer.y)
                : { x: pointer.worldX, y: pointer.worldY };

            const timeSinceLastClick =
                now - this.lastGroundClickTime;

            const clickDistance = Math.hypot(
                ground.x - this.lastGroundClickX,
                ground.y - this.lastGroundClickY
            );

            // Double-click within 300ms and 25 pixels
            const doubleClick =
                timeSinceLastClick <= 300 &&
                clickDistance <= 25;

            if (doubleClick) {
                this.lastGroundClickTime = -Infinity;
            } else {
                this.lastGroundClickTime = now;
                this.lastGroundClickX = ground.x;
                this.lastGroundClickY = ground.y;
            }

            this.pendingTransition = null;

            this.player.setMoveTarget(
                ground.x,
                ground.y,
                doubleClick
            );

            this.showClickMarker(
                this.player.moveTarget.x,
                this.player.moveTarget.y
            );
        });

        addGameFrame(this);
        this.createChat();
        this.staffButton = null;
        if (this.registry.get('auth')?.user?.isAdmin || this.registry.get('auth')?.user?.isModerator) {
            this.staffButton = this.add.text(16, this.scale.height - 16, 'צוות', {
                fontFamily: 'Rubik, Arial, sans-serif', fontSize: '16px', fontStyle: 'bold',
                color: '#176b75', backgroundColor: '#e8f9ff', padding: { x: 10, y: 8 }
            }).setOrigin(0, 1).setDepth(100).setScrollFactor(0).setInteractive({ useHandCursor: true });
            const frame = styleStaffButton(this, this.staffButton, { large: isPhone(), compact: isPhone() });
            anchorMobileHud(this, [this.staffButton, frame], { x: this.staffButton.x, y: this.staffButton.y, bottom: true });
            this.staffButton.on('pointerdown', (pointer, localX, localY, event) => {
                event.stopPropagation(); this.sound.play('wood-tap-ui'); openStaffInbox(this);
            });
        }
        this.vanished = false;
        if (this.registry.get('auth')?.user?.isAdmin) {
            this.vanishButton = this.add.text(16, this.scale.height - (isPhone() ? 78 : 54), 'VANISH', {
                fontFamily: 'Rubik, Arial, sans-serif', fontSize: '12px', fontStyle: 'bold',
                color: '#173f80', backgroundColor: '#d8efff', padding: { x: 6, y: 4 }
            }).setOrigin(0, 1).setDepth(100).setScrollFactor(0)
                .setInteractive({ useHandCursor: true });
            const vanishFrame = styleStaffButton(this, this.vanishButton, { large: isPhone(), compact: isPhone() });
            anchorMobileHud(this, [this.vanishButton, vanishFrame], { x: this.vanishButton.x, y: this.vanishButton.y, bottom: true, offsetY: -52 });
            this.vanishButton.on('pointerdown', async (pointer, localX, localY, event) => {
                event.stopPropagation();
                if (this.vanishPending) return;
                this.vanishPending = true;
                try {
                    const result = await this.multiplayer.requestInventory('admin:vanish', { active: !this.vanished });
                    if (this.sys.isActive()) this.setVanishState(result.active);
                } catch (error) {
                    if (this.sys.isActive()) { this.sound.play('hurt-sfx'); this.showItemNotice(error.message); }
                } finally { this.vanishPending = false; }
            });
        }
        const logoutButton = this.add.image(this.scale.width - 10, 14, 'logout-symbol');
        logoutButton.setScale(76 / logoutButton.height)
            .setOrigin(1, 0).setDepth(100).setScrollFactor(0)
            .setInteractive({ useHandCursor: true })
            .on('pointerdown', () => {
                this.sound.play('wood-tap-ui');
                this.multiplayer.logout();
            });
        this.addButtonHover(logoutButton);
        const fullscreenButton = this.add.image(this.scale.width - 6, this.scale.height - 6, 'fullscreen-button')
            .setOrigin(1, 1).setScale(48 / 70).setDepth(100).setScrollFactor(0)
            .setInteractive({ useHandCursor: true });
        const updateFullscreenButton = () => fullscreenButton.setFrame(
            document.fullscreenElement === this.game.canvas.parentElement ? 1 : 0);
        if (isPhone()) fullscreenButton.setVisible(false).disableInteractive();
        updateFullscreenButton();
        document.addEventListener('fullscreenchange', updateFullscreenButton);
        fullscreenButton.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.sound.play('wood-tap-ui');
            void toggleGameFullscreen(this.game);
        });
        this.addButtonHover(fullscreenButton);
        const fullscreenFloat = this.tweens.add({ targets: fullscreenButton,
            y: fullscreenButton.y - 6, duration: 1000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
        this.events.once('shutdown', () => {
            document.removeEventListener('fullscreenchange', updateFullscreenButton);
            fullscreenFloat.stop();
        });
        const exclusiveButton = this.add.image(14, 14, 'exclusive-scroll')
            .setOrigin(0, 0).setScale(68 / this.textures.get('exclusive-scroll').getSourceImage().height)
            .setDepth(100).setScrollFactor(0).setInteractive({ useHandCursor: true });
        this.addButtonHover(exclusiveButton);
        const exclusiveGlow = addHoverOutline(this, exclusiveButton, {
            color: '#ffd66b', thickness: 3, fadeDuration: 360
        });
        const exclusiveDollar = this.add.text(0, 0, '$', {
            fontFamily: 'Arial, sans-serif', fontSize: '25px', fontStyle: 'bold',
            color: '#fff0b0', stroke: '#80521e', strokeThickness: 4,
            shadow: { offsetX: 1, offsetY: 2, color: '#573919', blur: 0, fill: true, stroke: false },
            resolution: 2
        }).setOrigin(0.5).setDepth(102).setScrollFactor(0);
        const exclusiveBaseScale = exclusiveButton.scaleX;
        const followExclusiveGlow = () => {
            exclusiveGlow.setPosition(exclusiveButton.x, exclusiveButton.y)
                .setScale(exclusiveButton.scaleX, exclusiveButton.scaleY);
            exclusiveDollar.setPosition(exclusiveButton.x + exclusiveButton.displayWidth * 0.9,
                exclusiveButton.y + exclusiveButton.displayHeight * 0.72)
                .setScale(exclusiveButton.scaleX / exclusiveBaseScale);
        };
        followExclusiveGlow();
        this.events.on('update', followExclusiveGlow);
        exclusiveButton.once('destroy', () => {
            this.events.off('update', followExclusiveGlow);
            exclusiveDollar.destroy();
        });
        exclusiveButton.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.sound.play('wood-tap-ui');
            this.emojiMenu?.setVisible(false);
            this.openShopCatalog('exclusive');
        });
        const exclusiveFloat = this.tweens.add({ targets: exclusiveButton, y: 8,
            duration: 1000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
        exclusiveButton.once('destroy', () => exclusiveFloat.stop());
        const logoutFloat = this.tweens.add({
            targets: logoutButton,
            y: 8,
            duration: 1000,
            ease: 'Sine.easeInOut',
            yoyo: true,
            repeat: -1
        });
        logoutButton.once('destroy', () => logoutFloat.stop());
        anchorMobileHud(this, [logoutButton], { x: logoutButton.x, y: 14, right: true });
        anchorMobileHud(this, [exclusiveButton, exclusiveGlow, exclusiveDollar], { x: exclusiveButton.x, y: 14 });
        this.events.once('shutdown', () => this.closePlayerCard(false));
        installBackgroundView(this);
        return this.player;
    }

    setVanishState(active) {
        this.vanished = active;
        this.player.container.setAlpha(active ? 0.4 : 1);
        this.vanishButton?.setText(active ? 'VANISH ✓' : 'VANISH');
    }

    showClickMarker(x, y) {
        const marker = this.add.graphics({ x: Math.round(x), y: Math.round(y) })
            .setDepth(1100).setData('worldClickMarker', true);
        const animation = { progress: 0 };
        const draw = () => {
            const radius = 8 + Math.floor(animation.progress * 5) * 2;
            marker.clear();
            marker.setAlpha(1 - animation.progress);
            // Draw on a two-pixel grid so the outline stays crisp throughout the pulse.
            for (let dx = -radius; dx <= radius; dx += 2) {
                const dy = radius - Math.abs(dx);
                marker.fillStyle(0x367ca8, 0.8);
                marker.fillRect(dx - 1, dy, 2, 3);
                marker.fillRect(dx - 1, -dy, 2, 3);
                marker.fillStyle(0xdaf5ff, 1);
                marker.fillRect(dx - 1, dy - 1, 2, 2);
                marker.fillRect(dx - 1, -dy - 1, 2, 2);
            }
            marker.fillStyle(0x83cce9, 1);
            marker.fillRect(-3, -1, 6, 2);
            marker.fillRect(-1, -3, 2, 6);
        };
        draw();
        this.tweens.add({
            targets: animation,
            progress: 1,
            duration: 420,
            ease: 'Sine.easeOut',
            onUpdate: draw,
            onComplete: () => marker.destroy()
        });
    }

    moveToRoom(sceneKey, x, y, run = false) {
        if (this.activeResident || this.snowGame || this.adminModal || this.tradeModal) return;
        this.pendingTransition = {
            sceneKey,
            x,
            y
        };

        this.player.setMoveTarget(x, y, run);
    }

    preload() {
        this.load.spritesheet('eyelashes', 'assets/characters/eyelashes.png', { frameWidth: 64, frameHeight: 78 });
        showLoadingScreen(this, this.sys.settings.key === 'IglooInterior' ? 'נכנסים לאיגלו…'
            : this.sys.settings.key === 'IglooCenter' ? 'נכנסים ללב האי…'
            : this.sys.settings.key === 'Cafe' ? 'נכנסים לבית הקפה…'
            : this.sys.settings.key === 'Shop' ? 'נכנסים לחנות…' : 'נכנסים לעולם…');
        this.load.spritesheet(
            'player',
            'assets/characters/player.png',
            {
                frameWidth: 64,
                frameHeight: 78
            }
        );
        this.load.spritesheet(
            'player-walk-1',
            'assets/characters/player-walk-1.png',
            {
                frameWidth: 64,
                frameHeight: 78
            }
        );
        this.load.spritesheet('player-sit', 'assets/characters/sit-tilemap.png', {
            frameWidth: 64, frameHeight: 78
        });

        this.load.spritesheet(
            'player-walk-2',
            'assets/characters/player-walk-2.png',
            {
                frameWidth: 64,
                frameHeight: 78
            }
        );
        this.load.image(
            'send-button',
            'assets/ui/send-button.png'
        );
        this.load.image('admin-symbol', 'assets/ui/admin-symbol.png');
        this.load.image('emoji-button', 'assets/ui/emoji-button.png');
        this.load.image('movement-button', 'assets/ui/movement-button.png');
        this.load.image('emojis', 'assets/ui/emojis.png');
        this.load.image('quest-mark', 'assets/ui/quest-mark.png');
        this.load.image('in-minigame-symbol', 'assets/ui/in-minigame-symbol.png');
        this.load.spritesheet('catching-snow-items', 'assets/ui/catching-snow-items.png', {
            frameWidth: 44, frameHeight: 44
        });
        this.load.image('logout-symbol', 'assets/ui/logout-symbol.png');
        this.load.spritesheet('fullscreen-button', 'assets/ui/tilemapfullscreen.png', { frameWidth: 67, frameHeight: 70 });
        this.load.image('x-button', 'assets/ui/x-button.png');
        this.load.image('page-arrow-left', 'assets/ui/arrowLeft-button.png');
        this.load.image('settings-button', 'assets/ui/settings-button.png');
        this.load.image('map-symbol', 'assets/ui/map-symbol.png');
        preloadWorldMap(this);
        this.load.image('quest-button', 'assets/ui/quest-button.png');
        this.load.image('trade-symbol', 'assets/ui/trade-symbol.png');
        this.load.image('afk-symbol', 'assets/ui/afk-symbol.png');
        this.load.image('report-button', 'assets/ui/report-button.png');
        this.load.image('coupon-button', 'assets/ui/coupon-button.png');
        this.load.image('exclusive-scroll', 'assets/ui/scroll.png');
        this.load.image('super-coin-symbol', 'assets/ui/super-coin-symbol.png');
        this.load.image('catching-snow-background', 'assets/ui/catching-snow-background.png');
        this.load.image('catching-snow-basket', 'assets/ui/catching-snow-basket.png');
        this.load.image('coin-symbol', 'assets/ui/coin-symbol.png');
        this.load.image('levelup-symbol', 'assets/ui/levelup-symbol.png');
        for (const sheet of rankSymbolSheets) this.load.spritesheet(sheet.texture, sheet.path, {
            frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight
        });
        this.load.svg('window-frame', 'assets/ui/window-frame.svg');
        this.load.svg('chat-bar-frame', 'assets/ui/chat-bar-frame.svg');
        this.load.svg('quest-entry-frame', 'assets/ui/quest-entry-frame.svg');
        this.load.svg('inventory-window-frame', 'assets/ui/inventory-window-frame.svg');
        this.load.spritesheet('items-frames', 'assets/ui/items-frames.png', {
            frameWidth: 116, frameHeight: 116
        });
        this.load.spritesheet('inventory-symbols', 'assets/ui/inventory-symbols.png', {
            frameWidth: 54, frameHeight: 54
        });
                this.load.image(
            'inv-button',
            'assets/ui/inv-button.png'
        );

        if (!this.cache.audio.exists('inventory-click')) {
            this.load.audio('inventory-click', 'sfx/open-inv-sfx.mp3');
        }
        if (!this.cache.audio.exists('ui-close')) {
            this.load.audio('ui-close', 'sfx/ui-close-sfx.mp3');
        }
        if (!this.cache.audio.exists('ui-chat')) {
            this.load.audio('ui-chat', 'sfx/ui-chat-sfx.mp3');
        }
        if (!this.cache.audio.exists('sfx-buy')) {
            this.load.audio('sfx-buy', 'sfx/sfx-buy.mp3');
        }
        for (const key of ['coin-sfx', 'hurt-sfx', 'snowball-sfx', 'levelup-sfx', 'achievement-sfx']) {
            if (!this.cache.audio.exists(key)) this.load.audio(key, `sfx/${key}.mp3`);
        }
        for (const [key, file] of [['collect', 'collect.mp3'], ['collect-special', 'collect-special-sfx.mp3']]) {
            if (!this.cache.audio.exists(key)) this.load.audio(key, `sfx/${file}`);
        }
        loadClothing(this);
    }
    

    createChat() {
        const { width, height } = this.scale;

        const phone = isPhone();
        const barY = height - (phone ? 62 : 43);
        const barWidth = Math.min(width - 80, 650);
        const inputWidth = phone ? 350 : barWidth - 310;
        const inputHeight = phone ? 60 : 38;
        const buttonWidth = phone ? 66 : 42;
        const buttonSpacing = phone ? 78 : 50;
        const buttonHeight = buttonWidth * 41 / 38;
        const controlButtonHeight = phone ? 76 : 48;
        const controlButtonWidth = controlButtonHeight * 38 / 41;
        const controlsWidth = Math.ceil((buttonSpacing * 2 + controlButtonWidth + 24) / 4) * 4;
        // Equal side-panel widths make the chat centre the whole group's centre.
        const inputX = width / 2 + (buttonWidth + 2) / 2;
        const sendX = inputX - inputWidth / 2 - buttonWidth / 2 - 2;

        // Create HTML input with fixed dimensions
        const input = document.createElement('input');
        input.className = 'game-chat-input';
        input.type = 'text';
        input.dir = 'auto';
        input.placeholder = 'כתוב הודעה...';
        input.maxLength = 70;

        Object.assign(input.style, {
            width: `${inputWidth}px`,
            height: `${inputHeight}px`,
            boxSizing: 'border-box',
            padding: '0 12px',
            fontSize: phone ? '24px' : '16px',
            fontFamily: 'Rubik, Arial, sans-serif',
            outline: 'none',
            color: '#17324d'
        });

        // Keep every frame edge on the SVG's four-pixel grid, including at
        // half-size display scales, so opposite borders rasterize equally.
        const panelHeight = phone ? 100 : 68;
        const panelY = Math.round((barY - panelHeight / 2) / 4) * 4 + panelHeight / 2;
        const addBarPanel = (x, panelWidth, role) => this.add.nineslice(x, panelY, 'chat-bar-frame', undefined,
            panelWidth, panelHeight, 12, 12, 12, 12)
            .setScrollFactor(0).setDepth(100).setData('hudPanel', role).setInteractive()
            .on('pointerdown', (pointer, localX, localY, event) => event.stopPropagation());
        const chatLeft = Math.floor((sendX - buttonWidth / 2 - 16) / 4) * 4;
        const chatRight = Math.ceil((inputX + inputWidth / 2 + 16) / 4) * 4;
        addBarPanel((chatLeft + chatRight) / 2, chatRight - chatLeft, 'chat');
        const panelGap = 8;
        const controlsX = chatRight + panelGap + controlsWidth / 2;
        const actionsX = chatLeft - panelGap - controlsWidth / 2;
        addBarPanel(controlsX, controlsWidth, 'controls');
        // Three action slots: emoji nearest the chat, movements, then coupons.
        addBarPanel(actionsX, controlsWidth, 'actions');

        // Anchor the outer CSS box directly: Phaser measures the input's inner
        // dimensions, which would offset a centered input by its border/padding.
        this.chatInput = this.add.dom(
            inputX - inputWidth / 2,
            panelY - inputHeight / 2,
            input
        ).setOrigin(0)
        .setDepth(101)
        .setScrollFactor(0);

         // Custom send button
        const sendButton = this.add.image(
            sendX,
            panelY,
            'send-button'
        )
            .setDisplaySize(buttonWidth, buttonHeight)
            .setInteractive({ useHandCursor: true })
            .setDepth(101)
            .setScrollFactor(0);
        // Inventory button

        const inventoryButton = this.add.image(
            controlsX - buttonSpacing,
            panelY,
            'inv-button'
        )
        .setDisplaySize(controlButtonWidth, controlButtonHeight)
        .setInteractive({ useHandCursor: true })
        .setDepth(101)
        .setScrollFactor(0);

        inventoryButton.on('pointerdown', () => {
            this.sound.play('inventory-click');
            this.toggleInventory();
        });

        this.addButtonHover(sendButton);
        this.addButtonHover(inventoryButton);
        const questButton = this.add.image(controlsX, panelY, 'quest-button')
            .setDisplaySize(controlButtonWidth, controlButtonHeight)
            .setInteractive({ useHandCursor: true }).setDepth(101).setScrollFactor(0);
        this.addButtonHover(questButton);
        const questReadyMark = this.add.image(questButton.x, panelY - controlButtonHeight / 2 - 9, 'quest-mark')
            .setDepth(102).setScrollFactor(0);
        questReadyMark.setScale(22 / questReadyMark.height);
        const questReadyOutline = addHoverOutline(this, questReadyMark).setAlpha(1);
        const questMarkFloat = this.tweens.add({
            targets: [questReadyMark, questReadyOutline],
            y: questReadyMark.y - 4,
            duration: 1000,
            ease: 'Sine.easeInOut',
            yoyo: true,
            repeat: -1
        });
        questReadyMark.once('destroy', () => questMarkFloat.stop());
        const refreshQuestReadyMark = () => {
            const quests = this.registry.get('inventory')?.quests || {};
            const ready = Object.values(quests).some(chain =>
                chain.started && !chain.completed && chain.steps?.[chain.claimedSteps]?.ready
            );
            questReadyMark.setVisible(ready);
            questReadyOutline.setVisible(ready);
        };
        refreshQuestReadyMark();
        this.registry.events.on('changedata-inventory', refreshQuestReadyMark);
        this.events.once('shutdown', () => {
            this.registry.events.off('changedata-inventory', refreshQuestReadyMark);
        });
        questButton.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.emojiMenu?.setVisible(false);
            this.sound.play('wood-tap-ui');
            openActiveQuests(this);
        });
        const couponButton = this.add.image(actionsX - buttonSpacing, panelY, 'coupon-button')
            .setDisplaySize(controlButtonWidth, controlButtonHeight).setInteractive({ useHandCursor: true })
            .setDepth(101).setScrollFactor(0);
        this.addButtonHover(couponButton);
        couponButton.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation(); this.emojiMenu?.setVisible(false);
            this.sound.play('wood-tap-ui'); openCoupon(this);
        });
        const settingsButton = this.add.image(controlsX + buttonSpacing, panelY, 'settings-button')
            .setDisplaySize(controlButtonWidth, controlButtonHeight).setInteractive({ useHandCursor: true })
            .setDepth(101).setScrollFactor(0);
        this.addButtonHover(settingsButton);
        settingsButton.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.emojiMenu?.setVisible(false);
            this.sound.play('wood-tap-ui');
            openSettings(this);
        });
        this.emojiButton = this.add.image(actionsX + buttonSpacing, panelY, 'emoji-button')
            .setDisplaySize(controlButtonWidth, controlButtonHeight).setInteractive({ useHandCursor: true })
            .setDepth(101).setScrollFactor(0);
        this.addButtonHover(this.emojiButton);
        this.emojiMenu = createEmojiMenu(this, this.emojiButton);
        this.movementButton = this.add.image(actionsX, panelY, 'movement-button')
            .setDisplaySize(controlButtonWidth, controlButtonHeight).setInteractive({ useHandCursor: true })
            .setDepth(101).setScrollFactor(0);
        this.addButtonHover(this.movementButton);
        this.movementMenu = createMovementMenu(this, this.movementButton);
        for (const [button, label] of [
            [inventoryButton, 'תיק חפצים'], [questButton, 'משימות'],
            [settingsButton, 'הגדרות'], [this.emojiButton, 'אימוג׳ים'],
            [this.movementButton, 'תנועות'], [couponButton, 'מימוש קוד']
        ]) this.addButtonTooltip(button, label, { hideOnPress: true });

        const mapHeight = phone ? 102 : 80;
        const mapY = Math.min(panelY, height - Math.ceil(mapHeight * 0.55) - 4);
        const mapSource = this.textures.get('map-symbol').getSourceImage();
        const mapWidth = mapHeight * mapSource.width / mapSource.height;
        this.mapButton = this.add.image(controlsX + controlsWidth / 2 + 16 + mapWidth / 2, mapY, 'map-symbol')
            .setScale(mapHeight / mapSource.height).setDepth(101).setScrollFactor(0)
            .setInteractive({ useHandCursor: true });
        this.addButtonHover(this.mapButton);
        this.mapButton.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation(); this.sound.play('wood-tap-ui'); openWorldMap(this);
        });
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            const mapFloat = this.tweens.add({ targets: this.mapButton, y: mapY - 6,
                duration: 1200, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
            this.mapButton.once('destroy', () => mapFloat.stop());
        }

        const sendMessage = async () => {
            if (input.disabled) return;
            const message = input.value.trim();
            if (!message) return;

            const sent = await this.multiplayer?.sendChatMessage(message);
            if (sent && input.value.trim() === message) input.value = '';
            if (!phone && sent && this.sys.isActive() && input.isConnected && this.chatInput?.visible && this.input.enabled) {
                input.focus({ preventScroll: true });
            }
        };

        mountMobileChat(this, input, sendMessage);
        sendButton.on('pointerdown', sendMessage);

        input.addEventListener('keydown', (event) => {
            event.stopPropagation();

            if (event.key === 'Enter') {
                event.preventDefault();
                sendMessage();
            }
        });

        input.addEventListener('focus', () => {
            this.input.keyboard.enabled = false;
        });

        input.addEventListener('blur', () => {
            this.input.keyboard.enabled = true;
        });

        // Phaser also listens for compatibility mouse/touch events on window.
        // Stop those too, while preserving normal focus and text selection.
        for (const eventName of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
            input.addEventListener(eventName, event => event.stopPropagation());
        }

        this.events.once('shutdown', () => {
            this.input.keyboard.enabled = true;
        });
    }
    toggleInventory() {
        this.closePlayerCard();
        if (this.inventoryWindow) {
            closeWindow(this, this.inventoryWindow);
            this.inventoryWindow = null;
            this.catalogOpen = false;
            return;
        }

        this.catalogOpen = false;
        this.openInventory();
    }

    openPlayerCard(remotePlayer) {
        this.closePlayerCard();
        if (this.inventoryWindow) {
            closeWindow(this, this.inventoryWindow);
            this.inventoryWindow = null;
        }
        this.catalogOpen = false;

        const { width, height } = this.scale;
        const centerX = width / 2;
        const centerY = height / 2 - 25;
        const panel = this.add.container(0, 0).setDepth(210).setScrollFactor(0);
        const add = object => { panel.add(object); return object; };
        const blockClick = (pointer, localX, localY, event) => event.stopPropagation();

        // Keep clicks on the card from reaching players or room entrances behind it.
        const overlay = add(this.add.rectangle(
            centerX, height / 2, width, height, 0x000000, 0.45
        ).setInteractive());
        overlay.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.closePlayerCard();
        });
        add(this.add.nineslice(centerX, centerY, 'window-frame', undefined, 400, 480, 16, 16, 16, 16));
        const background = add(this.add.rectangle(
            centerX, centerY, 400, 480, 0x000000, 0
        ).setInteractive());
        background.on('pointerdown', blockClick);

        const name = add(this.add.text(centerX, centerY - 155, remotePlayer.username, {
            fontFamily: 'Rubik, Arial, sans-serif', resolution: 2, fontSize: '30px',
            fontStyle: 'bold', color: '#244d70', stroke: '#f3faff', strokeThickness: 3,
            shadow: { offsetX: 2, offsetY: 2, color: '#68acd1', blur: 0, fill: true, stroke: false },
            align: 'center', wordWrap: { width: 290, useAdvancedWrap: true }
        }).setOrigin(0.5));
        const age = add(createCharacterAgeLabel(this, centerX, centerY - 122, remotePlayer.createdAt, {
            fontFamily: 'Rubik, Arial, sans-serif', resolution: 2, fontSize: '15px', color: '#526f88'
        }));
        add(this.add.nineslice(centerX, centerY + 15, 'quest-entry-frame',
            undefined, 250, 250, 4, 4, 4, 4));
        const previewBody = add(this.add.sprite(centerX, centerY + 115, 'player', 0)
            .setOrigin(0.5, 1).setScale(2.5));
        const clothing = new ClothingLayers(this, panel, centerX, centerY + 115, 2.5, previewBody, remotePlayer.gender);
        clothing.setEquipment(remotePlayer.equipped);
        const adminBadgeHolder = add(this.add.container(centerX - 92, centerY + 108 - 61 * 1.6).setScale(1.6));
        const adminBadge = createAdminBadge(this, adminBadgeHolder, remotePlayer.adminBadge?.visible);
        const moderatorBadge = createModeratorBadge(this, adminBadgeHolder, remotePlayer.isModerator);

        const close = add(this.add.image(centerX + 188, centerY - 228, 'x-button')
            .setInteractive({ useHandCursor: true }));
        close.setScale(48 / close.width);
        close.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.sound.play('ui-close');
            this.closePlayerCard();
        });
        this.addButtonHover(close);

        const levelBadge = add(createRankBadge(this, centerX, centerY + 184,
            Math.max(1, Math.min(rankSettings.maxLevel, remotePlayer.level || 1)), 80));
        levelBadge.setInteractive({ pixelPerfect: true, alphaTolerance: 1 });
        levelBadge.on('pointerdown', (pointer, x, y, event) => event.stopPropagation());
        this.addButtonTooltip(levelBadge, () => `דרגה ${levelBadge.getData('rankLevel')}`);
        addLevelBadgePulse(this, levelBadge);
        const trade = add(this.add.image(centerX + 150, centerY + 179, 'trade-symbol')
            .setInteractive({ useHandCursor: true, pixelPerfect: true, alphaTolerance: 1 }));
        trade.setScale(84 / trade.height);
        trade.setData('tradeRequest', true);
        this.addButtonHover(trade);
        this.addButtonTooltip(trade, 'החלפה');
        trade.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            const targetId = remotePlayer.id || [...this.multiplayer.remotePlayers].find(([, player]) => player === remotePlayer)?.[0];
            this.closePlayerCard(false);
            this.multiplayer.requestInventory('trade:request', { targetId }).catch(error => {
                if (this.sys.isActive()) this.showItemNotice(error.message);
            });
        });
        const report = add(this.add.image(centerX - 170, centerY - 199, 'report-button')
            .setInteractive({ useHandCursor: true, pixelPerfect: true, alphaTolerance: 1 }));
        report.setScale(48 / report.height);
        this.addButtonHover(report);
        this.addButtonTooltip(report, 'דיווח');
        report.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            if (remotePlayer.isAdmin) {
                this.sound.play('hurt-sfx');
                this.showItemNotice('לא ניתן לדווח על מנהלים.');
                return;
            }
            this.sound.play('wood-tap-ui'); this.closePlayerCard(false);
            openReport(this, remotePlayer.username);
        });
        this.playerCard = { panel, remotePlayer, name, age, clothing, levelBadge, adminBadge, moderatorBadge };
        // Phaser DOM inputs otherwise stay above the canvas modal.
        this.chatInput?.setVisible(false);
        this.refreshPlayerCard();
        openWindow(this, panel, overlay);
    }

    refreshPlayerCard() {
        if (!this.playerCard) return;
        const { remotePlayer, name, age, clothing, levelBadge, adminBadge, moderatorBadge } = this.playerCard;
        if (![...this.multiplayer.remotePlayers.values()].includes(remotePlayer)) {
            this.closePlayerCard();
            return;
        }
        name.setText(remotePlayer.username);
        age.setCreatedAt(remotePlayer.createdAt);
        adminBadge.setVisible(remotePlayer.adminBadge?.visible === true);
        moderatorBadge.setVisible(remotePlayer.isModerator && !remotePlayer.isAdmin);
        const level = Math.max(1, Math.min(rankSettings.maxLevel, remotePlayer.level || 1));
        setRankBadge(levelBadge, level);
        clothing.setGender(remotePlayer.gender);
        clothing.setEquipment(remotePlayer.equipped);
    }

    closePlayerCard(animate = true) {
        if (!this.playerCard) return;
        closeWindow(this, this.playerCard.panel, animate);
        this.playerCard = null;
        this.chatInput?.setVisible(true);
    }

    openInventory(page = 0, animate = true) {
        const { width, height } = this.scale;
        const inventory = this.registry.get('inventory');
        const itemIds = this.catalogOpen ? (this.catalogItems || []).map(item => item.id) : inventory.items;
        const categories = this.catalogOpen ? inventoryCategories.filter(entry =>
            itemIds.some(id => entry.slots.includes(getClothingItem(id)?.slot))) : inventoryCategories;
        const category = categories.find(entry => entry.id === this.inventoryCategory)
            || categories[0] || inventoryCategories[0];
        this.inventoryCategory = category.id;
        const items = itemIds.map(getClothingItem)
            .filter(item => item && category.slots.includes(item.slot))
            .sort(this.catalogOpen ? compareItems : compareInventoryItems);
        const centerX = width / 2;
        const centerY = height / 2 - 25;
        const panel = this.add.container(0, 0).setDepth(200).setScrollFactor(0);
        this.inventoryWindow = panel;
        const add = object => { panel.add(object); return object; };
        const text = (x, y, value, size = 17) => add(this.add.text(x, y, value, {
            fontFamily: 'Rubik, Arial, sans-serif', resolution: 2, fontSize: `${size}px`, color: '#17324d',
            align: 'center'
        }).setOrigin(0.5));
        const reopen = (nextPage = 0) => {
            panel.destroy();
            this.inventoryWindow = null;
            this.openInventory(nextPage, false);
        };
        const stopClick = (pointer, localX, localY, event) => event.stopPropagation();
        const overlay = add(this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.45)
            .setInteractive()).on('pointerdown', stopClick);
        const topTrim = this.catalogOpen ? 70 : 0;
        const panelY = centerY + topTrim / 2;
        const panelHeight = 620 - topTrim;
        const windowFrame = add(this.add.nineslice(centerX, panelY, this.catalogOpen ? 'window-frame' : 'inventory-window-frame',
            undefined, 860, panelHeight, 16, 16, 16, 16));
        const balloonCatalog = this.catalogOpen && this.activeCatalogId === 'balloons';
        const exclusiveCatalog = this.catalogOpen && ['exclusive', 'balloons'].includes(this.activeCatalogId);
        if (this.catalogOpen && this.activeCatalogId === 'wizard') windowFrame.setTint(0xc4b0ef);
        if (exclusiveCatalog) {
            windowFrame.setTint(0xffdc8b);
            const backdrop = add(this.add.graphics());
            const left = centerX - 410, top = Math.round(panelY - panelHeight / 2 + 20);
            const innerHeight = panelHeight - 40;
            const shades = [0xffeab2, 0xf8dda0, 0xefcf87, 0xe6bf70, 0xdcb05e];
            shades.forEach((color, index) => {
                const start = Math.floor(index * innerHeight / shades.length);
                const end = Math.floor((index + 1) * innerHeight / shades.length);
                backdrop.fillStyle(color, 1).fillRect(left, top + start, 820, end - start);
            });
            // Broad inset surfaces replace the decorative corner lines.
            backdrop.fillStyle(0x815521, 0.2).fillRoundedRect(centerX - 130, centerY - 142, 522, 428, 12);
            backdrop.fillStyle(0xfffcf4, 1).fillRoundedRect(centerX - 134, centerY - 148, 522, 428, 12);
            backdrop.fillStyle(0xffefd0, 0.7).fillRoundedRect(centerX - 126, centerY - 140, 506, 72, 8);
            text(centerX + 117, centerY - 183, balloonCatalog ? 'בלוני השנה החדשה · 2027' : 'החנות האקסקלוסיבית', 24)
                .setStyle({ fontFamily: 'Rubik, Arial, sans-serif', fontStyle: 'bold', fontSize: '30px',
                    color: '#fff9e6', stroke: '#86561e', strokeThickness: 4,
                    shadow: { offsetX: 0, offsetY: 3, color: '#b58336', blur: 0, fill: true, stroke: false } });
            for (const side of [-1, 1]) {
                const sparkle = text(centerX + side * 365, centerY - 195, '✦', 26).setColor('#d9aa48');
                const pulse = this.tweens.add({ targets: sparkle, alpha: 0.35, scale: 0.8,
                    duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
                sparkle.once('destroy', () => pulse.stop());
            }
        }
        if (this.catalogOpen && !exclusiveCatalog) {
            add(this.add.graphics()).fillStyle(0xf5faff, 1)
                .fillRoundedRect(centerX - 134, centerY - 148, 522, 428, 12);
        }
        if (!this.catalogOpen) addInventoryBackdrop(this, panel, centerX, centerY);
        add(this.add.rectangle(centerX, panelY, 860, panelHeight, 0x000000, 0)
            .setInteractive()).on('pointerdown', stopClick);
        if (this.registry.get('auth')?.user?.isAdmin && !exclusiveCatalog) {
            const grants = text(centerX - 150, centerY - (this.catalogOpen ? 215 : 266), 'מתנות לשחקנים', 17)
                .setInteractive({ useHandCursor: true });
            this.addButtonHover(grants);
            grants.on('pointerdown', (pointer, localX, localY, event) => {
                event.stopPropagation();
                this.sound.play('wood-tap-ui');
                openAdminGrants(this);
            });
            const manage = text(centerX + 150, centerY - (this.catalogOpen ? 215 : 266), 'ניהול נדירות', 17)
                .setInteractive({ useHandCursor: true });
            this.addButtonHover(manage);
            manage.on('pointerdown', (pointer, localX, localY, event) => {
                event.stopPropagation();
                this.sound.play('wood-tap-ui');
                openRarityManager(this);
            });
        }
        const close = add(this.add.image(centerX + 418, centerY - 298 + topTrim, 'x-button')
            .setInteractive({ useHandCursor: true }));
        close.setScale(56 / close.width);
        this.addButtonHover(close);
        close.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            this.sound.play('ui-close');
            this.toggleInventory();
        });

        const categorySpacing = Math.min(80, 480 / Math.max(1, categories.length - 1));
        const categorySize = Math.min(76, categorySpacing);
        categories.forEach((entry, index) => {
            const frameIndex = inventoryCategories.indexOf(entry);
            const x = this.catalogOpen ? centerX + 127 + ((categories.length - 1) / 2 - index) * categorySpacing
                : centerX + 360 - index * categorySpacing;
            const button = add(this.add.image(x, centerY - (this.catalogOpen ? 108 : 220), 'inventory-symbols', frameIndex)
                .setDisplaySize(categorySize, categorySize).setData('categoryId', entry.id)
                .setInteractive({ useHandCursor: true }));
            if (entry.id === category.id) {
                const selectedColor = { texture: 'inventory-symbols', hue: 180,
                    frameWidth: 54, frameHeight: 54 };
                button.setTexture(getClothingTexture(this, selectedColor), frameIndex);
                applyClothingColor(this, button, selectedColor);
            }
            this.addButtonHover(button);
            button.on('pointerdown', (pointer, localX, localY, event) => {
                event.stopPropagation();
                this.sound.play('inventory-click');
                this.inventoryCategory = entry.id;
                reopen();
            });
        });

        const previewX = centerX - 280;
        const previewFrame = add(this.add.nineslice(previewX, centerY + 20, 'window-frame',
            undefined, 230, 310, 16, 16, 16, 16));
        if (exclusiveCatalog) {
            previewFrame.setTint(0xffdc8b);
            add(this.add.graphics()).fillStyle(0xffedbe, 1)
                .fillRoundedRect(previewX - 98, centerY - 118, 196, 276, 6);
        }
        const previewName = text(previewX, centerY - 105, this.player.username, 24).setStyle({
            fontStyle: 'bold', color: '#244d70', stroke: '#f3faff', strokeThickness: 3,
            shadow: { offsetX: 2, offsetY: 2, color: '#68acd1', blur: 0, fill: true, stroke: false }
        });
        if (previewName.width > 190) previewName.setScale(190 / previewName.width);
        const previewBody = add(this.add.sprite(previewX, centerY + 115, 'player', 0)
            .setOrigin(0.5, 1).setScale(2.5));
        const clothing = new ClothingLayers(this, panel, previewX, centerY + 115, 2.5, previewBody, this.player.gender);
        clothing.setEquipment(this.catalogOpen ? (this.catalogPreviewEquipment || inventory.equipped) : inventory.equipped);
        const previewAdminBadge = add(this.add.container(previewX - 80, centerY + 140 - 61 * 1.6).setScale(1.6));
        createAdminBadge(this, previewAdminBadge, this.registry.get('auth')?.user?.isAdmin);
        createModeratorBadge(this, previewAdminBadge, this.registry.get('auth')?.user?.isModerator);
        if (!this.catalogOpen) {
            for (const [slot, sprite] of clothing.sprites) {
                sprite.setInteractive({ pixelPerfect: true, alphaTolerance: 1, useHandCursor: true });
                sprite.on('pointerdown', (pointer, localX, localY, event) => {
                    event.stopPropagation();
                    this.sound.play('inventory-click');
                    this.toggleItem(clothing.equipped[slot]);
                });
            }
        }
        const metricStyle = { fontStyle: 'bold', color: '#244d70', stroke: '#f3faff', strokeThickness: 2,
            shadow: { offsetX: 1, offsetY: 1, color: '#68acd1', blur: 0, fill: true, stroke: false } };
        const balance = text(previewX + 22, centerY - 174,
            (exclusiveCatalog ? inventory.superCoins || 0 : inventory.currency).toLocaleString(), 34)
            .setStyle(exclusiveCatalog ? { ...metricStyle, color: '#c82e3f', stroke: '#fff4d2' } : metricStyle);
        if (balance.width > 160) balance.setScale(160 / balance.width);
        const currencyIcon = add(this.add.image(previewX - balance.displayWidth / 2 - 12, centerY - 174,
            exclusiveCatalog ? 'super-coin-symbol' : 'coin-symbol'));
        currencyIcon.setScale((exclusiveCatalog ? 42 : 40) / currencyIcon.height);
        if (exclusiveCatalog) addSuperCoinEffect(this, panel, currencyIcon);
        const level = Math.max(1, Math.min(rankSettings.maxLevel, inventory.level || 1));
        if (!this.catalogOpen) addRankingEffect(this, panel, previewX, centerY, level);
        const levelBadge = add(createRankBadge(this, previewX - 84, centerY + 224, level, 96));
        addLevelBadgePulse(this, levelBadge);
        const rankingText = text(previewX + 70, centerY + 210, (inventory.rankingPoints || 0).toLocaleString(), 32)
            .setStyle(metricStyle);
        if (rankingText.width > 100) rankingText.setScale(100 / rankingText.width);
        add(this.add.image(previewX + 70 - rankingText.displayWidth / 2 - 33, centerY + 210, 'levelup-symbol')
            .setDisplaySize(44, 44 * 56 / 51));
        text(previewX + 54, centerY + 239, level < rankSettings.maxLevel
            ? `עוד ${(inventory.pointsToNextLevel || 0).toLocaleString()} נק׳ לדרגה הבאה`
            : 'הדרגה המרבית', 21).setStyle(metricStyle).setWordWrapWidth(170, true).setOrigin(0.5, 0);

        const pageSize = this.catalogOpen ? 6 : 9;
        const pages = Math.max(1, Math.ceil(items.length / pageSize));
        this.inventoryPage = Math.max(0, Math.min(page, pages - 1));
        if (!items.length) {
            text(centerX + 80, centerY + 10, 'אין כרגע פריטים בקטגוריה זו', 16);
        }
        items.slice(this.inventoryPage * pageSize, (this.inventoryPage + 1) * pageSize)
            .forEach((item, index) => {
                const rowCount = Math.min(3, items.slice(this.inventoryPage * pageSize, (this.inventoryPage + 1) * pageSize).length - Math.floor(index / 3) * 3);
                const x = this.catalogOpen ? centerX + 127 + ((rowCount - 1) / 2 - index % 3) * 140
                    : centerX + 250 - (index % 3) * 140;
                const y = centerY + (exclusiveCatalog ? 27 : this.catalogOpen ? -8 : -108) + Math.floor(index / 3) * 145;
                const owned = inventory.items.includes(item.id);
                const selected = (this.catalogOpen ? this.catalogPreviewEquipment : inventory.equipped)?.[item.slot] === item.id;
                const rarity = this.registry.get('itemRarities')?.[item.id] || 'C';
                const frame = Math.max(0, ['C', 'B', 'A', 'S'].indexOf(rarity));
                const slot = add(this.add.image(x, y, 'items-frames', frame)
                    .setInteractive({ useHandCursor: true }));
                slot.setData('itemId', item.id);
                if (selected) {
                    const selectedFrame = { texture: 'items-frames', hue: 180,
                        frameWidth: 116, frameHeight: 116 };
                    slot.setTexture(getClothingTexture(this, selectedFrame), frame);
                    applyClothingColor(this, slot, selectedFrame);
                }
                const rarityEffect = addItemRarityEffect(this, panel, slot, rarity);
                const icon = add(this.add.sprite(x, y, getClothingTexture(this, item), 0));
                icon.setData('itemIconId', item.id);
                layoutItemIcon(icon, item.slot);
                applyClothingColor(this, icon, item);
                if (hasCrystalEffect(item)) {
                    icon.crystalGlow = createCrystalSweaterGlow(this, panel, icon, () => item);
                }
                if (item.id === 'accessory/red-eyes--dark') {
                    icon.eyeGlow = createDarkEyeGlow(this, panel, icon, () => item);
                }
                const unlimited = inventory.unlimitedItems || this.registry.get('auth')?.user?.isAdmin;
                if ((!this.catalogOpen || owned) && (unlimited || (inventory.quantities?.[item.id] || 1) > 1)) {
                    const quantity = text(x + 50, y + 42, unlimited ? '∞' : `×${inventory.quantities?.[item.id] || 1}`, 18)
                        .setOrigin(1, 0.5).setStyle({ fontStyle: 'bold', color: '#ffffff', stroke: '#17324d', strokeThickness: 3 })
                        .setData('itemQuantityId', item.id);
                    if (quantity.width > 100) quantity.setScale(100 / quantity.width);
                }
                if (this.catalogOpen) {
                    const canBuy = !unlimited && (inventory.quantities?.[item.id] || 0) < (inventory.maxItemQuantity || 20);
                    const price = this.catalogItems.find(entry => entry.id === item.id)?.price;
                    const buyButton = add(this.add.rectangle(x, y + 73, 116, 26,
                        canBuy ? 0x3779a8 : 0x394b60).setStrokeStyle(1, 0x8798ab));
                    buyButton.setData('purchaseItemId', item.id);
                    const buyLabel = text(x + (canBuy ? 10 : 0), y + 73, canBuy ? `קנייה · ${price}` : unlimited ? 'ברשותך' : 'מקסימום 20', 12)
                        .setColor(canBuy ? '#ffffff' : '#b2e49b');
                    const coin = canBuy ? add(this.add.image(x - 43, y + 73,
                        exclusiveCatalog ? 'super-coin-symbol' : 'coin-symbol')) : null;
                    if (coin) coin.setScale(20 / coin.height);
                    if (coin && exclusiveCatalog) addSuperCoinEffect(this, panel, coin);
                    if (canBuy) {
                        buyButton.setInteractive({ useHandCursor: true });
                        this.addButtonHover(buyButton, [buyButton, buyLabel, coin]);
                        buyButton.on('pointerdown', (pointer, localX, localY, event) => {
                            event.stopPropagation();
                            this.sound.play('inventory-click');
                            this.buyItem(item.id);
                        });
                    }
                }
                this.addButtonHover(slot, [slot, icon, ...(rarityEffect ? [rarityEffect] : [])]);
                slot.on('pointerdown', (pointer, localX, localY, event) => {
                    event.stopPropagation();
                    this.sound.play('inventory-click');
                    if (this.catalogOpen) {
                        this.catalogPreviewEquipment = normalizeEquipment({
                            ...(this.catalogPreviewEquipment || inventory.equipped), [item.slot]: item.id
                        });
                        reopen(this.inventoryPage);
                    } else this.toggleItem(item.id);
                });
                if (balloonCatalog) {
                    const limited = text(x - 32, y + 41, 'זמין לזמן מוגבל!', 11).setStyle({
                        fontStyle: 'bold', color: '#fff2c3', stroke: '#69451e', strokeThickness: 2
                    }).setAngle(18).setScale(.94).setData('limitedItemId', item.id);
                    // Keep the logical draw anchor while letting Canvas place
                    // Hebrew punctuation correctly at this texture resolution.
                    const syncLimitedStyle = limited.style.syncStyle;
                    limited.canvas.dir = 'rtl';
                    limited.style.syncStyle = function (canvas, context) {
                        syncLimitedStyle.call(this, canvas, context);
                        context.direction = 'rtl';
                        context.textAlign = 'left';
                    };
                    limited.updateText();
                    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                        const pulse = this.tweens.add({ targets: limited, scaleX: 1.04, scaleY: 1.04,
                            duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
                        limited.once('destroy', () => pulse.stop());
                    }
                }
            });
        if (pages > 1) {
            const pageY = centerY + (this.catalogOpen ? 252 : 280);
            for (const [offset, change] of [[-32, 1], [32, -1]]) {
                const enabled = this.inventoryPage + change >= 0 && this.inventoryPage + change < pages;
                const control = add(this.add.image(centerX + (this.catalogOpen ? 127 : 110) + offset, pageY, 'page-arrow-left'))
                    .setFlipX(change === -1)
                    .setData('paginationChange', change).setData('paginationEnabled', enabled);
                control.setScale(54 / control.width);
                if (!enabled) {
                    const grayArrow = { texture: 'page-arrow-left',
                        palette: { '#c9ebff': '#d4d4d4' }, frameWidth: 67, frameHeight: 70 };
                    control.setTexture(getClothingTexture(this, grayArrow), 0);
                    control.setTint(0x999999).setAlpha(0.45);
                    continue;
                }
                control.setInteractive({ useHandCursor: true });
                this.addButtonHover(control);
                control.on('pointerdown', (pointer, localX, localY, event) => {
                    event.stopPropagation();
                    this.sound.play('inventory-click');
                    reopen(this.inventoryPage + change);
                });
            }
        }
        openWindow(this, panel, overlay, animate);
    }

    addButtonTooltip(button, text, { hideOnPress = false } = {}) {
        const value = () => typeof text === 'function' ? text() : text;
        const label = this.add.text(0, 0, value(), {
            fontFamily: 'Rubik, Arial, sans-serif', fontSize: '13px', resolution: 2,
            color: '#173f60', fontStyle: 'bold', padding: { x: 9, y: 5 },
            stroke: '#edf8ff', strokeThickness: 2
        });
        const tooltip = this.add.container(0, 0, [label])
            .setDepth(1000).setScrollFactor(0).setVisible(false).setData('buttonTooltip', true);
        const move = pointer => {
            const next = value();
            if (label.text !== next) label.setText(next);
            tooltip.setPosition(
            Math.max(4, Math.min(pointer.x + 14, this.scale.width - label.width - 4)),
            Math.max(4, Math.min(pointer.y + 16, this.scale.height - label.height - 6)));
        };
        const hide = () => tooltip.setVisible(false);
        button.on('pointerover', pointer => { move(pointer); tooltip.setVisible(true); });
        button.on('pointermove', move);
        button.on('pointerout', hide);
        if (hideOnPress) button.on('pointerdown', hide);
        const cleanup = () => {
            this.events.off('shutdown', cleanup);
            tooltip.destroy();
        };
        button.once('destroy', cleanup);
        this.events.once('shutdown', cleanup);
    }

    addButtonHover(button, targets) {
        addButtonHover(this, button, targets);
    }

    async toggleItem(itemId) {
        const inventory = this.registry.get('inventory');
        const item = getClothingItem(itemId);
        if (!item || !inventory.items.includes(itemId) || this.inventoryActionPending) return;
        this.inventoryActionPending = true;
        try {
            await this.multiplayer.requestInventory('inventory:equip', { itemId,
                equip: item.slot === 'bodyColor' || inventory.equipped[item.slot] !== itemId });
        } catch (error) { if (this.sys.isActive()) this.showItemNotice(error.message); }
        finally { this.inventoryActionPending = false; }
    }

    async openShopCatalog(catalogId = 'main') {
        if (!catalogAllowedInRoom(this.sys.settings.key, catalogId) || this.catalogLoading) return;
        this.catalogLoading = true;
        try {
            const result = await this.multiplayer.requestInventory('shop:catalog', { catalogId });
            if (!this.sys.isActive()) return;
            this.closePlayerCard();
            if (this.inventoryWindow) closeWindow(this, this.inventoryWindow);
            this.inventoryWindow = null;
            this.catalogItems = result.items;
            this.activeCatalogId = result.catalogId || catalogId;
            this.catalogOpen = true;
            this.catalogPreviewEquipment = { ...this.registry.get('inventory').equipped };
            this.inventoryCategory = 'bodyColor';
            this.openInventory();
        } catch (error) { if (this.sys.isActive()) this.showItemNotice(error.message); }
        finally { this.catalogLoading = false; }
    }

    async buyItem(itemId) {
        if (this.inventoryActionPending || this.purchaseModal) return;
        const item = getClothingItem(itemId);
        const offer = this.catalogItems?.find(entry => entry.id === itemId);
        if (!this.catalogOpen || !item || !offer) return;
        const catalogId = this.activeCatalogId || 'main';
        return openPurchaseConfirmation(this, item, offer.price, async () => {
            if (this.inventoryActionPending) throw new Error('מתבצעת פעולה נוספת. נסו שוב בעוד רגע.');
            this.inventoryActionPending = true;
            try {
                await this.multiplayer.requestInventory('shop:purchase', { itemId, catalogId });
                if (this.sys.isActive()) {
                    this.sound.play('sfx-buy');
                    this.showItemNotice('הפריט נוסף לתיק החפצים!');
                }
            } finally { this.inventoryActionPending = false; }
        }, offer.currency || 'currency');
    }

    showItemNotice(message) {
        this.itemNotice?.destroy();
        this.itemNoticeTimer?.remove();
        this.itemNotice = this.add.text(this.scale.width / 2, this.scale.height - 110, message, {
            fontFamily: 'Rubik, Arial, sans-serif', resolution: 2, fontSize: '17px', color: '#ffffff',
            backgroundColor: '#17324d', padding: { x: 16, y: 10 },
            align: 'center', wordWrap: { width: 500 }
        }).setOrigin(0.5).setDepth(300).setScrollFactor(0);
        this.itemNoticeTimer = this.time.delayedCall(3000, () => {
            this.itemNotice?.destroy();
            this.itemNotice = null;
            this.itemNoticeTimer = null;
        });
    }


    updateRoom(delta) {
        if (!this.player) return;
        if (this.snowGame || this.coffeeGame || this.magicGame || this.escapeGame || this.mapModal || this.activeResident || this.adminModal || this.tradeModal) { this.multiplayer?.update(delta); return; }
        if (this.multiplayer?.backgroundControlled) return;

        // Update player movement first
        this.player.update(delta);
        
        this.multiplayer?.update(delta);
        this.refreshPlayerCard();

        // Check whether a room transition is pending
        if (!this.pendingTransition) return;

        const { sceneKey, x, y } = this.pendingTransition;

        const distance = Math.hypot(
            this.player.container.x - x,
            this.player.container.y - y
        );

        // Transition once the player reaches the entrance
        if (distance <= 8) {
            this.pendingTransition = null;
            this.scene.start(sceneKey, { fromRoom: this.sys.settings.key });
        }
    }
}
