import { mountModal } from './AdminGrants';
import { createCoinIcon } from './CoinIcon';

const statuses = { pending: 'ממתינה', completed: 'הושלמה', failed: 'נכשלה', cancelled: 'בוטלה' };
const money = transaction => new Intl.NumberFormat('he-IL', {
    style: 'currency', currency: transaction.currency
}).format(transaction.priceMinor / 100);

export function openSuperCoinShop(scene) {
    if (scene.paymentModal) return;
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen super-shop-screen';
    overlay.dir = 'rtl';
    overlay.innerHTML = `<section class="resident-dialogue super-shop-dialogue" role="dialog" aria-modal="true" aria-labelledby="super-shop-title">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2 id="super-shop-title">סופר קוינס</h2>
        <p class="super-shop-demo">מצב הדמיה - אין חיוב כספי אמיתי</p>
        <p class="super-shop-explanation">המחירים לדוגמה בלבד. המטבעות כאן הם מטבעות בדיקה נפרדים ואינם משמשים לרכישה בחנות המשחק.</p>
        <div class="super-shop-body"></div>
        <p class="super-shop-status" role="status" aria-live="polite"></p>
    </section>`;
    const body = overlay.querySelector('.super-shop-body');
    const status = overlay.querySelector('.super-shop-status');
    let data, selected, busy = false, requestId;
    const dismiss = () => { if (!busy) { scene.sound.play('ui-close'); close(); } };
    const close = mountModal(scene, overlay, dismiss, 'paymentModal');
    const button = (label, callback, className = '') => {
        const control = document.createElement('button');
        control.type = 'button'; control.className = `super-shop-button ${className}`;
        control.textContent = label;
        control.addEventListener('click', callback);
        return control;
    };
    const perform = async (event, request, onDone) => {
        if (busy) return;
        busy = true;
        overlay.setAttribute('aria-busy', 'true');
        overlay.querySelectorAll('button').forEach(control => { control.disabled = true; });
        status.textContent = 'טוענים...';
        try {
            const result = await scene.multiplayer.requestInventory(event, request);
            if (!overlay.isConnected) return;
            data = result.payments;
            onDone?.(result);
            status.textContent = '';
            render();
        } catch (error) {
            if (overlay.isConnected) {
                status.textContent = error.message; scene.sound.play('hurt-sfx');
                if (!data) body.replaceChildren(button('טעינה מחדש', () => perform('payments:catalog', {})));
            }
        } finally {
            busy = false;
            overlay.setAttribute('aria-busy', 'false');
            overlay.querySelectorAll('button').forEach(control => { control.disabled = false; });
        }
    };
    const render = () => {
        body.replaceChildren();
        const balance = document.createElement('div'); balance.className = 'super-shop-balance';
        const count = document.createElement('strong'); count.textContent = `${data.balance.toLocaleString()} - יתרת בדיקה`;
        balance.append(createCoinIcon(38, 'superCoins'), count); body.append(balance);
        if (selected) {
            const summary = document.createElement('p'); summary.className = 'super-shop-summary';
            summary.textContent = `${selected.coins} סופר קוינס לבדיקה - ${money(selected)} - ${statuses[selected.status]}`;
            body.append(summary);
            if (selected.status === 'pending') {
                const controls = document.createElement('div'); controls.className = 'super-shop-outcomes';
                for (const [outcome, label] of [['completed', 'דימוי תשלום מוצלח'], ['failed', 'דימוי כישלון'], ['cancelled', 'ביטול עסקה']]) {
                    controls.append(button(label, () => perform('payments:simulate', { id: selected.id, outcome }, result => {
                        selected = result.transaction;
                        scene.sound.play(outcome === 'completed' ? 'sfx-buy' : 'hurt-sfx');
                    })));
                }
                body.append(controls);
            }
            body.append(button('בחזרה לחבילות', () => { selected = null; requestId = null; render(); }));
        } else {
            const packs = document.createElement('div'); packs.className = 'super-shop-packages';
            for (const pack of data.packages) {
                const card = document.createElement('div'); card.className = 'super-shop-package';
                const amount = document.createElement('strong'); amount.textContent = pack.coins;
                const price = document.createElement('span'); price.textContent = `${money(pack)} לדוגמה`;
                card.append(createCoinIcon(52, 'superCoins'), amount, price,
                    button('בדיקת רכישה', () => {
                        if (requestId?.packageId !== pack.id) requestId = { id: crypto.randomUUID(), packageId: pack.id };
                        perform('payments:create', requestId, result => { selected = result.transaction; });
                    }));
                packs.append(card);
            }
            body.append(packs);
        }
        const history = document.createElement('details'); history.className = 'super-shop-history';
        const title = document.createElement('summary'); title.textContent = 'עסקאות הבדיקה האחרונות'; history.append(title);
        for (const transaction of data.transactions) {
            const row = document.createElement('div');
            const label = document.createElement('span');
            label.textContent = `${new Date(transaction.createdAt).toLocaleString('he-IL')} - ${transaction.coins} - ${money(transaction)} - ${statuses[transaction.status]}`;
            row.append(label);
            if (transaction.status === 'pending') row.append(button('המשך בדיקה', () => { selected = transaction; render(); }));
            history.append(row);
        }
        if (!data.transactions.length) history.append(document.createTextNode('אין עדיין עסקאות.'));
        body.append(history);
    };
    overlay.addEventListener('click', event => { if (event.target === overlay) dismiss(); });
    perform('payments:catalog', {});
    return overlay;
}
