import { mountModal } from '../ui/AdminGrants';
import { createMinigameBadge } from '../objects/MinigameBadge';
import { setWorldDepth } from '../objects/WorldDepth';
import { setPixelCounter } from '../ui/PixelCounter';
import { createCoinIcon } from '../ui/CoinIcon';
import { createRankingIcon } from '../ui/RankingIcon';
import { addHoverOutline } from '../ui/HoverOutline';
import { addLeaderboardButton } from '../ui/MinigameLeaderboard';

export function createLimitMagicEntry(scene, position = {}) {
    const container = scene.add.container(position.x ?? scene.scale.width * 0.37, position.y ?? scene.scale.height * 0.72);
    const art = scene.add.container(0, 0);
    const platform = scene.add.image(0, 0, 'limit-magic-platform').setOrigin(0.5, 1);
    const floating = scene.add.container(0, -45 - 41);
    const glow = scene.add.graphics();
    for (const [width, height, alpha] of [[44, 55, 0.08], [39, 50, 0.12], [34, 45, 0.18]]) {
        glow.fillStyle(0xad72ff, alpha).fillPoints([
            { x: 0, y: -height }, { x: width, y: 0 }, { x: 0, y: height }, { x: -width, y: 0 }
        ], true);
    }
    const gem = scene.add.image(0, 0, 'limit-magic-gem');
    floating.add([glow, gem]);
    const text = scene.add.text(0, 22, 'הקסמים של לימיט', { fontFamily: 'Rubik, Arial',
        fontSize: '20px', fontStyle: 'bold', color: '#344372', stroke: '#ffffff', strokeThickness: 3, resolution: 2 }).setOrigin(0.5);
    art.add([platform, floating]);
    const outlines = [platform, gem].map(sprite => addHoverOutline(scene, sprite, { persistent: true }).setAlpha(0));
    const hit = scene.add.rectangle(0, -69, 140, 144, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    container.add([art, text, hit]);
    container.platform = platform; container.gem = gem;
    container.entryHit = hit;
    createMinigameBadge(scene, container, 'in-minigame-symbol', { bottomY: -148 }).setVisible(true);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const animations = reducedMotion ? [] : [
        scene.tweens.add({ targets: floating, y: floating.y - 6, duration: 1450, ease: 'Sine.InOut', yoyo: true, repeat: -1 }),
        scene.tweens.add({ targets: glow, alpha: 0.5, duration: 1100, ease: 'Sine.InOut', yoyo: true, repeat: -1 })
    ];
    const hover = active => {
        scene.tweens.killTweensOf([art, ...outlines]);
        scene.tweens.add({ targets: art, scale: active ? 1.07 : 1, duration: 160, ease: 'Sine.Out' });
        scene.tweens.add({ targets: outlines, alpha: active ? 1 : 0, duration: 160, ease: 'Sine.Out' });
    };
    hit.on('pointerover', () => hover(true));
    hit.on('pointerout', () => hover(false));
    hit.on('pointerdown', (pointer, x, y, event) => {
        event?.stopPropagation(); hover(false);
        scene.sound.play('wood-tap-ui'); openLimitMagic(scene);
    });
    container.once('destroy', () => {
        animations.forEach(animation => animation.stop());
        scene.tweens.killTweensOf([art, ...outlines]);
    });
    setWorldDepth(container, container.y, scene.scale.height);
    return container;
}

const preview = { entry: 1, moves: 5, mirrors: [{ id: 0, x: 4, y: 1, angle: 1 }, { id: 1, x: 4, y: 4, angle: 1 }],
    targets: [{ x: 1, y: 4 }], rocks: [{ x: 2, y: 2 }, { x: 5, y: 3 }] };
const point = ([x, y]) => `${56 + x * 48},${24 + y * 48}`;
const artworkCache = new WeakMap();
function magicArtwork(scene) {
    const source = scene.textures.get('limit-magic-sheet').getSourceImage();
    if (!artworkCache.has(source)) {
        artworkCache.set(source, Array.from({ length: 6 }, (_, index) => {
            const canvas = document.createElement('canvas'); canvas.width = canvas.height = 48;
            const context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
            context.drawImage(source, index * 48, 0, 48, 48, 0, 0, 48, 48);
            if (index === 2 || index === 5) {
                const { data } = context.getImageData(0, 0, 48, 48);
                let left = 48, top = 48, right = 0, bottom = 0;
                for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
                    if (data[(y * 48 + x) * 4 + 3] < 8) continue;
                    left = Math.min(left, x); top = Math.min(top, y);
                    right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
                }
                if (right > left) {
                    const dx = Math.round((48 - left - right) / 2), dy = Math.round((48 - top - bottom) / 2);
                    context.clearRect(0, 0, 48, 48);
                    context.drawImage(source, index * 48, 0, 48, 48, dx, dy, 48, 48);
                }
            }
            return canvas.toDataURL();
        }));
    }
    return artworkCache.get(source);
}
function magicSprite(artwork, frame, x, y, size, className = '') {
    // A real 48x48 cropped image prevents filters/hover from revealing pixels
    // outside the intended sprite, unlike a viewBox over the entire sheet.
    return `<image class="magic-art-sprite ${className}" data-art-frame="${frame}" href="${artwork[frame]}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"/>`;
}

