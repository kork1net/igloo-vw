import { mountModal } from './AdminGrants';

const titles = { snow: 'תופסים שלג', coffee: 'ההזמנה של מיה', magic: 'הקסמים של לימיט', escape: 'אייס אסקייפ' };

export function addLeaderboardButton(scene, parent, game) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'minigame-leaderboard-button';
    button.setAttribute('aria-label', 'טבלת המובילים');
    const icon = document.createElement('img'); icon.src = 'assets/ui/leaderboardButton.png'; icon.alt = '';
    button.append(icon);
    const dialogue = parent.closest('.resident-dialogue');
    const card = parent.closest('.snow-message-card, .coffee-message-card, .magic-message-card, .escape-message-card');
    card.classList.add('leaderboard-menu-card');
    const syncVisibility = () => {
        const hidden = Boolean(parent.closest('[hidden]'));
        if (button.hidden !== hidden) button.hidden = hidden;
    };
    const observer = new MutationObserver(syncVisibility);
    observer.observe(dialogue, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    button.addEventListener('click', () => {
        scene.sound.play('wood-tap-ui'); openMinigameLeaderboard(scene, game);
    });
    card.append(button); syncVisibility();
    return button;
}

export function openMinigameLeaderboard(scene, game) {
    if (scene.leaderboardModal || !Object.hasOwn(titles, game)) return;
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen leaderboard-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue leaderboard-dialogue" role="dialog" aria-modal="true" aria-labelledby="leaderboard-title">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2 id="leaderboard-title">טבלת המובילים</h2><p class="leaderboard-game"></p>
        <p class="leaderboard-status" role="status" aria-live="polite"></p>
        <div class="leaderboard-scroll"><table hidden><thead><tr><th scope="col">מקום</th><th scope="col">שחקן</th><th scope="col">ניקוד</th></tr></thead><tbody></tbody></table></div>
        <button class="leaderboard-refresh" type="button">רענון</button>
    </section>`;
    overlay.querySelector('.leaderboard-game').textContent = titles[game];
    const status = overlay.querySelector('.leaderboard-status'), table = overlay.querySelector('table');
    const refresh = overlay.querySelector('.leaderboard-refresh');
    const self = scene.registry.get('auth')?.user?.username;
    let busy = false;
    const load = async () => {
        if (busy) return;
        busy = true; refresh.disabled = true; status.textContent = 'טוען שיאים...';
        try {
            const result = await scene.multiplayer.requestInventory('minigame:leaderboard', { game });
            if (!overlay.isConnected || overlay.windowClosing) return;
            const rows = result.entries.map(entry => {
                const row = document.createElement('tr'); row.dataset.rank = String(entry.rank);
                row.classList.toggle('leaderboard-self', entry.username === self);
                for (const value of [entry.rank, entry.username, entry.score.toLocaleString('he-IL')]) {
                    const cell = document.createElement('td'); cell.textContent = String(value); row.append(cell);
                }
                return row;
            });
            table.querySelector('tbody').replaceChildren(...rows); table.hidden = !rows.length;
            status.textContent = rows.length ? '10 השיאים הגבוהים ביותר - שיא אחד לכל שחקן.' : 'עדיין אין שיאים. אולי תהיו הראשונים?';
        } catch (error) {
            if (overlay.isConnected) { status.textContent = error.message; scene.sound.play('hurt-sfx'); }
        } finally { busy = false; refresh.disabled = false; }
    };
    let close;
    const dismiss = () => { scene.sound.play('ui-close'); close(); };
    close = mountModal(scene, overlay, dismiss, 'leaderboardModal');
    refresh.addEventListener('click', load);
    void load();
    return overlay;
}
