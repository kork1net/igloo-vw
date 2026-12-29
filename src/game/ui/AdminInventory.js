import { mountModal } from './AdminGrants';
import { createTradeAvatar, createTradeItemImage } from './TradeImages';
import { createCoinIcon } from './CoinIcon';
import { createRankingIcon } from './RankingIcon';
import { characterAgeDays } from '../../../shared/character-age';
import { setCharacterAgeElement } from './CharacterAge';

export function openAdminInventory(scene, username = '') {
    if (!scene.registry.get('auth')?.user?.isAdmin || scene.adminInventoryModal) return;
    const overlay = document.createElement('div'); overlay.className = 'resident-screen admin-grant-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue admin-inventory-dialogue" role="dialog" aria-modal="true">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2>עריכת תיק שחקן</h2><form class="admin-inventory-lookup admin-grant-form"><label>שם השחקן<input name="username" maxlength="20" required autocomplete="off" /></label><button type="submit" class="moderation-button">פתיחת כרטיס</button></form>
        <div class="admin-inventory-content"></div><p class="admin-grant-status" role="status"></p></section>`;
    const lookup = overlay.querySelector('.admin-inventory-lookup'), content = overlay.querySelector('.admin-inventory-content'), status = overlay.querySelector('[role=status]');
    lookup.elements.username.value = username;
    let data, busy = false;
    const close = mountModal(scene, overlay, () => { if (!busy) close(); }, 'adminInventoryModal');
    const render = (selection = {}) => {
        content.replaceChildren();
        const heading = document.createElement('h3'); heading.textContent = data.user.username;
        const avatar = createTradeAvatar(scene, { ...data.user, equipped: data.inventory.equipped });
        const identity = document.createElement('div'); identity.className = 'admin-inventory-identity'; identity.append(avatar, heading);
        const age = document.createElement('p'); age.className = 'admin-player-age';
        setCharacterAgeElement(age, data.user.createdAt);
        const ageForm = document.createElement('form'); ageForm.className = 'admin-player-age-form';
        ageForm.innerHTML = `<label>גיל הדמות בימים<input type="number" name="days" min="0" max="36500" step="1" required /></label>
            <button class="moderation-button" type="submit">שמירת גיל</button>`;
        ageForm.elements.days.value = characterAgeDays(data.user.createdAt) ?? '';
        ageForm.addEventListener('submit', async event => {
            event.preventDefault(); if (busy) return;
            busy = true; const submit = ageForm.querySelector('button'); submit.disabled = true;
            status.textContent = 'שומר את גיל הדמות...';
            try {
                const result = await scene.multiplayer.requestInventory('admin:setCharacterAge', {
                    username: data.user.username, userId: data.user.id, days: Number(ageForm.elements.days.value),
                    expectedCreatedAt: data.user.createdAt ?? null
                });
                if (!overlay.isConnected) return;
                data.user = result.user; setCharacterAgeElement(age, result.user.createdAt);
                ageForm.elements.days.value = characterAgeDays(result.user.createdAt);
                status.textContent = 'גיל הדמות עודכן.'; scene.sound.play('wood-tap-ui');
            } catch (error) {
                if (overlay.isConnected) { status.textContent = error.message; scene.sound.play('hurt-sfx'); }
            } finally { busy = false; submit.disabled = false; }
        });
        identity.append(age, ageForm);
        const balances = document.createElement('dl'); balances.className = 'admin-inventory-balances';
        for (const [key, title, icon] of [['currency', 'כסף', () => createCoinIcon(28)],
            ['rankingPoints', 'נקודות דירוג', () => createRankingIcon(28)], ['superCoins', 'סופר קוינס', () => createCoinIcon(28, 'superCoins')]]) {
            const label = document.createElement('dt'); label.title = title; label.setAttribute('aria-label', title); label.append(icon());
            const amount = document.createElement('dd'); amount.dataset.balance = key; amount.textContent = Number(data.inventory[key] || 0).toLocaleString();
            balances.append(label, amount);
        }
        identity.append(balances);
        const workspace = document.createElement('div'); workspace.className = 'admin-inventory-workspace'; workspace.append(identity); content.append(workspace);
        const form = document.createElement('form'); form.className = 'admin-grant-form admin-inventory-editor';
        form.innerHTML = `<h3>עריכת פריט</h3><label>חיפוש פריט<input name="search" type="search" placeholder="שם או מזהה פריט" /></label>
            <label>בחירת פריט<select name="itemId"></select></label><div class="admin-inventory-search-results" aria-label="פריטים שאפשר להוסיף"></div>
            <div class="admin-inventory-quantity"><label>הכמות הרצויה בתיק<input name="quantity" type="number" min="0" max="20" value="1" required /></label><p class="admin-inventory-owned-count"></p></div>
            <div class="admin-inventory-actions"><button type="submit" class="moderation-button">שמירת הכמות</button><button type="button" class="moderation-button admin-inventory-remove">מחיקת כל העותקים</button></div>`;
        const syncQuantity = () => {
            const quantity = data.inventory.quantities[form.elements.itemId.value] || 0;
            form.elements.quantity.value = quantity || 1;
            form.querySelector('.admin-inventory-owned-count').textContent = `בתיק כרגע: ${data.inventory.unlimitedItems ? '∞' : quantity}`;
        };
        const fillOptions = () => {
            const query = form.elements.search.value.trim().toLowerCase();
            const previous = form.elements.itemId.value;
            form.elements.itemId.replaceChildren();
            for (const item of data.catalog.filter(item => `${item.name} ${item.id}`.toLowerCase().includes(query))) {
                const option = document.createElement('option'); option.value = item.id; option.textContent = `${item.name} (${item.id})`; form.elements.itemId.append(option);
            }
            if ([...form.elements.itemId.options].some(option => option.value === previous)) form.elements.itemId.value = previous;
            syncQuantity();
            const results = form.querySelector('.admin-inventory-search-results'); results.replaceChildren();
            if (query.trim()) {
                const matches = data.catalog.filter(item => `${item.name} ${item.id}`.toLowerCase().includes(query));
                const summary = document.createElement('p'); summary.textContent = matches.length > 20
                    ? `${matches.length} תוצאות. מוצגים 20 פריטים; אפשר למקד את החיפוש או לבחור מהרשימה.` : `${matches.length} תוצאות`;
                results.append(summary);
                const options = document.createElement('div'); options.className = 'admin-inventory-grid';
                for (const item of matches.slice(0, 20)) {
                    const choice = document.createElement('button'); choice.type = 'button'; choice.className = 'admin-inventory-item'; choice.dataset.suggestedItem = item.id;
                    const name = document.createElement('span'); name.textContent = item.name;
                    choice.append(createTradeItemImage(scene, item.id), name);
                    choice.addEventListener('click', () => {
                        form.elements.itemId.value = item.id; syncQuantity();
                        options.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button === choice)));
                    });
                    options.append(choice);
                }
                results.append(options);
            }
        };
        form.elements.search.value = selection.search || '';
        fillOptions();
        if (selection.itemId && [...form.elements.itemId.options].some(option => option.value === selection.itemId)) { form.elements.itemId.value = selection.itemId; syncQuantity(); }
        form.elements.search.addEventListener('input', fillOptions);
        form.elements.itemId.addEventListener('change', syncQuantity);
        const save = async quantity => {
            if (busy || !form.elements.itemId.value) return;
            busy = true; status.textContent = 'שומר את התיק...';
            const scroll = overlay.querySelector('.window-content');
            const previous = { search: form.elements.search.value, itemId: form.elements.itemId.value, top: scroll.scrollTop };
            form.querySelectorAll('button').forEach(button => { button.disabled = true; });
            try {
                const result = await scene.multiplayer.requestInventory('admin:editPlayerItem', { username: data.user.username, userId: data.user.id,
                    itemId: form.elements.itemId.value, quantity, revision: data.inventory.revision });
                if (overlay.isConnected) {
                    data.inventory = result.targetInventory; render(previous); status.textContent = 'תיק השחקן עודכן.';
                    requestAnimationFrame(() => { if (overlay.isConnected) scroll.scrollTop = previous.top; });
                }
            } catch (error) { if (overlay.isConnected) { status.textContent = error.message; } }
            finally { busy = false; if (form.isConnected) form.querySelectorAll('button').forEach(button => { button.disabled = false; }); }
        };
        form.addEventListener('submit', event => { event.preventDefault(); void save(Number(form.elements.quantity.value)); });
        form.querySelector('.admin-inventory-remove').addEventListener('click', () => { void save(0); });
        const grid = document.createElement('div'); grid.className = 'admin-inventory-grid';
        for (const id of data.inventory.items) {
            const item = data.catalog.find(item => item.id === id);
            const button = document.createElement('button'); button.type = 'button'; button.className = 'admin-inventory-item';
            button.dataset.itemId = id;
            const label = document.createElement('span'); label.textContent = `${item?.name || id} ×${data.inventory.unlimitedItems ? '∞' : data.inventory.quantities[id]}`;
            button.append(createTradeItemImage(scene, id), label);
            button.addEventListener('click', () => { form.elements.search.value = ''; fillOptions(); form.elements.itemId.value = id; syncQuantity(); });
            grid.append(button);
        }
        if (data.inventory.unlimitedItems) {
            const note = document.createElement('p'); note.textContent = 'למנהל יש את כל הפריטים בכמות אינסופית.'; workspace.append(note);
        } else workspace.append(form);
        const owned = document.createElement('section'); owned.className = 'admin-inventory-owned';
        const title = document.createElement('h3'); title.textContent = `הפריטים בתיק (${data.inventory.items.length})`;
        owned.append(title, grid); content.append(owned);
    };
    const load = async () => {
        if (busy) return; busy = true; status.textContent = 'טוען את כרטיס השחקן...';
        try { const result = await scene.multiplayer.requestInventory('admin:playerInventory', { username: lookup.elements.username.value.trim() });
            data = { ...result, inventory: result.targetInventory };
            if (overlay.isConnected) { render(); status.textContent = ''; }
        } catch (error) { if (overlay.isConnected) status.textContent = error.message; }
        finally { busy = false; }
    };
    lookup.addEventListener('submit', event => { event.preventDefault(); void load(); });
    if (username) void load();
}
