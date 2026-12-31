import { showChatMessage, updateChatMessage } from './ChatBubble';
import { ClothingLayers, normalizeEquipment } from '../items/Clothing';
import { Math as PhaserMath } from 'phaser';
import { createAdminBadge } from './AdminBadge';
import { createModeratorBadge } from './ModeratorBadge';
import { adminStyle, stylePlayerName } from '../ui/AdminStyle';
import { createMinigameBadge, createTradeBadge } from './MinigameBadge';
import { resolveMovement } from '../../../shared/collision';
import { roomMovementMargin } from '../../../shared/room-access';
import { raisePlayerName } from './PlayerNameLayer';
import { createAfkEffect } from './AfkEffect';
import { updateJumpShadow } from './PlayerJump';

// Keep movement math stable if another script replaces the global function.
// The server independently enforces travel speed; this is only client stability.
const movementDistance = Math.hypot.bind(Math);

export class Player {
    constructor(scene, x, y, username = 'Player1') {
        this.username = username;
        this.gender = scene.registry.get('auth')?.user?.gender === 'female' ? 'female' : 'male';
        this.scene = scene;
        this.movementMargin = roomMovementMargin(scene.sys?.settings.key);
        this.speed = 220;
        this.runSpeed = 380;
        this.isRunning = false;
        this.isMoving = false;
        this.moveTarget = null;
        this.walkTimer = 0;
        this.walkFrame = 0;
        this.walkFrameDuration = 125;
        this.currentDirectionFrame = 0;
        this.facingLeft = false;
        

        // Create player container
        this.container = scene.add.container(x, y);


        // Shadow
        const shadow = this.shadow = scene.add.ellipse(
            0, 16, 42, 12, 0x7897a8, 0.35
        );

        // Character sprite
        this.body = scene.add.sprite(0, 24, 'player', 0);

        this.body.setOrigin(0.5, 1);
        this.body.setScale(1);
        // Username
        const name = this.nameText = scene.add.text(0, 37, username, {
            fontFamily: 'Rubik, Arial, sans-serif', resolution: 2,
            fontStyle: 'bold',
            fontSize: '17px',
            color: scene.registry.get('auth')?.user?.isAdmin ? adminStyle.text : '#17324d',
            stroke: '#ffffff',
            strokeThickness: 3
        }).setOrigin(0.5);
        stylePlayerName(name, scene.registry.get('auth')?.user?.isAdmin);

        this.container.add([
            shadow,
            this.body,
            name
        ]);

        this.clothing = new ClothingLayers(scene, this.container, 0, 24, 1, this.body, this.gender);
        this.adminBadge = createAdminBadge(scene, this.container,
            scene.registry.get('auth')?.user?.isAdmin, { showLabel: true });
        this.moderatorBadge = createModeratorBadge(scene, this.container,
            scene.registry.get('auth')?.user?.isModerator, { showLabel: true });
        this.minigameBadge = createMinigameBadge(scene, this.container);
        this.tradeBadge = createTradeBadge(scene, this.container);
        this.afkBadge = createAfkEffect(scene, this.container);
        this.container.setDepth(10);
        raisePlayerName(scene, this.container, name);

        // Keep the shared input-reset interface; world movement is mouse-only.
        this.cursors = {};

        scene.input.keyboard.on('keydown-P', () => {
            scene.game.renderer.snapshot((image) => {
                const link = document.createElement('a');
                link.href = image.src;
                link.download = 'phaser-snapshot.png';
                link.click();
            });
        });
    }

    setEquipment(equipped) {
        this.clothing.setEquipment(equipped);
        this.clothing.update(this.currentDirectionFrame, this.facingLeft, this.body.x, this.body.texture.key);
    }

    setAdmin(isAdmin, isModerator = false) {
        this.adminBadge.setVisible(isAdmin === true);
        this.moderatorBadge.setVisible(isModerator === true && isAdmin !== true);
        stylePlayerName(this.nameText, isAdmin);
    }

    setMinigame(game) {
        this.minigame = game;
        this.minigameBadge.setVisible(Boolean(game) && !this.trading);
    }

    setAfk(active) {
        this.afk = active === true;
        this.afkBadge.setVisible(this.afk);
    }

    setSeated(active) {
        const seated = active === true;
        if (seated) this.setJump(null);
        if (seated) this.setDancing(false);
        if (this.seated === seated) return;
        this.seated = seated;
        if (seated) {
            this.moveTarget = null; this.isMoving = false; this.isRunning = false;
            this.scene.pendingTransition = null;
        }
        this.updateAnimation(0, false);
    }

    setTrading(active) {
        this.trading = active === true;
        this.tradeBadge.setVisible(this.trading);
        this.minigameBadge.setVisible(Boolean(this.minigame) && !this.trading);
    }

    setDancing(active, startedAt) {
        const dancing = active === true;
        if (dancing) {
            this.setJump(null);
            this.seated = false;
            this.moveTarget = null; this.isMoving = false; this.isRunning = false;
            this.scene.pendingTransition = null;
        }
        this.dancing = dancing;
        this.clothing.setDancing(dancing, startedAt);
        this.updateAnimation(0, false);
    }

    setJump(startedAt, serverTime) {
        const next = localMotionStart(this, 'jump', startedAt, serverTime);
        if (this.jumpStartedAt === next) return;
        this.jumpStartedAt = next;
        this.clothing.jumpStartedAt = next;
        if (next !== null) {
            this.setDancing(false);
            this.setSeated(false);
            this.moveTarget = null; this.isMoving = false; this.isRunning = false;
            this.scene.pendingTransition = null;
        }
        if (next === null && this.clothing.dance) {
            this.clothing.dance.restore(); this.clothing.dance.update();
        }
        this.updateAnimation(0, false);
    }

