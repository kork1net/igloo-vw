import { mountModal } from './AdminGrants';
import config from '../../../shared/moderation.json';
import { openCouponAdmin } from './Coupons';
import { openAdminInventory } from './AdminInventory';
import { openAdminReset } from './AdminReset';
import { setCharacterAgeElement } from './CharacterAge';

function panel(scene, title, owner) {
    const overlay = document.createElement('div');
    overlay.className = 'resident-screen moderation-screen'; overlay.dir = 'rtl';
    overlay.dataset.moderationOwner = owner;
    overlay.innerHTML = `<section class="resident-dialogue moderation-dialogue" role="dialog" aria-modal="true">
        <button class="resident-close" type="button" aria-label="סגירה"><img src="assets/ui/x-button.png" alt="" /></button>
        <h2></h2><div class="moderation-body"></div><p class="moderation-status" role="status" aria-live="polite"></p>
    </section>`;
    overlay.querySelector('h2').textContent = title;
    const body = overlay.querySelector('.moderation-body'), status = overlay.querySelector('.moderation-status');
    let busy = false;
    const dismiss = () => { if (!busy) { scene.sound.play('ui-close'); close(); } };
    const close = mountModal(scene, overlay, dismiss, owner);
    const request = async (event, data, done) => {
        if (busy) return;
        busy = true; status.textContent = 'רק רגע...';
        overlay.querySelectorAll('button').forEach(button => { button.disabled = true; });
        try {
            const result = await scene.multiplayer.requestInventory(event, data);
            if (!overlay.isConnected) return;
            status.textContent = ''; done?.(result);
        } catch (error) {
            if (overlay.isConnected) { status.textContent = error.message; scene.sound.play('hurt-sfx'); }
        } finally { busy = false; overlay.querySelectorAll('button').forEach(button => { button.disabled = false; }); }
    };
    return { overlay, body, status, close, request };
}
const text = (tag, value) => { const element = document.createElement(tag); element.textContent = value; return element; };
const button = (label, action) => {
    const element = text('button', label); element.type = 'button';
    element.className = 'moderation-button'; element.addEventListener('click', action); return element;
};

