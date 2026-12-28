import { BaseRoom } from '../rooms/BaseRoom';
import { createIglooInteriorDecor } from '../objects/IglooInteriorDecor';
import { getIglooInteriorColliders } from '../../../shared/collision';
import layout from '../../../shared/igloo-interior.json';
import { setWorldDepth } from '../objects/WorldDepth';
import { addHoverOutline } from '../ui/HoverOutline';
import { residents } from '../residents/residents';
import { Resident } from '../objects/Resident';
import { createWizardWandGlow } from '../objects/WizardWandGlow';
import { createLimitMagicEntry } from '../minigames/LimitMagic';
import { createWizardCatalogBook } from '../objects/WizardCatalogBook';

export class IglooInterior extends BaseRoom {
    constructor() { super('IglooInterior'); }

    preload() {
        super.preload();
        this.load.image('igloo-floor-window', 'assets/enviroment/TheIgloo-floorandwindow.png');
        this.load.image('igloo-flags-shelves', 'assets/enviroment/TheIgloo-flagsandshelfs.png');
        this.load.image('igloo-catalog-table', 'assets/enviroment/TheIgloo-table.png');
        this.load.image('igloo-sofa', 'assets/enviroment/TheIgloo-soffa.png');
        this.load.image('igloo-catalog-book', 'assets/enviroment/TheIgloo-book.png');
        this.load.image('igloo-leave-arrow', 'assets/ui/leave-arrow.png');
        this.load.image('limit-magic-sheet', 'assets/ui/LimitMagicsSheet.png');
        this.load.image('limit-magic-gem', 'assets/enviroment/LimitMagicsGem.png');
        this.load.image('limit-magic-platform', 'assets/enviroment/LimitMagicsPlatform.png');
        if (!this.cache.audio.exists('inside-igloo-music')) {
            this.load.audio('inside-igloo-music', 'sfx/inside-igloo-sfx.mp3');
        }
        for (const resident of residents.filter(resident => resident.room === 'IglooInterior')) {
            if (!this.textures.exists(resident.texture)) this.load.image(resident.texture, resident.image);
        }
    }

    create() {
        const music = this.sound.add('inside-igloo-music', { loop: true, volume: 0.4 });
        const playMusic = () => music.play();
        if (this.sound.locked) this.sound.once('unlocked', playMusic);
        else playMusic();
        this.events.once('shutdown', () => {
            this.sound.off('unlocked', playMusic);
            music.destroy();
        });
        const { width, height } = this.scale;
        this.cameras.main.setBackgroundColor(0x657ca0);
        document.body.style.backgroundColor = '#657ca0';
        document.getElementById('game-container').style.backgroundColor = '#657ca0';
        this.decor = createIglooInteriorDecor(this);
        this.colliders = getIglooInteriorColliders(width, height);
        this.createPlayer(width * layout.spawn.x / layout.width, height * layout.spawn.y / layout.height, 'Player1');
        this.residents = new Map(residents.filter(resident => resident.room === 'IglooInterior')
            .map(definition => [definition.id, new Resident(this, definition)]));
        const wizard = this.residents.get('limit');
        if (wizard) wizard.wandGlow = createWizardWandGlow(this, wizard);
        this.magicEntry = createLimitMagicEntry(this, { x: width * 0.35, y: height * 0.51 });
        this.decor.bench.setDepth(1);
        setWorldDepth(this.decor.counter, height * 366 / 720, height);
        this.catalogBook = createWizardCatalogBook(this);
        this.catalogLabel = this.catalogBook.label;
        this.exit = this.add.image(18, height - 18, 'igloo-leave-arrow').setOrigin(0, 1)
            .setScale(2).setFlipX(true).setDepth(20).setScrollFactor(1)
            .setInteractive({ pixelPerfect: true, alphaTolerance: 128, useHandCursor: true });
        this.exitOutline = addHoverOutline(this, this.exit);
        this.addButtonHover(this.exit, [this.exit, this.exitOutline]);
        this.exitPoint = { x: 90, y: height - 75 };
        this.lastExitClick = -Infinity;
        this.exit.on('pointerdown', (pointer, localX, localY, event) => {
            event?.stopPropagation();
            const now = this.time.now, run = now - this.lastExitClick <= 300;
            this.lastExitClick = run ? -Infinity : now;
            this.moveToRoom('IglooCenter', this.exitPoint.x, this.exitPoint.y, run);
        });
    }

    update(time, delta) {
        this.updateRoom(delta);
        for (const character of [this.player, ...(this.multiplayer?.remotePlayers.values() || []), ...(this.residents?.values() || [])]) {
            if (character?.container) setWorldDepth(character.container, character.container.y + 24, this.scale.height);
        }
    }
}