    setShirtEquipped(equipped) {
        this.setEquipment({ ...this.clothing.equipped, shirt: equipped ? 'black-shirt' : null });
    }

    getSyncState() {
        const inventory = this.scene.registry.get('inventory') || {};
        const equipped = inventory.equipped || {};

        const isMoving = !!this.moveTarget;

        return {
            x: this.container.x,
            y: this.container.y,
            username: this.username,
            equipped: normalizeEquipment(equipped),
            shirt: equipped.shirt || null,
            direction: this.currentDirectionFrame,
            facingLeft: this.facingLeft,
            isMoving
        };
    }
    
    showMessage(message) {
        showChatMessage(this, message);
    }


    setGender(gender) {
        this.gender = gender === 'female' ? 'female' : 'male';
        this.clothing.setGender(this.gender);
        this.clothing.update(this.currentDirectionFrame, this.facingLeft, this.body.x, this.body.texture.key);
    }

    setMoveTarget(x, y, run = false) {
        this.setJump(null);
        if (this.dancing) this.setDancing(false);
        this.setSeated(false);
        this.isRunning = run;

        this.moveTarget = {
            x: PhaserMath.Clamp(x, this.movementMargin, this.scene.scale.width - this.movementMargin),
            y: PhaserMath.Clamp(y, this.movementMargin, this.scene.scale.height - this.movementMargin)
        };
        const skyline = (this.scene.colliders || []).filter(wall => wall.type === 'skyline');
        if (skyline.length) this.moveTarget = resolveMovement(this.moveTarget, this.moveTarget, skyline);
    }

    updateDirection(dx, dy) {
        if (dx === 0 && dy === 0) return;

        const angle = Math.atan2(dy, dx);
        const sector = Math.round(angle / (Math.PI / 4));

        const frames = {
            0: 6,     // Right
            1: 3,     // Down-right
            2: 0,     // Down
            3: 2,     // Down-left
            4: 6,     // Left
            '-4': 6,  // Left
            '-3': 5,  // Up-left
            '-2': 1,  // Up
            '-1': 4   // Up-right
        };

        this.currentDirectionFrame = frames[sector];
        this.facingLeft = sector === 4 || sector === -4;
    }
    updateAnimation(delta, isMoving) {
        if (!isMoving) {
            this.walkTimer = 0;
            this.walkFrame = 0;

            // Idle when standing still
            this.body.setTexture(
                this.seated ? 'player-sit' : 'player',
                this.currentDirectionFrame
            );
        } else {
            const frameDuration = this.isRunning
                ? 75
                : this.walkFrameDuration;

            this.walkTimer += delta;

            while (this.walkTimer >= frameDuration) {
                this.walkTimer -= frameDuration;
                this.walkFrame = (this.walkFrame + 1) % 2;
            }

            // Only the two walking frames
            const textures = [
                'player-walk-1',
                'player-walk-2'
            ];

            this.body.setTexture(
                textures[this.walkFrame],
                this.currentDirectionFrame
            );
        }

        this.body.setFlipX(this.facingLeft);
        if (this.currentDirectionFrame === 6) {
            this.body.x = this.facingLeft ? -6 : 6;
        } else {
            this.body.x = 0;
        }
        this.clothing.update(this.currentDirectionFrame, this.facingLeft, this.body.x, this.body.texture.key);
        updateJumpShadow(this.shadow, this.clothing.jumpHeight || 0);
    }

    update(delta) {
        const previousX = this.container.x;
        const previousY = this.container.y;
        let isMoving = false;
        const currentSpeed = this.isRunning
            ? this.runSpeed
            : this.speed;

        const movement = currentSpeed * delta / 1000;

        if (this.moveTarget) {
            const distanceX = this.moveTarget.x - this.container.x;
            const distanceY = this.moveTarget.y - this.container.y;

            const distance = movementDistance(distanceX, distanceY);

            if (distance > 0) {
                this.updateDirection(distanceX, distanceY);
                isMoving = true;
            }

            if (distance <= movement) {
                this.container.setPosition(
                    this.moveTarget.x,
                    this.moveTarget.y
                );

                this.moveTarget = null;
                this.isRunning = false;
                isMoving = false;
            }
            else {
                this.container.x +=
                    (distanceX / distance) * movement;

                this.container.y +=
                    (distanceY / distance) * movement;
            }
        }

        // Keep player inside room
        this.container.x = PhaserMath.Clamp(
            this.container.x,
            this.movementMargin,
            this.scene.scale.width - this.movementMargin
        );

        this.container.y = PhaserMath.Clamp(
            this.container.y,
            this.movementMargin,
            this.scene.scale.height - this.movementMargin
        );
        
        if (this.scene.colliders?.length) {
            const resolved = resolveMovement({ x: previousX, y: previousY }, this.container, this.scene.colliders);
            this.container.setPosition(resolved.x, resolved.y);
            if (this.moveTarget && movementDistance(resolved.x - previousX, resolved.y - previousY) < 0.01) {
                this.moveTarget = null;
                this.isRunning = false;
                this.scene.pendingTransition = null;
            }
        }
        updateChatMessage(this);
        // Publish actual movement, including the final step and room boundaries.
        this.isMoving = movementDistance(this.container.x - previousX, this.container.y - previousY) > 0.01;
        this.updateAnimation(delta, this.isMoving);

    }
}
import { localMotionStart } from '../network/MotionClock';