function openCharacterAges(scene) {
    if (!scene.registry.get('auth')?.user?.isAdmin || scene.characterAgesModal) return;
    const view = panel(scene, 'עריכת גיל שחקנים', 'characterAgesModal');
    const render = ({users}) => {
        view.body.replaceChildren(text('p', 'בחרו שחקנים מהרשימה והגדירו להם גיל דמות בימים. ניתן לבחור גם שחקנים שאינם מחוברים.'));
        const form=document.createElement('form');form.className='moderation-form character-ages-form';
        form.innerHTML=`<fieldset><label>חיפוש שחקן<input name="search" type="search" placeholder="שם שחקן" autocomplete="off" /></label>
            <div class="character-ages-selection" role="status"></div><div class="character-ages-list"></div>
            <label>גיל חדש בימים<input name="days" type="number" required min="0" max="36500" step="1" value="0" /></label></fieldset>
            <p class="character-ages-review" hidden></p><button class="moderation-button" type="submit">המשך לאישור</button>`;
        const selected=new Set(),list=form.querySelector('.character-ages-list');
        const count=form.querySelector('.character-ages-selection'),submit=form.querySelector('[type=submit]');
        const rows=[];
        const updateCount=()=>{count.textContent=`נבחרו ${selected.size} שחקנים`;};
        for(const user of users) {
            const row=document.createElement('label');row.className='character-ages-row';
            const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=user.id;
            checkbox.addEventListener('change',()=>{checkbox.checked?selected.add(user.id):selected.delete(user.id);updateCount();});
            const age = document.createElement('small');setCharacterAgeElement(age, user.createdAt, true);
            row.append(checkbox,text('span',user.username),age);
            rows.push({row,user});list.append(row);
        }
        if(!users.length)list.append(text('p','לא נמצאו שחקנים.'));
        form.elements.search.addEventListener('input',()=>{
            const query=form.elements.search.value.trim().toLocaleLowerCase();
            for(const {row,user} of rows)row.hidden=!user.username.toLocaleLowerCase().includes(query);
        });
        let pending;
        const back=button('חזרה לבחירה',()=>{
            pending=null;form.querySelector('fieldset').disabled=false;
            form.querySelector('.character-ages-review').hidden=true;back.hidden=true;submit.textContent='המשך לאישור';
        });back.hidden=true;form.append(back);
        form.addEventListener('submit',event=>{
            event.preventDefault();
            if(!pending) {
                if(!selected.size){view.status.textContent='בחרו לפחות שחקן אחד.';return;}
                const targets=users.filter(user=>selected.has(user.id));
                pending={id:crypto.randomUUID(),confirmed:true,days:Number(form.elements.days.value),
                    targets:targets.map(({id,createdAt})=>({id,createdAt}))};
                const review=form.querySelector('.character-ages-review');review.hidden=false;
                review.textContent=`להגדיר גיל של ${pending.days} ימים ל-${targets.length} שחקנים? ${targets.map(user=>user.username).join(', ')}`;
                form.querySelector('fieldset').disabled=true;back.hidden=false;submit.textContent='אישור עדכון הגיל';view.status.textContent='';return;
            }
            view.request('admin:setCharacterAges',pending,result=>{
                for(const user of users)if(selected.has(user.id))user.createdAt=result.createdAt;
                render({users});view.status.textContent=`גילם של ${result.count} שחקנים עודכן ל-${result.days} ימים.`;
                scene.sound.play('wood-tap-ui');
            });
        });
        updateCount();view.body.append(form,button('רענון הרשימה',refresh));
    };
    const refresh=()=>view.request('admin:characterAgeList',{},render);
    refresh();
}

export function openReport(scene, username) {
    if (scene.reportModal) return;
    const view = panel(scene, `דיווח על ${username}`, 'reportModal');
    const form = document.createElement('form'); form.className = 'moderation-form';
    form.innerHTML = `<label>סיבת הדיווח<select name="reason" required></select></label>
        <label>מה קרה?<textarea name="details" required maxlength="1000" rows="4" placeholder="ספרו בקצרה מה קרה כדי שנוכל לבדוק."></textarea></label>
        <button class="moderation-button" type="submit">שליחת דיווח</button>`;
    for (const reason of config.reasons) { const option = text('option', reason.label); option.value = reason.id; form.elements.reason.append(option); }
    form.addEventListener('submit', event => {
        event.preventDefault();
        view.request('player:report', { username, reason: form.elements.reason.value, details: form.elements.details.value }, () => {
            form.remove(); view.body.append(text('p', 'הדיווח נשלח לצוות. תודה שעזרתם לנו לשמור על איגלו.'), button('סגירה', () => view.close()));
        });
    });
    view.body.append(form);
}

