import { BaseRoom } from '../rooms/BaseRoom';
import { addHoverOutline } from '../ui/HoverOutline';
import { setWorldDepth } from '../objects/WorldDepth';
import { getIglooCenterColliders } from '../../../shared/collision';
import { createClouds } from '../ui/Clouds';
import { createSnow } from '../ui/Snow';
import { residents } from '../residents/residents';
import { Resident } from '../objects/Resident';
import { createCryoGemGlow } from '../objects/CryoGemGlow';
import { createIceEscapeGameEntry } from '../minigames/IceEscape';
import interior from '../../../shared/igloo-interior.json';

export class IglooCenter extends BaseRoom {
    constructor() { super('IglooCenter'); }

    preload() {
        super.preload();
        this.load.image('igloo-center-background', 'assets/enviroment/IglooCenter.png');
        this.load.image('igloo-center-building', 'assets/enviroment/TheIgloo.png');
        this.load.image('igloo-center-door', 'assets/enviroment/TheIglooDoor.png');
        this.load.image('to-square-sign', 'assets/enviroment/ToSquareSign.png');
        if (!this.textures.exists('limit-magic-sheet')) this.load.image('limit-magic-sheet', 'assets/ui/LimitMagicsSheet.png');
        this.load.image('ice-escape-entry', 'assets/enviroment/Ice-escape.png');
        this.load.image('ice-escape-sheet', 'assets/ui/IceEscapeSheet.png');
        for (const name of ['tree1', 'tree2', 'Bush1', 'Bush2', 'Rock1', 'Rock2']) {
            this.load.image(`igloo-center-${name}`, `assets/enviroment/${name}.png`);
        }
        for (const resident of residents.filter(resident => resident.room === 'IglooCenter')) {
            if (!this.textures.exists(resident.texture)) this.load.image(resident.texture, resident.image);
        }
        if (!this.cache.audio.exists('main-room-music')) {
            this.load.audio('main-room-music', 'sfx/soundreality-nature-forest-sound-537925.mp3');
        }
    }

    create(data = {}) {
        const music = this.sound.add('main-room-music', { loop: true, volume: 0.2 });
        const playMusic = () => music.play();
        if (this.sound.locked) this.sound.once('unlocked', playMusic);
        else playMusic();
        this.events.once('shutdown', () => {
            this.sound.off('unlocked', playMusic);
            music.destroy();
        });
        const { width, height } = this.scale;
        this.cameras.main.setBackgroundColor(0xd8f1ff);
        document.body.style.backgroundColor = '#d8f1ff';
        document.getElementById('game-container').style.backgroundColor = '#d8f1ff';
        this.add.image(width / 2, height / 2, 'igloo-center-background')
            .setDisplaySize(width, height).setDepth(-1);
        this.clouds = createClouds(this);
        this.snow = createSnow(this);
        // Both supplied files use the same full-screen canvas. Keep their alignment.
        this.igloo = this.add.image(width / 2, height / 2, 'igloo-center-building')
            .setDisplaySize(width, height);
        // Match the back edge of the collision footprint: anyone stopped at
        // the front or sides must render in front of the building.
        setWorldDepth(this.igloo, height * 335 / 720, height);
        this.iglooEntrance = this.add.image(width / 2, height / 2, 'igloo-center-door')
            .setDisplaySize(width, height)
            .setInteractive({ pixelPerfect: true, alphaTolerance: 128, useHandCursor: true });
        setWorldDepth(this.iglooEntrance, height * 335 / 720, height);
        this.iglooDoorOutline = addHoverOutline(this, this.iglooEntrance);
        const door = this.iglooEntrance;
        this.iglooEntranceHitArea = this.add.zone(door.x, door.y, door.width, door.height)
            .setOrigin(door.originX, door.originY).setScale(door.scaleX, door.scaleY).setDepth(20)
            .setInteractive({ hitArea: door.input.hitArea,
                hitAreaCallback: (area, x, y) => door.input.hitAreaCallback(area, x, y, door), useHandCursor: true });
        for (const event of ['pointerover', 'pointerout', 'pointerdown']) {
            this.iglooEntranceHitArea.on(event, (...args) => {
                if (event === 'pointerdown') args[3]?.stopPropagation();
                door.emit(event, ...args);
            });
        }
        this.createDecor();
        this.colliders = getIglooCenterColliders(width, height);
        const spawn = data.fromRoom === 'IglooInterior' ? interior.returnSpawn : { x: 320, y: 540 };
        this.createPlayer(width * spawn.x / 1280, height * spawn.y / 720, 'Player1');
        this.lastIglooClick = -Infinity;
        door.on('pointerdown', (pointer, localX, localY, event) => {
            event?.stopPropagation();
            const now = this.time.now, run = now - this.lastIglooClick <= 300;
            this.lastIglooClick = run ? -Infinity : now;
            this.moveToRoom('IglooInterior', width * interior.doorApproach.x / 1280,
                height * interior.doorApproach.y / 720, run);
        });
        this.residents = new Map(residents.filter(resident => resident.room === 'IglooCenter')
            .map(definition => [definition.id, new Resident(this, definition)]));
        const cryo = this.residents.get('cryo');
        if (cryo) cryo.gemGlow = createCryoGemGlow(this, cryo);
        this.escapeGameEntry = createIceEscapeGameEntry(this);
        this.exit = this.add.image(width * 180 / 1280, height * 610 / 720, 'to-square-sign')
            .setOrigin(0.5, 1).setScale(0.65)
            .setInteractive({ pixelPerfect: true, alphaTolerance: 128, useHandCursor: true });
        setWorldDepth(this.exit, this.exit.y, height);
        const signBase = { x: width * 192 / 1280, y: this.exit.y - 3 };
        this.add.ellipse(signBase.x, signBase.y, 32, 8, 0x536b7d, 0.18).setDepth(0);
        this.exitOutline = addHoverOutline(this, this.exit);
        // Targets use the avatar container; its feet are 24px lower.
        this.exitPoint = { x: signBase.x, y: signBase.y - 24 };
        this.lastExitClickTime = -Infinity;
        this.exit.on('pointerdown', () => {
            const now = this.time.now;
            const doubleClick = now - this.lastExitClickTime <= 300;
            this.lastExitClickTime = doubleClick ? -Infinity : now;
            this.moveToRoom('Game', this.exitPoint.x, this.exitPoint.y, doubleClick);
        });
    }

