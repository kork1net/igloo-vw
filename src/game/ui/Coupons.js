import { mountModal } from './AdminGrants';
import { createQuestButton } from './QuestButton';
import { createCoinIcon } from './CoinIcon';
import { createRankingIcon } from './RankingIcon';
import { createTradeItemImage } from './TradeImages';
import { clothingItems, getClothingItem } from '../items/Clothing';

const text = (tag, value) => { const node = document.createElement(tag); node.textContent = value; return node; };
function panel(scene, title, owner) {
    const overlay = document.createElement('div'); overlay.className = 'resident-screen coupon-screen'; overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue coupon-dialogue" role="dialog" aria-modal="true" aria-label="${title}">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2></h2><div class="coupon-body"></div><p class="coupon-status" role="status" aria-live="polite"></p></section>`;
    overlay.querySelector('h2').textContent = title;
    let busy = false;
    const dismiss = () => { if (!busy) { scene.sound.play('ui-close'); close(); } };
    const close = mountModal(scene, overlay, dismiss, owner);
    return { overlay, body: overlay.querySelector('.coupon-body'), dismiss,
        request: async (event, data, done) => {
            if (busy) return;
            busy = true;
            const controls = [...overlay.querySelectorAll('button,input,select')]; controls.forEach(control => { control.disabled = true; });
            const status = overlay.querySelector('.coupon-status'); status.textContent = 'רק רגע...';
            try {
                const result = await scene.multiplayer.requestInventory(event, data);
                if (overlay.isConnected) { status.textContent = ''; done(result); }
            } catch (error) {
                if (overlay.isConnected) { status.textContent = error.message; scene.sound.play('hurt-sfx'); }
            } finally { busy = false; controls.forEach(control => { control.disabled = false; }); }
        }
    };
}
function rewardNodes(earned, size = 38) {
    const row = document.createElement('div'); row.className = 'coupon-rewards';
    for (const [value, icon] of [[earned.coins ?? earned.currency, () => createCoinIcon(size)],
        [earned.rankingPoints, () => createRankingIcon(size)], [earned.superCoins, () => createCoinIcon(size, 'superCoins')]]) {
        if (!value) continue;
        const prize = document.createElement('span'); prize.append(icon(), text('strong', value.toLocaleString())); row.append(prize);
    }
    return row;
}
export function openCoupon(scene) {
    if (scene.couponModal) return;
    const view = panel(scene, 'מימוש קוד', 'couponModal');
    view.body.innerHTML = `<p>יש לכם קוד? הזינו אותו כאן וקבלו את הפרסים.</p>
        <form class="coupon-redeem-form"><label>הקוד שלכם<input name="code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" minlength="3" maxlength="32" required /></label></form>`;
    const form = view.body.querySelector('form');
    const submit = createQuestButton('redeem-coupon', () => {}); submit.type = 'submit'; submit.setAttribute('aria-label', 'מימוש הקוד');
    form.append(submit);
    form.addEventListener('submit', event => {
        event.preventDefault();
        view.request('coupon:redeem', { code: form.elements.code.value.trim() }, ({ redemption }) => {
            if (redemption.replayed) { view.overlay.querySelector('.coupon-status').textContent = 'כבר מימשתם את הקוד הזה.'; return; }
            const earned = redemption.earned;
            view.overlay.querySelector('h2').textContent = 'הקוד מומש!';
            view.overlay.querySelector('.resident-close').hidden = true;
            view.body.replaceChildren(text('p', 'הפרסים נוספו לחשבון שלכם'), rewardNodes(earned, 52));
            if (earned.itemId) {
                const item = document.createElement('div'); item.className = 'coupon-item-reward';
                item.append(createTradeItemImage(scene, earned.itemId), text('strong', getClothingItem(earned.itemId)?.name || 'פריט חדש'));
                view.body.append(item);
            }
            view.body.append(createQuestButton('coupon-done', view.dismiss));
            scene.sound.play('coin-sfx');
        });
    });
    form.elements.code.focus();
}
export function openCouponAdmin(scene) {
    if (!scene.registry.get('auth')?.user?.isAdmin || scene.couponAdminModal) return;
    const view = panel(scene, 'ניהול קודים', 'couponAdminModal');
    view.overlay.querySelector('.coupon-dialogue').classList.add('coupon-admin-dialogue');
    view.body.innerHTML = `<form class="coupon-admin-form">
        <label>קוד חדש<input name="code" dir="ltr" pattern="[A-Za-z0-9_-]{3,32}" minlength="3" maxlength="32" required /></label>
        <label>תאריך תפוגה (רשות)<input name="expiresAt" type="datetime-local" /></label>
        <label>מספר מימושים מרבי (ריק = ללא הגבלה)<input name="maxRedemptions" type="number" min="1" max="1000000" step="1" /></label>
        <label>מטבעות<input name="currency" type="number" min="0" max="1000000" step="1" value="0" required /></label>
        <label>נקודות דירוג<input name="rankingPoints" type="number" min="0" max="1000000" step="1" value="0" required /></label>
        <label>סופר קוינס<input name="superCoins" type="number" min="0" max="1000000" step="1" value="0" required /></label>
        <label>פריט (רשות)<select name="itemId"><option value="">ללא פריט</option></select></label>
        <p>כל קוד ניתן למימוש פעם אחת בלבד לכל חשבון.</p>
        <button class="moderation-button" type="submit">יצירת קוד</button>
        </form><div class="coupon-list-toolbar"></div><div class="coupon-list"></div>`;
    const form = view.body.querySelector('form');
    for (const item of [...clothingItems].sort((a, b) => a.name.localeCompare(b.name, 'he'))) {
        const option = text('option', `${item.name} (${item.id})`); option.value = item.id; form.elements.itemId.append(option);
    }
    const list = view.body.querySelector('.coupon-list');
    const render = ({ codes }) => {
        list.replaceChildren();
        for (const code of [...codes].reverse()) {
            const card = document.createElement('article'); card.className = 'coupon-entry';
            card.append(text('strong', code.code), rewardNodes(code.rewards));
            if (code.rewards.itemId) card.append(text('p', getClothingItem(code.rewards.itemId)?.name || code.rewards.itemId));
            card.append(text('p', `${!code.active ? 'מבוטל' : code.expired ? 'פג תוקף' : 'פעיל'} | מימושים: ${code.redeemedCount}${code.maxRedemptions === null ? '' : ' / ' + code.maxRedemptions}`));
            if (code.expiresAt) card.append(text('small', `בתוקף עד ${new Date(code.expiresAt).toLocaleString('he-IL')}`));
            if (code.active) {
                const cancel = text('button', 'ביטול הקוד'); cancel.type = 'button'; cancel.className = 'moderation-button';
                cancel.addEventListener('click', () => view.request('admin:couponDisable', { id: code.id }, render)); card.append(cancel);
            }
            list.append(card);
        }
        if (!codes.length) list.append(text('p', 'עדיין לא נוצרו קודים.'));
    };
    const refresh = text('button', 'רענון'); refresh.type = 'button'; refresh.className = 'moderation-button';
    refresh.addEventListener('click', () => view.request('admin:couponList', {}, render));
    view.body.querySelector('.coupon-list-toolbar').append(refresh);
    form.addEventListener('submit', event => {
        event.preventDefault();
        view.request('admin:couponCreate', {
            code: form.elements.code.value.trim(),
            expiresAt: form.elements.expiresAt.value ? new Date(form.elements.expiresAt.value).getTime() : null,
            maxRedemptions: form.elements.maxRedemptions.value ? Number(form.elements.maxRedemptions.value) : null,
            rewards: { currency: Number(form.elements.currency.value), rankingPoints: Number(form.elements.rankingPoints.value),
                superCoins: Number(form.elements.superCoins.value), itemId: form.elements.itemId.value || null }
        }, result => { form.reset(); render(result); view.overlay.querySelector('.coupon-status').textContent = 'הקוד נוצר בהצלחה.'; });
    });
    view.request('admin:couponList', {}, render);
}