export function openSanctions(scene, username) {
    if (scene.sanctionModal) return;
    const view = panel(scene, `ניהול שחקן - ${username}`, 'sanctionModal');
    const form = document.createElement('form'); form.className = 'moderation-form';
    form.innerHTML = `<label>פעולה<select name="action"><option value="mute">השתקה בצ׳אט</option><option value="unmute">ביטול השתקה</option><option value="ban">הרחקה מהמשחק</option><option value="unban">ביטול הרחקה</option><option value="ipban">BAN-IP - הרחקת רשת לצמיתות</option><option value="ipunban">ביטול BAN-IP</option></select></label>
        <label class="moderation-duration">משך זמן<select name="minutes"></select></label>
        <div class="moderation-ip-notice" hidden><p>חסימה קבועה לפי כתובת הרשת האחרונה של השחקן. היא עלולה לחסום גם בני בית אחרים. כתובת אחרת או VPN יכולים לעקוף חסימת רשת; החשבון עצמו יורחק גם הוא לצמיתות.</p>
            <label><input type="checkbox" name="confirmIp" /> אני מאשר/ת את חסימת הרשת המשותפת</label></div>
        <p class="moderation-ip-unban" hidden>פעולה זו מסירה רק את חסימת הרשת. כדי לאפשר גם את החשבון שנחסם, בטלו בנפרד את ההרחקה הרגילה.</p>
        <label>סיבה<input name="reason" required maxlength="300" /></label>
        <button class="moderation-button" type="submit">ביצוע</button>`;
    for (const duration of config.durations) {
        if (!duration.minutes && !scene.registry.get('auth')?.user?.isAdmin) continue;
        const option = text('option', duration.label); option.value = duration.minutes; form.elements.minutes.append(option);
    }
    if (!scene.registry.get('auth')?.user?.isAdmin) {
        form.querySelectorAll('option[value="ipban"], option[value="ipunban"]').forEach(option => option.remove());
    }
    form.elements.action.addEventListener('change', () => {
        const action = form.elements.action.value;
        form.querySelector('.moderation-duration').hidden = !['mute', 'ban'].includes(action);
        form.querySelector('.moderation-ip-notice').hidden = action !== 'ipban';
        form.querySelector('.moderation-ip-unban').hidden = action !== 'ipunban';
        form.elements.confirmIp.required = action === 'ipban';
        form.elements.confirmIp.checked = false;
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        view.request('staff:sanction', { username, action: form.elements.action.value,
            minutes: Number(form.elements.minutes.value), reason: form.elements.reason.value,
            confirmed: form.elements.confirmIp.checked }, () => {
            view.status.textContent = 'הפעולה נשמרה.'; scene.sound.play('wood-tap-ui');
        });
    });
    view.body.append(form);
}