export function openLimitMagic(scene) {
    if (scene.magicGame || scene.minigameWindow || scene.snowGame || scene.coffeeGame) return;
    scene.activeResident?.closeDialogue(false); scene.closePlayerCard(false);
    scene.inventoryWindow?.destroy(); scene.inventoryWindow = null; scene.catalogOpen = false;
    const artwork = magicArtwork(scene);
    const sprite = (frame, x, y, size, className) => magicSprite(artwork, frame, x, y, size, className);
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen magic-game-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue magic-dialogue" role="dialog" aria-modal="true" aria-label="הקסמים של לימיט">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <div class="magic-stage">
            <div class="magic-hud">
                <div class="coffee-metric"><span class="coffee-metric-caption">ניקוד:</span><div class="coffee-metric-value"><b class="magic-score" aria-label="ניקוד"></b></div></div>
                <div class="coffee-metric magic-timer"><span class="coffee-metric-caption">זמן:</span><div class="coffee-metric-value"><b class="magic-time" aria-label="זמן שנותר"></b></div><div class="magic-timer-track" aria-hidden="true"><i></i></div></div>
                <div class="coffee-metric"><span class="coffee-metric-caption">חיים:</span><div class="coffee-metric-value"><b class="magic-lives" aria-label="חיים"></b></div></div>
            </div>
            <div class="magic-layout"><div class="magic-grid"></div><aside class="magic-tools">
                <h3 class="magic-level">חידה 1</h3><div class="magic-target-icon" aria-hidden="true">
                    <span class="magic-spell-aura"></span><span class="magic-spell-ring"></span><img class="magic-spell-sprite" src="${artwork[3]}" alt="" />
                    <span class="magic-spell-sparks">${'<i></i>'.repeat(8)}</span>
                    <span class="magic-spell-dust">${[[-23,-14],[23,-12],[20,20],[-22,18],[-4,-27],[9,26]].map(([x,y],i)=>`<i style="--dx:${x}px;--dy:${y}px;--delay:${-i*.3}s"></i>`).join('')}</span></div>
                <p>כוונו את הקסם אל הגביש.<br />גבישים ממוספרים? עברו בהם לפי הסדר.</p>
                <strong class="magic-moves"></strong><p class="magic-feedback" role="status" aria-live="polite"></p>
                <button class="magic-fire" type="button">שיגור קסם</button><button class="magic-next" type="button" hidden>לחידה הבאה</button>
                <p class="magic-error" role="alert"></p>
            </aside></div>
            <div class="magic-message"><div class="magic-message-card"><div class="magic-intro"><h2>הקסמים של לימיט</h2>
                <p>״קסם חזק לא יעזור לכם אם תכוונו אותו לקיר. נתחיל בכיוון.״</p>
                <p>לחצו על המראות כדי לסובב אותן, ואז שגרו קסם אל הגביש. יש מספר מוגבל של סיבובים בכל חידה.</p>
                <p>בהמשך יופיעו מכשולים וגבישים שצריך לפגוע בהם לפי הסדר. שיגור שלא מגיע למטרה עולה בחיים. יש לכם 3 חיים.</p>
                <p>לכל חידה זמן מוגבל. כשהזמן נגמר, המשחק מסתיים!</p></div>
                <div class="magic-summary" hidden></div><p class="magic-status" role="status" aria-live="polite"></p>
                <button class="magic-play" type="button" aria-label="שחקו"><img src="assets/ui/play-button.png" alt="שחקו" /></button>
                <button class="magic-done" type="button" aria-label="סיום" hidden><img src="assets/ui/v-button.png" alt="סיום" /></button>
            </div></div>
        </div></section>`;
    const $ = selector => overlay.querySelector(selector);
    addLeaderboardButton(scene, $('.magic-intro'), 'magic');
    let state, busy = false, active = true, closing = false, closeModal, clockTimer, receivedAt = performance.now();
    const controller = { close: () => dismiss() };
    scene.magicGame = controller;
    const restorePresence = () => {
        if (!active || closing) return;
        scene.player.setMinigame('limit-magic');
        if (scene.multiplayer.socket.connected) {
            void scene.multiplayer.requestInventory('minigame:presence', { game: 'limit-magic', active: true }).catch(() => {});
        }
    };
    const sound = key => { if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: 0.45 }); };
    function fitBoard() {
        const holder = $('.magic-grid'), board = holder.firstElementChild;
        if (!board || !holder.clientWidth || !holder.clientHeight) return;
        const density = window.devicePixelRatio || 1;
        const dimensions = getComputedStyle(holder);
        const available = Math.min(parseFloat(dimensions.width) / 368, parseFloat(dimensions.height) / 288) * density;
        const pixels = available >= 1 ? Math.floor(available + 1e-6) : 1 / Math.ceil(1 / available);
        board.style.width = `${368 * pixels / density}px`;
        board.style.height = `${288 * pixels / density}px`;
        board.style.transform = '';
        const bounds = board.getBoundingClientRect();
        board.style.transform = `translate(${Math.round(bounds.left * density) / density - bounds.left}px, ${Math.round(bounds.top * density) / density - bounds.top}px)`;
        board.dataset.pixelScale = String(pixels);
    }
    function renderClock() {
        $('.magic-next').disabled = busy || Boolean(state?.nextReadyIn > performance.now() - receivedAt);
        const counting = state?.phase === 'playing' || (state?.phase === 'feedback' && !state.shot?.success);
        const remaining = Math.max(0, (state?.timeLeft ?? 45000) - (counting ? performance.now() - receivedAt : 0));
        const seconds = Math.ceil(remaining / 1000);
        setPixelCounter($('.magic-time'), `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
        $('.magic-timer-track i').style.width = `${remaining / (state?.duration || 45000) * 100}%`;
        $('.magic-timer').classList.toggle('magic-time-low', Boolean(state && seconds <= 10));
    }
    function receive(next) {
        if (!active || (state && (next.id !== state.id || next.revision < state.revision))) return false;
        const changed = !state || state.revision !== next.revision || Boolean(state.result) !== Boolean(next.result);
        const timeout = next.reason === 'timeout' && state?.reason !== 'timeout';
        state = next; receivedAt = performance.now();
        if (timeout) sound('hurt-sfx');
        if (changed) render(); else renderClock();
        return true;
    }
    function renderBoard(board, shot) {
        const disabled = busy || !state || state.phase !== 'playing' || !state.remaining;
        const key = board.id || 'preview';
        let root = $('.magic-grid').firstElementChild;
        if (!root || root.dataset.boardId !== key) {
        const clipId = `magic-mirror-clip-${key}`;
        let svg = `<svg viewBox="0 0 368 288" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="לוח המראות" shape-rendering="crispEdges"><defs><clipPath id="${clipId}"><rect x="-22" y="-22" width="44" height="44" /></clipPath></defs>`;
        for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) {
            const left = 32 + x * 48, top = y * 48;
            svg += `<rect x="${left}" y="${top}" width="48" height="48" fill="#252d50"/>
                <rect x="${left + 1}" y="${top + 1}" width="46" height="46" fill="${(x + y) % 2 ? '#3c416b' : '#344361'}"/>
                <path d="M${left + 1} ${top + 46}V${top + 1}h45" fill="none" stroke="#63759a" stroke-width="1"/>
                <path d="M${left + 2} ${top + 46}h44V${top + 2}" fill="none" stroke="#2b3054" stroke-width="1"/>`;
        }
        svg += sprite(4, -18, board.entry * 48, 48, 'magic-entry-arrow');
        for (const rock of board.rocks) svg += sprite(5, 32 + rock.x * 48, rock.y * 48, 48, 'magic-rock');
        board.targets.forEach((cell, index) => {
            const cx = 56 + cell.x * 48, cy = 24 + cell.y * 48;
            svg += `<g class="magic-crystal">${sprite(2, cx - 24, cy - 24, 48, 'magic-crystal-art')}${board.targets.length > 1 ? `<text x="${cx + 13}" y="${cy - 10}" fill="#e4eaff" font-size="14" font-weight="bold">${index + 1}</text>` : ''}</g>`;
        });
        for (const mirror of board.mirrors) {
            const cx = 56 + mirror.x * 48, cy = 24 + mirror.y * 48;
            // The authored mirror leans like a backslash (angle 1). Rotate
            // only that sprite for a slash; its square frame stays upright.
            svg += `<g class="magic-mirror" data-mirror="${mirror.id}" role="button" tabindex="${disabled ? -1 : 0}" aria-disabled="${disabled}" aria-label="סיבוב מראה ${mirror.id + 1}" transform="translate(${cx} ${cy})"><rect class="magic-mirror-hit" x="-24" y="-24" width="48" height="48" fill="transparent"/>${sprite(0, -24, -24, 48, 'magic-mirror-frame')}<g clip-path="url(#${clipId})"><g class="magic-mirror-angle" transform="rotate(${mirror.angle ? 0 : 90})" style="transform:rotate(${mirror.angle ? 0 : 90}deg)">${sprite(1, -24, -24, 48)}</g></g></g>`;
        }
        $('.magic-grid').innerHTML = svg + '<g class="magic-shot-layer"></g></svg>';
        root = $('.magic-grid').firstElementChild; root.dataset.boardId = key;
        for (const mirror of overlay.querySelectorAll('[data-mirror]')) {
            const rotate = () => { if (!busy && state?.phase === 'playing' && state.remaining > 0) void update('rotate', { mirror: Number(mirror.dataset.mirror) }); };
            mirror.addEventListener('click', rotate);
            mirror.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); rotate(); } });
        }
        }
        for (const mirror of board.mirrors) {
            const tile = root.querySelector(`[data-mirror="${mirror.id}"]`), angle = tile.querySelector('.magic-mirror-angle');
            const rotation = mirror.angle ? 0 : 90;
            tile.setAttribute('aria-disabled', String(disabled)); tile.setAttribute('tabindex', disabled ? '-1' : '0');
            angle.setAttribute('transform', `rotate(${rotation})`); angle.style.transform = `rotate(${rotation}deg)`;
        }
        const signature = shot ? JSON.stringify(shot) : '';
        if (root.dataset.shot !== signature) {
            root.dataset.shot = signature;
            const points = shot?.path.map(point).join(' ');
            root.querySelector('.magic-shot-layer').innerHTML = shot
                ? `<g style="--beam-color:${shot.success ? '#9360ee' : '#d26891'};--beam-light:${shot.success ? '#a9efff' : '#ffd0dd'}">
                    <polyline class="magic-beam-halo" points="${points}"/>
                    <polyline class="magic-beam" points="${points}"/>
                    <polyline class="magic-beam-core" points="${points}"/>
                    <polyline class="magic-beam-flow" points="${points}"/>
                    ${shot.path.slice(1).map(([x,y],i) => `<path class="magic-beam-spark" style="animation-delay:${i * .06}s" transform="translate(${56+x*48} ${24+y*48})" d="M-4 0h8M0-4v8"/>`).join('')}
                </g>` : '';
        }
        fitBoard();
    }
    function render() {
        if (!active) return;
        setPixelCounter($('.magic-score'), String(state?.score || 0));
        setPixelCounter($('.magic-lives'), String(state?.lives ?? 3));
        renderClock();
        renderBoard(state?.board || preview, state?.shot);
        $('.magic-level').textContent = `חידה ${state?.stage || 1}`;
        $('.magic-moves').textContent = `${state?.remaining ?? preview.moves} סיבובים נותרו`;
        $('.magic-fire').disabled = busy || state?.phase !== 'playing';
        $('.magic-next').hidden = state?.phase !== 'feedback';
        $('.magic-next').textContent = state?.shot?.success ? 'לחידה הבאה' : 'ניסיון נוסף';
        $('.magic-feedback').textContent = state?.shot ? state.shot.success ? 'בדיוק למטרה!' : 'הקסם פספס. נסו מסלול אחר.' : 'לחיצה על מראה מסובבת אותה.';
        $('.magic-play').disabled = busy;
        $('.resident-close').disabled = busy;
        $('.magic-message').hidden = Boolean(state && state.phase !== 'finished');
        if (state?.phase === 'finished') {
            $('.magic-intro').hidden = true; $('.magic-play').hidden = true;
            $('.magic-summary').hidden = false; $('.magic-done').hidden = false;
            $('.resident-close').hidden = true;
            const summary = $('.magic-summary'); summary.replaceChildren();
            const title = document.createElement('h2'); title.textContent = state.reason === 'timeout' ? 'הזמן נגמר!' : 'הקסם הסתיים!';
            const score = document.createElement('p'); score.textContent = `צברתם ${state.score} נקודות`;
            summary.append(title, score);
            if (state.result) {
                const rewards = document.createElement('div'); rewards.className = 'magic-rewards';
                rewards.append(createCoinIcon(34), document.createTextNode(String(state.result.coins)), createRankingIcon(34), document.createTextNode(String(state.result.rankingPoints)));
                summary.append(rewards);
            }
        }
    }
    async function update(action, data = {}) {
        if (busy || !active) return;
        if (action === 'next' && state?.nextReadyIn > performance.now() - receivedAt) return;
        busy = true; render();
        $('.magic-status').textContent = ''; $('.magic-error').textContent = '';
        try {
            const response = await scene.multiplayer.requestInventory(`magic:${action}`, { id: state?.id, revision: state?.revision, ...data });
            if (!active) return;
            receive(response.state);
            if (action === 'fire' && state.reason !== 'timeout') sound(state.shot?.success ? 'collect' : 'hurt-sfx');
            else if (action !== 'state' && action !== 'finish' && state.reason !== 'timeout') sound('wood-tap-ui');
        } catch (error) {
            if (active) {
                $('.magic-status').textContent = error.message;
                $('.magic-error').textContent = error.message;
            }
        } finally { busy = false; if (active) render(); }
    }
    function cleanup() {
        if (!active) return;
        active = false;
        clearInterval(clockTimer);
        boardObserver.disconnect(); window.removeEventListener('resize', fitBoard);
        scene.multiplayer.socket.off('magic:update', onState);
        scene.multiplayer.socket.off('magic:error', onError);
        scene.multiplayer.socket.off('connect', restorePresence);
        scene.events.off('shutdown', shutdown);
        scene.multiplayer.requestInventory('magic:cancel', { id: state?.id }).catch(() => {});
        scene.player.setMinigame(null);
        void scene.multiplayer.requestInventory('minigame:presence', { game: 'limit-magic', active: false }).catch(() => {});
    }
    function leave() {
        if (busy || closing) return;
        closing = true; cleanup();
        closeModal(true, () => { if (scene.magicGame === controller) scene.magicGame = null; });
    }
    function dismiss() {
        if (busy || closing) return;
        sound('ui-close');
        if (state && state.phase !== 'finished') { void update('finish'); return; }
        leave();
    }
    const shutdown = () => { cleanup(); if (scene.magicGame === controller) scene.magicGame = null; };
    const onState = next => { if (state && next.id === state.id) receive(next); };
    const onError = message => {
        if (!active) return;
        $('.magic-error').textContent = message;
    };
    $('.magic-play').addEventListener('click', () => update('start'));
    $('.magic-fire').addEventListener('click', () => update('fire'));
    $('.magic-next').addEventListener('click', () => update('next'));
    $('.magic-done').addEventListener('click', dismiss);
    closeModal = mountModal(scene, overlay, dismiss, 'magicModal');
    const boardObserver = new ResizeObserver(fitBoard);
    boardObserver.observe($('.magic-grid')); window.addEventListener('resize', fitBoard);
    scene.events.once('shutdown', shutdown);
    scene.multiplayer.socket.on('magic:update', onState);
    scene.multiplayer.socket.on('magic:error', onError);
    scene.multiplayer.socket.on('connect', restorePresence);
    restorePresence();
    clockTimer = setInterval(renderClock, 100);
    render();
    overlay.windowAnimation?.finished.then(() => { if (active) fitBoard(); }).catch(() => {});
}
