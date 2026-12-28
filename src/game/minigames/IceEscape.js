import config from '../../../shared/ice-escape.json';
import { mountModal } from '../ui/AdminGrants';
import { addLeaderboardButton } from '../ui/MinigameLeaderboard';
import { createMinigameBadge } from '../objects/MinigameBadge';
import { setWorldDepth } from '../objects/WorldDepth';
import { addHoverOutline } from '../ui/HoverOutline';
import { addButtonHover } from '../ui/ButtonHover';
import { setPixelCounter } from '../ui/PixelCounter';
import { createCoinIcon } from '../ui/CoinIcon';
import { createRankingIcon } from '../ui/RankingIcon';
import { createMinigameAvatar, minigameDirection } from '../ui/TradeImages';
import { IceEscapeMotion } from './IceEscapeMotion';
import { createIceSparkles } from '../objects/IceSparkles';
import { createIceEscapeArtwork } from './IceEscapeArtwork';

export function createIceEscapeGameEntry(scene) {
    const entry = scene.add.container(scene.scale.width * 1170 / 1280, scene.scale.height * 470 / 720);
    const art = scene.add.image(0, 0, 'ice-escape-entry').setOrigin(.5, 1).setInteractive({ pixelPerfect: true, useHandCursor: true });
    const label = scene.add.text(0, 21, 'אייס אסקייפ', { fontFamily: 'Rubik, Arial', fontSize: '20px',
        fontStyle: 'bold', resolution: 2, color: '#234d72', stroke: '#ffffff', strokeThickness: 3 }).setOrigin(.5);
    entry.add([art, label]);
    const outline = addHoverOutline(scene, art); addButtonHover(scene, art, [art, outline]);
    entry.iceSparkles = createIceSparkles(scene, art);
    createMinigameBadge(scene, entry, 'in-minigame-symbol', { bottomY: -art.displayHeight - 12 }).setVisible(true);
    art.on('pointerdown', (pointer, x, y, event) => {
        event?.stopPropagation(); scene.sound.play('wood-tap-ui'); openIceEscape(scene);
    });
    setWorldDepth(entry, entry.y, scene.scale.height); return entry;
}

function drawTile(ctx, tile, elapsed, artwork, frozen) {
    const x = config.left + tile.id % config.columns * config.tileSize, y = config.top + Math.floor(tile.id / config.columns) * config.tileSize;
    if (tile.broken) {
        ctx.strokeStyle = '#6aafe540'; ctx.lineWidth = 2; ctx.strokeRect(x + 8, y + 11, 39, 32);
        const remaining = frozen || tile.returnAt === null ? Infinity : tile.returnAt - elapsed;
        if (remaining <= config.tileReformAnimation) {
            const progress = Math.max(0, Math.min(1, 1 - remaining / config.tileReformAnimation));
            ctx.save(); ctx.globalAlpha = .2 + progress * .5;
            artwork.tile(ctx, x, y, 0, frozen); ctx.restore();
        }
        return;
    }
    const progress = tile.breakAt === null ? 0 : Math.max(0, Math.min(1, 1 - (tile.breakAt - elapsed) / tile.lifetime));
    artwork.tile(ctx, x, y, progress, frozen);
    if (tile.reformedAt !== null && tile.reformedAt !== undefined && elapsed - tile.reformedAt < 450) {
        ctx.fillStyle = `rgba(240,255,255,${Math.max(0, .55 * (1 - (elapsed - tile.reformedAt) / 450))})`;
        ctx.fillRect(x + 3, y + 3, 50, 47);
    }
}

function createTargetGem(scene) {
    const source = scene.textures.get('limit-magic-sheet').getSourceImage();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 48;
    const context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
    context.drawImage(source, 96, 0, 48, 48, 0, 0, 48, 48);
    const { data } = context.getImageData(0, 0, 48, 48);
    let left = 48, top = 48, right = 0, bottom = 0;
    for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
        if (data[(y * 48 + x) * 4 + 3] < 8) continue;
        left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
    if (right > left) {
        context.clearRect(0, 0, 48, 48);
        context.drawImage(source, 96, 0, 48, 48, Math.round((48 - left - right) / 2), Math.round((48 - top - bottom) / 2), 48, 48);
    }
    return canvas;
}