export function openStaffInbox(scene) {
    if (scene.staffModal) return;
    const view = panel(scene, 'מרכז הצוות', 'staffModal');
    view.overlay.querySelector('.moderation-dialogue').classList.add('staff-center-dialogue');
    let current;
    const refresh = () => view.request('staff:inbox', {}, result => { current = result; render(); });
    const render = () => {
        view.body.replaceChildren();
        const toolbar = document.createElement('div'); toolbar.className = 'staff-center-toolbar';
        toolbar.append(text('span', `${current.openCount} דיווחים פתוחים`), button('רענון', refresh));
        const grid = document.createElement('div'); grid.className = 'staff-center-grid';
        view.body.append(toolbar, grid);
        const section = (title, wide = false) => {
            const card = document.createElement('section');
            card.className = `staff-center-section${wide ? ' staff-center-section-wide' : ''}`;
            card.append(text('h3', title)); grid.append(card); return card;
        };
        const reportsSection = section('דיווחים', true);
        const managementSection = section('ניהול שחקנים');
        const management = document.createElement('form'); management.className = 'moderation-form';
        management.innerHTML = `<label>ניהול שחקן לפי שם<input name="username" required maxlength="20" /></label><button class="moderation-button" type="submit">פתיחת פעולות</button>`;
        management.addEventListener('submit', event => { event.preventDefault(); openSanctions(scene, management.elements.username.value.trim()); });
        managementSection.append(management, button('שחקנים מחוברים', () => openOnlinePlayers(scene)));
        const announcementSection = section('הודעות לשחקנים');
        const announcement = document.createElement('form'); announcement.className = 'moderation-form staff-announcement-form';
        announcement.innerHTML = `<label>למי לשלוח?<select name="scope"><option value="room">לכל השחקנים בחדר הנוכחי</option><option value="all">לכל השחקנים במשחק</option></select></label>
            <label>תוכן ההודעה<textarea name="message" required maxlength="500" rows="4" placeholder="כתבו את ההודעה שתופיע בחלון לשחקנים"></textarea></label>
            <button class="moderation-button" type="submit">שליחת הודעה</button>`;
        let announcementRequest;
        announcement.addEventListener('submit', event => {
            event.preventDefault();
            const message = announcement.elements.message.value.trim(), scope = announcement.elements.scope.value;
            if (!announcementRequest || announcementRequest.message !== message || announcementRequest.scope !== scope) {
                announcementRequest = { id: crypto.randomUUID(), message, scope };
            }
            view.request('staff:announce', announcementRequest, result => {
                announcement.elements.message.value = ''; announcementRequest = null;
                view.status.textContent = `ההודעה נשלחה ל-${result.recipientCount} שחקנים.`;
            });
        });
        announcementSection.append(announcement);
        if (scene.registry.get('auth')?.user?.isAdmin) {
            const inventories = section('חשבונות ותיקי שחקנים');
            inventories.append(button('פתיחת כרטיס ועריכת תיק', () => openAdminInventory(scene)), button('איפוס או מחיקת שחקן', () => openAdminReset(scene)));
            inventories.append(button('רשימת שחקנים ועריכת גיל', () => openCharacterAges(scene)));
            const beta = section('ניהול הבטא');
            beta.append(text('p', current.updateMode ? 'מצב עדכון פעיל - הכניסה למנהלים בלבד.' : 'מצב עדכון כבוי.'),
                button(current.updateMode ? 'סיום עדכון - אישור כניסה למשחק' : 'הפעלת מצב עדכון', () =>
                    view.request('admin:updateWhitelist', { action: 'setMaintenance', enabled: !current.updateMode }, result => {
                        current.updateMode = result.maintenance; render();
                    })));
            const couponSection = section('קודים ופרסים');
            couponSection.append(button('ניהול קודים', () => openCouponAdmin(scene)));
            beta.append(text('p', 'בקשות הצטרפות ורשימת החשבונות המאושרים.'), button('ניהול רשימת הבטא', () => openBetaWhitelist(scene)));
            const permissions = section('הרשאות צוות');
            const roles = document.createElement('form'); roles.className = 'moderation-form';
            roles.innerHTML = `<label>שם השחקן<input name="username" required maxlength="20" /></label>
                <label>הרשאה<select name="enabled"><option value="true">מינוי למפקח</option><option value="false">הסרת גישת מפקח</option></select></label>
                <button class="moderation-button" type="submit">שמירת הרשאה</button>`;
            roles.addEventListener('submit', event => {
                event.preventDefault(); view.request('staff:role', { username: roles.elements.username.value.trim(), enabled: roles.elements.enabled.value === 'true' }, () => {
                    view.status.textContent = 'ההרשאה עודכנה. השחקן המחובר ייטען מחדש.';
                });
            });
            permissions.append(roles, text('p', `מפקחים: ${current.moderators.join(', ') || 'אין עדיין מפקחים'}`));
        }
        const reports = document.createElement('div'); reports.className = 'moderation-reports';
        for (const report of current.reports) {
            const card = document.createElement('article'); card.className = 'moderation-report';
            card.append(text('h3', `${report.targetName} - ${config.reasons.find(reason => reason.id === report.reason)?.label || report.reason}`),
                text('p', `מאת ${report.reporterName} | ${new Date(report.createdAt).toLocaleString('he-IL')} | ${report.status === 'open' ? 'פתוח' : 'טופל'}`), text('p', report.details));
            if (report.context.length) {
                const context = document.createElement('details'); context.append(text('summary', 'הודעות אחרונות בחדר בעת הדיווח'));
                for (const entry of report.context) context.append(text('p', `${entry.username}: ${entry.text}`));
                card.append(context);
            }
            card.append(button('פעולות על השחקן', () => openSanctions(scene, report.targetName)));
            if (report.status === 'open') card.append(button('סימון כטופל', () => view.request('staff:resolve', { id: report.id }, () => {
                current.reports = current.reports.map(item => item.id === report.id ? { ...item, status: 'resolved' } : item);
                current.openCount = current.reports.filter(item => item.status === 'open').length;
                render();
            })));
            if (scene.registry.get('auth')?.user?.isAdmin) card.append(button('מחיקת דיווח', () =>
                view.request('staff:deleteReport', { id: report.id }, () => {
                    current.reports = current.reports.filter(item => item.id !== report.id);
                    current.openCount = current.reports.filter(item => item.status === 'open').length;
                    render();
                })));
            reports.append(card);
        }
        if (!current.reports.length) reports.append(text('p', 'אין עדיין דיווחים.'));
        reportsSection.append(reports);
        const logs = section('יומנים ופעילות', true);
        logs.append(button('יומן צ׳אט וכניסות', () => openStaffChatlog(scene)));
        logs.append(button('40 הנרשמים האחרונים', () => openRecentRegistrations(scene)));
        const history = document.createElement('details'); history.append(text('summary', 'פעולות צוות אחרונות'));
        const names = { mute: 'השתקה', unmute: 'ביטול השתקה', ban: 'הרחקה', unban: 'ביטול הרחקה', ipban: 'BAN-IP', ipunban: 'ביטול BAN-IP' };
        for (const action of current.actions) history.append(text('p', action.action === 'announcement'
            ? `${action.actor} - הודעה ${action.scope === 'all' ? 'לכל המשחק' : 'לחדר'}: ${action.message}`
            : `${action.actor} - ${action.action === 'deleteReport' ? 'מחיקת דיווח' : names[action.action]} - ${action.target}: ${action.reason}`));
        logs.append(history);
    };
    refresh();
}