    createDecor() {
        const { width, height } = this.scale;
        const scale = Math.min(width / 1280, height / 720);
        // Frame the dome while keeping the entrance, spawn and return path clear.
        const placements = [
            ['tree1', 220, 330, 1.2],
            ['tree1', 1170, 275, 0.85], ['tree2', 975, 350, 1.15],
            ['Bush1', 430, 420, 0.8], ['Bush2', 870, 415, 0.85],
            ['Rock1', 345, 450, 0.8], ['Rock2', 925, 450, 0.7],
            ['Rock1', 1065, 395, 0.6]
        ];
        this.decorations = placements.map(([name, sourceX, sourceY, size]) => {
            const x = sourceX * width / 1280, y = sourceY * height / 720;
            const image = this.add.image(x, y, `igloo-center-${name}`)
                .setOrigin(0.5, 1).setScale(size * scale);
            const tree = name.startsWith('tree');
            const shadowX = x + (tree ? (name === 'tree1' ? 5 : 3) * image.scaleX : 0);
            const shadowY = y - (tree ? 3 * image.scaleY : 5 * scale);
            this.add.ellipse(shadowX, shadowY, image.displayWidth * (tree ? 0.43 : 0.75),
                tree ? 12 * image.scaleY : 10 * scale, 0x536b7d, 0.16).setDepth(0);
            setWorldDepth(image, y, height);
            return image;
        });
        // Trees continue below the map; only their snowy crowns enter the view.
        const foreground = [
            ['tree1', 60, 545, 1.45], ['tree2', 225, 642, 1.15],
            ['tree1', 430, 675, 1.25], ['tree2', 800, 675, 1.25],
            ['tree1', 1060, 642, 1.15], ['tree2', 1220, 545, 1.45]
        ];
        this.foregroundTrees = foreground.map(([name, sourceX, top, size]) => {
            const tree = this.add.image(sourceX * width / 1280, top * height / 720, `igloo-center-${name}`)
                .setOrigin(0.5, 0).setScale(size * scale);
            tree.setCrop(0, 0, tree.width, Math.min(140, Math.ceil((height - tree.y) / tree.scaleY)));
            setWorldDepth(tree, height, height);
            return tree;
        });
    }

    update(time, delta) {
        this.updateRoom(delta);
        for (const character of [this.player, ...(this.multiplayer?.remotePlayers.values() || []),
            ...(this.residents?.values() || [])]) {
            if (character?.container) setWorldDepth(character.container, character.container.y + 24, this.scale.height);
        }
    }
}