export function openIceEscape(scene) {
    if (scene.escapeGame || scene.snowGame || scene.coffeeGame || scene.magicGame || scene.minigameWindow) return;
    scene.activeResident?.closeDialogue(false); scene.closePlayerCard(false);
    scene.inventoryWindow?.destroy(); scene.inventoryWindow = null; scene.catalogOpen = false;
    const overlay = document.createElement('div'); overlay.className = 'resident-screen escape-game-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue escape-dialogue" role="dialog" aria-modal="true" aria-label="אייס אסקייפ">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <div class="escape-stage"><canvas class="escape-canvas" width="760" height="500" tabindex="0" aria-label="משטח קרח. השתמשו בחצים כדי לנוע והימנעו ממים ומאריחים שבורים."></canvas>
            <div class="escape-hud"><div class="coffee-metric" aria-label="ניקוד"><b class="escape-score"></b></div></div>
            <div class="escape-touch-controls" aria-label="חצי תנועה"><button data-key="ArrowUp" aria-label="למעלה">↑</button><button data-key="ArrowLeft" aria-label="שמאלה">←</button><button data-key="ArrowDown" aria-label="למטה">↓</button><button data-key="ArrowRight" aria-label="ימינה">→</button></div>
            <div class="escape-message"><div class="escape-message-card">
                <div class="escape-intro"><h2>אייס אסקייפ</h2><p>הקרח מתחיל להיסדק. כמה זמן תצליחו להישאר מעל המים?</p>
                    <p>זזים עם החצים ואוספים גבישים זוהרים. כל גביש שווה ${config.gemPoints} נקודות, ורק איסוף מעלה את הניקוד. כל אריח שדורכים עליו נסדק ונשבר, אז תכננו את הדרך לגביש הבא!</p>
                    <p>הקרח נשבר מהר יותר עם הזמן, ועוד ועוד אריחים אקראיים נסדקים. אחרי דקה וחצי נסדקים גם שמונת האריחים שסביבכם. נפילה אחת מסיימת את הסיבוב.</p>
                    <p>האריחים חוזרים אחרי 6 שניות. פתית שלג עוצר את הסדקים לזמן קצר, וחצים זהובים מעניקים תוספת מהירות קלה ל-5 שניות.</p></div>
                <div class="escape-summary" hidden></div><p class="escape-status" role="status" aria-live="polite"></p>
                <button class="escape-play" type="button" aria-label="התחלת משחק"><img src="assets/ui/play-button.png" alt="שחקו" /></button>
                <button class="escape-done" type="button" aria-label="סיום" hidden><img src="assets/ui/v-button.png" alt="סיום" /></button>
                <button class="escape-recover" type="button" hidden>בדיקת תוצאה</button>
            </div></div></div></section>`;
    const $ = selector => overlay.querySelector(selector), canvas = $('.escape-canvas'), ctx = canvas.getContext('2d');
    const gemArtwork = createTargetGem(scene);
    const artwork = createIceEscapeArtwork(scene.textures.get('ice-escape-sheet').getSourceImage());
    const avatar = createMinigameAvatar(scene, { username: scene.player.username, gender: scene.player.gender, equipped: scene.registry.get('inventory').equipped });
    addLeaderboardButton(scene, $('.escape-intro'), 'escape');
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let state, busy = false, active = true, closing = false, closeModal, frame, lastFrame = performance.now(), receivedAt = performance.now();
    let sequence = 0, lastSent = -Infinity, visual = { x: 380, y: 284 }, lastEvent = 0, summaryId, errorMessage = '', fallAt = null, fallTimer;
    let pose = { direction: 0, facingLeft: false }, walkTime = 0;
    const motion = new IceEscapeMotion(), correction = { x: 0, y: 0 };
    const keys = new Set(), particles = [];
    const previewTiles = Array.from({ length: config.columns * config.rows }, (_, id) => ({ id, breakAt: null, broken: false }));
    const sound = (key, volume = .3) => { if (!document.hidden && scene.cache.audio.exists(key)) scene.sound.play(key, { volume }); };
    const burst = (x, y, splash = false) => {
        if (reduced) return;
        for (let i = 0; i < (splash ? 20 : 8); i++) {
            const angle = Math.random() * Math.PI * 2;
            particles.push({ x, y, vx: Math.cos(angle) * 65, vy: Math.sin(angle) * 65 - 30, life: 1, splash });
        }
    };
    const receive = next => {
        if (!active || state && (state.id !== next.id || next.elapsed < state.elapsed)) return;
        const now = performance.now(), previous = state ? visual : next.player;
        motion.sync(next, now);
        const predicted = motion.position(now);
        const smallCorrection = next.phase === 'playing' && Math.hypot(previous.x - predicted.x, previous.y - predicted.y) < 40;
        correction.x = smallCorrection ? previous.x - predicted.x : 0; correction.y = smallCorrection ? previous.y - predicted.y : 0;
        if (!state) visual = { x: next.player.x, y: next.player.y };
        state = next; receivedAt = now; errorMessage = '';
        for (const event of next.events) {
            if (event.id <= lastEvent) continue; lastEvent = event.id;
            if (next.elapsed - event.at > 700 || document.hidden) continue;
            if (event.type === 'break') burst(event.x, event.y);
            if (event.type === 'fall') {
                burst(event.x, event.y, true); sound('hurt-sfx', .4); fallAt = performance.now();
                clearTimeout(fallTimer); fallTimer = setTimeout(() => { if (active) renderUi(); }, 650);
            }
            if (event.type === 'freeze' || event.type === 'speed') { sound('collect-special', .25); burst(event.x, event.y); }
            if (event.type === 'gem') { sound('collect', .35); burst(event.x, event.y, true); }
        }
        if (next.phase !== 'playing') keys.clear(); renderUi();
    };
    function renderUi() {
        setPixelCounter($('.escape-score'), String(state?.score || 0));
        const falling = fallAt !== null && performance.now() - fallAt < 620;
        $('.escape-message').hidden = (state?.phase === 'playing' || falling) && !errorMessage;
        $('.escape-intro').hidden = Boolean(state); $('.escape-summary').hidden = state?.phase !== 'finished';
        $('.escape-play').hidden = Boolean(state && state.phase !== 'finished'); $('.escape-play').disabled = busy;
        $('.escape-done').hidden = state?.phase !== 'finished'; $('.resident-close').hidden = state?.phase === 'finished'; $('.resident-close').disabled = busy;
        $('.escape-touch-controls').hidden = state?.phase !== 'playing';
        if (state?.phase === 'finished' && state.result && summaryId !== state.id) {
            summaryId = state.id; const summary = $('.escape-summary'); summary.replaceChildren();
            const title = document.createElement('h2'); title.textContent = state.reason === 'fall' ? 'הקרח נשבר!' : 'כל הכבוד!';
            const score = document.createElement('p'); score.textContent = `אספתם ${state.gemsCollected} גבישים וצברתם ${state.score.toLocaleString('he-IL')} נקודות. זמן הישרדות: ${(state.elapsed / 1000).toFixed(1)} שניות`;
            const rewards = document.createElement('div'); rewards.className = 'escape-rewards';
            for (const [icon, value] of [[createCoinIcon(38), state.result.coins], [createRankingIcon(38), state.result.rankingPoints]]) {
                const item = document.createElement('span'), amount = document.createElement('strong'); amount.textContent = `+${value}`;
                item.append(icon, amount); rewards.append(item);
            }
            summary.append(title, score, rewards); $('.escape-status').textContent = 'הפרסים נוספו לחשבון שלכם.';
        }
    }
    function showError(message) {
        if (!active) return; errorMessage = message; keys.clear();
        $('.escape-status').textContent = message; $('.escape-message').hidden = false; $('.escape-recover').hidden = !state;
    }
    async function update(action) {
        if (busy || !active) return; busy = true; keys.clear(); renderUi();
        try {
            if (action === 'start') { state = undefined; sequence = lastEvent = 0; summaryId = null; particles.length = 0; fallAt = null; motion.inputs = []; correction.x = correction.y = 0; clearTimeout(fallTimer); }
            const result = await scene.multiplayer.requestInventory(`escape:${action}`, { id: state?.id });
            if (active) { $('.escape-status').textContent = ''; $('.escape-recover').hidden = true; receive(result.state); }
        } catch (error) { showError(error.message); }
        finally { busy = false; if (active) renderUi(); }
    }
    const sendInput = force => {
        const now = performance.now();
        if (!active || state?.phase !== 'playing' || !scene.multiplayer.socket.connected || !force && now - lastSent < 60) return;
        lastSent = now;
        const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
        motion.record(sequence, dx, dy, now);
        scene.multiplayer.socket.emit('escape:input', { id: state.id, sequence: sequence++, dx, dy });
    };
    const allowed = () => active && state?.phase === 'playing' && !document.hidden && !overlay.inert && !errorMessage;
    const keydown = event => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key) || !allowed()) return;
        event.preventDefault(); event.stopPropagation(); if (keys.has(event.key)) return; keys.add(event.key); sendInput(true);
    };
    const keyup = event => {
        if (!keys.has(event.key)) return; event.preventDefault(); event.stopPropagation(); keys.delete(event.key); sendInput(true);
    };
    const releaseKeys = () => { keys.clear(); sendInput(true); };
    window.addEventListener('keydown', keydown, true); window.addEventListener('keyup', keyup, true);
    window.addEventListener('blur', releaseKeys); document.addEventListener('visibilitychange', releaseKeys);
    for (const button of overlay.querySelectorAll('[data-key]')) {
        button.addEventListener('pointerdown', event => { if (!allowed()) return; event.preventDefault(); button.setPointerCapture(event.pointerId); keys.add(button.dataset.key); sendInput(true); });
        for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => { keys.delete(button.dataset.key); sendInput(true); });
    }
    function render(now) {
        if (!active) return; const dt = Math.min(.05, (now - lastFrame) / 1000); lastFrame = now;
        if (!allowed() && keys.size) { keys.clear(); sendInput(true); } else sendInput(false);
        const extra = state?.phase === 'playing' && !state.frozen ? Math.min(.1, (now - receivedAt) / 1000) : 0;
        const elapsed = (state?.elapsed || 0) + extra * 1000;
        ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#244b78'; ctx.fillRect(0, 0, 760, 500);
        for (let i = 0; i < 19; i++) {
            const y = 75 + i * 25, x = Math.round((i * 73 + now / 45) % 800 - 40);
            ctx.fillStyle = i % 2 ? '#356995' : '#315d88'; ctx.fillRect(x, y, 75, 3); ctx.fillRect((x + 350) % 760, y + 7, 25, 2);
        }
        for (const tile of state?.tiles || previewTiles) drawTile(ctx, tile, elapsed, artwork, state?.frozen > 0);
        const gem = state?.gem || (!state ? { x: 492, y: 228 } : null);
        if (gem) {
            const x = Math.round(gem.x), y = Math.round(gem.y - 5 + (reduced ? 0 : Math.sin(now / 250) * 3));
            ctx.save(); ctx.shadowColor = '#b898ff'; ctx.shadowBlur = 12;
            ctx.drawImage(gemArtwork, x - 24, y - 24); ctx.restore();
        }
        if (state?.speedPickup) {
            const x = Math.round(state.speedPickup.x), y = Math.round(state.speedPickup.y + (reduced ? 0 : Math.sin(now / 220) * 2));
            ctx.save(); ctx.shadowColor = '#ffdb81'; ctx.shadowBlur = 10;
            artwork.pickup(ctx, 6, x, y);
            ctx.restore();
        }
        if (state?.pickup) {
            const { x, y } = state.pickup, float = reduced ? 0 : Math.sin(now / 210) * 3;
            ctx.save(); ctx.shadowColor = '#b4f8ff'; ctx.shadowBlur = 14;
            artwork.pickup(ctx, 5, x, y + float); ctx.restore();
        }
        const predicted = state ? motion.position(now) : { x: 380, y: 284 };
        const decay = Math.exp(-dt * 20); correction.x *= decay; correction.y *= decay;
        visual.x = predicted.x + correction.x; visual.y = predicted.y + correction.y;
        const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
        const walking = allowed() && Boolean(dx || dy);
        if (walking) { pose = minigameDirection(dx, dy); walkTime += dt * 1000; }
        const falling = fallAt === null ? 0 : Math.min(1, (now - fallAt) / 550);
        if (falling < 1) {
            ctx.save(); ctx.globalAlpha = 1 - falling;
            ctx.fillStyle = '#24466b35'; ctx.beginPath(); ctx.ellipse(visual.x, visual.y + 9, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
            const image = avatar.getFrame(pose.direction, pose.facingLeft, walking ? ['player-walk-1', 'player-walk-2'][Math.floor(walkTime / 150) % 2] : 'player');
            const scale = .5 * (1 - falling * .65);
            ctx.drawImage(image.canvas, Math.round(visual.x - image.anchorX * scale), Math.round(visual.y - image.anchorY * scale + falling * 18), image.canvas.width * scale, image.canvas.height * scale);
            ctx.restore();
        }
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 150; p.life -= dt * 1.7;
            if (p.life <= 0) { particles.splice(i, 1); continue; }
            ctx.globalAlpha = p.life; ctx.fillStyle = p.splash ? '#c9f8ff' : '#94d5ee'; ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4);
        }
        ctx.globalAlpha = 1;
        frame = requestAnimationFrame(render);
    }
    function cleanup() {
        if (!active) return; keys.clear(); sendInput(true); active = false; cancelAnimationFrame(frame); clearTimeout(fallTimer); avatar.destroy();
        window.removeEventListener('keydown', keydown, true); window.removeEventListener('keyup', keyup, true);
        window.removeEventListener('blur', releaseKeys); document.removeEventListener('visibilitychange', releaseKeys);
        scene.multiplayer.socket.off('escape:update', receive); scene.multiplayer.socket.off('escape:error', showError);
        scene.multiplayer.socket.off('disconnect', disconnected); scene.events.off('shutdown', shutdown);
        if (state) void scene.multiplayer.requestInventory('escape:cancel', { id: state.id }).catch(() => {});
        scene.player.setMinigame(null); void scene.multiplayer.requestInventory('minigame:presence', { game: 'ice-escape', active: false }).catch(() => {});
    }
    function dismiss() {
        if (busy || closing) return; sound('ui-close'); releaseKeys();
        if (state && !state.result && scene.multiplayer.socket.connected) { void update('finish'); return; }
        closing = true; cleanup(); closeModal(true, () => { if (scene.escapeGame === controller) scene.escapeGame = null; });
    }
    const disconnected = () => { keys.clear(); state = undefined; summaryId = null; fallAt = null; clearTimeout(fallTimer); renderUi(); showError('החיבור נותק והסיבוב הסתיים. לאחר החיבור מחדש אפשר להתחיל סיבוב חדש.'); };
    const shutdown = () => { cleanup(); if (scene.escapeGame === controller) scene.escapeGame = null; };
    const controller = { close: dismiss, applyState: receive, get displayedPosition() { return { ...visual }; } };
    scene.escapeGame = controller; scene.player.setMinigame('ice-escape');
    void scene.multiplayer.requestInventory('minigame:presence', { game: 'ice-escape', active: true }).catch(() => {});
    $('.escape-play').addEventListener('click', () => { sound('wood-tap-ui'); void update('start'); });
    $('.escape-done').addEventListener('click', dismiss); $('.escape-recover').addEventListener('click', () => update('state'));
    closeModal = mountModal(scene, overlay, dismiss, 'escapeModal');
    scene.events.once('shutdown', shutdown); scene.multiplayer.socket.on('escape:update', receive);
    scene.multiplayer.socket.on('escape:error', showError); scene.multiplayer.socket.on('disconnect', disconnected);
    renderUi(); frame = requestAnimationFrame(render); return controller;
}