function openOnlinePlayers(scene) {
    const user = scene.registry.get('auth')?.user;
    if (!(user?.isAdmin || user?.isModerator) || scene.onlinePlayersModal) return;
    const view = panel(scene, 'שחקנים מחוברים', 'onlinePlayersModal');
    const count = text('p', '');
    const entries = document.createElement('ul'); entries.className = 'staff-chatlog-entries';
    const rooms = { Game: 'הכיכר הראשית', Shop: 'החנות', Cafe: 'בית הקפה', IglooCenter: 'לב האי', IglooInterior: 'בתוך האיגלו' };
    const refresh = () => view.request('admin:onlinePlayers', {}, result => {
        count.textContent = `מחוברים כעת: ${result.players.length}`;
        entries.replaceChildren(...result.players.map(player => text('li',
            `${player.username} - ${rooms[player.room] || player.room}${player.vanished ? ' (בלתי נראה)' : ''}`)));
        if (!result.players.length) entries.append(text('li', 'אין כרגע שחקנים מחוברים.'));
    });
    view.body.append(count, button('רענון', refresh), entries);
    refresh();
}

function openRecentRegistrations(scene) {
    if (scene.recentRegistrationsModal) return;
    const view = panel(scene, '40 הנרשמים האחרונים', 'recentRegistrationsModal');
    const entries = document.createElement('ol'); entries.className = 'staff-chatlog-entries';
    const refresh = () => view.request('staff:recentRegistrations', {}, result => {
        entries.replaceChildren(...result.usernames.map(username => text('li', username)));
        if (!result.usernames.length) entries.append(text('li', 'אין עדיין משתמשים רשומים.'));
    });
    view.body.append(text('p', 'מההרשמה החדשה ביותר לישנה ביותר'), button('רענון', refresh), entries);
    refresh();
}

export function openStaffChatlog(scene) {
    if (scene.staffChatlogModal) return;
    const view = panel(scene, 'יומן צ׳אט וכניסות', 'staffChatlogModal');
    const toolbar = document.createElement('div'); toolbar.className = 'staff-chatlog-toolbar';
    const entries = document.createElement('div'); entries.className = 'staff-chatlog-entries';
    const rooms = { Game: 'הכיכר', Shop: 'החנות', Cafe: 'בית הקפה', IglooCenter: 'לב האי', IglooInterior: 'בתוך האיגלו' };
    let oldest;
    const load = (older = false) => view.request('staff:chatlog', older ? { before: oldest } : {}, result => {
        if (!older) { entries.replaceChildren(); entries.scrollTop = 0; }
        for (const entry of result.entries) {
            const row = document.createElement('article');
            row.className = `staff-chatlog-entry staff-chatlog-${entry.type}`;
            row.append(text('small', `${new Date(entry.at).toLocaleString('he-IL')} | ${rooms[entry.room] || entry.room}`),
                text('p', entry.type === 'chat' ? `${entry.username}: ${entry.text}`
                    : `${entry.username} ${entry.type === 'join' ? 'נכנס/ה לחדר' : 'יצא/ה מהחדר'}`));
            entries.append(row);
        }
        oldest = result.entries.at(-1)?.id;
        more.hidden = !result.hasMore;
        if (!entries.children.length) entries.append(text('p', 'אין אירועים בשעות האחרונות.'));
    });
    const more = button('אירועים קודמים', () => load(true)); more.hidden = true;
    toolbar.append(text('p', '12 השעות האחרונות - בכל חדרי המשחק'), button('רענון', () => load()));
    view.body.append(toolbar, entries, more);
    load();
}

export function openBetaWhitelist(scene) {
    if (scene.betaWhitelistModal) return;
    const view = panel(scene, 'רשימת כניסה לבטא - Whitelist', 'betaWhitelistModal');
    const render = result => {
        view.body.replaceChildren(text('p', result.enabled
            ? 'בטא סגורה פעילה. רק חשבונות שאושרו ומנהלים יכולים להיכנס.'
            : 'הכניסה פתוחה לכל המשתמשים. הרשימה נשמרת לשימוש עתידי.'));
        view.body.append(button('רענון', refresh), button(result.enabled ? 'פתיחת הכניסה לכולם' : 'הפעלת בטא סגורה', () =>
            view.request('admin:updateWhitelist', { action: 'setEnabled', enabled: !result.enabled }, render)));
        view.body.append(text('h3', `בקשות כניסה ממתינות: ${(result.requests || []).length}`));
        const requests = document.createElement('div'); requests.className = 'beta-whitelist-requests';
        for (const request of result.requests || []) {
            const row = document.createElement('div'); row.className = 'beta-whitelist-user beta-whitelist-request';
            row.append(text('strong', request.username), text('small', new Date(request.requestedAt).toLocaleString('he-IL')),
                button('אישור', () => view.request('admin:updateWhitelist', { action: 'add', username: request.username }, render)),
                button('דחייה', () => view.request('admin:updateWhitelist', { action: 'decline', username: request.username }, render)));
            requests.append(row);
        }
        if (!requests.children.length) requests.append(text('p', 'אין בקשות ממתינות כרגע.'));
        view.body.append(requests);
        const form = document.createElement('form'); form.className = 'moderation-form beta-whitelist-form';
        form.innerHTML = `<label>שם משתמש לאישור<input name="username" required maxlength="20" autocomplete="off" /></label>
            <button class="moderation-button" type="submit">הוספה לרשימה</button>`;
        form.addEventListener('submit', event => {
            event.preventDefault();
            view.request('admin:updateWhitelist', { action: 'add', username: form.elements.username.value.trim() }, render);
        });
        view.body.append(form, text('h3', `חשבונות מאושרים: ${result.users.length}`));
        const list = document.createElement('div'); list.className = 'beta-whitelist-users';
        for (const user of result.users) {
            const row = document.createElement('div'); row.className = 'beta-whitelist-user';
            row.append(text('strong', user.username), button('הסרה', () => view.request('admin:updateWhitelist',
                { action: 'remove', username: user.username }, render)));
            list.append(row);
        }
        if (!result.users.length) list.append(text('p', 'אין עדיין חשבונות ברשימה. מנהלים נכנסים אוטומטית.'));
        view.body.append(list);
    };
    const refresh = () => view.request('admin:whitelist', {}, render);
    refresh();
}
