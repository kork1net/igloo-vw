const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = process.argv.includes('--beta-whitelist') || process.argv.includes('--entry-stability') ? 'true' : 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-production-browser-'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser, websocket, io;
const peers = [];
// Other feature scenarios do not interact with the seasonal login dialog.
if (!process.argv.includes('--new-year-gift')) {
    require('../server/inventory.cjs').Inventories.prototype.grantNewYearGift = () => {};
}
(async () => {
    const probe = net.createServer();
    await new Promise(resolve => probe.listen(0, resolve));
    const port = probe.address().port;
    await new Promise(resolve => probe.close(resolve));
    const origin = `http://localhost:${port}`;
    Object.assign(process.env, { NODE_ENV: 'production', VW_DATA_DIR: path.join(directory, 'data'),
        VW_PORT: String(port), VW_PUBLIC_URL: origin, VW_ADMIN_IDS: '' });
    const activationSecret = randomBytes(24).toString('hex');
    const recoveryEmails = [];
    let magicElapsed = 0;
    let escapeTestRound;
    if (process.argv.includes('--ice-escape')) {
        const { IceEscapeGames } = require('../server/ice-escape-game.cjs'), start = IceEscapeGames.prototype.start;
        IceEscapeGames.prototype.start = function (...args) { escapeTestRound = start.apply(this, args); escapeTestRound.gem=escapeTestRound.pickupOn(escapeTestRound.tiles[39],'gem'); return escapeTestRound; };
    }
    if (process.argv.includes('--magic-timeout')) {
        const { MagicGames } = require('../server/magic-game.cjs');
        const start = MagicGames.prototype.start;
        MagicGames.prototype.start = function (...args) {
            const round = start.apply(this, args);
            round.now = () => Date.now() + magicElapsed;
            return round;
        };
    }
    if (process.argv.includes('--minigame-fixes')) {
        const { CoffeeRound } = require('../server/coffee-game.cjs');
        const spawn = CoffeeRound.prototype.spawn;
        CoffeeRound.prototype.spawn = function (...args) {
            spawn.apply(this,args);
            this.tickets[this.tickets.length-1].recipe=Array(5).fill('cocoa');
        };
    }
    if (process.argv.includes('--account-management') || process.argv.includes('--mobile-display')) {
        const { Accounts } = require('../server/accounts.cjs');
        const seed = new Accounts(path.join(directory, 'data', 'accounts.json'));
        const auth = await seed.register({ legalConsent: acceptedRegistrationConsent, username: 'ReleaseTest', password: 'release-test-password', birthDate: '2000-01-01' });
        const legacy = { ...seed.users.get('releasetest') }; delete legacy.profileDetailsVersion; delete legacy.birthDate;
        if (process.argv.includes('--leaderboards')) legacy.createdAt = new Date(Date.now() - 20 * 86400000).toISOString();
        seed.persistUser(legacy);
        const managed = await seed.register({ legalConsent: acceptedRegistrationConsent, username: 'ManagedTest', password: 'managed-test-password', birthDate: '2000-01-01' });
        if(process.argv.includes('--movement-menu')) await seed.register({legalConsent:acceptedRegistrationConsent,username:'MoveObserver',password:'movement-observer-password',birthDate:'2000-01-01'});
        const { Inventories } = require('../server/inventory.cjs');
        const profiles = new Inventories(path.join(directory, 'data', 'players'));
        if(process.argv.includes('--quest-seven-find')) profiles.persist(auth.user,{...profiles.load(auth.user),rankRewardsThrough:require('../shared/rank-settings.json').maxLevel});
        if(['--emoji-sheet','--sitting','--movement-menu','--dance','--jump','--cafe-hands','--background-view','--balloon-catalog'].some(flag=>process.argv.includes(flag))) profiles.persist(auth.user,{...profiles.load(auth.user),rankRewardsThrough:require('../shared/rank-settings.json').maxLevel});
        if(process.argv.includes('--rank-nine')||process.argv.includes('--rank-ten')) profiles.persist(auth.user,{...profiles.load(auth.user),rankRewardsThrough:9});
        profiles.persist(managed.user, { ...profiles.load(managed.user), currency: 456, rankingPoints: 123, superCoins: 7 });
        if(process.argv.includes('--snow-scarf')) {
            profiles.persist(auth.user,{...profiles.load(auth.user),rankingPoints:4000,rankRewardsThrough:require('../shared/rank-settings.json').maxLevel});
            profiles.acceptQuest(auth.user,'leo-before-dawn',require('../scripts/item-catalog.cjs').buildCatalog());
            Inventories.prototype.rollQuestDrop=()=>true;
        }
        if(process.argv.includes('--movement-menu')) profiles.persist(managed.user,{...profiles.load(managed.user),rankRewardsThrough:require('../shared/rank-settings.json').maxLevel});
        if (process.argv.includes('--leaderboards')) {
            profiles.persist(auth.user, { ...profiles.load(auth.user), snowBest: 100, coffeeBest: 200, magicBest: 300 });
            profiles.persist(managed.user, { ...profiles.load(managed.user), snowBest: 200, coffeeBest: 400, magicBest: 600 });
        }
        process.env.VW_ADMIN_IDS = auth.user.id;
    }
    if (process.argv.includes('--registration-recovery')) {
        require('../server/recovery-email.cjs').createRecoveryMailer = () => ({
            enabled: true, send: async message => recoveryEmails.push(message)
        });
    }
    let snowElapsed = 0;
    if (process.argv.includes('--snow-rank-up')||process.argv.includes('--snow-scarf')) {
        const { Inventories } = require('../server/inventory.cjs');
        const newProfile = Inventories.prototype.newProfile;
        Inventories.prototype.newProfile = function (user) {
            const profile = newProfile.call(this, user);
            return user.username === 'ReleaseTest' ? { ...profile, rankingPoints: 259 } : profile;
        };
        const { SnowGames } = require('../server/snow-game.cjs');
        const start = SnowGames.prototype.start;
        SnowGames.prototype.start = function (...args) {
            const round = start.apply(this, args);
            round.clock = () => round.startedAt + snowElapsed;
            round.flakes = [{ id: 0, type: 'snow', x: round.x, at: 0, speed: 200, resolved: false }];
            return round;
        };
    }
    if (process.argv.includes('--rank-rewards')) {
        const { Inventories } = require('../server/inventory.cjs');
        const original = Inventories.prototype.newProfile;
        Inventories.prototype.newProfile = function (...args) {
            const profile=original.apply(this,args);
            if(args[0].username==='ReleaseTest') {
                const maximum=require('../shared/ranks.json')[7].minPoints;
                profile.rankingPoints=process.argv.includes('--recalculated-rank') ? maximum-1 : maximum;
                profile.level=8;delete profile.rankRewardsThrough;
            }
            return profile;
        };
    }
    if (process.argv.includes('--admin-activation') || process.argv.includes('--moderation') || process.argv.includes('--beta-whitelist') || process.argv.includes('--coupons')) Object.assign(process.env, {
        VW_BOOTSTRAP_ADMIN_USERNAME: 'ReleaseTest', VW_BOOTSTRAP_ADMIN_SECRET: activationSecret
    });
    if (process.argv.includes('--jump-latency')) {
        const wallClock = Date.now;
        Date.now = () => wallClock() + 120000;
    }
    ({ io } = require('../server/index.cjs'));
    const profile = path.join(directory, 'chrome');
    browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--remote-debugging-port=0', '--window-size=1280,900', `--user-data-dir=${profile}`, 'about:blank'
    ], { windowsHide: true, stdio: 'ignore' });
    let launchError;
    browser.on('error', error => { launchError = error; });
    const debugging = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(debugging); i++) {
        if (launchError) throw launchError;
        await sleep(100);
    }
    const debugPort = fs.readFileSync(debugging, 'utf8').split('\n')[0];
    const targets = await fetch(`http://127.0.0.1:${debugPort}/json`).then(response => response.json());
    websocket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { websocket.onopen = resolve; websocket.onerror = reject; });
    let sequence = 0;
    const pending = new Map();
    websocket.onmessage = event => {
        const result = JSON.parse(event.data);
        const callback = pending.get(result.id);
        if (!callback) return;
        pending.delete(result.id);
        if (result.error) callback.reject(result.error); else callback.resolve(result.result);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++sequence; pending.set(id, { resolve, reject });
        websocket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
        const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
    };
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.releaseErrors = [];
        addEventListener('error', e => releaseErrors.push(e.message));
        addEventListener('unhandledrejection', e => releaseErrors.push(String(e.reason)));
    ` });
    const until = async expression => {
        for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await sleep(100); }
        throw new Error(`Browser condition timed out: ${expression}`);
    };
    if (process.argv.includes('--mobile-display')) {
        await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36' });
        await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    if (process.argv.includes('--native-preview') || process.argv.includes('--phone-browser')) {
        // Simulate only Capacitor's platform marker, not actual iOS execution.
        if (process.argv.includes('--native-preview')) await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.CapacitorCustomPlatform={name:'ios'};" });
        await send('Page.addScriptToEvaluateOnNewDocument', { source: `
            const nativeTestFetch=window.fetch.bind(window);
            window.fetch=(resource,options)=>{
                if(window.simulateNativeDeployment && new URL(resource,location.href).pathname==='/version.json')
                    return Promise.resolve(new Response(JSON.stringify({version:'native-hosted-deployment-test'}),{status:200}));
                return nativeTestFetch(resource,options);
            };` });
        await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' });
        await send('Emulation.setDeviceMetricsOverride', { width: process.argv.includes('--phone-browser') ? 390 : 844, height: process.argv.includes('--phone-browser') ? 844 : 390, deviceScaleFactor: 2, mobile: true });
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    await send('Page.navigate', { url: origin });
    await until('!!document.querySelector(".account-panel")');
    if (process.argv.includes('--age-direction')) {
        await until(`!document.querySelector('.loading-screen')`);
        await evaluate(`document.querySelector('[data-mode="register"]').click();document.querySelector('.registration-next').click()`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.username.value='ReleaseTest';
            f.elements.password.value=f.elements.confirm.value='release-test-password';f.elements.birthDate.value='2000-01-01';f.requestSubmit();})()`);
        await until(`document.querySelector('.account-panel').dataset.registrationStep==='3'`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');for(const name of ['documentsAccepted','guardianDeclared'])
            if(!f.elements[name].disabled)f.elements[name].checked=true;f.requestSubmit();})()`);
        await until(`!!document.querySelector('.game-chat-input')?.phaser.scene.multiplayer.socket.connected`);
        await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            s.multiplayer.addRemotePlayer('age-layout-test',{username:'AgeView',x:700,y:500,
                createdAt:new Date(Date.now()-37*86400000).toISOString(),equipped:{bodyColor:'body-color/white'}});
            s.openPlayerCard(s.multiplayer.remotePlayers.get('age-layout-test'));})()`);
        await sleep(600);
        for(const days of [37,0,1234]) {
            const result=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.multiplayer.remotePlayers.get('age-layout-test').createdAt=new Date(Date.now()-${days}*86400000).toISOString();
                s.refreshPlayerCard();const age=s.playerCard.age;
                return {text:age.text,numberLeft:age.numberLabel.x-age.numberLabel.width/2,
                    unitRight:age.unitLabel.x+age.unitLabel.width/2};})()`);
            assert.equal(result.text,days.toLocaleString('he-IL')+' ימים');
            assert.ok(result.numberLeft>result.unitRight,'Hebrew card reads numeric age first from the right');
        }
        const screenshot=await send('Page.captureScreenshot');
        fs.writeFileSync(path.join(os.tmpdir(),'igloo-age-card-fixed.png'),Buffer.from(screenshot.data,'base64'));
        await evaluate(`document.querySelector('.game-chat-input').phaser.scene.closePlayerCard(false)`);
        await evaluate(`document.querySelector('.game-chat-input').phaser.scene.children.list.find(o=>o.texture?.key==='settings-button').emit('pointerdown',{},0,0,{stopPropagation(){}})`);
        await until(`!!document.querySelector('.settings-character-age .character-age-number')`);
        assert.equal(await evaluate(`(() => {const number=document.querySelector('.settings-character-age .character-age-number').getBoundingClientRect(),
            unit=document.querySelector('.settings-character-age .character-age-unit').getBoundingClientRect();return number.left>unit.right;})()`),true);
        assert.deepEqual(await evaluate('releaseErrors'),[]);
        console.log('PASS: actual Phaser player card and DOM settings, separate number/unit, Hebrew reading order, zero and thousands, live age updates');
        await send('Browser.close').catch(()=>{});return;
    }
    if (process.argv.includes('--rank-rewards')) {
        await until(`!document.querySelector('.loading-screen')`);
        await evaluate(`document.querySelector('[data-mode="register"]').click()`);
        await evaluate(`document.querySelector('.registration-next').click()`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');
            f.elements.username.value='ReleaseTest';f.elements.password.value=f.elements.confirm.value='release-test-password';
            f.elements.birthDate.value='2000-01-01';f.requestSubmit();})()`);
        await until(`document.querySelector('.account-panel').dataset.registrationStep==='3'`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');
            for(const name of ['documentsAccepted','guardianDeclared'])if(!f.elements[name].disabled)f.elements[name].checked=true;
            f.requestSubmit();})()`);
        await until(`!!document.querySelector('.game-chat-input')`);
        await verifyRankReward();
        assert.deepEqual(await evaluate('releaseErrors'),[]);
        await send('Browser.close').catch(()=>{});return;
    }
    if (process.argv.includes('--registration-consent')) {
        await until(`!document.querySelector('.loading-screen')`);
        const { io: connect } = require('socket.io-client');
        const peer = connect(origin, { auth: { account: true }, transports: ['websocket'], reconnection: false });
        peers.push(peer); await new Promise(resolve => peer.once('connect', resolve));
        const request = data => new Promise((resolve, reject) => peer.timeout(4000).emit('auth:register', data,
            (error, result) => error ? reject(error) : resolve(result)));
        const data = { username: 'ConsentPeer', password: 'consent-test-password', birthDate: '2015-01-01' };
        assert.equal((await request(data)).ok, false, 'Direct registrations cannot omit consent');
        assert.equal((await request({ ...data, legalConsent: { ...acceptedRegistrationConsent, guardianDeclared: false } })).ok, false);
        assert.equal((await request({ ...data, legalConsent: { ...acceptedRegistrationConsent, rulesVersion: 'stale' } })).ok, false);
        await evaluate(`document.querySelector('[data-mode=register]').click()`);
        await evaluate(`document.querySelector('.registration-next').click()`);
        await until(`document.querySelector('.account-panel').dataset.registrationStep === '2'`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.username.value='ConsentUI';
            f.elements.password.value=f.elements.confirm.value='consent-ui-password';f.elements.birthDate.value='2015-01-01';
            document.querySelector('.registration-next').click();})()`);
        await until(`document.querySelector('.account-panel').dataset.registrationStep === '3'`);
        assert.deepEqual(await evaluate(`(() => {const f=document.querySelector('.account-panel form');return ['documentsAccepted','guardianDeclared'].map(n=>({checked:f.elements[n].checked,required:f.elements[n].required,disabled:f.elements[n].disabled}));})()`),
            Array.from({length:2},()=>({checked:false,required:true,disabled:false})));
        for(const kind of ['rules','privacy']) {
            await evaluate(`document.querySelector('.registration-consent [data-document=${kind}]').click()`);
            await until(`document.querySelector('.legal-document')?.open`);
            assert.equal(await evaluate(`document.querySelector('.legal-document article').textContent.includes('2026-12-26-draft.1')`),true);
            await evaluate(`document.querySelector('.legal-document-close').click()`);
            await until(`!document.querySelector('.legal-document')`);
            assert.equal(await evaluate(`document.querySelector('.account-panel form').elements.documentsAccepted.checked`),false,
                'Opening a document does not silently accept it');
        }
        await evaluate(`document.querySelector('.account-panel form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`);
        await until(`document.querySelector('.account-status').textContent.includes('לאשר')`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.documentsAccepted.checked=true;f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));})()`);
        await until(`document.querySelector('.account-status').textContent.includes('אפוטרופוס')`);
        await evaluate(`document.querySelector('.registration-back').click()`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.birthDate.value='2000-01-01';f.elements.birthDate.dispatchEvent(new Event('input'));document.querySelector('.registration-next').click();})()`);
        await until(`document.querySelector('.account-panel').dataset.registrationStep === '3'`);
        assert.equal(await evaluate(`document.querySelector('.registration-guardian').hidden`),true);
        assert.equal(await evaluate(`document.querySelector('.account-panel form').elements.guardianDeclared.required`),false);
        await evaluate(`document.querySelector('.registration-back').click()`);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.birthDate.value='2015-01-01';f.elements.birthDate.dispatchEvent(new Event('input'));document.querySelector('.registration-next').click();})()`);
        await until(`document.querySelector('.account-panel').dataset.registrationStep === '3'`);
        assert.equal(await evaluate(`document.querySelector('.account-panel form').elements.guardianDeclared.checked`),false);
        await sleep(500);
        const layout=await evaluate(`(() => {const p=document.querySelector('.account-panel').getBoundingClientRect(),c=document.querySelector('.site-page-content').getBoundingClientRect();
            return {top:p.top,bottom:p.bottom,left:p.left,right:p.right,viewportWidth:innerWidth,viewportHeight:innerHeight,fits:p.top>=c.top-1&&p.bottom<=c.bottom+1&&p.left>=-1&&p.right<=innerWidth+1};})()`);
        assert.equal(layout.fits,true,JSON.stringify(layout));
        if(process.argv.includes('--capture-consent')) {
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-consent-preview.png'),Buffer.from(capture.data,'base64'));
        }
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.guardianDeclared.checked=true;f.requestSubmit();})()`);
        await until(`!!document.querySelector('.game-chat-input')`);
        const saved=JSON.parse(fs.readFileSync(path.join(directory,'data','accounts.json'),'utf8')).users.find(u=>u.username==='ConsentUI');
        assert.equal(saved.email,undefined);assert.equal(saved.legalConsent.guardianDeclared,true);
        assert.equal(saved.legalConsent.guardianVerification,'self-declared');
        assert.ok(saved.legalConsent.acceptedAt);assert.deepEqual(await evaluate('releaseErrors'),[]);
        console.log('PASS: explicit unchecked registration approvals, linked documents, child/adult switching, server bypass rejection and saved declaration');
        await send('Browser.close').catch(()=>{});return;
    }
    if (process.argv.includes('--mobile-display')) {
        assert.equal(await evaluate('document.body.classList.contains("phone-site")'),true);
        assert.equal(await evaluate('document.body.classList.contains("mobile-world")'),false);
        assert.equal(await evaluate('document.querySelector(".account-panel").dataset.mode'),'login');
        assert.equal(await evaluate('!!document.querySelector(".mobile-play-coming")'),false);
        await evaluate('document.querySelector("[data-mode=register]").click()');
        await until('document.querySelector(".account-panel").dataset.registrationStep === "1"');
        assert.equal(await evaluate('!!document.querySelector(".mobile-landscape-notice")'),false);
        await evaluate('document.querySelector(".registration-next").click()');
        await until('document.querySelector(".account-panel").dataset.registrationStep === "2"');
        await evaluate("(() => {const f=document.querySelector('.account-panel form'); f.elements.username.value='PhonePlayer';f.elements.password.value='phone-test-password';f.elements.confirm.value='phone-test-password';f.elements.birthDate.value='2000-01-01';document.querySelector('.registration-next').click();})()");
        await until('document.querySelector(".account-panel").dataset.registrationStep === "3"');
        await evaluate("(() => {const f=document.querySelector('.account-panel form');for(const name of ['documentsAccepted','guardianDeclared'])if(!f.elements[name].disabled)f.elements[name].checked=true;})()");
        await evaluate('document.querySelector(".account-panel form").requestSubmit()');
        await until('!!document.querySelector(".game-chat-input")');
        await until('document.body.classList.contains("mobile-world-needs-landscape")');
        await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:2,mobile:true});
        await until('document.body.classList.contains("mobile-world")&&!document.body.classList.contains("mobile-world-needs-landscape")');
        assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            const panels=s.children.list.filter(o=>o.texture?.key==='chat-bar-frame');
            if(panels.length!==3||panels.some(o=>o.x-o.width/2<0||o.x+o.width/2>1280||o.height!==100))return false;
            const left=panels.find(o=>o.getData('hudPanel')==='actions'),right=panels.find(o=>o.getData('hudPanel')==='controls');
            const map=s.mapButton;
            return left.x-left.width/2>=90&&map.x+map.displayWidth/2<1280&&left.x<right.x;})()`),true,'Phone panels fit without covering the staff corner or map');
        assert.equal(await evaluate('document.body.classList.contains("native-app")'),false);
        assert.deepEqual(await evaluate('releaseErrors'),[]);
        console.log('PASS: phone browser portrait registration/login, landscape prompt and edge-to-edge game');
        await send('Browser.close').catch(()=>{});return;
    }
    if (process.argv.includes('--account-management')) {
        if(process.argv.includes('--movement-menu')) {
            await evaluate(`(() => {const f=document.querySelector('.account-panel form');f.elements.username.value='ManagedTest';f.elements.password.value='managed-test-password';f.requestSubmit();})()`);
            await until(`!!document.querySelector('.game-chat-input')?.phaser.scene.movementButton&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const coupon=s.children.list.find(o=>o.texture?.key==='coupon-button');
                return !s.registry.get('auth').user.isAdmin&&!s.sitButton&&!s.backgroundViewButton&&coupon.x<s.movementButton.x&&s.movementButton.x<s.emojiButton.x;})()`),true);
            const {io:connect}=require('socket.io-client');
            const peer=connect(origin,{auth:{account:true},transports:['websocket'],reconnection:false});peers.push(peer);
            await new Promise(resolve=>peer.once('connect',resolve));
            const auth=await new Promise((resolve,reject)=>peer.timeout(5000).emit('auth:login',{username:'MoveObserver',password:'movement-observer-password'},(error,result)=>error?reject(error):resolve(result)));
            const observer=connect(origin,{auth:{token:auth.token,room:'Game'},transports:['websocket'],reconnection:false});peers.push(observer);
            await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Observer failed to enter room')),5000);observer.once('connect_error',reject);observer.once('currentPlayers',value=>{clearTimeout(timer);resolve(value);});});
            for(const [direction,flip] of [[3,false],[6,true]]) {
                await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                    p.moveTarget=null;p.isMoving=false;p.currentDirectionFrame=${direction};p.facingLeft=${flip};p.updateAnimation(0,false);
                    s.movementButton.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
                await until(`document.querySelector('.game-chat-input').phaser.scene.movementMenu.alpha===1`);
                assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,m=s.movementMenu;
                    const choices=m.list.filter(o=>o.getData('movementChoice')!==undefined),icon=m.list.find(o=>o.texture?.key==='player-sit');
                    for(const motion of ['dance','jump']) {
                        const frame=m.list.find(o=>o.getData('movementIcon')===motion);
                        if(!frame||frame.texture.key!=='movement-frame:'+motion+':4x'||frame.angle!==0||frame.scaleX!==0.25||frame.vertexRoundMode!=='full')throw Error('Movement icon must use a captured high-density animation frame');
                        const image=frame.texture.getSourceImage();
                        if(frame.displayWidth>72||frame.displayHeight>76)throw Error('Movement frame must fit its choice without squeezing');
                        if(image.width%4||image.height%4||frame.frame.source.scaleMode!==0)throw Error('Movement frame must retain high-resolution edges and its own sampling filter');
                        if(!Number.isInteger(frame.x-frame.displayOriginX*frame.scaleX)||!Number.isInteger(frame.y-frame.displayOriginY*frame.scaleY))throw Error('Movement frame edges must align with logical pixels');
                        const pixels=image.getContext('2d').getImageData(0,0,image.width,image.height).data;
                        if(!pixels.some((v,i)=>i%4===3&&v))throw Error('Empty movement animation thumbnail');
                    }
                    if(s.textures.getTextureKeys().some(key=>key.startsWith('dance:')))throw Error('Temporary preview limb textures must be released');
                    return choices.length===3&&choices[0].getData('movementChoice')==='sit'&&choices[1].getData('movementChoice')==='dance'&&choices[2].getData('movementChoice')==='jump'&&String(icon.frame.name)==='0'&&icon.tintTopLeft===0xffffff&&Math.abs(m.x-s.movementButton.x)<.01;})()`),true);
                if(direction===3)fs.writeFileSync(path.join(os.tmpdir(),'igloo-movement-menu.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
                const visible=new Promise((resolve,reject)=>{
                    const timer=setTimeout(()=>{observer.off('playerMoved',listener);reject(Error('Missing shared seated pose'));},5000);
                    const listener=state=>{if(state.username==='ManagedTest'&&state.seated&&state.direction===direction&&state.facingLeft===flip){clearTimeout(timer);observer.off('playerMoved',listener);resolve(state);}};
                    observer.on('playerMoved',listener);
                });
                const tilePosition=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const tile=s.movementMenu.list.find(o=>o.getData('movementChoice')==='sit'),m=tile.getWorldTransformMatrix(),r=s.game.canvas.getBoundingClientRect();
                    return {x:r.left+m.tx*r.width/1280,y:r.top+m.ty*r.height/720};})()`);
                await send('Input.dispatchMouseEvent',{type:'mouseMoved',...tilePosition});
                assert.equal(await evaluate(`document.querySelector('#game-container > canvas').style.cursor`),'pointer');
                await send('Input.dispatchMouseEvent',{type:'mousePressed',...tilePosition,button:'left',clickCount:1});
                await send('Input.dispatchMouseEvent',{type:'mouseReleased',...tilePosition,button:'left',clickCount:1});
                assert.notEqual(await evaluate(`document.querySelector('#game-container > canvas').style.cursor`),'pointer','Movement selection resets the hover cursor');
                await visible;
                await until(`document.querySelector('.game-chat-input').phaser.scene.player.seated===true`);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.body.texture.key`),'player-sit');
                await until(`!document.querySelector('.game-chat-input').phaser.scene.movementMenu.visible`);
                await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;p.setMoveTarget(p.container.x+8,p.container.y);})()`);
                await until(`document.querySelector('.game-chat-input').phaser.scene.player.seated===false`);
            }
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.emojiButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                s.movementButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                if(s.emojiMenu.isOpen||!s.movementMenu.isOpen)throw Error('Movement menu must replace emoji menu');
                s.emojiButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                if(s.movementMenu.isOpen||!s.emojiMenu.isOpen)throw Error('Emoji menu must replace movement menu');})()`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: regular-player movement menu, original white sitting icon, facing preserved, room observers updated, walking stands up and popups share animation');
            await send('Browser.close').catch(()=>{});return;
        }
        await evaluate(`(() => {const f=document.querySelector('.account-panel form'); f.elements.username.value='ReleaseTest'; f.elements.password.value='release-test-password'; f.requestSubmit();})()`);
        await until('!!document.querySelector(".profile-completion-dialog")');
        assert.equal(await evaluate('!!document.querySelector(".game-chat-input")'), false);
        assert.equal(await evaluate(`(() => {const d=document.querySelector('.profile-completion-dialog'); const e=new Event('cancel',{cancelable:true}); d.dispatchEvent(e); return e.defaultPrevented;})()`), true);
        await evaluate(`(() => {const f=document.querySelector('.profile-completion-dialog form'); f.elements.birthDate.value='2026-01-01'; f.requestSubmit();})()`);
        await until('document.querySelector(".profile-completion-dialog .recovery-status").textContent.includes("מגיל 5")');
        await evaluate(`(() => {const f=document.querySelector('.profile-completion-dialog form'); f.elements.birthDate.value='2000-01-01'; f.elements.email.value=''; f.requestSubmit();})()`);
        await until('!!document.querySelector(".game-chat-input")?.phaser.scene.staffButton'); await sleep(550);
        if(process.argv.includes('--sitting')) {
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                for(const flip of [false,true]) {
                    const id='fresh-side-'+flip,equipped={shirt:'shirt/winter-sweater',pants:'pants/blue-jeans',shoes:'shoes/red-sneakers'};
                    s.multiplayer.addRemotePlayer(id,{username:'FreshSeat',x:640,y:500,direction:6,facingLeft:flip,seated:false,equipped});
                    const p=s.multiplayer.remotePlayers.get(id);
                    const check=()=>{const list=p.container.list,arm=p.clothing.seatedArm,shirt=p.clothing.sprites.get('shirt'),pants=p.clothing.sprites.get('pants');
                        if(!arm?.visible||list.indexOf(arm)!==list.indexOf(pants)+1||list.indexOf(arm)>list.indexOf(shirt))throw Error('First side sitting must place the arm immediately above pants and below the sleeve');};
                    p.seated=true;p.updateAvatar();check();
                    const first=p.container.list.indexOf(p.clothing.seatedArm);
                    p.seated=false;p.updateAvatar();p.seated=true;p.updateAvatar();check();
                    if(p.container.list.indexOf(p.clothing.seatedArm)!==first)throw Error('First and repeated sitting must use identical arm layering');
                    p.container.destroy();s.multiplayer.remotePlayers.delete(id);
                }
                return true;})()`),true);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                for(const e of document.querySelectorAll('[data-quest-action=rank-up-done]'))e.click();
                s.setVanishState(false);
                s.player.setEquipment({hair:'hair/short-hair',shirt:'shirt/winter-sweater',pants:'pants/blue-jeans',shoes:'shoes/red-sneakers'});
                s.multiplayer.addRemotePlayer('sit-view',{username:'SitView',x:740,y:540,seated:true,equipped:s.player.clothing.equipped});
                if(s.sitButton)throw Error('Temporary admin sitting button must be removed');
                s.movementButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                s.movementMenu.list.find(o=>o.getData('movementChoice')==='sit').emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.seated===true`);
            await sleep(500);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const equipment={hair:'hair/short-hair',shirt:'shirt/winter-sweater',pants:'pants/blue-jeans',shoes:'shoes/red-sneakers',hands:'hands/BlueWand'};
                s.player.setEquipment(equipment);s.multiplayer.remotePlayers.get('sit-view').clothing.setEquipment(equipment);})()`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.body.texture.key`),'player-sit');
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.remotePlayers.get('sit-view').body.texture.key`),'player-sit');
            assert.equal(await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;
                for(let i=0;i<7;i++){p.currentDirectionFrame=i;p.updateAnimation(0,false);
                    if([...p.clothing.sprites.values()].filter(s=>s.visible).length!==5)return false;
                    for(const sprite of p.clothing.sprites.values())if(sprite.visible&&!sprite.texture.key.endsWith(':seated'))return false;}
                p.currentDirectionFrame=0;p.updateAnimation(0,false);return true;})()`),true);
            const poses=await evaluate(`(() => {
                const p=document.querySelector('.game-chat-input').phaser.scene.player;
                const equipment={...p.clothing.equipped};
                const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=880;
                const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
                ctx.fillStyle='#e4f2ff';ctx.fillRect(0,0,canvas.width,canvas.height);
                const directions=[0,1,2,3,4,5,6,6];
                for(let row=0;row<4;row++)for(let column=0;column<8;column++) {
                    p.setEquipment({...equipment,shirt:row>=2?'shirt/black-shirt':equipment.shirt,hands:row>=2?null:equipment.hands,shoes:row%2===0?row===2?'shoes/gray-shoes':equipment.shoes:null});
                    p.currentDirectionFrame=directions[column];p.facingLeft=column===7;p.updateAnimation(0,false);
                    if(p.body.isCropped)throw Error('Sitting must never crop the authored body');
                    if([0,2,3].includes(directions[column])) {
                        const knees=p.clothing.seatedKnees;
                        if(!knees?.visible||p.container.list.indexOf(knees)<p.container.list.indexOf(p.clothing.sprites.get('shirt')))throw Error('Front knees must cover the shirt');
                        if(row%2===0&&p.container.list.indexOf(p.clothing.sprites.get('shoes'))<p.container.list.indexOf(knees))throw Error('Soles must remain in front of the knees');
                    } else if(p.clothing.seatedKnees?.visible)throw Error('Front knees must hide in other directions');
                    if(directions[column]===6) {
                        const arm=p.clothing.seatedArm;
                        if(!arm?.visible||p.container.list.indexOf(arm)<p.container.list.indexOf(p.clothing.sprites.get('pants'))||p.container.list.indexOf(arm)>p.container.list.indexOf(p.clothing.sprites.get('shirt')))throw Error('Side arm must cover trousers and stay below the sleeve');
                        if(arm.flipX!==p.body.flipX)throw Error('Side arm must mirror with the body');
                        if(row%2===0) {
                            const shoe=p.clothing.sprites.get('shoes');
                            if(Math.abs(shoe.x-p.body.x-(p.facingLeft?-2:2)*p.clothing.scale)>.001)throw Error('Side shoes must sit two pixels outward');
                        }
                    }
                    if(row%2===0&&p.container.list.indexOf(p.clothing.sprites.get('shoes'))<p.container.list.indexOf(p.clothing.sprites.get('shirt')))throw Error('Seated shoes must be in front of the shirt');
                    const cx=column*128+64,baseline=row*220+165;
                    ctx.fillStyle='#27475e';ctx.font='12px Arial';ctx.fillText('dir '+directions[column]+(column===7?' flipped':'')+(row%2?' bare':''),column*128+5,row*220+20);
                    const garments=new Set([p.body,p.clothing.seatedArm,p.clothing.seatedKnees,p.clothing.seatedLegPants,...p.clothing.sprites.values()]);
                    for(const sprite of p.container.list) {
                        if(!garments.has(sprite)||!sprite.visible)continue;
                        const f=sprite.frame,source=sprite.texture.getSourceImage();
                        const height=sprite===p.body&&sprite.isCropped?65:f.cutHeight;
                        ctx.save();ctx.translate(cx+sprite.x*2,baseline+sprite.y*2);
                        if(sprite.flipX)ctx.scale(-1,1);
                        ctx.drawImage(source,f.cutX,f.cutY,f.cutWidth,height,-f.cutWidth*sprite.originX*2,-f.cutHeight*sprite.originY*2,f.cutWidth*2,height*2);ctx.restore();
                    }
                }
                p.setEquipment(equipment);p.currentDirectionFrame=0;p.facingLeft=false;p.updateAnimation(0,false);
                return canvas.toDataURL('image/png').split(',')[1];})()`);
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-sitting-poses.png'),Buffer.from(poses,'base64'));
            assert.equal(await evaluate(`(() => {
                const p=document.querySelector('.game-chat-input').phaser.scene.player;
                const equipped={...p.clothing.equipped};
                const pixels=sprite=>{const image=sprite.texture.getSourceImage(),c=document.createElement('canvas');
                    c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
                    return {width:c.width,data:ctx.getImageData(0,0,c.width,c.height).data};};
                for(const [id,expected] of [
                    ['shoes/red-sneakers',[172,50,50]],['shoes/red-sneakers--blue',[50,91,172]],
                    ['shoes/red-sneakers--black',[48,53,65]],['shoes/gray-shoes',[105,105,105]]]) {
                    p.setEquipment({...equipped,shoes:id});p.currentDirectionFrame=0;p.updateAnimation(0,false);
                    const shoe=pixels(p.clothing.sprites.get('shoes'));
                    const rgb=y=>Array.from(shoe.data.slice((y*shoe.width+24)*4,(y*shoe.width+24)*4+3));
                    if(JSON.stringify(rgb(61))!==JSON.stringify(expected))throw Error('Wrong sole colour: '+id+' '+rgb(61));
                    if(!rgb(62).every((channel,i)=>channel<expected[i]))throw Error('Sole tread must be visible');
                }
                for(const id of ['shoes/gray-shoes','shoes/red-sneakers'])for(const direction of [2,3]) {
                    p.setEquipment({...equipped,shoes:id});p.currentDirectionFrame=direction;p.updateAnimation(0,false);
                    const shoe=pixels(p.clothing.sprites.get('shoes'));
                    const centres=direction===2?[16,30]:[29,43];
                    for(const x of centres)for(let y=59;y<=68;y++) {
                        if(!shoe.data[(y*shoe.width+direction*64+x)*4+3])throw Error('Both gray shoes and sneakers must fit their full diagonal toe height');
                    }
                }
                for(const id of ['shoes/gray-shoes','shoes/red-sneakers'])for(const direction of [4,5]) {
                    p.setEquipment({...equipped,shoes:id});p.currentDirectionFrame=direction;p.updateAnimation(0,false);
                    const shoe=pixels(p.clothing.sprites.get('shoes')),pants=pixels(p.clothing.sprites.get('pants')),skin=pixels(p.body);
                    let toePixels=0;
                    for(let y=65;y<=69;y++)for(let x=0;x<64;x++) {
                        const index=(y*shoe.width+direction*64+x)*4;
                        if(shoe.data[index+3]) {
                            if(!(direction===4?x>=42&&x<=43:x>=12&&x<=13))throw Error('Rear-diagonal shoe must not form a long strip under the player');
                            toePixels++;
                        }
                        if(skin.data[index+3]&&skin.data[index]>200&&skin.data[index+1]>200&&skin.data[index+2]>200&&!shoe.data[index+3]&&!pants.data[index+3])throw Error('Rear-diagonal trousers must cover the full folded legs');
                    }
                    if(!toePixels)throw Error('Small outer shoe tip must remain visible');
                }
                p.setEquipment(equipped);p.currentDirectionFrame=6;p.updateAnimation(0,false);
                const body=pixels(p.body),pants=pixels(p.clothing.sprites.get('pants')),shoes=pixels(p.clothing.sprites.get('shoes'));
                for(let y=59;y<=69;y++)for(let x=19;x<=40;x++) {
                    if(!body.data[(y*body.width+384+x)*4+3])continue;
                    if(x<=34&&!pants.data[(y*pants.width+384+x)*4+3])throw Error('Side trouser pinhole at '+x+','+y);
                    if(x>=31&&!shoes.data[(y*shoes.width+384+x)*4+3])throw Error('Side shoe gap at '+x+','+y);
                }
                for(const trousers of [null,equipped.pants]) {
                    p.setEquipment({...equipped,pants:trousers,shoes:null,shirt:'shirt/black-shirt'});
                    p.currentDirectionFrame=0;p.body.setTint(0x8ac8df);p.updateAnimation(0,false);
                    if(p.clothing.seatedKnees.tintTopLeft!==p.body.tintTopLeft)throw Error('Knee and centre skin must match body colour');
                    const skin=pixels(p.clothing.seatedKnees),original=pixels(p.body);
                    for(const [x,y] of [[31,59],[32,59],[32,60],[32,61],[33,59]]) {
                        if(skin.data[(y*skin.width+x)*4+3])throw Error('Knee skin must not create holes inside the shirt');
                    }
                    for(let y=62;y<=65;y++) {
                        const index=(y*skin.width+32)*4,bodyIndex=(y*original.width+32)*4;
                        if(JSON.stringify(Array.from(skin.data.slice(index,index+4)))!==JSON.stringify(Array.from(original.data.slice(bodyIndex,bodyIndex+4))))throw Error('Centre strip must preserve the authored skin and outline');
                    }
                    if(Boolean(p.clothing.seatedLegPants.visible)!==Boolean(trousers))throw Error('No trousers must leave body-coloured skin');
                    if(trousers) {
                        const inner=pixels(p.clothing.seatedLegPants);
                        for(let y=62;y<=64;y++) {
                            if(!inner.data[(y*inner.width+32)*4+3])throw Error('Missing central trouser colour');
                            for(const x of [31,33])if(inner.data[(y*inner.width+x)*4+3])throw Error('Central trousers must not cover the inner knee outlines');
                        }
                    }
                }
                for(const trousers of [null,equipped.pants])for(const direction of [2,3]) {
                    p.setEquipment({...equipped,pants:trousers,shoes:null,shirt:'shirt/black-shirt'});
                    p.currentDirectionFrame=direction;p.updateAnimation(0,false);
                    const skin=pixels(p.clothing.seatedKnees);
                    const shirt=pixels(p.clothing.sprites.get('shirt'));
                    const points=direction===2?[[18,61],[30,61],[35,67]]:[[41,61],[28,61],[24,67]];
                    for(const [x,y] of points) {
                        if(!skin.data[(y*skin.width+direction*64+x)*4+3])throw Error('Both diagonal knees and the distant thigh must cover the shirt');
                        if(shirt.data[(y*shirt.width+direction*64+x)*4+3])throw Error('Shirt must be cut behind both diagonal legs');
                    }
                    const footX=direction===2?29:30;
                    for(let y=60;y<=69;y++) {
                        if(!skin.data[(y*skin.width+direction*64+footX)*4+3])throw Error('Bare diagonal foot must keep its original body shape');
                        if(shirt.data[(y*shirt.width+direction*64+footX)*4+3])throw Error('Shirt must stay behind the deeper foot');
                    }
                    const original=pixels(p.body);
                    for(let y=0;y<78;y++)for(let x=0;x<64;x++) {
                        const index=(y*skin.width+direction*64+x)*4;
                        if(skin.data[index+3]&&JSON.stringify(Array.from(skin.data.slice(index,index+4)))!==JSON.stringify(Array.from(original.data.slice(index,index+4))))throw Error('Foreground legs must be exact original body pixels');
                        if(y>=70&&skin.data[index+3])throw Error('Sitting must not extend the original body downward');
                    }
                    if(trousers) {
                        const clothed=pixels(p.clothing.seatedLegPants),x=direction===2?35:24;
                        for(let y=59;y<=64;y++)if(!clothed.data[(y*clothed.width+direction*64+x)*4+3])throw Error('Distant thigh must stay clothed above the shirt');
                        for(let y=60;y<=69;y++)if(clothed.data[(y*clothed.width+direction*64+footX)*4+3])throw Error('Bare toe must be visible through the full trouser cuff height');
                        for(let y=60;y<=68;y++) {
                            const widths=(direction===2?[[13,23],[24,43]]:[[36,46],[16,35]]).map(([left,right])=>{
                                let count=0;
                                for(let x=left;x<=right;x++) {
                                    const index=(y*skin.width+direction*64+x)*4;
                                    if(skin.data[index+3]&&skin.data[index]>200&&skin.data[index+1]>200&&skin.data[index+2]>200&&!clothed.data[index+3])count++;
                                }
                                return count;
                            });
                            if(widths[0]!==4||widths[1]!==4)throw Error('Both bare foot squares must have matching widths: direction '+direction+' row '+y+' widths '+widths);
                        }
                    }
                }
                p.setEquipment(equipped);p.currentDirectionFrame=0;p.updateAnimation(0,false);return true;
            })()`),true);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.player.container.setScale(3);})()`);
            await sleep(200);
            const shot=await send('Page.captureScreenshot',{format:'png'});
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-sitting.png'),Buffer.from(shot.data,'base64'));
            await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;p.setMoveTarget(p.container.x+20,p.container.y);})()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.seated===false`);
            assert.equal(await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;p.updateAnimation(0,false);
                return !p.body.isCropped&&!p.clothing.seatedArm?.visible&&!p.clothing.seatedKnees?.visible&&!p.clothing.seatedLegPants?.visible&&p.body.texture.key==='player'&&p.container.list.indexOf(p.clothing.sprites.get('shoes'))<p.container.list.indexOf(p.clothing.sprites.get('shirt'));})()`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: authored sitting texture, remote pose, all seven clothing directions and standing on movement');
            return;
        }
        if(process.argv.includes('--rank-nine')||process.argv.includes('--rank-ten')) {
            await until(`!!document.querySelector('.rank-up-screen')`);
            assert.equal(await evaluate(`document.querySelector('.rank-up-screen').classList.contains('rank-up-gold-frost')`),true);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').level`),10);
            assert.ok((await evaluate(`document.querySelector('.rank-reward-coins').textContent`)).includes('300'));
            assert.equal(await evaluate(`document.querySelectorAll('.rank-reward-supercoins .super-coin-effect').length`),1);
            assert.equal(await evaluate(`!!document.querySelector('.rank-up-gold-shine')?.style.maskImage`),true);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').superCoins`),1);
            assert.equal(await evaluate(`document.querySelector('.rank-up-new').width`),69);
            assert.equal(await evaluate(`document.querySelector('.rank-up-new').height`),72);
            assert.equal(await evaluate(`document.querySelector('.rank-up-old').width`),56);
            await sleep(1700);
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-rank-ten-reward.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            await evaluate(`document.querySelector('[data-quest-action=rank-up-done]').click()`);
            await until(`!document.querySelector('.rank-up-screen')`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.openInventory()`);
            const inventoryBadge=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const badge=s.inventoryWindow.list.find(o=>o.getData('rankLevel')===10);
                return {texture:badge.texture.key,frame:badge.frame.name,ratio:badge.displayWidth/badge.displayHeight};})()`);
            assert.equal(inventoryBadge.texture,'levels-symbols2');assert.equal(String(inventoryBadge.frame),'1');
            assert.ok(Math.abs(inventoryBadge.ratio-69/72)<.00001);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.inventoryWindow.destroy();s.inventoryWindow=null;
                s.multiplayer.addRemotePlayer('rank-nine-view',{username:'RankNine',level:9,x:700,y:500,equipped:{bodyColor:'body-color/white'}});
                s.openPlayerCard(s.multiplayer.remotePlayers.get('rank-nine-view'));})()`);
            for(const level of [10,9,8,9,10]) {
                const badge=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    s.multiplayer.remotePlayers.get('rank-nine-view').level=${level};s.refreshPlayerCard();
                    const b=s.playerCard.levelBadge,v=b.getData('rankViewport');
                    s.events.emit('update',s.time.now);s.events.emit('prerender');
                    const aura=s.playerCard.panel.list.find(o=>o.getData('rankAuraLevel')===${level});
                    const shine=s.playerCard.panel.list.find(o=>o.getData('rankShine'));
                    return {texture:b.texture.key,frame:b.frame.name,ratio:v.width/v.height,level:b.getData('rankLevel'),base:b.getData('rankBaseScale'),size:b.getData('rankBadgeSize'),aura:aura?.getData('rankAuraStyle'),shine:shine?.visible,shineAligned:!shine?.visible||shine.scaleX===b.scaleX&&shine.x===b.x&&shine.y===b.y};})()`);
                assert.equal(badge.texture,level>=9?'levels-symbols2':'levels-symbols');
                assert.equal(String(badge.frame),String(level>=9?level-9:level-1));assert.equal(badge.level,level);
                assert.ok(Math.abs(badge.ratio-(level===10?69/72:level===9?56/58:1))<.00001);
                assert.equal(badge.aura,level===10?'gold-frost':level===9?'lava':'standard');
                assert.equal(badge.shine,level===10);assert.equal(badge.shineAligned,true);
                if(level===9)assert.ok(Math.abs(badge.base-badge.size*48/50*1.25/54)<.00001,'Rank-nine visible scale must remain identical to the old atlas');
                const tooltip=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,b=s.playerCard.levelBadge;
                    b.emit('pointerover',{x:600,y:500});const tip=s.children.list.find(o=>o.getData('buttonTooltip')&&o.visible);
                    if(tip.list.length!==1||tip.list[0].type!=='Text')throw Error('Tooltip background must be transparent');
                    b.emit('pointerdown',{x:600,y:500},0,0,{stopPropagation(){}});
                    if(!tip.visible)throw Error('Clicking rank must keep tooltip visible');
                    const label=tip.list.find(o=>typeof o.text==='string');const result=label.text;b.emit('pointerout');return result;})()`);
                assert.equal(tooltip,'דרגה '+level);
            }
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-rank-ten-card.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            for(const key of ['trade-symbol','report-button']) {
                const transparent=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const b=s.playerCard.panel.list.find(o=>o.texture?.key===${JSON.stringify(key)});b.emit('pointerover',{x:600,y:500});
                    const tip=s.children.list.find(o=>o.getData('buttonTooltip')&&o.visible);const result=tip.list.length===1&&tip.list[0].type==='Text';
                    b.emit('pointerout');return result;})()`);
                assert.equal(transparent,true);
            }
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.closePlayerCard(false);
                s.showClickMarker(s.fountain.x,s.fountain.y);const m=s.children.list.find(o=>o.getData('worldClickMarker'));
                return m.depth>s.fountain.depth&&m.depth>1000;})()`),true);
            await sleep(500);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.children.list.some(o=>o.getData('worldClickMarker'))`),false);
            await sleep(350);assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: rank ten, 300 coins + one super coin, gold/frost aura, new atlas frames, unchanged rank-nine scale, inventory and live player cards');
            await send('Browser.close').catch(()=>{});return;
        }
        if(process.argv.includes('--quest-seven-find')) {
            const chain=require('../shared/resident-quests.json').find(q=>q.id==='limit-star-pages');
            const spots=require('../shared/quest-find-spots.json');
            const travel=async room=>{
                const current=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.sys.settings.key`);
                if(current===room)return;
                await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start(${JSON.stringify(room)},{fromMap:true})`);
                await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key===${JSON.stringify(room)}&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
                await sleep(450);
            };
            await travel('IglooInterior');
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:accept',{chainId:'limit-star-pages'})`);
            for(const step of chain.steps) {
                const spot=spots.find(spot=>spot.id===step.findSpot);await travel(spot.room);
                await until(`document.querySelector('.game-chat-input').phaser.scene.children.list.some(o=>o.getData('spotId')===${JSON.stringify(spot.id)})`);
                const click=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const marker=s.children.list.find(o=>o.getData('spotId')===${JSON.stringify(spot.id)}),r=s.game.canvas.getBoundingClientRect();
                    return {x:r.left+marker.x*r.width/1280,y:r.top+(marker.y-2)*r.height/720};})()`);
                await send('Input.dispatchMouseEvent',{type:'mousePressed',...click,button:'left',clickCount:1});
                await send('Input.dispatchMouseEvent',{type:'mouseReleased',...click,button:'left',clickCount:1});
                await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['limit-star-pages'].steps.find(s=>s.id===${JSON.stringify(step.id)}).ready`);
                await travel('IglooInterior');
                await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:claim',{chainId:'limit-star-pages',stepId:${JSON.stringify(step.id)}})`);
                await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['limit-star-pages'].claimedIds.includes(${JSON.stringify(step.id)})`);
            }
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['limit-star-pages'].completed`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: all seven hidden seals receive real mouse clicks, walking reaches every marker, room returns and stage claims complete the atlas chain');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--quest-expansion')) {
            const inventory=await evaluate(`Object.values(document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests).filter(q=>q.release==='island-quests').length`);
            assert.equal(inventory,22);
            const travel=async(room)=>{
                await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start(${JSON.stringify(room)},{fromMap:true})`);
                await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key===${JSON.stringify(room)}&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
                await sleep(450);
            };
            for(const [room,id,quest] of [['IglooCenter','cryo','cryo-first-notes'],['IglooInterior','limit','limit-first-alignment']]) {
                await travel(room);
                await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get(${JSON.stringify(id)}).openDialogue()`);
                await until(`!!document.querySelector('[data-quest-id="${quest}"]')`);
                await evaluate(`document.querySelector('[data-quest-id="${quest}"]').click()`);
                await until(`!!document.querySelector('.quest-conversation-screen .quest-story')`);
                assert.ok((await evaluate(`document.querySelector('.quest-conversation-screen .quest-story').textContent`)).length>50);
                await evaluate(`document.querySelector('.quest-conversation-screen [data-quest-action="accept"]').click()`);
                await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['${quest}'].started`);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),false);
                await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get(${JSON.stringify(id)}).closeDialogue(false)`);
                await until(`!document.querySelector('.quest-conversation-screen')`);
            }
            await travel('Shop');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('rani').openDialogue()`);
            await until(`!!document.querySelector('[data-quest-id="rani-blue-label"]')`);
            await evaluate(`document.querySelector('[data-quest-id="rani-blue-label"]').click()`);
            await until(`!!document.querySelector('.quest-conversation-screen [data-quest-action="accept"]')`);
            await evaluate(`document.querySelector('.quest-conversation-screen [data-quest-action="accept"]').click()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['rani-blue-label'].started`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('rani').closeDialogue(false)`);
            await until(`!document.querySelector('.quest-conversation-screen')`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.children.list.some(o=>o.getData('spotId')==='label-shop')`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;const item=s.children.list.find(o=>o.getData('spotId')==='label-shop');item.list.at(-1).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['rani-blue-label'].steps[0].ready`);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.children.list.some(o=>o.getData('spotId')==='label-shop')`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('rani').openDialogue()`);
            await until(`!!document.querySelector('[data-quest-id="rani-blue-label"].is-ready')`);
            assert.equal(await evaluate(`document.querySelector('.resident-quest-list .quest-entry').dataset.questId`),'rani-blue-label');
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.residents.get('rani').closeDialogue(false)`);
            await until(`!document.querySelector('.resident-screen')`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:accept',{chainId:'rani-runaway-spool'}).then(()=>{window.spoolTestAccepted=true;})`);
            await until(`window.spoolTestAccepted&&document.querySelector('.game-chat-input').phaser.scene.children.list.some(o=>o.getData('spotId')==='spool-shop')`);
            const spoolPoint=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const item=s.children.list.find(o=>o.getData('spotId')==='spool-shop');
                const buckets=s.colorBuckets.getBounds();
                if(item.x-14<=buckets.right)throw Error('Spool overlaps color buckets');
                const r=s.game.canvas.getBoundingClientRect();return {x:r.left+item.x*r.width/s.scale.width,y:r.top+(item.y-2)*r.height/s.scale.height};})()`);
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',...spoolPoint});
            await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...spoolPoint});
            await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...spoolPoint});
            await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['rani-runaway-spool'].steps[0].ready`);
            assert.equal(await evaluate(`Boolean(document.querySelector('.game-chat-input').phaser.scene.catalogOpen)`),false,'Real clicks collect the spool instead of opening the color shop');
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: 22 browser-visible quest chains, Cryo/Limit dialogues, modal input lock, clickable find-and-walk object and completed-stage priority');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--world-map')) {
            const openMap=async()=>{
                await until(`!!document.querySelector('.game-chat-input')?.phaser.scene.mapButton&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
                await until(`!document.querySelector('.loading-screen')`);
                await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.mapButton.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
                await until(`!!document.querySelector('.world-map-stage')`);await sleep(420);
            };
            await openMap();
            await until(`[...document.querySelectorAll('.world-map-stage img')].every(i=>i.complete&&i.naturalWidth>0)`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),false);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.chatInput.visible`),false);
            assert.equal(await evaluate(`document.querySelectorAll('.world-map-hotspot').length`),8);
            assert.deepEqual(await evaluate(`[...document.querySelector('.world-map-stage').children].map(e=>e.className)`),['world-map-sea','world-map-atmosphere','world-map-floating-island','world-map-waterline','world-map-ship','world-map-border','world-map-tooltip']);
            assert.ok(await evaluate(`(() => {const e=document.querySelector('.world-map-border'),s=getComputedStyle(e);return e.naturalWidth===617&&e.naturalHeight===368&&s.pointerEvents==='none'&&s.animationName==='none'&&Number(s.zIndex)>Number(getComputedStyle(document.querySelector('.world-map-ship')).zIndex);})()`),'Original map border sits above the artwork without blocking destination clicks');
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.world-map-floating-island')).animationName`),'world-map-island-float');
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.world-map-sea')).animationName`),'none');
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.world-map-waterline')).animationName`),'none');
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.world-map-ship')).animationName`),'world-map-ship-float');
            assert.ok(await evaluate(`[document.querySelector('.world-map-floating-island'),document.querySelector('.world-map-pointer img'),document.querySelector('.world-map-ship')].every(e=>getComputedStyle(e).animationTimingFunction.startsWith('steps('))`),'Island, pointer and ship move in pixel steps');
            assert.ok(await evaluate(`(() => {const i=document.querySelector('.world-map-ship'),s=document.querySelector('.world-map-stage').getBoundingClientRect(),r=i.getBoundingClientRect();return i.naturalWidth===617&&i.naturalHeight===368&&Math.abs(r.left-s.left)<1&&Math.abs(r.width-s.width)<1;})()`),'Full-sized ship layer preserves its drawn placement');
            assert.ok(await evaluate(`(() => {const c=document.querySelector('.world-map-atmosphere'),ctx=c.getContext('2d');return ctx.getImageData(0,0,617,65).data.some((v,i)=>i%4===3&&v>0)&&ctx.getImageData(0,70,617,298).data.some((v,i)=>i%4===3&&v>0);})()`),'Clouds and water effects both render');
            await evaluate(`window.mapAtmosphereBefore=[...document.querySelector('.world-map-atmosphere').getContext('2d').getImageData(0,0,617,368).data]`);
            await sleep(200);
            assert.ok(await evaluate(`document.querySelector('.world-map-atmosphere').getContext('2d').getImageData(0,0,617,368).data.some((v,i)=>v!==mapAtmosphereBefore[i])`),'Water shimmer evolves while the background artwork stays fixed');
            assert.equal(await evaluate(`document.querySelector('.world-map-pointer').dataset.room`),'Game');
            for(const [region,x,y] of [['mountains',137,113],['camp',420,143],['harbor',530,145]]) {
                const point=await evaluate(`(() => {const r=document.querySelector('.world-map-floating-island').getBoundingClientRect();return {x:r.left+r.width*${x}/617,y:r.top+r.height*${y}/368};})()`);
                await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
                await until(`!document.querySelector('.world-map-tooltip').hidden&&document.querySelector('.world-map-tooltip').textContent.includes('בקרוב')`);
                assert.equal(await evaluate(`document.querySelector('.world-map-tooltip').textContent`),'בקרוב...');
                assert.ok(await evaluate(`(() => {const s=getComputedStyle(document.querySelector('.world-map-tooltip'));return parseFloat(s.fontSize)<=13&&s.borderImageSource==='none';})()`),'Tooltip is compact and has no image-frame white corners');
                const tipPosition=await evaluate(`(() => {const e=document.querySelector('.world-map-tooltip');return {left:e.style.left,top:e.style.top};})()`);
                await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
                await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
                assert.deepEqual(await evaluate(`(() => {const e=document.querySelector('.world-map-tooltip');return {left:e.style.left,top:e.style.top};})()`),tipPosition,'Clicking an unavailable area keeps the tooltip at the pointer instead of snapping to the area center');
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.sys.settings.key`),'Game');
            }
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-world-map.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            for(const [width,height] of [[1280,900],[844,390]]) {
                await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(250);
                assert.ok(await evaluate(`(() => {const d=document.querySelector('.world-map-dialogue').getBoundingClientRect(),s=document.querySelector('.world-map-stage');return d.top>=0&&d.bottom<=innerHeight&&d.left>=0&&d.right<=innerWidth&&s.scrollWidth<=s.clientWidth+1;})()`),'Map fits the screen without scrolling');
            }
            await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
            await evaluate(`document.querySelector('.world-map-screen .resident-close').click()`);
            await until(`!document.querySelector('.world-map-screen')&&!document.querySelector('.game-chat-input').phaser.scene.mapModal`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),true);
            const targets=[['Shop',224,235],['Cafe',343,235],['Game',283,274],['IglooCenter',250,168],['IglooInterior',285,132],['Game',283,274]];
            for(const [room,x,y] of targets) {
                await openMap();
                const current=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.sys.settings.key`);
                const previousSocket=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.id`);
                assert.equal(await evaluate(`document.querySelector('.world-map-pointer').dataset.room`),current);
                assert.equal(await evaluate(`document.querySelector('.world-map-hotspot[data-room="${current}"]').getAttribute('aria-disabled')`),'true');
                await evaluate(`document.querySelector('.world-map-hotspot[data-room="${current}"]').click()`);
                assert.equal(await evaluate(`!!document.querySelector('.world-map-screen')`),true,'Current location does not teleport or close the map');
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.id`),previousSocket);
                const point=await evaluate(`(() => {const r=document.querySelector('.world-map-floating-island').getBoundingClientRect();return {x:r.left+r.width*${x}/617,y:r.top+r.height*${y}/368};})()`);
                await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
                await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
                await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
                assert.equal(await evaluate(`!!document.querySelector('.world-map-screen')`),false,'Selecting a destination removes the map immediately without a close animation');
                await until(`!document.querySelector('.world-map-screen')&&document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='${room}'&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.id!==${JSON.stringify(previousSocket)}`);
                await until(`!document.querySelector('.loading-screen')`);
                const position=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;return {x:s.player.container.x,y:s.player.container.y};})()`);
                if(room==='Game')assert.deepEqual(position,{x:1280*.58,y:360},'Map travel uses the default room spawn, not a previous doorway');
            }
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;window.mapAdminAuth=s.registry.get('auth');s.registry.set('auth',{...mapAdminAuth,user:{...mapAdminAuth.user,isAdmin:false}});})()`);
            await openMap();
            for(const region of ['heart','igloo']) {
                assert.equal(await evaluate(`document.querySelector('.world-map-hotspot[data-region="${region}"]').getAttribute('aria-disabled')`),'true');
                await evaluate(`document.querySelector('.world-map-hotspot[data-region="${region}"]').click()`);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.sys.settings.key`),'Game');
            }
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.set('auth',mapAdminAuth);document.querySelector('.world-map-screen .resident-close').click()`);
            await until(`!document.querySelector('.world-map-screen')`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: map artwork/layer order, island animation, markers, unavailable regions, viewport fit, all room teleports/default spawns, permission guards and modal cleanup');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--ice-escape')) {
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('IglooCenter')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='IglooCenter'&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('inventory:equip',{itemId:'hands/BlueWand',equip:true})`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                window.escapeWorldPosition={x:s.player.container.x,y:s.player.container.y};
                const original=s.multiplayer.requestInventory.bind(s.multiplayer);
                s.multiplayer.requestInventory=async(...args)=>{const result=await original(...args);if(args[0].startsWith('escape:')&&result.state)window.escapeTestState=result.state;return result;};
                s.multiplayer.socket.on('escape:update',state=>window.escapeTestState=state);
                const art=s.escapeGameEntry.list.find(child=>child.texture?.key==='ice-escape-entry');
                window.escapeEntryInfo={usingImage:art.texture.getSourceImage() instanceof HTMLImageElement,width:art.frame.cutWidth,height:art.frame.cutHeight,originalSize:art.displayWidth===art.frame.cutWidth&&art.displayHeight===art.frame.cutHeight,sparkles:s.escapeGameEntry.iceSparkles.getData('iceSparkleCount'),interactive:!!art.input};
                s.escapeGameEntry.list.find(child=>child.input).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`!!document.querySelector('.escape-intro')`);
            const escapeArt=fs.readFileSync(path.join(__dirname,'../public/assets/enviroment/Ice-escape.png'));
            assert.deepEqual(await evaluate('escapeEntryInfo'),{usingImage:true,width:escapeArt.readUInt32BE(16),height:escapeArt.readUInt32BE(20),originalSize:true,sparkles:6,interactive:true},'New ice entry uses the original image dimensions with icy sparkles and a clickable silhouette');
            assert.ok(await evaluate(`(() => {const b=document.querySelector('.escape-dialogue .minigame-leaderboard-button'),r=b.getBoundingClientRect(),d=b.closest('.escape-message-card').getBoundingClientRect();return b.querySelector('img').src.endsWith('/leaderboardButton.png')&&!b.hidden&&r.left>=d.left&&r.left<d.left+30&&r.top>=d.top&&r.top<d.top+30;})()`),'Artwork button sits in the opening instructions card upper-left corner');
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),false);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.chatInput.visible`),false);
            await evaluate(`document.querySelector('.escape-dialogue .minigame-leaderboard-button').click()`);
            await until(`document.querySelector('.leaderboard-game')?.textContent==='אייס אסקייפ'`);
            await until(`document.querySelector('.leaderboard-status').textContent.includes('עדיין אין')`);
            await evaluate(`document.querySelector('.leaderboard-screen .resident-close').click()`);await until(`!document.querySelector('.leaderboard-screen')`);
            await evaluate(`document.querySelector('.escape-play').click()`);
            await until(`window.escapeTestState?.phase==='playing'&&document.querySelector('.escape-message').hidden`);
            await until(`document.querySelector('.escape-dialogue .minigame-leaderboard-button').hidden`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.minigame==='ice-escape'`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,socket=s.multiplayer.socket;
                window.escapeOriginalEmit=socket.emit;window.escapeHeldInputs=[];
                window.escapeImmediateStart=s.escapeGame.displayedPosition;
                socket.emit=function(name,...args){if(name==='escape:input'){escapeHeldInputs.push(args[0]);return this;}return escapeOriginalEmit.call(this,name,...args);};})()`);
            await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
            await sleep(55);
            assert.ok(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.escapeGame.displayedPosition.x>escapeImmediateStart.x+3`),'Displayed movement starts without waiting for a server response');
            assert.equal(await evaluate('escapeTestState.player.x'),380,'Server has not received held packets yet');
            await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
            await evaluate(`(() => {const socket=document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket;socket.emit=escapeOriginalEmit;const latest=escapeHeldInputs.at(-1);if(latest)socket.emit('escape:input',latest);})()`);
            await sleep(160);
            await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
            await until(`escapeTestState.player.x>428&&escapeTestState.gemsCollected===1`);
            await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
            await until(`escapeTestState.player.vx===0`);
            assert.deepEqual(await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player.container;return {x:p.x,y:p.y};})()`),await evaluate('escapeWorldPosition'),'Minigame arrows never move the world avatar');
            assert.ok(await evaluate(`escapeTestState.tiles.filter(t=>t.breakAt!==null).length>=2`),'Walking cracks the tiles that were crossed');
            const stopped=await evaluate('escapeTestState.player.x');await sleep(150);
            assert.ok(Math.abs(await evaluate('escapeTestState.player.x')-stopped)<1,'Releasing the arrow stops movement');
            escapeTestRound.speedPickup={...escapeTestRound.pickupOn(escapeTestRound.tileAt(escapeTestRound.player.x,escapeTestRound.player.y),'speed'),x:escapeTestRound.player.x,y:escapeTestRound.player.y,until:escapeTestRound.elapsed+1000};
            await until(`escapeTestState.speedBoost>0`);
            assert.ok(await evaluate('escapeTestState.player.speed>200&&escapeTestState.player.speed<215'),'Collected speed pickup gives the stronger boost');
            assert.equal(await evaluate(`document.querySelectorAll('.escape-banner,.escape-time,.escape-delay,.escape-hud .coffee-metric-caption').length`),0,'Gameplay has only numeric score, without labels, timers or bonus messages');
            await until(`escapeTestState.elapsed>=3100`);
            assert.equal(await evaluate('escapeTestState.score'),45,'Survival time does not add points');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-ice-escape.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            for(const [width,height] of [[1280,900],[844,390]]) {
                await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(250);
                assert.ok(await evaluate(`(() => {const r=document.querySelector('.escape-stage').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;})()`),'IceEscape arena fits the screen');
            }
            await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
            await evaluate(`document.querySelector('.escape-game-screen .resident-close').click()`);
            await until(`escapeTestState.phase==='finished'&&!!document.querySelector('.escape-summary .escape-rewards')`);
            assert.ok(await evaluate('escapeTestState.result.coins>0'));
            const id=await evaluate('escapeTestState.id'),currency=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('escape:finish',{id:'${id}',score:999999999}).then(()=>{})`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`),currency,'Finishing twice does not duplicate rewards');
            await evaluate(`document.querySelector('.escape-done').click()`);await until(`!document.querySelector('.escape-game-screen')`);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.escapeGame`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),true);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.chatInput.visible`),true);
            const leaderboard=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('minigame:leaderboard',{game:'escape'})`);
            assert.equal(leaderboard.entries[0].username,'ReleaseTest');
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.escapeGameEntry.list.find(child=>child.input).emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            await until(`!!document.querySelector('.escape-play')`);
            await evaluate(`document.querySelector('.escape-play').click()`);
            await until(`escapeTestState.phase==='playing'&&document.querySelector('.escape-message').hidden`);
            await until(`escapeTestState.phase==='finished'&&escapeTestState.reason==='fall'&&!document.querySelector('.escape-message').hidden`);
            assert.ok(await evaluate(`document.querySelector('.escape-summary').textContent.length>20`),'Falling shows survival results');
            await evaluate(`document.querySelector('.escape-play').click()`);
            await until(`escapeTestState.phase==='playing'&&document.querySelector('.escape-message').hidden`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.disconnect()`);
            await until(`document.querySelector('.escape-status').textContent.includes('החיבור נותק')`);
            await evaluate(`document.querySelector('.escape-game-screen .resident-close').click()`);
            await until(`!document.querySelector('.escape-game-screen')&&!document.querySelector('.game-chat-input').phaser.scene.escapeGame`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connect()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: world entry, instructions/leaderboard, arrow movement/release, cracking tiles and survival scoring, small layouts, early results, one-time rewards and input cleanup');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--leaderboards')) {
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,auth=s.registry.get('auth');
                const createdAt=auth.user.createdAt;delete auth.user.createdAt;s.multiplayer.applyCreatedAt(createdAt);
                return s.registry.get('auth').user.createdAt===createdAt;})()`),true,'World identity refresh restores creation date missing from an older auth response');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.children.list.find(o=>o.texture?.key==='settings-button').emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`!!document.querySelector('.settings-character-age')`);
            assert.equal(await evaluate(`document.querySelector('.settings-character-age').textContent`),'גיל הדמות: 20 ימים');
            await evaluate(`(async()=>{const s=document.querySelector('.game-chat-input').phaser.scene,user=s.registry.get('auth').user;
                await s.multiplayer.requestInventory('admin:setCharacterAge',{username:user.username,userId:user.id,expectedCreatedAt:user.createdAt,days:22});})()`);
            await until(`document.querySelector('.settings-character-age').textContent.replace(/[\u200e\u2066\u2069]/g,'')==='גיל הדמות: 22 ימים'`);
            await evaluate(`document.querySelector('.settings-screen .resident-close').click()`);
            await until(`!document.querySelector('.settings-screen')`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.multiplayer.addRemotePlayer('age-preview',{x:700,y:500,username:'ManagedTest',createdAt:new Date(Date.now()-4*86400000).toISOString(),equipped:{bodyColor:'body-color/white'}});
                s.openPlayerCard(s.multiplayer.remotePlayers.get('age-preview'));})()`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.playerCard.age.text.replace(/[\u200e\u2066\u2069]/g,'')`),'4 ימים');
            const ageTexture=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.multiplayer.remotePlayers.get('age-preview').createdAt=new Date().toISOString();s.refreshPlayerCard();
                const age=s.playerCard.age;return {text:age.text,numberLeft:age.numberLabel.x-age.numberLabel.width/2,unitRight:age.unitLabel.x+age.unitLabel.width/2};})()`);
            assert.equal(ageTexture.text,'0 ימים');assert.ok(ageTexture.numberLeft>ageTexture.unitRight);
            const ageCapture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-character-age-zero.png'),Buffer.from(ageCapture.data,'base64'));
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.closePlayerCard(false);
                s.multiplayer.remotePlayers.get('age-preview').container.destroy();s.multiplayer.remotePlayers.delete('age-preview');})()`);
            for (const [room,entry,game,score,parent] of [
                ['Game','snowGameEntry','snow',200,'snow-catch-screen'],
                ['Cafe','coffeeGameEntry','coffee',400,'coffee-game-screen'],
                ['IglooInterior','magicEntry','magic',600,'magic-game-screen']
            ]) {
                if(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.sys.settings.key`)!==room) {
                    await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('${room}')`);
                    await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='${room}'&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
                    await until(`!document.querySelector('.loading-screen')`);
                }
                await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.${entry}.list.find(child=>child.input).emit('pointerdown',{},0,0,{stopPropagation(){}})`);
                await until(`!!document.querySelector('.${parent} .minigame-leaderboard-button')`);
                const parentInput=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`);
                await evaluate(`document.querySelector('.${parent} .minigame-leaderboard-button').click()`);
                await until(`document.querySelectorAll('.leaderboard-dialogue tbody tr').length===2`);
                assert.deepEqual(await evaluate(`[...document.querySelector('.leaderboard-dialogue tbody tr').children].map(cell=>cell.textContent)`),['1','ManagedTest',String(score)]);
                assert.equal(await evaluate(`document.querySelectorAll('.leaderboard-self').length`),1);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),false);
                await evaluate(`document.querySelector('.leaderboard-refresh').click()`);
                await until(`!document.querySelector('.leaderboard-refresh').disabled`);
                for(const [width,height] of [[1280,900],[844,390]]) {
                    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(250);
                    const layout=await evaluate(`(() => {const r=document.querySelector('.leaderboard-dialogue').getBoundingClientRect(),e=document.querySelector('.leaderboard-scroll');return {top:r.top,bottom:r.bottom,height:innerHeight,scroll:e.scrollWidth,width:e.clientWidth};})()`);
                    assert.ok(layout.top>=0&&layout.bottom<=layout.height&&layout.scroll<=layout.width+1,JSON.stringify(layout));
                }
                await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
                await evaluate(`document.querySelector('.leaderboard-screen .resident-close').click()`);
                await until(`!document.querySelector('.leaderboard-screen')`);
                assert.equal(await evaluate(`document.querySelector('.${parent}').inert`),false);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),parentInput,'Closing table restores the existing minigame input state');
                await evaluate(`document.querySelector('.${parent} .resident-close').click()`);
                await until(`!document.querySelector('.${parent}')`);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),true);
            }
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: own age/settings, remote card age and all three pre-game leaderboard windows, nested modal restoration, refresh and small viewport layouts');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--chat-direction')) {
            const messages=['אני אוהב את איגלו!','מה שלומכם?','שלום Koko, יש לי 12 מטבעות!','123 שלום!','Hello, Igloo!','Koko אומר שלום!','123!'];
            const rendered=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return ${JSON.stringify(messages)}.map(message=>{s.player.showMessage(message);const text=s.player.chatBubble.list[1];
                    const pixels=text.context.getImageData(0,0,text.canvas.width,text.canvas.height).data;
                    let visiblePixels=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>0)visiblePixels++;
                    return {message:text.text,direction:text.canvas.dir,width:text.width,height:text.height,visiblePixels};});})()`);
            rendered.forEach((value,index)=>{
                assert.equal(value.message,messages[index]);assert.ok(value.visiblePixels>30,'Text glyphs must actually be rendered inside the texture: '+JSON.stringify(value));
                assert.equal(value.direction,index<4?'rtl':'ltr');assert.ok(value.width>0&&value.height>0);
            });
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').dir`),'auto');
            assert.deepEqual(await evaluate(`(() => {const input=document.querySelector('.game-chat-input');input.value='';
                return {placeholder:input.placeholder,direction:getComputedStyle(input).direction,align:getComputedStyle(input).textAlign};})()`),
                {placeholder:'כתוב הודעה...',direction:'rtl',align:'right'});
            assert.equal(await evaluate(`(() => {const input=document.querySelector('.game-chat-input');input.value='Hello!';
                const direction=getComputedStyle(input).direction;input.value='';return direction;})()`),'ltr');
            assert.ok(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,leo=s.residents.get('leo');
                const badgeVisible=leo.questReadyBadge.visible;leo.questReadyBadge.setVisible(false);
                const timer=leo.speechTimer;timer.remove(false);timer.callback();leo.questReadyBadge.setVisible(badgeVisible);
                const text=leo.chatBubble.list[1],pixels=text.context.getImageData(0,0,text.canvas.width,text.canvas.height).data;
                return text.canvas.dir==='rtl'&&pixels.some((value,index)=>index%4===3&&value>0);})()`),'Resident Hebrew glyphs are visible inside their bubble texture');
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: Hebrew punctuation, English and mixed player bubbles, resident bubbles and automatic input direction');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--emoji-sheet')) {
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('admin:vanish',{active:false})`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.emojiButton.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            const opening=await evaluate(`(() => {const m=document.querySelector('.game-chat-input').phaser.scene.emojiMenu;return {open:m.isOpen,visible:m.visible,alpha:m.alpha};})()`);
            assert.equal(opening.open,true);assert.equal(opening.visible,true);assert.ok(opening.alpha<1,'Opening must animate');
            await until(`document.querySelector('.game-chat-input').phaser.scene.emojiMenu.alpha===1`);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,m=s.emojiMenu,b=s.emojiButton;
                const buttons=['inv-button','emoji-button','quest-button','coupon-button','settings-button','movement-button'].map(key=>s.children.list.find(o=>o.texture?.key===key));
                const panels=s.children.list.filter(o=>o.texture?.key==='chat-bar-frame');
                if(panels.length!==3)throw Error('Chat and both button groups must have frames');
                if(buttons.some(o=>Math.abs(o.displayHeight-48)>.01||Math.abs(o.displayWidth-48*38/41)>.01||o.y!==b.y))throw Error('All six buttons must have identical dimensions and baseline');
                for(const group of [[buttons[3],buttons[5],buttons[1]],[buttons[0],buttons[2],buttons[4]]]) {
                    if(group.some((o,i)=>i&&Math.abs(o.x-group[i-1].x-50)>.01))throw Error('Both groups must use the same compact spacing');
                }
                const chat=panels.find(o=>o.getData('hudPanel')==='chat'),left=panels.find(o=>o.getData('hudPanel')==='actions'),right=panels.find(o=>o.getData('hudPanel')==='controls');
                if(!(buttons[3].x<s.movementButton.x&&s.movementButton.x<buttons[1].x))throw Error('Movement button must sit between coupons and emojis');
                for(const key of ['emoji-button','coupon-button']) {
                    const o=buttons.find(o=>o.texture.key===key);
                    if(o.x>=chat.x-chat.width/2||Math.abs(o.x-left.x)+o.displayWidth/2>left.width/2-12)throw Error('Emoji and coupons must fit inside the left panel');
                }
                for(const key of ['inv-button','quest-button','settings-button']) {
                    const o=buttons.find(o=>o.texture.key===key);
                    if(o.x<=chat.x+chat.width/2||Math.abs(o.x-right.x)+o.displayWidth/2>right.width/2-12)throw Error('Inventory, quests and settings must fit inside the right panel');
                }
                if(Math.abs(buttons[0].x+buttons[4].x-2*right.x)>.01||left.height!==right.height||left.height!==chat.height)throw Error('Panel layout must be symmetric with equal frame heights');
                if(chat.height!==68||panels.some(panel=>panel.y!==b.y))throw Error('All compact panels and their buttons must share the same vertical centre');
                if(Math.abs(chat.x-s.scale.width/2)>.01||Math.abs((left.x-left.width/2+right.x+right.width/2)/2-s.scale.width/2)>.01)throw Error('All three panels must be centered as a group');
                if(Math.abs(chat.x-chat.width/2-(left.x+left.width/2)-8)>.01||Math.abs(right.x-right.width/2-(chat.x+chat.width/2)-8)>.01)throw Error('Both panel gaps must be eight pixels');
                return Math.abs(m.x-b.x)<.01&&Math.abs(m.y+m.list[0].height/2-(b.y-24-12))<.01;})()`),true);
            const menu = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,m=s.emojiMenu;
                const choices=m.list.filter(o=>o.getData('emojiChoice')!==undefined),frame=m.list[0];
                return {visible:m.visible,count:choices.length,height:frame.height,
                    fits:choices.every(o=>Math.abs(o.x)+o.displayWidth/2<=frame.width/2-16&&Math.abs(o.y)+o.displayHeight/2<=frame.height/2-16),
                    centered:choices.slice(-2).reduce((sum,o)=>sum+o.x,0)===0,
                    frames:[7,8,9].map(index=>s.textures.get('emojis').get(String(index)).cutWidth)};})()`);
            assert.deepEqual(menu,{visible:true,count:10,height:230,fits:true,centered:true,frames:[39,39,25]});
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                for(const [key,name] of [['inv-button','תיק חפצים'],['quest-button','משימות'],['settings-button','הגדרות'],['emoji-button','אימוג׳ים'],['movement-button','תנועות'],['coupon-button','מימוש קוד']]) {
                    const b=s.children.list.find(o=>o.texture?.key===key);
                    b.emit('pointerover',{x:b.x,y:b.y});
                    const tip=s.children.list.find(o=>o.getData('buttonTooltip')&&o.visible);
                    if(!tip||tip.list.length!==1||tip.list[0].type!=='Text'||tip.list[0].text!==name||tip.list[0].style.backgroundColor)throw Error('HUD tooltip must show its button name on a transparent background');
                    b.emit('pointerout');
                    if(tip.visible)throw Error('HUD tooltip must hide when leaving its button');
                }
                return true;})()`),true);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-emoji-menu.png'),Buffer.from(capture.data,'base64'));
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.emojiButton.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            assert.deepEqual(await evaluate(`(() => {const m=document.querySelector('.game-chat-input').phaser.scene.emojiMenu;return {open:m.isOpen,visible:m.visible};})()`),{open:false,visible:true});
            await until(`!document.querySelector('.game-chat-input').phaser.scene.emojiMenu.visible`);
            // Reversing an unfinished close must leave one fully open menu.
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.emojiMenu.setVisible(true)`);await sleep(60);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.emojiMenu.setVisible(false)`);await sleep(40);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.emojiMenu.setVisible(true)`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.emojiMenu.alpha===1`);
            for(const emoji of [7,8,9]) {
                if(emoji>7)await sleep(950);
                await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.emojiMenu.setVisible(true)`);
                await until(`document.querySelector('.game-chat-input').phaser.scene.emojiMenu.alpha===1`);
                const tilePosition=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const tile=s.emojiMenu.list.find(o=>o.getData('emojiChoice')===${emoji}),m=tile.getWorldTransformMatrix(),r=s.game.canvas.getBoundingClientRect();
                    return {x:r.left+m.tx*r.width/1280,y:r.top+m.ty*r.height/720};})()`);
                await send('Input.dispatchMouseEvent',{type:'mouseMoved',...tilePosition});
                assert.equal(await evaluate(`document.querySelector('#game-container > canvas').style.cursor`),'pointer');
                await send('Input.dispatchMouseEvent',{type:'mousePressed',...tilePosition,button:'left',clickCount:1});
                await send('Input.dispatchMouseEvent',{type:'mouseReleased',...tilePosition,button:'left',clickCount:1});
                assert.notEqual(await evaluate(`document.querySelector('#game-container > canvas').style.cursor`),'pointer','Emoji selection resets the hover cursor');
                await until(`document.querySelector('.game-chat-input').phaser.scene.children.list.some(o=>o.getData('playerEmoji')===${emoji})`);
                await until(`!document.querySelector('.game-chat-input').phaser.scene.emojiMenu.visible`);
            }
            await evaluate(`(() => {const input=document.querySelector('.game-chat-input');input.focus();input.value='hello emoji menu';
                input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
            await until(`document.querySelector('.game-chat-input').value===''`);
            assert.equal(await evaluate(`document.activeElement===document.querySelector('.game-chat-input')`),true);
            const chatAlignment=await evaluate(`(() => {const input=document.querySelector('.game-chat-input'),s=input.phaser.scene;
                const canvas=s.game.canvas.getBoundingClientRect(),rect=input.getBoundingClientRect();
                const frame=s.children.list.find(o=>o.texture?.key==='chat-bar-frame');
                return Math.abs(((rect.top+rect.bottom)/2-canvas.top)*720/canvas.height-frame.y)<1;})()`);
            assert.equal(chatAlignment,true,'Chat stays centered inside its original frame');
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: animated centered emoji menu, framed inventory/quests/settings, separate emoji/coupon panel and working chat');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--dark-eyes')) {
            for (const itemId of ['hat/wizard-hat--dark','shirt/wizard-torso--dark','hands/BlueWand--dark','accessory/red-eyes--dark']) {
                await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('inventory:equip',{itemId:${JSON.stringify(itemId)},equip:true})`);
            }
            const poses = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                s.multiplayer.addRemotePlayer('dark-eye-test',{username:'DarkWizard',gender:'male',x:720,y:500,equipped:s.registry.get('inventory').equipped});
                const r=s.multiplayer.remotePlayers.get('dark-eye-test'),results=[];
                for(const [direction,flip] of [[0,false],[1,false],[2,false],[3,false],[4,false],[5,false],[6,false],[6,true]]) {
                    for(const avatar of [p,r]) {
                        avatar.currentDirectionFrame=direction;avatar.directionFrame=direction;avatar.facingLeft=flip;
                        avatar.body.setFrame(direction).setFlipX(flip);
                        avatar.clothing.update(direction,flip,direction===6?(flip?-6:6):0);
                    }
                    s.events.emit('prerender');
                    results.push([p,r].map(avatar=>{const sprite=avatar.clothing.sprites.get('accessory'),glow=sprite.eyeGlow;
                        return {visible:glow.visible,color:glow.getData('eyeGlowColor'),x:glow.x===sprite.x,y:glow.y===sprite.y,
                            scale:glow.scaleX===sprite.scaleX,layer:avatar.container.getIndex(glow)===avatar.container.getIndex(sprite)+1};}));
                }
                p.currentDirectionFrame=0;r.directionFrame=0;p.facingLeft=r.facingLeft=false;
                p.updateAnimation(0,false);r.updateAvatar();return results;})()`);
            const visible=[true,false,true,true,false,false,true,true];
            for(let pose=0;pose<poses.length;pose++) for(const result of poses[pose]) {
                assert.equal(result.visible,visible[pose]);assert.equal(result.color,0xff244e);
                if(visible[pose])assert.ok(result.x&&result.y&&result.scale&&result.layer,JSON.stringify(result));
            }
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.openPlayerCard(s.multiplayer.remotePlayers.get('dark-eye-test'));})()`);
            await sleep(450);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.playerCard.clothing.sprites.get('accessory').eyeGlow.scaleX`),2.5);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.playerCard.clothing.sprites.get('accessory').eyeGlow.visible`),true);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-dark-wizard-eyes.png'),Buffer.from(capture.data,'base64'));
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.closePlayerCard(false)`);
            const inventoryEyes = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.inventoryCategory='accessory';const results={};
                for(let page=0;page<12;page++){
                    s.inventoryWindow?.destroy();s.inventoryWindow=null;s.openInventory(page,false);
                    s.events.emit('prerender');
                    for(const icon of s.inventoryWindow.list.filter(o=>o.getData('itemIconId'))){
                        const id=icon.getData('itemIconId');if(!['accessory/red-eyes','accessory/red-eyes--dark'].includes(id))continue;
                        results[id]={glow:!!icon.eyeGlow?.visible,aligned:!icon.eyeGlow||(icon.eyeGlow.x===icon.x&&icon.eyeGlow.y===icon.y&&icon.eyeGlow.scaleX===icon.scaleX)};
                        if(id.endsWith('--dark'))window.inventoryEyeGlow=icon.eyeGlow;
                    }
                    if(Object.keys(results).length===2)break;
                    if(!s.inventoryWindow.list.some(o=>o.getData('paginationChange')===1&&o.getData('paginationEnabled')))break;
                }
                s.inventoryWindow.destroy();s.inventoryWindow=null;return results;})()`);
            assert.deepEqual(inventoryEyes,{'accessory/red-eyes':{glow:false,aligned:true},'accessory/red-eyes--dark':{glow:true,aligned:true}});
            assert.equal(await evaluate(`!window.inventoryEyeGlow.scene`),true,'Inventory glow is cleaned up on close or page changes');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('inventory:equip',{itemId:'accessory/red-eyes',equip:true})`);
            await sleep(100);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.clothing.sprites.get('accessory').eyeGlow.visible`),false);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,r=s.multiplayer.remotePlayers.get('dark-eye-test');
                const glow=r.clothing.sprites.get('accessory').eyeGlow;r.container.destroy();s.multiplayer.remotePlayers.delete('dark-eye-test');return !glow.scene;})()`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: red eye glow, local/remote facing and flipping, back-frame hiding, preview scale, equipment switching and effect cleanup');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--settings-gender')) {
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                window.genderEquipmentBefore=JSON.stringify(s.registry.get('inventory').equipped);
                s.multiplayer.addRemotePlayer('gender-preview',{username:'GenderView',gender:'male',x:720,y:520,equipped:{bodyColor:'body-color/white'}});
                s.children.list.find(o=>o.texture?.key==='settings-button').emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`!!document.querySelector('.settings-gender-options')`);
            await sleep(400);
            const initialListeners = await evaluate(`document.querySelector('.game-chat-input').phaser.scene.events.listenerCount('prerender')`);
            for (const gender of ['female','male','female','male']) {
                await evaluate(`document.querySelector('.settings-gender [data-gender="${gender}"]').click()`);
                await until(`document.querySelector('.settings-gender [data-gender="${gender}"]').getAttribute('aria-pressed')==='true' && !document.querySelector('.settings-gender [data-gender="${gender}"]').disabled`);
                const appearance = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                    return {gender:p.gender,saved:s.registry.get('auth').user.gender,lashes:!!p.clothing.eyelashes,
                        equipment:JSON.stringify(s.registry.get('inventory').equipped)===genderEquipmentBefore,
                        observer:s.multiplayer.remotePlayers.get('gender-preview').gender,listeners:s.events.listenerCount('prerender')};})()`);
                assert.deepEqual(appearance,{gender,saved:gender,lashes:gender==='female',equipment:true,observer:'male',listeners:initialListeners});
            }
            await evaluate(`document.querySelector('.settings-dialogue .resident-close').click()`);
            await until(`!document.querySelector('.settings-screen')`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.openPlayerCard(s.multiplayer.remotePlayers.get('gender-preview'));})()`);
            await sleep(400);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,r=s.multiplayer.remotePlayers.get('gender-preview');r.setState({gender:'female',equipped:r.equipped});})()`);
            await until(`!!document.querySelector('.game-chat-input').phaser.scene.playerCard.clothing.eyelashes`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.gender`),'male');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,r=s.multiplayer.remotePlayers.get('gender-preview');r.setState({gender:'male',equipped:r.equipped});})()`);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.playerCard.clothing.eyelashes`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.closePlayerCard(false)`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: settings gender toggles, local eyelashes, unchanged equipment/other players, no blink listener leaks and live card appearance');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--igloo-interior')) {
            await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});
            await sleep(250);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.islandHeartSign.emit('pointerdown')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='IglooCenter' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            const entrance = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,d=s.iglooEntrance;
                const opaque=s.iglooEntranceHitArea.input.hitAreaCallback;
                return {width:d.displayWidth,height:d.displayHeight,x:d.x,y:d.y,
                    transparent:Boolean(opaque(null,20,20)),door:Boolean(opaque(null,650,365)),priority:s.iglooEntranceHitArea.depth>d.depth};})()`);
            assert.deepEqual(entrance,{width:1280,height:720,x:640,y:360,transparent:false,door:true,priority:true});
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.iglooEntranceHitArea.emit('pointerdown',{},0,0,{stopPropagation(){}});
                s.iglooEntranceHitArea.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.isRunning`),true);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='IglooInterior' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            const interior = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return {room:s.registry.get('inventory').lastRoom,limit:s.residents.get('limit').definition.name,
                    background:s.decor.background.texture.key,bench:s.decor.bench.texture.key,counter:s.decor.counter.texture.key,
                    spawn:{x:s.player.container.x,y:s.player.container.y},exitLeft:s.exit.flipX,colliders:s.colliders.length};})()`);
            assert.deepEqual(interior,{room:'IglooInterior',limit:'לימיט',background:'igloo-interior-room',
                bench:'igloo-sofa',counter:'igloo-catalog-table',spawn:{x:640,y:542},exitLeft:true,colliders:7});
            assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.residents.get('limit').wandGlow`),true);
            assert.equal(await evaluate(`Boolean(document.querySelector('.game-chat-input').phaser.scene.decor.counter.input)`),false,'Table is decoration only');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.catalogBook.book.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.catalogOpen`);
            const stock=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;return {id:s.activeCatalogId,
                count:s.catalogItems.length,dark:s.catalogItems.some(i=>i.id.endsWith('--dark')),
                categories:s.inventoryWindow.list.map(o=>o.getData('categoryId')).filter(Boolean)};})()`);
            assert.deepEqual(stock,{id:'wizard',count:20,dark:false,categories:['hat','accessory','shirt','hands']});
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.toggleInventory()`);await sleep(400);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.setMoveTarget(640,20,true)`);
            await sleep(150);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.player.isMoving`);
            assert.ok(Math.abs(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.container.y`)-277.3)<1);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.setMoveTarget(640,542,true)`);
            await sleep(150);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.player.isMoving`);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-interior-preview.png'),Buffer.from(capture.data,'base64'));
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.exit.emit('pointerdown')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='IglooCenter' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            assert.deepEqual(await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player.container;return {x:p.x,y:p.y};})()`),{x:650,y:452});
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: prioritized door, Limit indoors, wizard catalog/exclusion, wall collision, remembered room and return beside door');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--limit-magic')) {
            const { trace } = require('../server/magic-game.cjs');
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('magic:start',{}).then(()=>false,()=>true)`), true,
                'The game cannot be started in the square');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.islandHeartSign.emit('pointerdown')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='IglooCenter' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.has('limit')`),false);
            assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.magicEntry`),false);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.iglooEntranceHitArea.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='IglooInterior' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const original=s.multiplayer.requestInventory.bind(s.multiplayer);
                s.multiplayer.requestInventory=async(...args)=>{const result=await original(...args);if(args[0].startsWith('magic:')&&result.state)window.magicTestState=result.state;if(args[0]==='minigame:presence'&&args[1].game==='limit-magic')window.magicPresenceConfirmed={...args[1],ok:result.ok};return result;};
                window.magicMoneyBefore=s.registry.get('inventory').currency;
                s.magicEntry.entryHit.emit('pointerover');})()`);
            await sleep(220);
            assert.ok(await evaluate(`(() => {const entry=document.querySelector('.game-chat-input').phaser.scene.magicEntry;
                const outlines=[entry.platform.parentContainer,entry.gem.parentContainer].flatMap(c=>c.list.filter(child=>child.texture?.key.startsWith('outline:')));
                return Math.abs(entry.platform.parentContainer.scaleX-1.07)<.001&&outlines.length===2&&outlines.every(outline=>outline.alpha>.99);})()`),'One shared hover enlarges both artwork parts and outlines both in white');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                window.magicEntryArtwork={platform:s.magicEntry.platform.texture.key,gem:s.magicEntry.gem.texture.key,
                    clickable:!!s.magicEntry.entryHit.input&&!s.magicEntry.platform.input&&!s.magicEntry.gem.input,
                    above:s.magicEntry.gem.parentContainer.y+s.magicEntry.gem.height/2 < -s.magicEntry.platform.height/2,
                    floating:s.tweens.getTweensOf(s.magicEntry.gem.parentContainer).length>0};
                s.magicEntry.entryHit.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            assert.deepEqual(await evaluate('magicEntryArtwork'),{platform:'limit-magic-platform',gem:'limit-magic-gem',clickable:true,above:true,floating:true});
            await until(`!!document.querySelector('.magic-play')`); await sleep(450);
            await until(`window.magicPresenceConfirmed?.active===true`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.minigame`),'limit-magic','Intro window marks the player before starting a round');
            assert.equal(await evaluate('window.magicTestState?.phase'),undefined,'Opening instructions does not start the game');
            await evaluate(`document.querySelector('.magic-dialogue .resident-close').click()`);
            await until(`!document.querySelector('.magic-game-screen')&&window.magicPresenceConfirmed?.active===false`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.minigame`),null,'Closing instructions clears the badge without a started round');
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.magicEntry.entryHit.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            await until(`!!document.querySelector('.magic-play')&&window.magicPresenceConfirmed?.active===true`);await sleep(420);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),false);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.chatInput.visible`),false);
            assert.ok(await evaluate(`document.querySelectorAll('.magic-grid [data-mirror]').length>0`));
            await evaluate(`document.querySelector('.magic-play').click()`);
            await until(`window.magicTestState?.phase==='playing' && document.querySelector('.magic-message').hidden`);
            const artwork=await evaluate(`(() => {const board=magicTestState.board,root=document.querySelector('.magic-grid');
                return {frames:root.querySelectorAll('[data-art-frame="0"]').length,
                    mirrors:root.querySelectorAll('[data-art-frame="1"]').length,
                    targets:root.querySelectorAll('[data-art-frame="2"]').length,
                    arrow:root.querySelectorAll('[data-art-frame="4"]').length,
                    correctRotation:board.mirrors.every(m=>root.querySelector('[data-mirror="'+m.id+'"] .magic-mirror-angle').getAttribute('transform')==='rotate('+(m.angle?0:90)+')'),
                    spell:document.querySelector('.magic-spell-sprite').src.startsWith('data:image/png')&&document.querySelector('.magic-spell-sprite').naturalWidth===48,
                    isolated:[...root.querySelectorAll('[data-art-frame]')].every(image=>image.tagName==='image'&&image.getAttribute('href').startsWith('data:image/png')&&image.getAttribute('width')==='48'),
                    exactFrames:[...root.querySelectorAll('[data-mirror]')].every(m=>{const hit=m.querySelector('.magic-mirror-hit'),frame=m.querySelector('.magic-mirror-frame');return ['x','y','width','height'].every(key=>hit.getAttribute(key)===frame.getAttribute(key));}),
                    mirrorCount:board.mirrors.length,targetCount:board.targets.length};})()`);
            assert.equal(artwork.frames,artwork.mirrorCount);assert.equal(artwork.mirrors,artwork.mirrorCount);
            assert.equal(artwork.targets,artwork.targetCount);assert.equal(artwork.arrow,1);
            assert.ok(artwork.correctRotation&&artwork.spell);
            assert.ok(artwork.isolated&&artwork.exactFrames,'Cropped sprites match full grid cells without nested sprite-sheet viewports');
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.magic-entry-arrow')).animationName`),'magic-arrow-nudge');
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.magic-crystal-art')).animationName`),'magic-crystal-glow');
            assert.equal(await evaluate(`document.querySelectorAll('.magic-spell-sparks i').length`),8);
            assert.equal(await evaluate(`document.querySelectorAll('.magic-spell-dust i').length`),6);
            const centeredCrystal=await evaluate(`(async()=>{const image=new Image();image.src=document.querySelector('.magic-crystal-art').getAttribute('href');await image.decode();
                const canvas=document.createElement('canvas');canvas.width=canvas.height=48;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
                const data=ctx.getImageData(0,0,48,48).data;let l=48,t=48,r=0,b=0;
                for(let y=0;y<48;y++)for(let x=0;x<48;x++)if(data[(y*48+x)*4+3]>=8){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1);}
                return Math.abs((l+r)/2-24)<=.5&&Math.abs((t+b)/2-24)<=.5;})()`);
            assert.ok(centeredCrystal,'Target artwork is centered without fractional pixel offsets');
            const fireBounds=await evaluate(`(() => {const r=document.querySelector('.magic-fire').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',...fireBounds});await sleep(220);
            const buttonHover=await evaluate(`(() => {const button=document.querySelector('.magic-fire'),style=getComputedStyle(button),panel=document.querySelector('.magic-tools');
                return {hover:button.matches(':hover'),scale:style.scale,transform:style.transform,scroll:panel.scrollWidth,width:panel.clientWidth};})()`);
            assert.ok(buttonHover.hover&&buttonHover.scale==='1'&&buttonHover.transform==='none'&&buttonHover.scroll<=buttonHover.width+1,JSON.stringify(buttonHover));
            const mirrorBounds=await evaluate(`(() => {const r=document.querySelector('.magic-mirror').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',...mirrorBounds});await sleep(200);
            assert.equal(await evaluate(`!!document.querySelector('.magic-mirror:hover')`),true);
            assert.equal(await evaluate(`document.querySelector('.magic-grid').querySelectorAll('svg').length`),1,'Hover never reveals neighboring sheet frames');
            const timerBefore = await evaluate(`document.querySelector('.magic-time').pixelValue`);
            await sleep(1100);
            assert.notEqual(await evaluate(`document.querySelector('.magic-time').pixelValue`),timerBefore,'Visible countdown advances without rebuilding the board');
            await evaluate(`window.solveMagicBoard=()=>{
                const vectors=[[1,0],[0,1],[-1,0],[0,-1]];const trace=${trace.toString()};
                const board=structuredClone(window.magicTestState.board),original=board.mirrors.map(m=>m.angle);
                let best;for(let mask=0;mask<2**board.mirrors.length;mask++){
                    board.mirrors.forEach((m,i)=>m.angle=(mask>>i)&1);
                    if(trace(board).success){const changed=board.mirrors.filter((m,i)=>m.angle!==original[i]).map(m=>m.id);
                        if(!best||changed.length<best.length)best=changed;}}
                return best;}`);
            for(let puzzle=0;puzzle<5;puzzle++) {
                const mirrors=await evaluate('solveMagicBoard()');
                for(const id of mirrors) {
                    const revision=await evaluate('magicTestState.revision');
                    await evaluate(`window.magicMirrorBefore=document.querySelector('[data-mirror="${id}"] .magic-mirror-angle')`);
                    await evaluate(`document.querySelector('[data-mirror="${id}"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
                    await until(`magicTestState.revision>${revision} && !document.querySelector('.magic-fire').disabled`);
                    assert.ok(await evaluate(`magicMirrorBefore===document.querySelector('[data-mirror="${id}"] .magic-mirror-angle')&&getComputedStyle(magicMirrorBefore).transitionDuration==='0.22s'`),'Rotation retains the mirror node for a smooth transition');
                }
                await evaluate(`document.querySelector('.magic-fire').click()`);
                await until(`magicTestState.phase==='feedback' && !document.querySelector('.magic-next').disabled`);
                assert.equal(await evaluate('magicTestState.shot.success'),true);
                assert.ok(await evaluate(`!!document.querySelector('.magic-beam-halo')&&!!document.querySelector('.magic-beam-flow')&&document.querySelectorAll('.magic-beam-spark').length>0`),'Spell beam includes colored layers, moving light and sparks');
                assert.equal(await evaluate('magicTestState.lives'),3);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.minigame`),'limit-magic');
                await sleep(1600);
                await evaluate(`document.querySelector('.magic-next').click()`);
                await until(`magicTestState.stage===${puzzle+2} && magicTestState.phase==='playing'`);
            }
            assert.equal(await evaluate('magicTestState.board.targets.length'),2);
            assert.ok(await evaluate(`magicTestState.board.rocks.length>0&&document.querySelectorAll('.magic-rock[data-art-frame="5"]').length===magicTestState.board.rocks.length&&[...document.querySelectorAll('.magic-rock')].every(image=>image.tagName==='image'&&image.getAttribute('href').startsWith('data:image/png')&&image.getAttribute('width')==='48')`),'Obstacles use the isolated sixth artwork frame at native cell size');
            for(const [width,height,density] of [[1280,720,1],[1100,620,1],[844,390,1],[1440,900,1.25]]) {
                await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:density,mobile:false});await sleep(300);
                const layout=await evaluate(`(() => {const stage=document.querySelector('.magic-stage').getBoundingClientRect();
                    const controls=[...document.querySelectorAll('.magic-fire,.magic-moves,.magic-level,.magic-grid,.magic-target-icon,.magic-hud .coffee-metric')].map(e=>e.getBoundingClientRect());
                    const panel=document.querySelector('.magic-dialogue'),board=document.querySelector('.magic-grid > svg').getBoundingClientRect();
                    return {stage:{top:stage.top,bottom:stage.bottom,left:stage.left,right:stage.right},physicalPixelSize:board.width/368*devicePixelRatio,
                    fits:controls.every(r=>r.top>=stage.top&&r.bottom<=stage.bottom+1&&r.left>=stage.left&&r.right<=stage.right+1),
                    overflow:panel.scrollHeight>panel.clientHeight+1};})()`);
                assert.ok(layout.fits&&!layout.overflow&&layout.stage.top>=0&&layout.stage.bottom<=height,JSON.stringify({width,height,...layout}));
                assert.ok(Math.abs(layout.physicalPixelSize-Math.round(layout.physicalPixelSize))<.001,JSON.stringify(layout));
            }
            await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});await sleep(250);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-limit-magic.png'),Buffer.from(capture.data,'base64'));
            if (process.argv.includes('--magic-timeout')) {
                magicElapsed = 80000;
                await until(`document.querySelector('.magic-summary h2')?.textContent==='הזמן נגמר!'`);
                await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('magic:state',{id:magicTestState.id})`);
                assert.equal(await evaluate('magicTestState.reason'),'timeout');
                assert.equal(await evaluate(`document.querySelector('.magic-time').pixelValue`),'0:00');
            } else await evaluate(`document.querySelector('.magic-dialogue .resident-close').click()`);
            await until(`magicTestState.phase==='finished' && !document.querySelector('.magic-summary').hidden`);
            const result=await evaluate('magicTestState.result');assert.ok(result.coins>0&&result.rankingPoints>0);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`),await evaluate('magicMoneyBefore')+result.coins);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('magic:state',{id:magicTestState.id}).then(r=>r.state.result.coins)`),result.coins);
            await evaluate(`document.querySelector('.magic-done').click()`);
            await until(`!document.querySelector('.magic-game-screen')`);await sleep(150);
            assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.magicGame`),false);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: Limit magic entry, server room restriction, five solved puzzles, ordered crystals, input lock, three layouts, early finish and one-time rewards');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--balloon-catalog')) {
            await until(`!!document.querySelector('.game-chat-input').phaser.scene.balloonCatalog?.active`);
            await sleep(400);
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-fountain-balloons.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            await evaluate(`(()=>{const s=document.querySelector('.game-chat-input').phaser.scene;s.balloonCatalog.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.catalogOpen&&document.querySelector('.game-chat-input').phaser.scene.activeCatalogId==='balloons'`);
            await sleep(450);
            const result=await evaluate(`(()=>{const s=document.querySelector('.game-chat-input').phaser.scene,p=s.inventoryWindow;
                return {items:s.catalogItems,labels:p.list.filter(o=>o.getData?.('limitedItemId')).length,
                    title:p.list.some(o=>o.text==='בלוני השנה החדשה · 2027'),
                    tagged:p.list.filter(o=>o.getData?.('itemId')).map(o=>o.getData('itemId'))};})()`);
            assert.equal(result.items.length,4);assert.equal(result.labels,4);assert.equal(result.title,true);
            assert.ok(result.items.every(item=>item.price===1&&item.currency==='superCoins'));
            assert.ok(!result.tagged.includes('hands/2027balloon'));assert.ok(!result.tagged.includes('hands/2027balloon--rainbow'));
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-balloon-catalog.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            await evaluate(`window.beforeBalloonClock=Date.now;Date.now=()=>Date.parse('2027-01-08T00:00:00+02:00')`);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.balloonCatalog?.active`);
            await until(`!document.querySelector('.game-chat-input').phaser.scene.inventoryWindow`);
            await evaluate(`Date.now=window.beforeBalloonClock`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: fountain balloon placement and click, four limited offers and automatic scenery/catalog removal at expiry');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--new-year-gift')) {
            await until(`!!document.querySelector('.new-year-gift-screen')`);
            assert.equal(await evaluate(`document.querySelector('.new-year-gift-screen h2').textContent`),'איגלו מאחל לכם שנת 2027 שמחה!');
            assert.equal(await evaluate(`!!document.querySelector('.new-year-gift-screen canvas[aria-label="בלון 2027 טורקיז"]')`),true);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').seasonalGifts.length`),1);
            await sleep(500);
            assert.equal(await evaluate(`(()=>{const r=document.querySelector('.new-year-gift-screen .quest-rewards').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})()`),true);
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-new-year-gift.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            await evaluate(`document.querySelector('.new-year-gift-screen [data-quest-action="close"]').click()`);
            await until(`!document.querySelector('.new-year-gift-screen')`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').seasonalGifts.length`),0);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.disconnect().connect()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await sleep(700);
            assert.equal(await evaluate(`!!document.querySelector('.new-year-gift-screen')`),false);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: New Year login greeting shows turquoise balloon, fits viewport, acknowledges and stays dismissed after reconnect');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--newyear-balloon')) {
            const result = await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,clothes=s.player.clothing;
                const read=()=>{const sp=clothes.sprites.get('hands'),im=sp.texture.getSourceImage();
                    const c=document.createElement('canvas');c.width=im.width;c.height=im.height;
                    const cx=c.getContext('2d');cx.drawImage(im,0,0);return {pixels:cx.getImageData(0,0,c.width,c.height).data,width:c.width,height:c.height};};
                clothes.setEquipment({hands:'hands/2027balloon'});clothes.update(0,false,0,'player');const base=read();
                clothes.setEquipment({hands:'hands/2027balloon--rainbow'});clothes.update(0,false,0,'player');const rainbow=read();
                if(base.width!==rainbow.width||base.height!==rainbow.height)throw Error('Balloon resized');
                const stripes=new Set();let white=0;
                for(let i=0;i<base.pixels.length;i+=4){
                    if(base.pixels[i+3]!==rainbow.pixels[i+3])throw Error('Balloon shape changed');
                    if(!base.pixels[i+3])continue;
                    const rgb=(base.pixels[i]<<16)|(base.pixels[i+1]<<8)|base.pixels[i+2];
                    const actual=(rainbow.pixels[i]<<16)|(rainbow.pixels[i+1]<<8)|rainbow.pixels[i+2];
                    if(rgb===0xffffff||rgb===0xfcffff){if(actual!==rgb)throw Error('White numbers recolored');white++;}
                    if(rgb===0x33dce2)stripes.add(actual);
                }
                s.events.emit('prerender');
                return {stripes:stripes.size,white,glow:!!clothes.sprites.get('hands').crystalGlow?.visible};
            })()`);
            // The sampled midtone is absent from some bands beneath the white
            // numbers; the other material shades still render those bands.
            assert.ok(result.stripes>=6);assert.ok(result.white>0);assert.equal(result.glow,true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: spatial rainbow stripes in rendered balloon, unchanged shape and white numbers, active shine and sparkle effect');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--snow-scarf')) {
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.snowGameEntry.list.find(o=>o.input).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`!!document.querySelector('.snow-start')`);
            await evaluate(`document.querySelector('.snow-start').click()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.minigame==='snow-catch'`);
            snowElapsed=require('../shared/snow-catch.json').duration;
            await evaluate(`(async()=>{const s=document.querySelector('.game-chat-input').phaser.scene;const result=await s.multiplayer.requestInventory('snow:state',{});s.snowGame.applyState(result.state);})()`);
            await until(`document.querySelector('#secret-reward-title')?.textContent.includes('הצעיף של ליאו')`);
            assert.equal(await evaluate(`!!document.querySelector('.quest-prizes canvas[aria-label="צעיף ירוק"]')`),true);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['leo-before-dawn'].steps[0].ready`),true);
            await new Promise(resolve=>setTimeout(resolve,500));
            assert.equal(await evaluate(`(() => {const r=document.querySelector('.quest-rewards').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})()`),true,'Scarf reward fits the viewport after its opening animation');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-snow-scarf-reward.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
            await evaluate(`document.querySelector('.quest-reward-actions [data-quest-action="close"]').click()`);
            await until(`!document.querySelector('#secret-reward-title')`);
            await evaluate(`(async()=>{const s=document.querySelector('.game-chat-input').phaser.scene;const result=await s.multiplayer.requestInventory('snow:state',{});s.snowGame.applyState(result.state);})()`);
            assert.equal(await evaluate(`!!document.querySelector('#secret-reward-title')`),false,'Repeated results cannot reopen the scarf reward');
            await evaluate(`document.querySelector('.snow-finish').click()`);
            await until(`!document.querySelector('.snow-catch-screen')`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: full snow round awards Leo scarf, shows item popup over results, advances stage once and does not duplicate popup on recovery');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--background-view')) {
            for(const room of ['Game','Cafe','IglooInterior']) {
                if(room!=='Game') {
                    await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start(${JSON.stringify(room)})`);
                    await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key===${JSON.stringify(room)}&&document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
                }
                await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    if(!s.backgroundViewButton||!s.registry.get('auth').user.isAdmin)throw Error('Admin background button missing');
                    s.multiplayer.addRemotePlayer('background-view-test',{username:'VisiblePeer',x:740,y:480,equipped:{bodyColor:'body-color/white'}});
                    s.player.showMessage('בדיקת רקע');
                    window.backgroundBefore={bounds:s.game.canvas.getBoundingClientRect().toJSON(),filter:s.player.container.cameraFilter,peerFilter:s.multiplayer.remotePlayers.get('background-view-test').container.cameraFilter,alpha:s.player.container.alpha};
                    s.backgroundViewButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                })()`);
                await sleep(150);
                assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,c=s.cameras.main;
                    if(!s.backgroundViewActive||s.player.container.willRender(c)||s.player.nameText.willRender(c)||s.player.chatBubble.willRender(c))throw Error('Player, name or bubble leaked into background view');
                    if(s.backgroundViewButton.willRender(c)||s.multiplayer.remotePlayers.get('background-view-test').container.willRender(c))throw Error('HUD or remote player visible');
                    for(const resident of s.residents.values())if(resident.container.willRender(c))throw Error('Resident visible in scenery view');
                    const background=s.children.list.find(o=>o.depth===-1&&o.type==='Image');
                    if(!background?.willRender(c))throw Error('Scenery background must remain visible');
                    for(const selector of ['.game-chat-input','.game-screen-frame','.world-site-navigation']) {
                        const node=document.querySelector(selector);if(node&&getComputedStyle(node).visibility!=='hidden')throw Error('HTML UI leaked: '+selector);
                    }
                    const bounds=s.game.canvas.getBoundingClientRect();
                    if(bounds.width!==backgroundBefore.bounds.width||bounds.height!==backgroundBefore.bounds.height)throw Error('Hiding UI must not resize the game');
                    s.multiplayer.addRemotePlayer('background-late-peer',{username:'LatePeer',x:780,y:500,equipped:{bodyColor:'body-color/white'}});
                    return true;})()`),true);
                await sleep(80);
                assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    return !s.multiplayer.remotePlayers.get('background-late-peer').container.willRender(s.cameras.main);})()`),true);
                if(room==='Game')fs.writeFileSync(path.join(os.tmpdir(),'igloo-background-only.png'),Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
                await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
                await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
                assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    return !s.backgroundViewActive&&!document.body.classList.contains('admin-background-view')&&s.player.container.cameraFilter===backgroundBefore.filter&&s.player.container.alpha===backgroundBefore.alpha&&s.multiplayer.remotePlayers.get('background-view-test').container.cameraFilter===backgroundBefore.peerFilter&&getComputedStyle(document.querySelector('.game-chat-input')).visibility!=='hidden';})()`),true,'Escape restores the exact original filters and UI');
            }
            await send('Input.dispatchKeyEvent',{type:'keyDown',key:'F8',code:'F8',windowsVirtualKeyCode:119});
            await send('Input.dispatchKeyEvent',{type:'keyUp',key:'F8',code:'F8',windowsVirtualKeyCode:119});
            const point=await evaluate(`(() => {const r=document.querySelector('canvas').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height*.8};})()`);
            for(let i=0;i<2;i++) {
                await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
                await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
            }
            assert.equal(await evaluate(`!document.querySelector('.game-chat-input').phaser.scene.backgroundViewActive`),true,'Double click restores the hidden controls');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.backgroundViewButton.emit('pointerdown',{},0,0,{stopPropagation(){}});s.scene.start('Shop');})()`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='Shop'`);
            assert.equal(await evaluate(`!document.body.classList.contains('admin-background-view')`),true,'Room shutdown restores site UI');
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: admin-only scenery mode hides all HUD/characters, handles late peers, preserves scenery/layout/vanish and restores with Escape/F8/double click or room change');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--cafe-hands')) {
            assert.equal(await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                const measure=sprite=>{
                    const f=sprite.frame,c=document.createElement('canvas');c.width=f.cutWidth;c.height=f.cutHeight;
                    const ctx=c.getContext('2d');ctx.drawImage(f.source.image,f.cutX,f.cutY,c.width,c.height,0,0,c.width,c.height);
                    const pixels=ctx.getImageData(0,0,c.width,c.height).data;let left=c.width,right=-1,top=c.height,bottom=-1;
                    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]>128){
                        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
                    }
                    if(right<0)return null;
                    const cx=(left+right+1)/2-sprite.displayOriginX;
                    return {x:sprite.x+(sprite.flipX?-cx:cx),top:sprite.y+top-sprite.displayOriginY,width:right-left+1,height:bottom-top+1};
                };
                const select=(id,d=0,flip=false,texture='player')=>{
                    p.clothing.setEquipment({hands:id});p.clothing.update(d,flip,0,texture);
                    return measure(p.clothing.sprites.get('hands'));
                };
                const frontCoffee=select('hands/coffee-cup');
                for(const id of ${JSON.stringify(require('../scripts/item-catalog.cjs').buildCatalog().items.filter(item=>item.id==='hands/croissant'||(item.sourceItem||item.id)==='hands/strawberry-shake').map(item=>item.id))}) {
                    const front=select(id),dx=front.x-frontCoffee.x,dy=front.top-frontCoffee.top;
                    for(let direction=0;direction<7;direction++)for(const flip of [false,true])for(const texture of ['player','player-walk-1','player-walk-2']) {
                        const coffee=select('hands/coffee-cup',direction,flip,texture),prop=select(id,direction,flip,texture);
                        if(!coffee){if(prop)throw Error('Cafe prop should be hidden in the original coffee rear pose');continue;}
                        const nearOffset=direction===2?32:0;
                        if(!prop||Math.abs(prop.x-coffee.x-(flip?-(dx+nearOffset):dx+nearOffset))>.01||prop.top-coffee.top!==dy)throw Error('Wrong cafe hand: '+id+' direction '+direction);
                        if(direction===2&&(flip?-prop.x:prop.x)<=0)throw Error('Down-left cafe prop is still attached to the far arm');
                        if(prop.width!==front.width||prop.height!==front.height)throw Error('Cafe prop was resized or clipped');
                        if(p.container.getIndex(p.clothing.sprites.get('hands'))<p.container.getIndex(p.body))throw Error('Cafe prop must stay in the visible hand like coffee');
                    }
                }
                p.setEquipment(s.registry.get('inventory').equipped);p.updateAnimation(0,false);
                return true;
            })()`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: every milkshake and croissant uses the near arm, including down-left and walking frames, with original size and visible layer');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--jump')) {
            if (process.argv.includes('--jump-latency')) {
                await evaluate(`(()=>{const m=document.querySelector('.game-chat-input').phaser.scene.multiplayer;
                    const request=m.requestInventory.bind(m);
                    m.requestInventory=async(event,data)=>{if(event==='player:jump')await new Promise(r=>setTimeout(r,650));return request(event,data);};})()`);
            }
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.setVanishState(false);s.player.currentDirectionFrame=3;
                s.movementButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                s.movementMenu.list.find(o=>o.getData('movementChoice')==='jump').emit('pointerdown',{},0,0,{stopPropagation(){}});
            })()`);
            await until(`Number.isFinite(document.querySelector('.game-chat-input').phaser.scene.player.jumpStartedAt)`);
            if (process.argv.includes('--jump-latency')) {
                assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.player.pendingJump`),true,'Jump begins before the delayed request is sent');
                await sleep(300);
                assert.equal(await evaluate(`(()=>{const p=document.querySelector('.game-chat-input').phaser.scene.player;
                    p.updateAnimation(0,false);return !!p.pendingJump&&p.clothing.jumpHeight>0;})()`),true,'Player takes off while still awaiting the server');
            }
            await until(`!document.querySelector('.game-chat-input').phaser.scene.player.pendingJump`);
            if (process.argv.includes('--jump-latency')) {
                assert.equal(await evaluate(`(()=>{const p=document.querySelector('.game-chat-input').phaser.scene.player;return p.motionClock.jump.server-p.jumpStartedAt>100000;})()`),true,'Server clock skew does not replace the local animation timeline');
                assert.equal(await evaluate(`(()=>{const s=document.querySelector('.game-chat-input').phaser.scene,now=Date.now();
                    s.multiplayer.addRemotePlayer('skewed-jumper',{username:'Skewed',x:740,y:450,jumpStartedAt:now+120000-350,serverTime:now+120000,direction:0,equipped:{}});
                    const remote=s.multiplayer.remotePlayers.get('skewed-jumper');remote.updateAvatar();
                    const visible=remote.clothing.jumpHeight>0;remote.container.destroy();s.multiplayer.remotePlayers.delete('skewed-jumper');return visible;})()`),true,'Other players animate despite different server/browser clocks');
            }
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                if(p.currentDirectionFrame!==3||p.seated||p.dancing)throw Error('Jump must remember facing and end other poses');
                const x=p.container.x,y=p.container.y;
                p.setEquipment({bodyColor:'body-color/white',hair:'hair/short-hair',shirt:'shirt/winter-sweater',pants:'pants/blue-jeans',shoes:'shoes/red-sneakers',hands:'hands/BlueWand'});
                const duration=${require('../shared/player-motions.json').jumpDuration};
                for(const cycle of [0,1,4]) {
                    p.setJump(Date.now()-Math.round(duration*(cycle+0.42)));p.updateAnimation(0,false);s.events.emit('prerender');
                    const rig=p.clothing.dance.rig;
                    if(rig.list.length!==6||p.body.visible||rig.getData('playerMotion')!=='jump')throw Error('Jump must use six dressed pieces');
                    if(p.clothing.jumpHeight!==26||rig.y!==-26||p.shadow.scaleX>=1||p.shadow.y!==16)throw Error('Looped jump arc/shadow incorrect');
                    const arm=rig.list.find(o=>o.getData('dancePart')==='leftArm');
                    const leg=rig.list.find(o=>o.getData('dancePart')==='rightLeg');
                    if(arm.height<30||Math.abs(arm.angle)<50||Math.abs(leg.angle)<10)throw Error('Jump must animate limbs and keep the held wand');
                    if(p.container.x!==x||p.container.y!==y)throw Error('Jump cannot change world position');
                }
                p.setJump(Date.now()-Math.round(duration*0.77));p.updateAnimation(0,false);s.events.emit('prerender');
                if(p.clothing.dance.rig.y<=0||p.shadow.scaleX!==1)throw Error('Landing should bend the legs on the ground');
                p.setJump(Date.now()-Math.round(duration*0.42));p.updateAnimation(0,false);
                s.multiplayer.addRemotePlayer('jump-view',{username:'Jumper',x:740,y:450,jumpStartedAt:p.jumpStartedAt,direction:3,equipped:p.clothing.equipped});
                const remote=s.multiplayer.remotePlayers.get('jump-view');remote.updateAvatar();
                if(remote.body.visible||remote.clothing.dance.rig.list.length!==6||remote.shadow.scaleX>=1)throw Error('Remote sprite jump not rendered');
                return true;})()`),true);
            await sleep(require('../shared/player-motions.json').jumpDuration + 100);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player,r=s.multiplayer.remotePlayers.get('jump-view');
                p.updateAnimation(0,false);r.updateAvatar();
                return !p.body.visible&&!r.body.visible&&p.clothing.dance.rig.visible&&r.clothing.dance.rig.visible;})()`),true,'Local and remote jumps continue after a full loop');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.movementButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                s.movementMenu.list.find(o=>o.getData('movementChoice')==='jump').emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.jumpStartedAt===null`);
            assert.equal(await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;
                return p.body.visible&&!p.clothing.dance.rig.visible&&p.shadow.scaleX===1&&p.body.frame.name===3;})()`),true,'Clicking jump again restores the standing avatar and facing');
            if (process.argv.includes('--jump-latency')) {
                await evaluate(`(()=>{const s=document.querySelector('.game-chat-input').phaser.scene,m=s.multiplayer,p=s.player;
                    window.jumpRequest=m.requestInventory.bind(m);p.setSeated(true);
                    m.requestInventory=async(event,data)=>{if(event==='player:jump'){await new Promise(r=>setTimeout(r,150));throw Error('Test rejection');}return window.jumpRequest(event,data);};
                    window.jumpRollback=m.requestJump(true,m.getLocalState()).then(()=>false,()=>true);})()`);
                assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.player.pendingJump`),true);
                assert.equal(await evaluate(`window.jumpRollback`),true);
                assert.equal(await evaluate(`(()=>{const p=document.querySelector('.game-chat-input').phaser.scene.player;return p.seated&&p.jumpStartedAt===null&&!p.pendingJump;})()`),true,'A rejection restores the previous seated pose');
                await evaluate(`(()=>{const s=document.querySelector('.game-chat-input').phaser.scene,m=s.multiplayer,p=s.player;
                    m.requestInventory=window.jumpRequest;p.setSeated(false);
                    window.cancelledJump=m.requestJump(true,m.getLocalState());
                    p.setMoveTarget(p.container.x+4,p.container.y,false);})()`);
                await evaluate(`window.cancelledJump`);
                assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.jumpStartedAt===null`),true,'A delayed acknowledgement cannot restart a jump after walking');
                await sleep(150);
                const authoritative=await evaluate(`(async()=>{const s=document.querySelector('.game-chat-input').phaser.scene;return (await s.multiplayer.requestInventory('player:jump',{active:false})).startedAt;})()`);
                assert.equal(authoritative,null);
            }
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: six-piece looped jump, animated limbs, held wand, takeoff/landing, room observer and click-to-stop');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--dance')) {
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.setVanishState(false);
                s.player.setEquipment({bodyColor:'body-color/skin-tan',hair:'hair/short-hair',shirt:'shirt/winter-sweater',pants:'pants/blue-jeans',shoes:'shoes/red-sneakers',hands:'hands/BlueWand'});
                s.movementButton.emit('pointerdown',{},0,0,{stopPropagation(){}});
                s.movementMenu.list.find(o=>o.getData('movementChoice')==='dance').emit('pointerdown',{},0,0,{stopPropagation(){}});
            })()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.dancing===true`);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                p.updateAnimation(0,false);s.events.emit('prerender');const rig=p.clothing.dance.rig;
                if(rig.list.length!==6||p.body.visible)throw Error('Dance must use exactly six independent dressed pieces');
                const names=rig.list.map(o=>o.getData('dancePart'));
                if(new Set(names).size!==6)throw Error('Duplicate dance pieces');
                const dressed={...p.clothing.equipped};
                p.setEquipment({bodyColor:'body-color/white'});p.updateAnimation(0,false);
                const bareHead=rig.list.find(o=>o.getData('dancePart')==='head');
                if(bareHead.width!==37)throw Error('Shoulder outline pixels must not remain attached to the dancing head');
                p.setEquipment({bodyColor:'body-color/white',necklace:'accessory/scarf-necklace'});p.updateAnimation(0,false);
                const head=rig.list.find(o=>o.getData('dancePart')==='head'),scarf=p.clothing.sprites.get('necklace');
                const sf=scarf.frame,source=document.createElement('canvas');source.width=sf.cutWidth;source.height=sf.cutHeight;
                source.getContext('2d').drawImage(sf.source.image,sf.cutX,sf.cutY,sf.cutWidth,sf.cutHeight,0,0,sf.cutWidth,sf.cutHeight);
                const pixels=source.getContext('2d').getImageData(0,0,source.width,source.height).data;
                const image=head.texture.getSourceImage(),ctx=image.getContext('2d');
                // Sample texture coordinates at the joint's rest pose; the
                // live head position bobs during the prerender dance update.
                const hx=-head.displayOriginX,hy=-15-head.displayOriginY;
                for(let y=0;y<source.height;y++)for(let x=0;x<source.width;x++) {
                    const i=(y*source.width+x)*4;if(!pixels[i+3])continue;
                    const px=Math.round(x+scarf.x-scarf.displayOriginX-hx),py=Math.round(y+scarf.y-scarf.displayOriginY-hy);
                    if(px<0||py<0||px>=image.width||py>=image.height)throw Error('Scarf was cropped outside the head piece');
                    const actual=ctx.getImageData(px,py,1,1).data;
                    if(!actual.every((v,c)=>v===pixels[i+c]))throw Error('Every scarf pixel must remain intact on the head piece');
                }
                p.setEquipment({...dressed,hands:null});p.updateAnimation(0,false);
                const captureParts=()=>Object.fromEntries(rig.list.map(o=>[o.getData('dancePart'),o.texture.getSourceImage().toDataURL()]));
                const baseline=captureParts();
                for(const id of ${JSON.stringify(require('../scripts/item-catalog.cjs').buildCatalog().items.filter(item=>item.slot==='hands').map(item=>item.id))}) {
                    p.setEquipment({...dressed,hands:id});p.updateAnimation(0,false);
                    const rendered=captureParts();
                    const unchanged=['head','torso','leftLeg','rightLeg'];
                    const gloves=id==='hands/winter-gloves'||id.startsWith('hands/winter-gloves--');
                    if(!gloves)unchanged.push('rightArm');
                    for(const part of unchanged)if(rendered[part]!==baseline[part])throw Error('Hand item leaked into '+part+': '+id);
                    if(rendered.leftArm===baseline.leftArm)throw Error('Hand item missing from left arm: '+id);
                    if(gloves&&rendered.rightArm===baseline.rightArm)throw Error('Right glove missing: '+id);
                }
                p.setEquipment(dressed);p.updateAnimation(0,false);s.events.emit('prerender');
                const arm=rig.list.find(o=>o.getData('dancePart')==='leftArm');
                if(arm.height<30)throw Error('Wand must be preserved on the left arm without cropping');
                const first=arm.angle;p.clothing.danceStartedAt-=300;s.events.emit('prerender');
                if(Math.abs(arm.angle-first)<1)throw Error('Arms must animate independently');
                s.multiplayer.addRemotePlayer('dance-view',{username:'Dancer',x:720,y:450,dancing:true,danceStartedAt:Date.now(),equipped:p.clothing.equipped});
                const remote=s.multiplayer.remotePlayers.get('dance-view');remote.updateAvatar();
                if(remote.clothing.dance.rig.list.length!==6||!remote.clothing.dance.rig.list.every(o=>o.input))throw Error('Remote dance must render and retain player-card interactions');
                return true;})()`),true);
            await sleep(500);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-dance.png'),Buffer.from(capture.data,'base64'));
            assert.equal(await evaluate(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;
                p.setMoveTarget(p.container.x+20,p.container.y);p.updateAnimation(0,true);
                return !p.dancing&&p.body.visible&&!p.clothing.dance.rig.visible;})()`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: six dressed dance pieces, held wand, animated arms, remote card interactions and movement cancellation');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--cafe-catalog')) {
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('Cafe')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='Cafe' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                if(!s.cafeDecor.menu.input?.enabled)throw Error('Cafe wall menu is not interactive');
                s.cafeDecor.menu.emit('pointerdown',{},0,0,{stopPropagation(){}});
            })()`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.catalogOpen===true`);
            assert.deepEqual(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return {id:s.activeCatalogId,count:s.catalogItems.length,prices:s.catalogItems.every(i=>i.price===(i.id.startsWith('hands/coffee-cup')?30:50)),
                    category:s.inventoryCategory,croissant:s.catalogItems.some(i=>i.id==='hands/croissant'),
                    originalCoffee:s.catalogItems.some(i=>i.id==='hands/coffee-cup')};})()`),
                {id:'cafe',count:9,prices:true,category:'hands',croissant:true,originalCoffee:true});
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: cafe menu opens nine-item catalog, coffee prices 30, milkshakes/croissant prices 50');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--expanded-hands')) {
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('inventory:equip',{itemId:'hands/BlueWand',equip:true})`);
            const rendered = await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                const source=s.textures.get('clothing:hands/BlueWand').getSourceImage();
                const sourceCanvas=document.createElement('canvas');sourceCanvas.width=source.width;sourceCanvas.height=source.height;
                const sourceContext=sourceCanvas.getContext('2d');sourceContext.drawImage(source,0,0);
                const histogram=pixels=>{const counts={};for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]){
                    const key=[...pixels.slice(i,i+4)].join(',');counts[key]=(counts[key]||0)+1;}
                    return JSON.stringify(Object.entries(counts).sort());};
                const expectedPixels=histogram(sourceContext.getImageData(0,0,source.width,source.height).data);
                const bounds=(pixels,w,h)=>{let l=w,t=h,r=-1,b=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]){
                    l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}return {l,t,r,b};};
                const sourcePixels=sourceContext.getImageData(0,0,source.width,source.height).data;
                const sourceBounds=bounds(sourcePixels,source.width,source.height);
                s.multiplayer.addRemotePlayer('hand-image-test',{username:'HandTest',gender:'male',x:700,y:500,
                    equipped:{bodyColor:'body-color/white',hands:'hands/BlueWand'}});
                const r=s.multiplayer.remotePlayers.get('hand-image-test'),keys=new Set();let checked=0;
                for(const texture of ['player','player-walk-1','player-walk-2'])for(const [direction,flip] of
                    [[0,false],[1,false],[2,false],[3,false],[4,false],[5,false],[6,false],[6,true]]){
                    const offset=direction===6?(flip?-6:6):0;
                    for(const avatar of [p,r]) {
                        avatar.body.setTexture(texture,direction).setFlipX(flip);
                        avatar.clothing.update(direction,flip,offset,texture);
                        const prop=avatar.clothing.sprites.get('hands');keys.add(prop.texture.key);
                        if(!prop.visible||prop.frame.name!==direction||prop.flipX!==flip
                            ||prop.x!==offset+(direction===2?3:direction===5?6:[3,4].includes(direction)?-6:0)
                            ||prop.y!==24+(direction===3?6:[4,5].includes(direction)?-6:0))throw Error('Hand alignment or mirroring failed');
                        const f=prop.frame,c=document.createElement('canvas');c.width=f.cutWidth;c.height=f.cutHeight;
                        const ctx=c.getContext('2d');ctx.drawImage(f.source.image,f.cutX,f.cutY,c.width,c.height,0,0,c.width,c.height);
                        const pixels=ctx.getImageData(0,0,c.width,c.height).data;
                        let opaque=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])opaque++;
                        if(opaque<8)throw Error('Prop disappeared in direction '+direction+' '+texture);
                        if(histogram(pixels)!==expectedPixels)throw Error('Original prop pixels were resized, clipped or erased: '+direction+' '+texture);
                        if(direction===2) {
                            let contact=0;
                            for(let y=50;y<=58;y++)for(let x=14;x<=18;x++){
                                const px=x+20-3,py=y+23,i=(py*c.width+px)*4;
                                if(pixels[i+3]>128&&pixels[i]>pixels[i+1]&&pixels[i+1]>pixels[i+2])contact++;
                            }
                            if(!contact)throw Error('Down-left shaft does not meet the visible left hand: '+texture);
                        }
                        if(direction===6) {
                            const b=bounds(pixels,c.width,c.height);let topX=0,topN=0,bottomX=0,bottomN=0;
                            for(let y=b.t;y<=b.b;y++)for(let x=b.l;x<=b.r;x++)if(pixels[(y*c.width+x)*4+3]){
                                if(y<b.t+(b.b-b.t)/3){topX+=x;topN++;}
                                if(y>b.b-(b.b-b.t)/3){bottomX+=x;bottomN++;}
                            }
                            if(topX/topN<=bottomX/bottomN)throw Error('Side wand leans in the wrong direction');
                        }
                        if(direction===0) {
                            const b=bounds(pixels,c.width,c.height),pad=(c.width-64)/2;
                            if(texture==='player'&&(b.l!==sourceBounds.l||b.t!==sourceBounds.t))throw Error('Authored front position was moved');
                            if(b.r-pad>=32)throw Error('Front prop is not on the left hand');
                            for(let y=sourceBounds.t;y<=sourceBounds.b;y++)for(let x=sourceBounds.l;x<=sourceBounds.r;x++){
                                const a=(y*source.width+x)*4,v=((y-sourceBounds.t+b.t)*c.width+x-sourceBounds.l+b.l)*4;
                                for(let channel=0;channel<4;channel++)if(sourcePixels[a+channel]!==pixels[v+channel])throw Error('Front prop orientation differs from the original PNG');
                            }
                        }
                        const behind=avatar.container.getIndex(prop)<avatar.container.getIndex(avatar.body);
                        if(behind!==[1,4,5].includes(direction))throw Error('Incorrect held item depth');
                        checked++;
                    }
                }
                const count=s.textures.getTextureKeys().filter(k=>k.startsWith('clothing:hands/BlueWand:held:')).length;
                p.updateAnimation(0,false);
                p.clothing.setEquipment({...p.clothing.equipped,hands:'hands/coffee-cup'});
                p.clothing.update(6,true,-6,'player-walk-1');
                const legacy=p.clothing.sprites.get('hands').texture.key==='clothing:hands/coffee-cup';
                p.setEquipment(s.registry.get('inventory').equipped);
                return {checked,cached:count===3,legacy,keys:keys.size};
            })()`);
            assert.deepEqual(rendered,{checked:48,cached:true,legacy:true,keys:3});
            const effects=await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                const before=s.events.listenerCount('prerender'),colors=[];
                for(const [id,color] of [['hands/BlueWand',0x63c9ff],['hands/BlueWand--red',0xff6f85],
                    ['hands/BlueWand--green',0x62e99a],['hands/BlueWand--purple',0xc580ff]]){
                    p.clothing.setEquipment({...p.clothing.equipped,hands:id});p.clothing.update(0,false,0,'player');
                    s.events.emit('prerender');const prop=p.clothing.sprites.get('hands'),glow=prop.handGlow;
                    if(!glow?.visible||glow.getData('handEffectColor')!==color)throw Error('Wrong wand effect color: '+id);
                    colors.push(glow.getData('handEffectColor'));
                    p.clothing.update(1,false,0,'player-walk-1');s.events.emit('prerender');
                    if(p.container.getIndex(glow)>p.container.getIndex(p.body))throw Error('Back-facing glow draws through the body');
                }
                p.setEquipment(s.registry.get('inventory').equipped);p.updateAnimation(0,false);
                s.multiplayer.addRemotePlayer('effect-cleanup',{username:'Effects',x:750,y:550,
                    equipped:{bodyColor:'body-color/white',hands:'hands/BlueWand--red'}});
                s.multiplayer.remotePlayers.get('effect-cleanup').container.destroy();s.multiplayer.remotePlayers.delete('effect-cleanup');
                return {count:colors.length,clean:s.events.listenerCount('prerender')===before};
            })()`);
            assert.deepEqual(effects,{count:4,clean:true});
            assert.equal(await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,p=s.player;
                for(const suffix of ['', '--espresso', '--latte', '--mocha']) {
                    p.clothing.setEquipment({...p.clothing.equipped,hands:'hands/coffee-cup'+suffix});
                    for(let direction=0;direction<7;direction++)for(const flipped of [false,true]) {
                        p.clothing.update(direction,flipped,0,'player');s.events.emit('prerender');
                        const steam=p.clothing.sprites.get('hands').coffeeSteam;
                        // The authored legacy cup is completely hidden from behind.
                        if(direction===1) { if(steam?.visible)throw Error('Steam on an empty rear cup frame');continue; }
                        if(!steam?.visible||!Number.isFinite(steam.x)||!Number.isFinite(steam.y))throw Error('Missing coffee steam '+suffix+' direction '+direction);
                    }
                }
                for(const suffix of ['', '--vanilla', '--chocolate', '--banana', '--pistachio']) {
                    p.clothing.setEquipment({...p.clothing.equipped,hands:'hands/strawberry-shake'+suffix});
                    p.clothing.update(0,false,0,'player');s.events.emit('prerender');
                    const prop=p.clothing.sprites.get('hands');
                    if(!prop.visible||prop.coffeeSteam.visible)throw Error('Shake missing or inherited coffee steam');
                }
                p.setEquipment(s.registry.get('inventory').equipped);p.updateAnimation(0,false);
                return true;
            })()`),true,'All drink variants render; coffee steam follows every facing and hides on shakes');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.inventoryCategory='hands';s.openInventory();})()`);
            await until(`!!document.querySelector('.game-chat-input').phaser.scene.inventoryWindow`);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return s.inventoryWindow.list.some(o=>o.texture?.key?.startsWith('clothing:hands/BlueWand:held:'));})()`),true,
                'Inventory avatar uses the generated held image');
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return s.inventoryWindow.list.some(o=>o.getData('itemIconId')==='hands/BlueWand'&&o.frame.cutWidth===104);})()`),true,
                'New item appears as a centered icon in the hands category');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.toggleInventory()`);
            await sleep(400);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.openPlayerCard(s.multiplayer.remotePlayers.get('hand-image-test'));})()`);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return s.playerCard.panel.list.some(o=>o.texture?.key?.startsWith('clothing:hands/BlueWand:held:'));})()`),true,
                'Player card also displays the generated held image');
            await sleep(400);
            const cardCapture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-hand-image-card.png'),Buffer.from(cardCapture.data,'base64'));
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.closePlayerCard(false)`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-hand-image-preview.png'),Buffer.from(capture.data,'base64'));
            console.log('PASS: held image in all 24 poses locally/remotely, shared cache, legacy switch, inventory preview and player card');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--minigame-fixes')) {
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.squareTrees.background.isCropped`),true);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.snowGameEntry.list.find(o=>o.input).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`!!document.querySelector('.snow-start')`);
            await evaluate(`document.querySelector('.snow-start').click()`);
            await until(`document.querySelector('.snow-message').hidden`);
            for(const fraction of [0.93,0.07]) {
                await evaluate(`(() => {const c=document.querySelector('.snow-catch-canvas'),r=c.getBoundingClientRect();
                    c.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+r.width*${fraction},clientY:r.top+r.height*0.8}));})()`);
                await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
                const x=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.snowGame.basketX`);
                assert.ok(Math.abs(x-760*fraction)<1,JSON.stringify({fraction,x}));
                await sleep(100);
                const server=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('snow:state',{})`);
                assert.ok(Math.abs(server.state.basketX-760*fraction)<1,'Server follows pointer without a speed limit');
            }
            await evaluate(`document.querySelector('.snow-catch-screen .resident-close').click()`);
            await until(`!document.querySelector('.snow-finish').hidden`);
            await evaluate(`document.querySelector('.snow-finish').click()`);
            await until(`!document.querySelector('.snow-catch-screen')`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('Cafe')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='Cafe' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.coffeeGameEntry.list.find(o=>o.input).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until(`!!document.querySelector('.coffee-play')`);
            await evaluate(`document.querySelector('.coffee-play').click()`);
            await until(`document.querySelectorAll('.coffee-ticket-recipe span').length===5`);
            for(const [width,height] of [[1366,768],[1280,720],[1100,620],[1920,1080]]) {
                await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(350);
                const layout=await evaluate(`(() => {const n=document.querySelector('.coffee-ticket'),l=n.querySelector('.coffee-ticket-recipe'),
                    r=l.getBoundingClientRect(),b=n.querySelector('.coffee-ticket-time').getBoundingClientRect();
                    return {overflow:l.scrollHeight>l.clientHeight+1,last:l.lastElementChild.textContent,
                        visible:[...l.children].every(e=>{const s=e.getBoundingClientRect();return s.top>=r.top-1&&s.bottom<=r.bottom+1&&s.left>=r.left-1&&s.right<=r.right+1;}),
                        aboveTimer:r.bottom<=b.top+1};})()`);
                assert.ok(!layout.overflow&&layout.visible&&layout.aboveTimer&&layout.last.startsWith('5.'),JSON.stringify({width,height,...layout}));
            }
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-coffee-recipe-fit.png'),Buffer.from(capture.data,'base64'));
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: immediate client/server snow pointer, bounded movement, five visible recipe entries at 100% on four desktop sizes');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--igloo-center')) {
            assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.distantIgloo.input`), false);
            assert.equal(await evaluate(`!!document.querySelector('.game-chat-input').phaser.scene.islandHeartSign.input`), true);
            const signClick = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const play=s.sound.play;let sounds=0;s.sound.play=function(...args){sounds++;return play.apply(this,args);};
                try {s.islandHeartSign.emit('pointerdown');const walking=!s.player.isRunning;
                    s.islandHeartSign.emit('pointerdown');return {walking,running:s.player.isRunning,sounds};}
                finally {s.sound.play=play;}})()`);
            assert.deepEqual(signClick,{walking:true,running:true,sounds:0});
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.pendingTransition.sceneKey`), 'IglooCenter');
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key === 'IglooCenter' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await until(`!document.querySelector('.loading-screen')`);
            const alignment = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return {x:s.igloo.x,y:s.igloo.y,width:s.igloo.displayWidth,height:s.igloo.displayHeight,
                    source:s.igloo.texture.key,room:s.registry.get('inventory').lastRoom};})()`);
            assert.deepEqual(alignment,{x:640,y:360,width:1280,height:720,source:'igloo-center-building',room:'IglooCenter'});
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.decorations.length`),8);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.foregroundTrees.length`),6);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.clouds.length`),3);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.has('limit')`),false);
            assert.deepEqual(await evaluate(`(() => {const cryo=document.querySelector('.game-chat-input').phaser.scene.residents.get('cryo');return {name:cryo.definition.name,x:cryo.container.x,y:cryo.container.y,texture:cryo.definition.texture,speech:cryo.definition.speechLines.length};})()`),{name:'קריו',x:1280*0.64,y:720*0.605,texture:'resident:cryo',speech:5});
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('cryo').openDialogue()`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('cryo').gemGlow.list.length`),2);
            assert.ok(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('cryo').gemGlow.list.every(effect=>!effect.input)`),'Both blue gem effects leave resident interactions available');
            assert.equal(await evaluate(`document.querySelector('#resident-name').textContent`),'קריו');
            assert.ok(await evaluate(`document.querySelector('.resident-greeting').textContent.includes('חוקר את האזורים המושלגים')`));
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.residents.get('cryo').closeDialogue(false)`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.setMoveTarget(640,540)`);
            await until(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;
                return Math.abs(p.container.x-640)<2 && !p.moveTarget;})()`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.setMoveTarget(640,200)`);
            await until(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;
                return p.container.y<420 && !p.moveTarget && !p.isMoving;})()`);
            const stoppedY = await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.container.y`);
            assert.ok(Math.abs(stoppedY-410)<2,
                `Walking toward the doorway stops cleanly at the solid building (y=${stoppedY})`);
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return s.player.container.depth>s.igloo.depth;})()`),true,'Player remains visible in front of the blocked doorway');
            if(process.argv.includes('--capture-center')) {
                const capture=await send('Page.captureScreenshot');
                fs.writeFileSync(path.join(os.tmpdir(),'igloo-center-preview.png'),Buffer.from(capture.data,'base64'));
            }
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.setMoveTarget(1500,500)`);
            await until(`(() => {const p=document.querySelector('.game-chat-input').phaser.scene.player;
                return p.container.x>=1259 && !p.moveTarget;})()`);
            await sleep(200);
            const edge = await evaluate(`new Promise(resolve=>document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.emit('playerBackground',{hidden:false},resolve))`);
            assert.ok(edge.x>=1259,'Server permits the same near-edge position as the client');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.setMoveTarget(1260,900)`);
            await until(`document.querySelector('.game-chat-input').phaser.scene.player.container.y>=699`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.exit.texture.key`),'to-square-sign');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.exit.emit('pointerdown');s.exit.emit('pointerdown');})()`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.player.isRunning`),true);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key === 'Game' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            const returned = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                return Math.hypot(s.player.container.x-s.iglooCenterEntrancePoint.x,s.player.container.y-s.iglooCenterEntrancePoint.y)<10;})()`);
            assert.equal(returned,true);
            if(process.argv.includes('--capture-center')) {
                await until(`!document.querySelector('.loading-screen')`);
                const capture=await send('Page.captureScreenshot');
                fs.writeFileSync(path.join(os.tmpdir(),'island-heart-sign-preview.png'),Buffer.from(capture.data,'base64'));
            }
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: click distant igloo, real approach movement, center alignment/load, world UI and exit near entrance');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--cup-search')) {
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('Cafe')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key === 'Cafe' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:accept',{chainId:'mia-missing-cup'})`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('Shop')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key === 'Shop' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:claim',{chainId:'mia-missing-cup',stepId:'ask-rani'})`);
            await sleep(100);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.children.list.filter(o=>o.getData('cupSearchSpot')&&o.visible).length`),3);
            const far=await evaluate(`new Promise(resolve=>document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.emit('quest:search',{spotId:'rack'},resolve))`);
            assert.equal(far.ok,false,'Server rejects searching remotely');
            for(const [id,x,y] of [['shelves',230,320],['table',285,480],['rack',830,365]]) {
                const ready=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['mia-missing-cup'].steps[1].ready`);
                if(ready)break;
                await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const marker=s.children.list.find(o=>o.getData('cupSearchSpot')==='${id}');
                    marker.emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
                await until(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['mia-missing-cup'].steps[1].checkedSpots.includes('${id}')`);
            }
            await until(`document.querySelector('.game-chat-input').phaser.scene.children.list.filter(o=>o.getData('cupSearchSpot')&&o.visible).length===0`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:claim',{chainId:'mia-missing-cup',stepId:'find-cup'})`);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('Cafe')`);
            await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key === 'Cafe' && document.querySelector('.game-chat-input').phaser.scene.multiplayer.socket.connected`);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.multiplayer.requestInventory('quest:claim',{chainId:'mia-missing-cup',stepId:'return-cup'})`);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').quests['mia-missing-cup'].completed`),true);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: production cup quest, resident handoffs, search markers, real movement/proximity and completion');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--player-blink')) {
            const result=await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,before=s.events.listenerCount('prerender');
                s.multiplayer.addRemotePlayer('blink-test',{username:'BlinkTest',gender:'female',x:650,y:470,equipped:{bodyColor:'body-color/blue'}});
                const p=s.multiplayer.remotePlayers.get('blink-test'),originalTime=s.time.now;
                s.time.now=originalTime+7000;s.events.emit('prerender');
                const patch=p.clothing.blink;
                if(!patch.visible||p.clothing.eyelashes.visible)throw Error('Female eye layers did not close');
                const expected=[70,0,70,70,0,0,35];let checked=0;
                const directions=[[0,false],[1,false],[2,false],[3,false],[4,false],[5,false],[6,false],[6,true]];
                for(const key of ['player','player-walk-1','player-walk-2'])for(const [frame,flip] of directions){
                    p.body.setTexture(key,frame).setFlipX(flip);p.body.x=frame===6?(flip?-6:6):0;
                    p.clothing.update(frame,p.body.flipX,p.body.x,key);s.events.emit('prerender');
                    if(p.body.texture.key!==key||patch.frame.name!==p.body.frame.name)throw Error('Blink changed body/walk frame');
                    if(patch.x!==p.body.x||patch.flipX!==p.body.flipX||patch.tintTopLeft!==p.body.tintTopLeft)throw Error('Blink alignment/tint mismatch');
                    const f=patch.frame,c=s.textures.get(patch.texture.key).getSourceImage().getContext('2d');
                    const data=c.getImageData(f.cutX,f.cutY,64,78).data;let opaque=0;
                    for(let i=3;i<data.length;i+=4)if(data[i])opaque++;
                    if(opaque!==expected[frame])throw Error(key+' frame '+frame+': wrong eye patch area '+opaque);
                    checked++;
                }
                const c=s.textures.get('player:closed-eyes').getSourceImage().getContext('2d');
                const skin=[...c.getImageData(20,26,1,1).data],closed=[...c.getImageData(20,30,1,1).data];
                if(skin[0]<200||closed[0]>100)throw Error('Eye cover/closed line colors incorrect');
                s.time.now=originalTime+7200;s.events.emit('prerender');
                if(patch.visible||!p.clothing.eyelashes.visible)throw Error('Eyes did not reopen');
                p.container.destroy();s.multiplayer.remotePlayers.delete('blink-test');s.time.now=originalTime;
                return {checked,clean:s.events.listenerCount('prerender')===before,local:!!s.player.clothing.blink};
            })()`);
            assert.deepEqual(result,{checked:24,clean:true,local:true});
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: local/remote blinking, all 24 direction/walk frames, skin tint, female lashes, reopening and cleanup');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--world-access')) {
            const names=await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene;
                const before=s.events.listenerCount('prerender');
                s.multiplayer.addRemotePlayer('name-layer-test',{username:'NameLayerTest',x:650,y:470,afk:true});
                const remote=s.multiplayer.remotePlayers.get('name-layer-test');
                remote.container.setAlpha(0.5);window.nameLayerTest=remote;
                return {before,localDetached:s.player.nameText.parentContainer===null,
                    localDepth:s.player.nameText.depth,canopy:s.squareTrees.canopy.depth};
            })()`);
            assert.equal(names.localDetached,true);assert.ok(names.localDepth>80 && names.localDepth<90 && names.localDepth>names.canopy);
            await sleep(100);
            const followed=await evaluate(`({x:nameLayerTest.nameText.x,y:nameLayerTest.nameText.y,
                depth:nameLayerTest.nameText.depth,alpha:nameLayerTest.nameText.alpha,detached:nameLayerTest.nameText.parentContainer===null,
                interactive:!!nameLayerTest.nameText.input})`);
            assert.deepEqual(followed,{x:650,y:507,depth:85,alpha:0.5,detached:true,interactive:false});
            const afk=await evaluate(`({shown:nameLayerTest.afkBadge.visible,letters:nameLayerTest.afkBadge.list.map(o=>o.texture.key),
                y:nameLayerTest.afkBadge.list[0].y,alpha:nameLayerTest.afkBadge.list[0].alpha})`);
            assert.equal(afk.shown,true);assert.deepEqual(afk.letters,['afk-pixel-z','afk-pixel-z','afk-pixel-z']);assert.ok(afk.alpha>0);
            await sleep(150);
            assert.ok(await evaluate('nameLayerTest.afkBadge.list[0].y')<afk.y,'Sleeping letters rise above the player');
            const activeUpdates=await evaluate('nameLayerTest.scene.events.listenerCount("update")');
            await evaluate('void nameLayerTest.afkBadge.setVisible(false)');
            assert.equal(await evaluate('nameLayerTest.afkBadge.visible'),false);
            assert.equal(await evaluate('nameLayerTest.scene.events.listenerCount("update")'),activeUpdates-1);
            const cleanup=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const name=nameLayerTest.nameText;nameLayerTest.container.destroy();s.multiplayer.remotePlayers.delete('name-layer-test');
                return {destroyed:!name.scene,listeners:s.events.listenerCount('prerender')};})()`);
            assert.equal(cleanup.destroyed,true);assert.equal(cleanup.listeners,names.before);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.shopEntrance.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            await until('document.querySelector(".game-chat-input")?.phaser.scene.sys.settings.key==="Shop"');
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('Game',{fromRoom:'Shop'})`);
            await until('document.querySelector(".game-chat-input")?.phaser.scene.sys.settings.key==="Game"');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.cafeEntranceHitArea.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            await until('document.querySelector(".game-chat-input")?.phaser.scene.sys.settings.key==="Cafe"');
            await until('document.querySelector(".game-chat-input")?.phaser.scene.multiplayer.socket.connected');
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.staffButton.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
            await until(`!![...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='שחקנים מחוברים')`);
            await evaluate(`[...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='שחקנים מחוברים').click()`);
            await until(`!!document.querySelector('[data-moderation-owner="onlinePlayersModal"] li')`);
            const online=await evaluate(`document.querySelector('[data-moderation-owner="onlinePlayersModal"]').textContent`);
            assert.ok(online.includes('ReleaseTest')&&online.includes('בית הקפה')&&online.includes('מחוברים כעת: 1'),online);
            assert.equal(online.includes('ManagedTest'),false,'Offline accounts must not appear');
            await evaluate(`document.querySelector('[data-moderation-owner="onlinePlayersModal"] .resident-close').click()`);
            await until(`!document.querySelector('[data-moderation-owner="onlinePlayersModal"]')`);
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: foreground names, follow/vanish alpha and cleanup, both clickable solid doors, admin online-list UI');
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--square-trees')) {
            const trees=await evaluate(`(() => {
                const s=document.querySelector('.game-chat-input').phaser.scene,t=s.squareTrees;
                const source=s.textures.get('square-background-trees').getSourceImage();
                const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
                const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0);
                const original=ctx.getImageData(0,0,canvas.width,canvas.height).data;
                const canopy=s.textures.get(t.canopy.texture.key).getSourceImage().getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
                let green=0,snow=0,ground=0,trunks=0,lowestLeaf=0;
                for(let p=0;p<original.length;p+=4){
                    if(!original[p+3])continue;
                    if(original[p+1]>original[p]&&original[p+1]>original[p+2]){
                        if(canopy[p+3]!==original[p+3])throw Error('Lost foliage pixel at '+p/4);green++;
                        lowestLeaf=Math.max(lowestLeaf,Math.floor(p/4/canvas.width));
                    }
                    if(original[p]>original[p+1]){
                        if(canopy[p+3])throw Error('Trunk drawn over players at '+p/4);trunks++;
                    }else if(original[p]===original[p+1]||original[p+2]>original[p+1]){
                        if(canopy[p+3])snow++;else ground++;
                    }
                    if(canopy[p+3]&&(canopy[p]!==original[p]||canopy[p+1]!==original[p+1]||canopy[p+2]!==original[p+2]))
                        throw Error('Changed foliage color at '+p/4);
                }
                return {green,snow,ground,trunks,behind:s.clouds.every(c=>c.depth<t.background.depth),
                    depth:t.background.depth<s.player.container.depth&&t.canopy.depth>
                        10+(t.canopy.y-t.canopy.displayHeight/2+lowestLeaf*t.canopy.scaleY+s.player.body.displayHeight)/s.scale.height,
                    behindBuildings:t.canopy.depth<s.shopBuilding.depth&&t.canopy.depth<s.cafeBuilding.depth,
                    aligned:t.background.x===t.canopy.x&&t.background.y===t.canopy.y&&t.background.scaleX===t.canopy.scaleX};
            })()`);
            assert.ok(trees.green>0&&trees.snow>0&&trees.ground>0&&trees.trunks>0,JSON.stringify(trees));
            assert.equal(trees.behind,true);assert.equal(trees.depth,true);assert.equal(trees.aligned,true);
            assert.equal(trees.behindBuildings,true);
            const capture=await send('Page.captureScreenshot');
            fs.writeFileSync(path.join(os.tmpdir(),'igloo-square-tree-layers.png'),Buffer.from(capture.data,'base64'));
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            console.log('PASS: pixel-exact canopy, visible trunks/ground, aligned tree layers and cloud/player depth',trees);
            await send('Browser.close').catch(()=>{});return;
        }
        if (process.argv.includes('--native-preview') || process.argv.includes('--phone-browser')) {
            if (process.argv.includes('--phone-browser')) {
                await until('document.body.classList.contains("mobile-world-needs-landscape")');
                await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
                await until('!document.body.classList.contains("mobile-world-needs-landscape")');
                await sleep(300);
            }
            assert.equal(await evaluate('document.body.classList.contains("native-app")'),process.argv.includes('--native-preview'));
            assert.equal(await evaluate('document.body.classList.contains("mobile-world")'),true);
            assert.equal(await evaluate('!!document.querySelector(".mobile-play-coming")'),false);
            assert.equal(await evaluate('document.querySelector(".world-site-navigation .mobile-navigation-toggle").getAttribute("aria-expanded")'),'false');
            await evaluate('document.querySelector(".world-site-navigation .mobile-navigation-toggle").click()');
            await sleep(350);
            const navTop=await evaluate('document.querySelector(".world-site-navigation .site-navigation").getBoundingClientRect().top');
            assert.ok(Math.abs(navTop)<2,'App navigation must meet the viewport top: '+navTop);
            await evaluate('document.querySelector(".world-site-navigation .mobile-navigation-toggle").click()');
            const corners=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const r=s.game.canvas.getBoundingClientRect(),z=s.mobileWorldView.uiZoom;
                const bounds=o=>{const b=o.getBounds();return {left:r.left+(640+(b.left-640)*z)*r.width/1280,
                    right:r.left+(640+(b.right-640)*z)*r.width/1280,top:r.top+(360+(b.top-360)*z)*r.height/720,
                    bottom:r.top+(360+(b.bottom-360)*z)*r.height/720};};
                return {staff:bounds(s.staffButton),logout:bounds(s.children.list.flatMap(o=>o.list||[o]).find(o=>o.texture?.key==='logout-symbol')),
                    store:bounds(s.children.list.flatMap(o=>o.list||[o]).find(o=>o.texture?.key==='exclusive-scroll')),
                    sizes:[s.staffButton,s.vanishButton].map(o=>[o.width,o.height])};})()`);
            assert.ok(corners.staff.left>=0 && corners.staff.left<=8 && corners.staff.bottom>=370 && corners.staff.bottom<=390,JSON.stringify(corners.staff));
            assert.ok(corners.logout.right>=828 && corners.logout.right<=840 && corners.logout.top>=0 && corners.logout.top<=16,JSON.stringify(corners.logout));
            assert.ok(corners.store.left>=0 && corners.store.left<=8 && corners.store.top>=0 && corners.store.top<=16,JSON.stringify(corners.store));
            assert.deepEqual(corners.sizes,[[108,40],[108,40]]);
            const covered=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const v=s.mobileWorldView,r=s.game.canvas.getBoundingClientRect();return {width:v.width*v.scale,height:v.height*v.scale,
                    canvas:[r.left,r.top,r.right,r.bottom],frame:getComputedStyle(document.querySelector('.game-screen-frame')).display};})()`);
            assert.ok(Math.abs(covered.width-844)<1 && Math.abs(covered.height-390)<1,JSON.stringify(covered));
            assert.ok(covered.canvas[0]<=0 && covered.canvas[1]<=0 && covered.canvas[2]>=844 && covered.canvas[3]>=390,JSON.stringify(covered));
            assert.equal(covered.frame,'none');
            // Inspect the composed screen, not just the Text objects: a frame
            // drawn over its label can leave valid text data but blank buttons.
            const staffScreenshot=await send('Page.captureScreenshot');
            const labelPixels=await evaluate(`(async()=>{
                const image=new Image();image.src='data:image/png;base64,${staffScreenshot.data}';await image.decode();
                const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
                const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
                const s=document.querySelector('.game-chat-input').phaser.scene,r=s.game.canvas.getBoundingClientRect();
                const z=s.mobileWorldView.uiZoom,d=image.width/window.innerWidth;
                return [s.staffButton,s.vanishButton].map(button=>{
                    const b=button.getBounds(),left=r.left+(640+(b.left-640)*z)*r.width/1280,
                        top=r.top+(360+(b.top-360)*z)*r.height/720;
                    const width=b.width*z*r.width/1280,height=b.height*z*r.height/720;
                    const pixels=ctx.getImageData(Math.round((left+5)*d),Math.round((top+5)*d),
                        Math.round((width-10)*d),Math.round((height-10)*d)).data;
                    let dark=0;for(let i=0;i<pixels.length;i+=4)
                        if(pixels[i]<90&&pixels[i+1]<135&&pixels[i+2]<170)dark++;
                    return {label:button.text,dark};
                });
            })()`);
            assert.ok(labelPixels.every(button=>button.dark>5),'Staff labels must be visible: '+JSON.stringify(labelPixels));
            await send('Emulation.setFocusEmulationEnabled', {enabled:true});
            await evaluate(`document.querySelector('.game-chat-input').dispatchEvent(new PointerEvent('pointerdown',{cancelable:true}));`);
            await until('document.activeElement?.classList.contains("mobile-chat-text")');
            assert.equal(await evaluate('document.querySelectorAll(".mobile-chat-composer button").length'),0);
            await evaluate(`(() => {const f=document.querySelector('.mobile-chat-text');f.value='App draft';f.dispatchEvent(new Event('input'));f.blur();})()`);
            assert.equal(await evaluate('document.querySelector(".mobile-chat-composer").hidden'),true);
            assert.equal(await evaluate('document.querySelector(".game-chat-input").value'),'App draft');
            await sleep(750);
            const checkBackdrop=async () => {
                const dimensions=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const o=(s.inventoryWindow||s.playerCard?.panel).windowOverlay,v=s.mobileWorldView;
                    return {width:o.width*v.uiZoom,height:o.height*v.uiZoom,requiredWidth:v.width,requiredHeight:v.height,
                        hitWidth:o.input.hitArea.width,shapeWidth:o.width};})()`);
                assert.ok(dimensions.width>=dimensions.requiredWidth && dimensions.height>=dimensions.requiredHeight,JSON.stringify(dimensions));
                assert.equal(dimensions.hitWidth,dimensions.shapeWidth);
            };
            await evaluate(`document.querySelector('.game-chat-input').dispatchEvent(new PointerEvent('pointerdown',{cancelable:true}));`);
            await until('document.activeElement?.classList.contains("mobile-chat-text")');
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.toggleInventory();})()`);
            assert.equal(await evaluate('document.querySelector(".game-chat-input").disabled'),true);
            await evaluate(`document.querySelector('.game-chat-input').dispatchEvent(new PointerEvent('pointerdown',{cancelable:true}));`);
            assert.equal(await evaluate('document.querySelector(".mobile-chat-composer").hidden'),true);
            await sleep(100); await checkBackdrop(); await sleep(350); await checkBackdrop();
            const enlarged=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const m=s.inventoryWindow.mobileWindow; return {height:m.height*m.content.scaleY*s.mobileWorldView.uiZoom*s.mobileWorldView.scale,
                    screen:s.mobileWorldView.height*s.mobileWorldView.scale};})()`);
            assert.ok(enlarged.height>=enlarged.screen-28 && enlarged.height<=enlarged.screen,JSON.stringify(enlarged));
            const closePoint=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const b=s.inventoryWindow.mobileWindow.content.list.find(o=>o.texture?.key==='x-button').getBounds();
                const r=s.game.canvas.getBoundingClientRect(),z=s.mobileWorldView.uiZoom;
                return {x:r.left+(640+(b.centerX-640)*z)*r.width/1280,y:r.top+(360+(b.centerY-360)*z)*r.height/720};})()`);
            await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...closePoint,id:1}]});
            await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await sleep(100);
            assert.equal(await evaluate('document.querySelector(".game-chat-input").disabled'),true,'Closing animation must retain the chat lock');
            // Closing backdrops stay attached to their animated panels until destroy.
            assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const p=s.children.list.find(o=>o.windowClosing&&o.windowOverlay);return !!p&&p.windowOverlay.width*s.mobileWorldView.uiZoom>=s.mobileWorldView.width;})()`),true);
            await sleep(300);
            assert.equal(await evaluate('document.querySelector(".game-chat-input").disabled'),false);
            await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.openShopCatalog('exclusive')`);
            await until('!!document.querySelector(".game-chat-input").phaser.scene.inventoryWindow');
            await sleep(450); await checkBackdrop();
            assert.equal(await evaluate('document.querySelector(".game-chat-input").disabled'),true);
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;s.toggleInventory();})()`); await sleep(350);
            const touch = async (x,y,type='touchStart') => send('Input.dispatchTouchEvent',{
                type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]
            });
            const tap = async selector => {
                const point=await evaluate(`(() => {const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
                await touch(point.x,point.y); await sleep(60); await touch(0,0,'touchEnd');
            };
            const assertFits = async selector => {
                const bounds=await evaluate(`(() => {const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect();
                    return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};})()`);
                assert.ok(bounds.left>=0 && bounds.top>=0 && bounds.right<=844 && bounds.bottom<=390,JSON.stringify({selector,...bounds}));
                return bounds;
            };
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.snowGameEntry.list.find(o=>o.input).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until('!!document.querySelector(".snow-start")'); await sleep(450);
            assert.equal(await evaluate('document.querySelector(".game-chat-input").disabled'),true);
            const snowBounds=await assertFits('.snow-catch-canvas');
            assert.ok(snowBounds.height>=300 && snowBounds.width>=450,JSON.stringify(snowBounds));
            assert.equal(await evaluate('document.querySelector(".snow-catch-screen").parentElement===document.body'),true);
            await tap('.snow-start');
            await until('document.querySelector(".snow-message").hidden');
            await touch(snowBounds.left+60,snowBounds.bottom-45);
            await touch(snowBounds.right-60,snowBounds.bottom-45,'touchMove');
            await touch(0,0,'touchEnd'); await sleep(800);
            assert.ok(await evaluate('document.querySelector(".game-chat-input").phaser.scene.snowGame.basketX')>500);
            await tap('.snow-catch-screen .resident-close');
            await until('!document.querySelector(".snow-message").hidden');
            await tap('.snow-finish'); await until('!document.querySelector(".snow-catch-screen")');
            assert.equal(await evaluate('document.querySelector(".game-chat-input").disabled'),false);
            for (const room of ['Shop','Cafe']) {
                await evaluate(`void document.querySelector('.game-chat-input').phaser.scene.scene.start('${room}')`);
                await until(`document.querySelector('.game-chat-input')?.phaser.scene.sys.settings.key==='${room}'`);
                await sleep(150);
                const exit=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                    const c=s.cameras.getCamera('mobile-ui');return {scroll:s.exit.scrollFactorY,mainIgnored:!!(s.exit.cameraFilter&s.cameras.main.id),
                        uiIgnored:!!(s.exit.cameraFilter&c.id),outlineUiIgnored:!!(s.exitOutline.cameraFilter&c.id)};})()`);
                assert.deepEqual(exit,{scroll:1,mainIgnored:false,uiIgnored:true,outlineUiIgnored:true});
            }
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const request=s.multiplayer.requestInventory.bind(s.multiplayer);
                s.multiplayer.requestInventory=async(action,data)=>{const result=await request(action,data);
                    if(action.startsWith('coffee:')&&result.state)window.latestCoffeeState=result.state;return result;};
                s.coffeeGameEntry.list.find(o=>o.input).emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until('!!document.querySelector(".coffee-play")'); await sleep(450);
            const coffeeBounds=await assertFits('.coffee-stage');
            assert.ok(coffeeBounds.width>=760 && coffeeBounds.height>=330,JSON.stringify(coffeeBounds));
            await tap('.coffee-play'); await until('document.querySelector(".coffee-message").hidden');
            for(const button of ['coffee','milk','cocoa','syrup']) {
                const bounds=await assertFits(`[data-ingredient="${button}"]`);
                assert.ok(bounds.width>=44 && bounds.height>=44,JSON.stringify(bounds));
            }
            const recipe=await evaluate('JSON.parse(document.querySelector(".coffee-ticket").dataset.recipe)');
            for(const ingredient of recipe) await tap(`[data-ingredient="${ingredient}"]`);
            await until('document.querySelector(".coffee-game-screen").dataset.feedback==="correct"');
            const afterOrder=await evaluate(`({orders:latestCoffeeState.orders,choices:latestCoffeeState.choices})`);
            assert.deepEqual(afterOrder,{orders:1,choices:[]});
            for(const [width,height] of [[667,375],[932,430]]) {
                await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true}); await sleep(450);
                const layout=await evaluate(`(() => {const s=document.querySelector('.coffee-stage').getBoundingClientRect();
                    return {stage:[s.left,s.top,s.right,s.bottom],controls:[...document.querySelectorAll('.coffee-ingredients button,.coffee-counter,.coffee-ticket')].map(e=>{
                        const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];})};})()`);
                assert.ok(layout.controls.every(r=>r[0]>=layout.stage[0] && r[1]>=layout.stage[1] && r[2]<=layout.stage[2]+1 && r[3]<=layout.stage[3]+1),JSON.stringify(layout));
            }
            if(process.argv.includes('--capture-native')) {
                const capture=await send('Page.captureScreenshot');
                fs.writeFileSync(path.join(os.tmpdir(),'igloo-native-coffee.png'),Buffer.from(capture.data,'base64'));
            }
            await tap('.coffee-game-screen .resident-close');
            await until('!document.querySelector(".coffee-message").hidden');
            await tap('.coffee-done'); await until('!document.querySelector(".coffee-game-screen")');
            assert.deepEqual(await evaluate('releaseErrors'),[]);
            await evaluate(`window.simulateNativeDeployment=true;window.dispatchEvent(new Event('focus'));`);
            await until('!!document.querySelector(".site-update-notice")');
            await until('!window.simulateNativeDeployment && !!document.querySelector(".game-chat-input")');
            assert.equal(await evaluate('document.body.classList.contains("native-app")'),process.argv.includes('--native-preview'));
            assert.equal(await evaluate('!!document.querySelector(".mobile-play-coming:not([hidden])")'),false);
            assert.equal(await evaluate('sessionStorage.getItem("vw.autoUpdateTarget")'),'native-hosted-deployment-test');
            console.log('PASS: phone corners, enlarged windows, full backdrops, touch-controlled snow, coffee order completion and phone game layouts');
            console.log('PASS: hosted phone client detects a deployment, reloads, retains login and preserves phone UI');
            await send('Browser.close').catch(()=>{}); return;
        }
        const openEmailSettings = async () => {
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.children.list.find(o=>o.texture?.key==='settings-button').emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
            await until('!!document.querySelector(".settings-recovery-email input:not(:disabled)")');
        };
        await openEmailSettings();
        await evaluate(`(() => {const f=document.querySelector('.settings-recovery-email'); f.elements.email.value='settings-browser@example.com'; f.requestSubmit();})()`);
        await until('document.querySelector(".settings-recovery-email").dataset.locked === "true"');
        assert.equal(await evaluate('document.querySelector(".settings-recovery-email input").readOnly'), true);
        assert.equal(await evaluate('document.querySelector(".settings-recovery-email button").hidden'), true);
        await evaluate('document.querySelector(".settings-screen .resident-close").click()'); await sleep(400);
        await openEmailSettings();
        assert.equal(await evaluate('document.querySelector(".settings-recovery-email input").value'), 'settings-browser@example.com');
        assert.equal(await evaluate('document.querySelector(".settings-recovery-email input").readOnly'), true);
        await evaluate('document.querySelector(".settings-screen .resident-close").click()'); await sleep(400);
        const localPlayerBefore = await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            return JSON.stringify({inventory:s.registry.get('inventory'),user:s.registry.get('auth').user,username:s.player.username});})()`);
        assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene; s.toggleInventory();
            const found=s.inventoryWindow.list.some(child=>/איפוס|מחיקת שחקן/.test(child.text||'')); s.toggleInventory(); return found;})()`), false);
        await sleep(400);
        await evaluate(`document.querySelector('.game-chat-input').phaser.scene.staffButton.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
        await until(`!![...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='פתיחת כרטיס ועריכת תיק')`);
        await evaluate(`[...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='פתיחת כרטיס ועריכת תיק').click()`);
        await evaluate(`(() => {const f=document.querySelector('.admin-inventory-lookup'); f.elements.username.value='ReleaseTest'; f.requestSubmit();})()`);
        await until('document.querySelectorAll(".admin-inventory-item").length > 20');
        for (const [width, height] of [[1100,620],[420,740],[1280,900]]) {
            await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false}); await sleep(450);
            const layout = await evaluate(`(() => {const d=document.querySelector('.admin-inventory-dialogue'), s=d.querySelector('.window-content');
                s.scrollTop=s.scrollHeight; s.scrollLeft=-100; const left=s.scrollLeft; s.scrollLeft=100;
                return {width:s.clientWidth,scrollWidth:s.scrollWidth,left,right:s.scrollLeft,vertical:s.scrollHeight>s.clientHeight};})()`);
            assert.ok(layout.scrollWidth <= layout.width+1, 'Admin inventory must never overflow horizontally');
            assert.equal(layout.left,0); assert.equal(layout.right,0); assert.equal(layout.vertical,true);
        }
        await evaluate(`document.querySelector('.admin-inventory-dialogue .window-content').scrollTop=0`);
        await evaluate(`(() => {const f=document.querySelector('.admin-inventory-lookup'); f.elements.username.value='ManagedTest'; f.requestSubmit();})()`);
        await until('!!document.querySelector(".admin-inventory-editor")');
        assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            return JSON.stringify({inventory:s.registry.get('inventory'),user:s.registry.get('auth').user,username:s.player.username});})()`), localPlayerBefore, 'Inspecting another player must not replace the admin inventory or appearance');
        assert.equal(await evaluate('document.querySelector("[data-balance=currency]").textContent'), '456');
        assert.equal(await evaluate('document.querySelector("[data-balance=rankingPoints]").textContent'), '123');
        assert.equal(await evaluate('document.querySelector("[data-balance=superCoins]").textContent'), '7');
        assert.ok(await evaluate(`!!document.querySelector('.admin-player-age-form')`));
        await evaluate(`(() => {const f=document.querySelector('.admin-player-age-form');f.elements.days.value='42';f.requestSubmit();})()`);
        await until(`document.querySelector('.admin-player-age').textContent==='גיל הדמות: 42 ימים'`);
        assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            return JSON.stringify({inventory:s.registry.get('inventory'),user:s.registry.get('auth').user,username:s.player.username});})()`),localPlayerBefore,'Editing another character age does not change the administrator identity');
        await evaluate(`(() => {const f=document.querySelector('.admin-inventory-editor'); f.elements.search.value='black-shirt'; f.elements.search.dispatchEvent(new Event('input'));})()`);
        await until('!!document.querySelector("[data-suggested-item=\\"shirt/black-shirt\\"]")');
        await evaluate(`document.querySelector('[data-suggested-item="shirt/black-shirt"]').click();
            document.querySelector('.admin-inventory-editor').elements.quantity.value='3'; document.querySelector('.admin-inventory-editor').requestSubmit();`);
        await until('!!document.querySelector("[data-item-id=\\"shirt/black-shirt\\"]")');
        assert.equal(await evaluate('document.querySelector("[data-item-id=\\"shirt/black-shirt\\"]").textContent.includes("3")'), true);
        await evaluate('document.querySelector("[data-item-id=\\"shirt/black-shirt\\"]").click(); document.querySelector(".admin-inventory-remove").click()');
        await until('!document.querySelector("[data-item-id=\\"shirt/black-shirt\\"]")');
        assert.equal(await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            return JSON.stringify({inventory:s.registry.get('inventory'),user:s.registry.get('auth').user,username:s.player.username});})()`), localPlayerBefore, 'Editing another player must not change the administrator');
        await evaluate('document.querySelector(".admin-inventory-dialogue .resident-close").click()'); await sleep(450);
        await evaluate(`[...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='איפוס או מחיקת שחקן').click()`);
        await evaluate(`(() => {const f=document.querySelector('.admin-reset-form'); f.elements.operation.value='delete'; f.elements.username.value='ManagedTest'; f.requestSubmit();})()`);
        await until('!document.querySelector(".admin-reset-confirm").hidden');
        await evaluate(`(() => {const f=document.querySelector('.admin-reset-form'); f.elements.confirmation.value='ManagedTest'; f.requestSubmit();})()`);
        await until('document.querySelector(".admin-reset-form").parentElement.textContent.includes("נמחק")');
        const users = JSON.parse(fs.readFileSync(path.join(directory,'data','accounts.json'),'utf8')).users;
        assert.equal(users.some(user=>user.username==='ManagedTest'),false);
        assert.equal(users.find(user=>user.username==='ReleaseTest').profileDetailsVersion,1);
        assert.deepEqual(await evaluate('window.releaseErrors'),[]);
        console.log('PASS: legacy profile modal blocks play/Escape, optional email, admin inventory preview/add/remove and confirmed full deletion UI');
        await send('Browser.close').catch(()=>{}); return;
    }
    if (process.argv.includes('--registration-recovery')) {
        const namePeer = require('socket.io-client').io(origin, { auth: { account: true }, reconnection: false });
        peers.push(namePeer);
        await new Promise((resolve, reject) => { namePeer.once('connect', resolve); namePeer.once('connect_error', reject); });
        const taken = await new Promise((resolve, reject) => namePeer.timeout(5000).emit('auth:register', { legalConsent: acceptedRegistrationConsent, username: 'TakenName', password: 'taken-test-password', birthDate: '2000-01-01' }, (error, value) => error ? reject(error) : resolve(value)));
        assert.equal(taken.ok, true); namePeer.disconnect();
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".registration-next")).display'), 'none');
        assert.equal(await evaluate('!!document.querySelector(".account-beta-notice")'), false);
        assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".account-forgot")).display'), 'none');
        await evaluate('document.querySelector("[data-mode=register]").click()'); await sleep(650);
        assert.equal(await evaluate('document.querySelector(".account-panel").dataset.registrationStep'), '1');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".account-forgot")).display'), 'none');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".registration-preview-name")).display'), 'none');
        assert.equal(await evaluate('document.querySelector(".account-hint").textContent'), '');
        assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".registration-next")).display'), 'none');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".registration-next")).boxShadow'), 'none');
        await evaluate(`document.querySelector('[data-starter-color="body-color/pink"]').click();
            document.querySelector('input[name=gender][value=female]').click();
            document.querySelector('.registration-next').click();`);
        assert.equal(await evaluate('document.querySelector(".account-panel").dataset.registrationStep'), '2');
        assert.equal(await evaluate('document.querySelector(".account-layout").getAnimations().some(animation => animation.id === "registration-step-transition")'), true);
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');
            f.elements.username.value='TakenName'; f.elements.username.dispatchEvent(new Event('input'));
            f.elements.password.value=f.elements.confirm.value='first-test-password'; f.elements.birthDate.value='2000-01-01';})()`);
        await until('document.querySelector(".registration-name-status").textContent.includes("כבר קיים")');
        await evaluate('document.querySelector(".registration-next").click()'); await sleep(100);
        assert.equal(await evaluate('document.querySelector(".account-panel").dataset.registrationStep'), '2');
        await evaluate(`(() => {const f=document.querySelector('.account-panel form'); f.elements.username.value='Fuuuck123'; f.elements.username.dispatchEvent(new Event('input'));})()`);
        assert.equal(await evaluate('document.querySelector(".registration-name-status").textContent.includes("אינן מתאימות")'), true);
        assert.equal(await evaluate(`(() => {const f=document.querySelector('.account-panel form');
            return Math.abs(f.elements.password.getBoundingClientRect().top-f.elements.confirm.getBoundingClientRect().top)<2;})()`), true);
        for (const [width, height] of [[1100, 620], [420, 740], [1280, 900]]) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
            await sleep(450);
            const layout = await evaluate(`(() => {const p=document.querySelector('.account-panel'), r=p.getBoundingClientRect(), c=document.querySelector('.site-page-content').getBoundingClientRect();
                return { zoom: p.style.zoom, width:r.width, fits:r.bottom<=c.bottom+1 && r.top>=c.top-1 };})()`);
            console.log('Signup step two:', JSON.stringify({ width, height, ...layout }));
            assert.equal(layout.fits, true);
        }
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".registration-preview")).display'), 'none');
        await evaluate(`(() => { const f=document.querySelector('.account-panel form');
            f.elements.username.value='RecoveryTest'; f.elements.username.dispatchEvent(new Event('input')); f.elements.password.value=f.elements.confirm.value='first-test-password';
            f.elements.birthDate.value='2000-01-01'; f.requestSubmit(); })()`);
        await until('document.querySelector(".account-panel").dataset.registrationStep === "3"');

        await evaluate("(() => {const f=document.querySelector('.account-panel form');for(const name of ['documentsAccepted','guardianDeclared'])if(!f.elements[name].disabled)f.elements[name].checked=true;})()");
        assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".registration-preview-name")).display'), 'none');
        assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".registration-preview")).display'), 'none');
        assert.equal(await evaluate('document.querySelector(".registration-preview-name").textContent'), 'RecoveryTest');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".registration-next")).display'), 'none');
        await evaluate('document.querySelector(".registration-back").click()');
        assert.equal(await evaluate('document.querySelector(".account-panel form").elements.username.value'), 'RecoveryTest');
        await evaluate('document.querySelector(".registration-next").click()');
        for (const [width, height] of [[1100,620], [420,740], [1280,900]]) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
            await sleep(450);
            assert.equal(await evaluate(`(() => { const p=document.querySelector('.account-panel').getBoundingClientRect();
                const c=document.querySelector('.site-page-content').getBoundingClientRect(); return p.bottom<=c.bottom+1 && p.top>=c.top-1; })()`), true);
        }
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');
            f.elements.email.value='browser@example.com'; f.requestSubmit();})()`);
        await until('!!document.querySelector(".game-chat-input")');
        // Clear only this isolated browser's saved login, then return to the menu.
        await evaluate(`sessionStorage.removeItem('vw.session'); location.reload()`);
        await until('!!document.querySelector(".account-forgot")');
        assert.equal(await evaluate(`(() => {document.querySelector('.account-forgot').click();
            return document.querySelector('.account-recovery-dialog').getAnimations().some(a => a.id==='recovery-slide-up');})()`), true);
        await sleep(550);
        const closePosition = await evaluate(`(() => {const r=document.querySelector('.recovery-close').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...closePosition }); await sleep(200);
        assert.equal(await evaluate(`(() => {const d=document.querySelector('.account-recovery-dialog');
            return d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight;})()`), true, 'Hovering the X must not create scrollbars');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".recovery-submit")).boxShadow'), 'none');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".account-recovery-dialog .recovery-restart")).display'), 'none');
        await evaluate(`(() => {const f=document.querySelector('.account-recovery-dialog form');
            f.elements.username.value='RecoveryTest'; f.elements.email.value='browser@example.com'; f.requestSubmit();})()`);
        await until('document.querySelector(".account-recovery-dialog")?.dataset.step === "1"');
        for (let i=0;i<50 && !recoveryEmails.length;i++) await sleep(50);
        assert.equal(recoveryEmails.length,1);
        const wrong = recoveryEmails[0].code === '000000' ? '111111' : '000000';
        await evaluate(`(() => {const f=document.querySelector('.account-recovery-dialog form'); f.elements.code.value=${JSON.stringify(wrong)}; f.requestSubmit();})()`);
        await until('!!document.querySelector(".recovery-status").textContent');
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog").dataset.step'), '1');
        assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".account-recovery-dialog .recovery-restart")).display'), 'none');
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog .recovery-restart").disabled'), true);
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog .recovery-restart").textContent.startsWith("שליחת קוד מחדש (")'), true);
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog").dataset.step'), '1');
        await evaluate(`(() => {const f=document.querySelector('.account-recovery-dialog form'); f.elements.code.value=${JSON.stringify(recoveryEmails.at(-1).code)}; f.requestSubmit();})()`);
        await until('document.querySelector(".account-recovery-dialog")?.dataset.step === "2"');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".account-recovery-dialog .recovery-restart")).display'), 'none');
        await evaluate(`document.querySelector('.account-recovery-dialog [data-password-field="password"]').click()`);
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog form").elements.password.type'), 'text');
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog form").elements.confirm.type'), 'password');
        await evaluate(`document.querySelector('.account-recovery-dialog [data-password-field="password"]').click()`);
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog form").elements.password.type'), 'password');
        await evaluate(`document.querySelector('.account-recovery-dialog [data-password-field="confirm"]').click()`);
        assert.equal(await evaluate('document.querySelector(".account-recovery-dialog form").elements.confirm.type'), 'text');
        await evaluate(`(() => {const f=document.querySelector('.account-recovery-dialog form');
            f.elements.password.value=f.elements.confirm.value='new-test-password'; f.requestSubmit();})()`);
        await until('document.querySelector(".account-recovery-dialog")?.dataset.step === "3"');
        await evaluate('document.querySelector(".recovery-submit").click()');
        await evaluate(`(() => {const f=document.querySelector('.account-panel form');
            f.elements.username.value='RecoveryTest'; f.elements.password.value='new-test-password'; f.requestSubmit();})()`);
        await until('!!document.querySelector(".game-chat-input")');
        const user = JSON.parse(fs.readFileSync(path.join(directory,'data','accounts.json'),'utf8')).users.find(user => user.username === 'RecoveryTest');
        assert.equal(user.starterColor,'body-color/pink'); assert.equal(user.gender,'female');
        assert.equal(user.birthDate,'2000-01-01'); assert.equal(user.email,'browser@example.com');
        assert.deepEqual(await evaluate('window.releaseErrors'),[]);
        console.log('PASS: three signup steps, saved appearance, back navigation, viewport fit, private email, wrong/right OTP, new password and real login');
        await send('Browser.close').catch(() => {}); return;
    }
    if (process.argv.includes('--entry-stability')) {
        assert.equal(await evaluate('!!document.querySelector(".account-beta-notice")'), false);
        for (const [width, height] of [[1100, 620], [900, 560], [420, 740], [1280, 900]]) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
            for (const mode of ['login', 'register']) {
                await evaluate(`document.querySelector('[data-mode=${mode}]').click()`); await sleep(800);
                const layout = await evaluate(`(async () => {
                    const panel = document.querySelector('.account-panel'), values = [];
                    for (let i = 0; i < 45; i++) {
                        await new Promise(requestAnimationFrame);
                        const r = panel.getBoundingClientRect(); values.push({ x: r.x, y: r.y, width: r.width, height: r.height, zoom: panel.style.zoom });
                    }
                    const range = key => Math.max(...values.map(v => v[key])) - Math.min(...values.map(v => v[key]));
                    const r = panel.getBoundingClientRect(), content = document.querySelector('.site-page-content').getBoundingClientRect();
                    return { rangeX: range('x'), rangeY: range('y'), rangeWidth: range('width'), rangeHeight: range('height'),
                        zooms: [...new Set(values.map(v => v.zoom))], panelBottom: r.bottom, contentBottom: content.bottom };
                })()`);
                console.log('Entry stability:', JSON.stringify({ width, height, mode, ...layout }));
                assert.ok(Math.max(layout.rangeX, layout.rangeY, layout.rangeWidth, layout.rangeHeight) < 1,
                    'The entry panel must remain stationary while idle');
                assert.ok(layout.panelBottom <= layout.contentBottom + 1, 'The complete form must fit');
            }
        }
        await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 620, deviceScaleFactor: 1, mobile: false });
        await evaluate('document.querySelector("[data-mode=login]").click()'); await sleep(800);
        for (const text of ['מתחברים…', 'בקשת הכניסה לבטא נשלחה וממתינה לאישור מנהל. אפשר לחזור ולהתחבר לאחר קבלת האישור.', '']) {
            const transition = await evaluate(`(async () => {
                document.querySelector('.account-status').textContent = ${JSON.stringify(text)};
                await new Promise(requestAnimationFrame);
                const animation = document.querySelector('.account-panel').getAnimations().find(a => a.id === 'entry-panel-resize');
                return animation ? { duration: animation.effect.getTiming().duration, frames: animation.effect.getKeyframes() } : null;
            })()`);
            assert.ok(transition, 'Status changes should smoothly animate the entry panel');
            assert.equal(transition.duration, 320);
            assert.notEqual(transition.frames[0].transform, 'none');
            assert.equal(transition.frames.at(-1).transform, 'none');
            await sleep(450);
            assert.equal(await evaluate(`document.querySelector('.account-panel').getAnimations().some(a => a.id === 'entry-panel-resize' && a.playState === 'running')`), false);
        }
        assert.deepEqual(await evaluate('releaseErrors'), []);
        console.log('PASS: stable beta entry layout, animated short/long/cleared status messages and settled transitions');
        await send('Browser.close').catch(() => {}); return;
    }
    if (process.argv.includes('--beta-whitelist')) {
        const register = async username => {
            await until('document.querySelector(".account-panel").getAttribute("aria-busy") === "false"');
            await evaluate('document.querySelector("[data-mode=register]").click()');
            await sleep(600);
            await evaluate('document.querySelector(".registration-next").click()');
            await evaluate(`(() => {
                const form = document.querySelector('.account-layout form');
                form.elements.username.value = ${JSON.stringify(username)};
                form.elements.password.value = 'release-test-password'; form.elements.confirm.value = 'release-test-password';
                form.elements.birthDate.value = '2000-01-01';
                form.requestSubmit();
            })()`);
            await until('document.querySelector(".account-panel").dataset.registrationStep === "3"');

            await evaluate("(() => {const f=document.querySelector('.account-panel form');for(const name of ['documentsAccepted','guardianDeclared'])if(!f.elements[name].disabled)f.elements[name].checked=true;})()");
            await evaluate('document.querySelector(".account-panel form").requestSubmit()');
            await until('document.querySelector(".account-status").textContent.includes("אישור הצוות")');
        };
        await register('BetaBrowserPending');
        assert.equal(await evaluate('document.querySelector(".account-panel").dataset.mode'), 'login');
        assert.equal(await evaluate('!!document.querySelector(".account-beta-notice")'), false);
        assert.equal(await evaluate('document.querySelector(".account-beta-owner").hidden'), true);
        assert.equal(await evaluate('!!document.querySelector(".game-chat-input")'), false);
        await evaluate('document.querySelector(".beta-request-send").click()');
        await until('document.querySelector(".account-status").textContent.includes("ממתינה לאישור מנהל")');
        assert.equal(await evaluate('document.querySelector(".beta-request-send").hidden'), true);
        assert.equal(await evaluate('!!document.querySelector(".beta-request-check")'), false);
        const pendingToken = await evaluate('sessionStorage.getItem("vw.session")');
        await send('Page.reload');
        await until('document.querySelector(".account-status")?.textContent.includes("ממתינה לאישור מנהל")');
        await register('ReleaseTest');
        await until('document.querySelector(".account-beta-owner").hidden === false');
        await evaluate(`(() => {
            document.querySelector('[name=ownerSecret]').value = ${JSON.stringify(activationSecret)};
            document.querySelector('.account-beta-owner button').click();
        })()`);
        await until('!!document.querySelector(".game-chat-input")'); await sleep(1600);
        const position = await evaluate(`(() => {
            const rect = document.querySelector('#game-container > canvas').getBoundingClientRect();
            return { x: rect.left + 40 * rect.width / 1280, y: rect.top + 690 * rect.height / 720 };
        })()`);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...position, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...position, button: 'left', clickCount: 1 });
        await until('!!document.querySelector("[data-moderation-owner=staffModal]")');
        await until(`Array.from(document.querySelectorAll('[data-moderation-owner=staffModal] button')).some(button => button.textContent === 'ניהול רשימת הבטא')`);
        await evaluate(`Array.from(document.querySelectorAll('[data-moderation-owner=staffModal] button')).find(button => button.textContent === 'ניהול רשימת הבטא').click()`);
        await until('!!document.querySelector(".beta-whitelist-form")');
        await until('document.querySelector(".beta-whitelist-requests").textContent.includes("BetaBrowserPending")');
        await evaluate(`Array.from(document.querySelectorAll('.beta-whitelist-request button')).find(button => button.textContent === 'אישור').click()`);
        await until('document.querySelectorAll(".beta-whitelist-request").length === 0');
        await until('document.querySelector(".beta-whitelist-users").textContent.includes("BetaBrowserPending")');
        // Keep exercising the manual name entry as well as request approval.
        await evaluate(`(() => { const form = document.querySelector('.beta-whitelist-form');
            form.elements.username.value = 'BetaBrowserPending'; form.requestSubmit(); })()`);
        await until('document.querySelector(".beta-whitelist-users").textContent.includes("BetaBrowserPending")');
        const { io: connect } = require('socket.io-client');
        const tester = connect(origin, { auth: { token: pendingToken, room: 'Cafe' }, reconnection: false, transports: ['websocket'] });
        peers.push(tester);
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('Approved tester cannot connect')), 4000);
            tester.once('currentPlayers', () => { clearTimeout(timer); resolve(); });
        });
        const removed = new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('Removed tester was not disconnected')), 4000);
            tester.once('accessDenied', () => { clearTimeout(timer); resolve(); });
        });
        await evaluate('document.querySelector(".beta-whitelist-user button").click()'); await removed;
        await until('document.querySelectorAll(".beta-whitelist-user").length === 0');
        await evaluate(`Array.from(document.querySelectorAll('[data-moderation-owner=betaWhitelistModal] button')).find(button => button.textContent === 'פתיחת הכניסה לכולם').click()`);
        await until('document.querySelector("[data-moderation-owner=betaWhitelistModal]").textContent.includes("הכניסה פתוחה")');
        assert.deepEqual(await evaluate('releaseErrors'), []);
        console.log('PASS: beta notice, waiting after signup/resume, pre-entry owner activation, staff whitelist UI, approval, live removal and open-beta toggle');
        await send('Browser.close').catch(() => {}); return;
    }
    const assertPanelBelowNavigation = async () => {
        const layout = await evaluate(`(() => {
            const nav = document.querySelector('.site-navigation').getBoundingClientRect();
            const panel = document.querySelector('.account-panel').getBoundingClientRect();
            const content = document.querySelector('.site-page-content');
            return { navBottom: nav.bottom, panelTop: panel.top, panelBottom: panel.bottom,
                contentBottom: content.getBoundingClientRect().bottom, scrollTop: content.scrollTop,
                mode: document.querySelector('.account-panel').dataset.mode };
        })()`);
        assert.ok(layout.panelTop >= layout.navBottom + 8, 'Page frame must stay below the navigation');
        assert.equal(layout.scrollTop, 0);
        if (['login', 'register'].includes(layout.mode)) {
            assert.ok(layout.panelBottom <= layout.contentBottom - 4, 'Complete entry form must fit without scrolling');
        }
    };
    await assertPanelBelowNavigation();
    await evaluate('document.querySelector(".account-store-button").click()');
    await until('document.querySelector(".account-panel").dataset.mode === "shop"');
    await sleep(600);
    await assertPanelBelowNavigation();
    assert.equal(await evaluate('document.querySelector(".main-menu-shop").hidden'), false);
    assert.equal(await evaluate('document.querySelector(".account-layout").hidden'), true);
    assert.equal(await evaluate('document.querySelectorAll(".account-tabs [role=tab]").length'), 2);
    assert.equal(await evaluate('document.querySelectorAll(".site-navigation button").length'), 3);
    assert.equal(await evaluate('document.querySelectorAll(".main-menu-shop-package").length'), 3);
    const largePackageLayout = await evaluate(`(() => {
        const card = document.querySelector('.main-menu-shop-package[data-package="large"]').getBoundingClientRect();
        const element = document.querySelector('.main-menu-shop .super-coin-bag img');
        const image = element.getBoundingClientRect();
        const canvas = document.createElement('canvas'); canvas.width = element.naturalWidth; canvas.height = element.naturalHeight;
        const ctx = canvas.getContext('2d'); ctx.drawImage(element, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let left = canvas.width, right = 0, top = canvas.height, bottom = 0;
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
            if (pixels[(y * canvas.width + x) * 4 + 3] > 8) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
        }
        const holder = document.querySelector('.main-menu-shop .super-coin-bag').getBoundingClientRect();
        return { card: { x: card.x, width: card.width }, image: { x: image.x, width: image.width }, holder: { x: holder.x, width: holder.width },
            artworkOffset: image.left + (left + right + 1) / 2 * image.width / canvas.width - card.left - card.width / 2,
            offset: image.left + image.width / 2 - card.left - card.width / 2 };
    })()`);
    assert.ok(Math.abs(largePackageLayout.artworkOffset) < 1, 'Visible artwork must be horizontally centered in its card');
    const packageLayout = await evaluate(`(() => {
        const cards=[...document.querySelectorAll('.main-menu-shop-package')];
        const page=document.querySelector('.site-page-content');
        return {prices:cards.map(c=>c.querySelector('.main-menu-shop-price').getBoundingClientRect().top),
            buttons:cards.map(c=>c.querySelector('button').getBoundingClientRect().top),
            images:cards.map(c=>c.querySelector('img').getAttribute('src')),
            horizontal:page.scrollWidth>page.clientWidth};})()`);
    assert(Math.max(...packageLayout.prices)-Math.min(...packageLayout.prices)<1);
    assert(Math.max(...packageLayout.buttons)-Math.min(...packageLayout.buttons)<1);
    assert.equal(packageLayout.images[1], 'assets/ui/MiddlePack.png');
    assert.equal(packageLayout.images[2], 'assets/ui/bag-of-supercoins.png');
    assert.equal(packageLayout.horizontal, false);
    for (const [width, height] of [[900, 560], [420, 740], [1280, 900]]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await sleep(250);
        const overflow = await evaluate(`(() => {const p=document.querySelector('.site-page-content');
            p.scrollLeft=999;return {overflow:p.scrollWidth>p.clientWidth,left:p.scrollLeft};})()`);
        assert.equal(overflow.overflow, false, `Store must not overflow horizontally at ${width}x${height}`);
        assert.equal(overflow.left, 0);
    }
    assert.equal(await evaluate('document.querySelectorAll(".main-menu-shop-package button:disabled").length'), 3);
    assert.ok(await evaluate('document.querySelector(".main-menu-shop-notice").textContent.includes("אינה זמינה")'));
    assert.equal(await evaluate('document.querySelectorAll(".main-menu-shop input").length'), 0);
    await evaluate('document.querySelector("[data-view=blog]").click()');
    await sleep(600);
    await assertPanelBelowNavigation();
    assert.equal(await evaluate('document.querySelector(".site-blog").hidden'), false);
    assert.equal(await evaluate('document.querySelector(".main-menu-shop").hidden'), true);
    assert.equal(await evaluate('document.querySelector(".site-navigation [aria-current=page]").dataset.view'), 'blog');
    assert.equal(await evaluate('document.querySelectorAll(".site-blog-post").length'), 1);
    assert.equal(await evaluate('document.querySelector(".site-blog-post h3").textContent'), 'ברוכים הבאים לאיגלו!');
    await until('document.querySelector(".site-blog-image").naturalWidth > 0');
    await evaluate('document.querySelector(".site-blog-card .site-blog-image").click()');
    await until('!!document.querySelector(".blog-post-dialog[open]")');
    assert.equal(await evaluate('document.querySelector("#blog-post-title").textContent'), 'ברוכים הבאים לאיגלו!');
    assert.ok(await evaluate('document.querySelector(".blog-post-author").textContent.includes("Koko")'));
    assert.ok(await evaluate('document.querySelector(".blog-post-author").textContent.includes("מנהל")'));
    assert.ok(await evaluate('document.querySelector(".blog-post-dialog article").textContent.includes("כאן תוכלו ליצור דמות")'));
    await until('document.querySelector(".blog-post-dialog .site-blog-image").naturalWidth > 0');
    await until('document.querySelector(".blog-author-portrait")?.dataset.loaded === "true"');
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".blog-post-dialog article")).scrollbarWidth'), 'none');
    await evaluate('document.querySelector(".blog-post-dialog .legal-document-close").click()');
    await until('!document.querySelector(".blog-post-dialog")');
    assert.equal(await evaluate('document.activeElement.classList.contains("site-blog-card")'), true);
    await evaluate('document.querySelector(".site-blog-card h3").click()');
    await until('!!document.querySelector(".blog-register-link")');
    await evaluate('document.querySelector(".blog-register-link").click()');
    await until('!document.querySelector(".blog-post-dialog")');
    await sleep(600);
    assert.equal(await evaluate('document.querySelector(".account-panel").dataset.mode'), 'register');
    assert.equal(await evaluate('document.querySelector(".site-navigation [aria-current=page]").dataset.view'), 'play');
    await assertPanelBelowNavigation();
    for (const [width, height] of [[1100, 620], [900, 560], [420, 740]]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await sleep(700);
        await assertPanelBelowNavigation();
    }
    await send('Emulation.clearDeviceMetricsOverride');
    await sleep(700);
    await assertPanelBelowNavigation();
    assert.equal(await evaluate('document.querySelectorAll(".site-navigation button svg, .site-navigation button img").length'), 0);
    assert.equal(await evaluate('document.querySelector(".main-menu-shop").hidden'), true);
    assert.equal(await evaluate('document.querySelector(".account-layout").hidden'), false);
    await evaluate('document.querySelector("[data-view=shop]").click()');
    await sleep(600);
    assert.equal(await evaluate('document.querySelectorAll(".main-menu-shop-package button:disabled").length'), 3);
    await evaluate('document.querySelector("[data-view=play]").click()');
    await sleep(600);
    assert.equal(await evaluate('document.querySelector(".account-panel").dataset.mode'), 'register');
    await evaluate('document.querySelector("[data-mode=login]").click()');
    await sleep(600);
    console.log('PASS: integrated store tab, animated transitions, packages, disabled checkout and return to login/register');
    for (const kind of ['rules', 'privacy']) {
        await evaluate(`document.querySelector('[data-document="${kind}"]').click()`);
        await until('!!document.querySelector(".legal-document[open]")');
        assert.equal(await evaluate('document.querySelector(".legal-document").matches(":modal")'), true);
        assert.ok(await evaluate('document.querySelector(".legal-document article").textContent.includes("גיל 5")'));
        assert.ok(await evaluate('document.querySelector(".legal-document-notice").textContent.includes("טיוטה")'));
        assert.equal(await evaluate('document.querySelectorAll(".legal-document script").length'), 0);
        assert.equal(await evaluate(`document.querySelector('.legal-document a[href="mailto:igloo.virtual.world@gmail.com"]').textContent`), 'igloo.virtual.world@gmail.com');
        assert.equal(await evaluate(`document.querySelector('.legal-document a[href^="mailto:"]').dir`), 'ltr');
        assert.equal(await evaluate(`document.querySelector('.legal-document article').textContent.includes('(mailto:')`), false);
        await evaluate('document.querySelector(".legal-document-close").click()');
        await until('!document.querySelector(".legal-document")');
        assert.equal(await evaluate('document.activeElement.dataset.document'), kind);
    }
    console.log('PASS: login rules/privacy buttons, draft documents, native modal, close and focus restoration');
    const loginLogoWidth = await evaluate('document.querySelector(".account-logo").getBoundingClientRect().width');
    await evaluate(`document.querySelector('[data-mode="register"]').click()`);
    assert.equal(await evaluate(`document.querySelector('.account-logo').getAnimations().some(animation => {
        const frames = animation.effect.getKeyframes();
        return frames.length > 1 && frames[0].width && frames[0].width !== frames.at(-1).width;
    })`), true, 'Logo must animate between different widths');
    await sleep(650);
    assert.ok(await evaluate('document.querySelector(".account-logo").getBoundingClientRect().width') < loginLogoWidth);
    await evaluate('document.querySelector(".registration-next").click()');
    assert.equal(await evaluate(`(() => { const input = document.querySelector('.account-panel input[name=username]');
        input.value = 'Игрок'; return input.checkValidity(); })()`), false);
    assert.equal(await evaluate(`(() => { const input = document.querySelector('.account-panel input[name=username]');
        input.value = 'שלוםTest'; return input.checkValidity(); })()`), true);
    await evaluate(`
        const form = document.querySelector('.account-panel form');
        form.elements.username.value = 'ReleaseTest';
        form.elements.password.value = form.elements.confirm.value = 'release-test-password';
        form.elements.birthDate.value = '2000-01-01';
        form.requestSubmit();
    `);
    await until('document.querySelector(".account-panel").dataset.registrationStep === "3"');

    await evaluate("(() => {const f=document.querySelector('.account-panel form');for(const name of ['documentsAccepted','guardianDeclared'])if(!f.elements[name].disabled)f.elements[name].checked=true;})()");
    await evaluate('document.querySelector(".account-panel form").requestSubmit()');
    await until('!!document.querySelector(".game-chat-input")');
    if (process.argv.includes('--coupons')) {
        await sleep(600);
        await evaluate(`(async () => {const s=document.querySelector('.game-chat-input').phaser.scene;
            const result=await s.multiplayer.requestInventory('admin:activate',{secret:${JSON.stringify(activationSecret)}});
            s.registry.set('auth',{...s.registry.get('auth'),user:result.user});s.registry.set('rankUpQueue',[]);s.scene.restart();})()`);
        await until(`!!document.querySelector('.game-chat-input')?.phaser.scene.staffButton`);
        await sleep(600);
        await evaluate(`document.querySelector('.game-chat-input').phaser.scene.staffButton.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
        await until(`!![...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='ניהול קודים')`);
        await evaluate(`[...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='ניהול קודים').click()`);
        await until(`!!document.querySelector('.coupon-admin-form') && !document.querySelector('.coupon-admin-form button').disabled`);
        await evaluate(`(() => {const f=document.querySelector('.coupon-admin-form');f.elements.code.value='BROWSER-CODE';
            f.elements.currency.value='40';f.elements.rankingPoints.value='5';f.elements.superCoins.value='2';
            f.elements.itemId.value='shirt/black-shirt';f.elements.maxRedemptions.value='2';f.requestSubmit();})()`);
        await until(`document.querySelector('.coupon-list').textContent.includes('BROWSER-CODE')`);
        await evaluate(`document.querySelector('.coupon-screen .resident-close').click()`);
        await until(`!document.querySelector('.coupon-screen')`);
        await evaluate(`document.querySelector('.staff-center-dialogue .resident-close').click()`);
        await until(`!document.querySelector('.moderation-screen')`);
        const openCoupon = async () => {
            const p=await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                const b=s.children.list.find(o=>o.texture?.key==='coupon-button');const r=s.game.canvas.getBoundingClientRect();
                return {x:r.left+b.x*r.width/1280,y:r.top+b.y*r.height/720};})()`);
            await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});
            await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});
            await until(`!!document.querySelector('.coupon-redeem-form')`);
        };
        await openCoupon();
        await evaluate(`(() => {const f=document.querySelector('.coupon-redeem-form');f.elements.code.value='browser-code';f.requestSubmit();})()`);
        await until(`!!document.querySelector('[data-quest-action=coupon-done]')`);
        assert.equal(await evaluate(`!!document.querySelector('.coupon-item-reward canvas')`),true);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`),140);
        await evaluate(`document.querySelector('[data-quest-action=coupon-done]').click()`);
        await until(`!document.querySelector('.coupon-screen')`);
        await openCoupon();
        await evaluate(`(() => {const f=document.querySelector('.coupon-redeem-form');f.elements.code.value='BROWSER-CODE';f.requestSubmit();})()`);
        await until(`document.querySelector('.coupon-status').textContent.includes('כבר מימשתם')`);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`),140);
        await evaluate(`document.querySelector('.coupon-screen .resident-close').click()`);
        await until(`!document.querySelector('.coupon-screen')`);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),true);
        assert.deepEqual(await evaluate('releaseErrors'),[]);
        await evaluate(`document.querySelector('.game-chat-input').phaser.scene.staffButton.emit('pointerdown',{},0,0,{stopPropagation(){}})`);
        await until(`!![...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='ניהול קודים')`);
        await evaluate(`[...document.querySelectorAll('.moderation-button')].find(b=>b.textContent==='ניהול קודים').click()`);
        await until(`!!document.querySelector('.coupon-entry button:not(:disabled)')`);
        assert.equal(await evaluate(`document.querySelector('.coupon-entry').textContent.includes('מימושים: 1 / 2')`),true);
        await evaluate(`document.querySelector('.coupon-entry button').click()`);
        await until(`document.querySelector('.coupon-entry').textContent.includes('מבוטל')`);
        console.log('PASS: staff coupon creation/cancellation/counts, native button redemption, combined rewards, item preview, duplicate feedback and restored input');
        await send('Browser.close').catch(()=>{});return;
    }
    if (process.argv.includes('--clothing-pixels')) {
        const items = require('../scripts/item-catalog.cjs').buildCatalog().items
            .filter(item => item.palette && item.id !== 'hat/hanukia-bow--colorful');
        const result = await evaluate(`(() => {
            const s=document.querySelector('.game-chat-input').phaser.scene;
            let checked=0;
            const pixels=image=>{const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
                const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,c.width,c.height).data;};
            for(const item of ${JSON.stringify(items)}) {
                s.player.clothing.setEquipment({[item.slot]:item.id});
                s.player.clothing.update(0,false,0,'player');
                const sprite=s.player.clothing.sprites.get(item.slot);
                const source=s.textures.get(item.texture).getSourceImage(), output=sprite.texture.getSourceImage();
                if(source.width!==output.width||source.height!==output.height)throw Error(item.id+': resized sheet');
                const before=pixels(source),after=pixels(output);
                for(let i=0;i<before.length;i+=4){
                    if(before[i+3]!==after[i+3])throw Error(item.id+': changed transparency');
                    if(!before[i+3])continue;
                    const rgb=(before[i]<<16)|(before[i+1]<<8)|before[i+2];
                    const hex='#'+rgb.toString(16).padStart(6,'0');
                    const expected=item.palette[hex]?parseInt(item.palette[hex].slice(1),16):rgb;
                    const actual=(after[i]<<16)|(after[i+1]<<8)|after[i+2];
                    if(expected!==actual)throw Error(item.id+': pixel mismatch at '+i/4);
                }
                if(sprite.clothingColorFilter?.active)throw Error(item.id+': active hue filter');
                checked++;
            }
            return checked;
        })()`);
        assert.equal(result, items.length);
        assert.deepEqual(await evaluate('releaseErrors'), []);
        console.log(`PASS: ${result} clothing palettes preserve every pixel location, alpha and exact mapped color in the browser`);
        await send('Browser.close').catch(() => {}); return;
    }
    async function verifyRankReward() {
        const expectedLevel=process.argv.includes('--recalculated-rank') ? 7 : 8;
        const expectedCoins=expectedLevel===7 ? 440 : 595;
        await until(`!!document.querySelector('.rank-reward-retroactive')`);
        assert.ok((await evaluate(`document.querySelector('.rank-up-dialogue h2').textContent`)).includes(String(expectedLevel)));
        assert.ok((await evaluate(`document.querySelector('.rank-reward-coins').textContent`)).includes(String(expectedCoins)));
        assert.equal(await evaluate(`document.querySelectorAll('.rank-up-badge').length`),1);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`),false);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.cache.audio.exists('achievement-sfx')`),true);
        const balance=await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`);
        await evaluate(`document.querySelector('[data-quest-action=rank-up-done]').click()`);
        await until(`!document.querySelector('.rank-up-screen')`);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').rankRewardNotices.length`),0);
        await send('Page.reload');
        await until(`!!document.querySelector('.game-chat-input')?.phaser.scene.multiplayer.socket.connected`);
        await sleep(500);
        assert.equal(await evaluate(`!!document.querySelector('.rank-up-screen')`),false);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').currency`),balance);
        if(expectedLevel===7) {
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.registry.set('rankUpQueue',[{userId:s.registry.get('auth').user.id,from:7,to:8}]);})()`);
            await sleep(200);
            assert.equal(await evaluate(`!!document.querySelector('.rank-up-screen')`),false);
            assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('rankUpQueue').length`),0);
        }
        console.log('PASS: current rank '+expectedLevel+', '+expectedCoins+' coins, badge, achievement audio, modal input lock, acknowledgement and reload without duplication');
    }
    if (process.argv.includes('--snow-rank-up')) {
        await sleep(600);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').level`), 2);
        await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            s.snowGameEntry.list.find(o=>o.texture?.key==='snow-game-snowman').emit('pointerdown',{},0,0,{stopPropagation(){}});})()`);
        await until('!!document.querySelector(".snow-start")');
        await evaluate(`document.querySelector('.snow-start').click()`);
        await until(`document.querySelector('.snow-start').hidden`);
        if (process.argv.includes('--pending-invitation')) {
            await evaluate(`(() => {const n=document.createElement('div');n.className='resident-screen trade-request-screen';
                n.dataset.testInvitation='true';document.getElementById('game-container').append(n);})()`);
        }
        snowElapsed = process.argv.includes('--natural-snow') ? require('../shared/snow-catch.json').duration : 2500;
        await sleep(400);
        if (!process.argv.includes('--natural-snow')) await evaluate(`document.querySelector('.snow-catch-dialogue .resident-close').click()`);
        await until(`!document.querySelector('.snow-finish').hidden`);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.registry.get('inventory').level`), 3);
        assert.equal(await evaluate(`!!document.querySelector('.rank-up-screen')`), false, 'Celebration waits for results to close');
        await evaluate(`document.querySelector('.snow-finish').click()`);
        await until(`!!document.querySelector('.rank-up-screen')`);
        assert.equal(await evaluate(`document.querySelector('.rank-up-caption').textContent`), 'מדרגה 2 לדרגה 3');
        await evaluate(`document.querySelector('[data-quest-action=rank-up-done]').click()`);
        await until(`!document.querySelector('.rank-up-screen')`);
        assert.deepEqual(await evaluate('releaseErrors'), []);
        console.log('PASS: real snow reward advances rank 2 to 3, defers through results and celebrates after close');
        await send('Browser.close').catch(() => {}); return;
    }
    if (process.argv.includes('--rank-up')) {
        await sleep(600);
        await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            window.rankUpSounds=0; const play=s.sound.play;
            s.sound.play=function(key,...args){if(key==='levelup-sfx')window.rankUpSounds++;return play.call(this,key,...args);};
            if(!s.cache.audio.exists('levelup-sfx'))throw Error('Missing rank-up sound');})()`);
        await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            s.snowGame={};s.multiplayer.applyInventory({...s.registry.get('inventory'),level:2,rankingPoints:100});})()`);
        await sleep(250);
        assert.equal(await evaluate('!!document.querySelector(".rank-up-screen")'), false);
        assert.equal(await evaluate('rankUpSounds'), 0, 'Sound waits until the celebration appears');
        await evaluate(`document.querySelector('.game-chat-input').phaser.scene.snowGame=null`);
        await until('!!document.querySelector(".rank-up-screen")');
        await sleep(1800);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('.rank-up-old')).opacity`), '0');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('.rank-up-new')).opacity`), '1');
        assert.equal(await evaluate(`document.querySelector('.rank-up-caption').textContent`), 'מדרגה 1 לדרגה 2');
        assert.equal(await evaluate('rankUpSounds'), 1);
        assert.equal(await evaluate(`document.querySelector('.rank-up-screen').style.getPropertyValue('--rank-rgb')`), '71, 169, 247');
        await evaluate(`document.querySelector('[data-quest-action=rank-up-done]').click()`);
        await until('!document.querySelector(".rank-up-screen")');
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').phaser.scene.input.enabled`), true);
        await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
            s.multiplayer.applyInventory({...s.registry.get('inventory')});})()`);
        await sleep(300);
        assert.equal(await evaluate('!!document.querySelector(".rank-up-screen")'), false);
        assert.equal(await evaluate('rankUpSounds'), 1, 'Repeated inventory does not replay the sound');
        for (const [level, color] of [[3,'206, 89, 231'],[4,'239, 80, 84'],[5,'245, 173, 47'],[6,'90, 207, 94'],[7,'157, 57, 239']]) {
            await evaluate(`(() => {const s=document.querySelector('.game-chat-input').phaser.scene;
                s.multiplayer.applyInventory({...s.registry.get('inventory'),level:${level}});})()`);
            await until('!!document.querySelector(".rank-up-screen")');
            assert.equal(await evaluate(`document.querySelector('.rank-up-screen').style.getPropertyValue('--rank-rgb')`), color);
            assert.equal(await evaluate('rankUpSounds'), level-1);
            await evaluate(`document.querySelector('[data-quest-action=rank-up-done]').click()`);
            await until('!document.querySelector(".rank-up-screen")');
        }
        assert.deepEqual(await evaluate('releaseErrors'), []);
        console.log('PASS: rank-up animation, minigame deferral, confirmation, input restoration and no duplicate celebration');
        await send('Browser.close').catch(() => {}); return;
    }
    if (process.argv.includes('--exclusive-close')) {
        await sleep(600);
        await evaluate(`window.releaseErrorStacks=[];addEventListener('error', e=>releaseErrorStacks.push(e.error?.stack||e.message));`);
        for (const delay of Array.from({length: 20}, (_, i) => [0, 50, 200, 450, 800][i % 5])) {
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.openShopCatalog('exclusive')`);
            await sleep(delay);
            await evaluate(`document.querySelector('.game-chat-input').phaser.scene.toggleInventory()`);
            await sleep(600);
            const state = await evaluate(`(() => {const scene=document.querySelector('.game-chat-input').phaser.scene;
                return {panels:scene.children.list.filter(o=>o.windowOverlay).map(o=>({y:o.y,closing:o.windowClosing,active:o.active,children:o.list.length})),
                    errors:releaseErrors,stacks:releaseErrorStacks,inventory:!!scene.inventoryWindow,input:scene.input.enabled};})()`);
            assert.deepEqual(state.panels, []);
            assert.equal(state.inventory, false); assert.equal(state.input,true);
            assert.deepEqual(state.errors, [], JSON.stringify(state.stacks));
        }
        console.log('PASS: 20 exclusive-shop closes during and after opening leave no modal overlays, blocked input or effect errors');
        await send('Browser.close').catch(() => {}); return;
    }
    if (process.argv.includes('--trade-layout')) {
        const { io: connect } = require('socket.io-client');
        const connectPeer = async auth => {
            const peer = connect(origin, { auth, transports: ['websocket'], reconnection: false });
            peers.push(peer);
            await new Promise(resolve => peer.once(auth.account ? 'connect' : 'currentPlayers', resolve));
            return peer;
        };
        const request = (peer, name, data) => new Promise((resolve, reject) =>
            peer.timeout(4000).emit(name, data, (error, value) => error ? reject(error) : resolve(value)));
        const accountPeer = await connectPeer({ account: true });
        const auth = await request(accountPeer, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'TradePeer', password: 'browser-peer-password' });
        const peer = await connectPeer({ token: auth.token, room: 'Game' });
        const targetId = await evaluate('document.querySelector(".game-chat-input").phaser.scene.multiplayer.socket.id');
        assert.equal((await request(peer, 'trade:request', { targetId })).ok, true);
        await until('!!document.querySelector(".trade-request-actions")');
        await evaluate('document.querySelector("[data-quest-action=trade-accept]").click()');
        await until('!!document.querySelector(".trade-inventory")');
        // Populate the visual fixture with many items to exercise scrolling.
        await evaluate(`(() => {const w=document.querySelector('.game-chat-input').phaser.scene.tradeWindow;
            w.state.unlimitedItems=true;w.render();})()`);
        for (const [width, height] of [[1280, 900], [1366, 768], [1100, 620], [900, 560]]) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
            await sleep(700);
            const layout = await evaluate(`(() => {
                const inventory=document.querySelector('.trade-inventory'), slot=inventory.querySelector('.trade-slot');
                inventory.scrollTop=0;
                const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height};};
                return {inventory:rect(inventory),slot:rect(slot),chat:rect(document.querySelector('.trade-chat')),
                    dialogue:rect(document.querySelector('.trade-dialogue')),scrollable:inventory.scrollHeight>inventory.clientHeight};
            })()`);
            assert(layout.slot.bottom <= layout.inventory.bottom + 1, `Items clipped at ${width}x${height}: ${JSON.stringify(layout)}`);
            assert(layout.inventory.bottom <= layout.chat.top + 1, 'Chat must not cover the item list');
            assert(layout.dialogue.top >= 0 && layout.dialogue.bottom <= height, 'Trade dialogue fits the viewport');
            assert(layout.scrollable, 'Additional item rows remain scrollable');
            console.log(`PASS: trade inventory and chat fit at ${width}x${height}`);
        }
        assert.deepEqual(await evaluate('releaseErrors'), []);
        await send('Browser.close').catch(() => {}); return;
    }
    if (process.argv.includes('--chat-focus')) {
        await sleep(1600);
        const alignment = await evaluate(`(() => {
            const input=document.querySelector('.game-chat-input'), scene=input.phaser.scene;
            const canvas=document.querySelector('#game-container > canvas').getBoundingClientRect(), r=input.getBoundingClientRect();
            const panels=scene.children.list.filter(o=>o.texture?.key==='chat-bar-frame');
            const buttons=['inv-button','emoji-button','quest-button','coupon-button','settings-button'].map(key=>scene.children.list.find(o=>o.texture?.key===key));
            const send=scene.children.list.find(o=>o.texture?.key==='send-button');
            return {inputCenterY:((r.top+r.bottom)/2-canvas.top)*720/canvas.height,
                contentCenterX:(send.x-send.displayWidth/2+(r.right-canvas.left)*1280/canvas.width)/2,
                chatX:panels[0].x, y:panels[0].y, panels:panels.length, controlsX:buttons[2].x, buttons:buttons.map(o=>({x:o.x,y:o.y}))};
        })()`);
        assert(Math.abs(alignment.inputCenterY-alignment.y)<1);
        assert(Math.abs(alignment.contentCenterX-alignment.chatX)<=1);
        assert.equal(alignment.panels,3);
        assert.equal((alignment.buttons[0].x+alignment.buttons[4].x)/2, alignment.controlsX);
        alignment.buttons.forEach(button=>assert.equal(button.y,alignment.y));
        await evaluate('document.querySelector(".game-chat-input").focus()');
        for (const message of ['hello first', 'hello again']) {
            await evaluate(`(() => { const input = document.querySelector('.game-chat-input'); input.value = ${JSON.stringify(message)};
                input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
            await until('document.querySelector(".game-chat-input").value === ""');
            assert.equal(await evaluate('document.activeElement === document.querySelector(".game-chat-input")'), true);
            await sleep(950);
        }
        await evaluate('document.querySelector(".game-chat-input").value = "hello send button"');
        const position = await evaluate(`(() => { const r = document.querySelector('#game-container > canvas').getBoundingClientRect();
            return { x: r.left + 356 * r.width / 1280, y: r.top + 676 * r.height / 720 }; })()`);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...position, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...position, button: 'left', clickCount: 1 });
        await until('document.querySelector(".game-chat-input").value === ""');
        assert.equal(await evaluate('document.activeElement === document.querySelector(".game-chat-input")'), true);
        assert.deepEqual(await evaluate('releaseErrors'), []);
        console.log('PASS: chat caret stays focused after consecutive Enter messages and clicking the send button');
        await send('Browser.close').catch(() => {}); return;
    }
    assert.equal(await evaluate('document.querySelectorAll(".account-screen").length'), 0);
    await until('!!document.querySelector(".world-site-navigation")');
    const assertWorldFits = async () => {
        const bounds = await evaluate(`(() => {
            const canvas = document.querySelector('#game-container > canvas').getBoundingClientRect();
            const nav = document.querySelector('.world-site-navigation').getBoundingClientRect();
            return { top: canvas.top, bottom: canvas.bottom, navBottom: nav.bottom, viewport: innerHeight,
                pageHeight: document.documentElement.scrollHeight, width: canvas.width };
        })()`);
        assert.ok(bounds.top >= bounds.navBottom + 4, 'Canvas must start just below the compact header');
        assert.ok(bounds.top - bounds.navBottom <= 12, 'Header must not leave a large empty gap');
        assert.ok(bounds.bottom <= bounds.viewport, 'Complete canvas must fit the visible viewport');
        assert.ok(bounds.pageHeight <= bounds.viewport + 1, 'World page must not require scrolling');
    };
    await assertWorldFits();
    assert.equal(await evaluate(`(() => {
        const nav = document.querySelector('.world-site-navigation');
        const canvas = document.querySelector('#game-container > canvas');
        const before = canvas.getBoundingClientRect();
        nav.remove(); const without = canvas.getBoundingClientRect();
        document.body.insertBefore(nav, document.querySelector('#app'));
        return before.width === without.width && before.height === without.height;
    })()`), true, 'World navigation must not reduce the game canvas dimensions');
    await evaluate('document.querySelector(".world-site-navigation [data-view=shop]").click()');
    await until('!!document.querySelector(".world-site-screen")');
    assert.equal(await evaluate('document.querySelectorAll(".world-site-screen .main-menu-shop-package").length'), 3);
    await evaluate('document.querySelector(".world-site-navigation [data-view=blog]").click()');
    await until('!!document.querySelector(".world-site-screen .site-blog")');
    await evaluate('document.querySelector(".world-site-screen .site-blog-card h3").click()');
    await until('!!document.querySelector(".blog-post-dialog[open]")');
    await evaluate('document.querySelector(".blog-post-dialog .legal-document-close").click()');
    await until('!document.querySelector(".blog-post-dialog")');
    await evaluate('document.querySelector(".world-site-navigation [data-view=play]").click()');
    await until('!document.querySelector(".world-site-screen")');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F11', code: 'F11', windowsVirtualKeyCode: 122 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F11', code: 'F11', windowsVirtualKeyCode: 122 });
    await until('document.fullscreenElement === document.querySelector("#game-container")');
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".world-site-navigation")).display'), 'none');
    await evaluate('document.exitFullscreen()');
    await until('!document.fullscreenElement');
    assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".world-site-navigation")).display'), 'none');
    await sleep(400);
    await assertWorldFits();
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    await assertWorldFits();
    assert.ok(await evaluate('document.querySelector("#game-container > canvas").getBoundingClientRect().width') > 1100,
        'A short viewport must not suddenly halve the game size');
    await send('Emulation.clearDeviceMetricsOverride');
    await sleep(600);
    await assertWorldFits();
    console.log('PASS: animated logo sizes, world navigation, shop/blog panels, unchanged canvas size and fullscreen hiding');
    // Saved credentials use the built bundle's same-origin server URL, never localhost:3001.
    const saved = JSON.parse(fs.readFileSync(path.join(directory, 'data', 'accounts.json'), 'utf8'));
    assert.equal(saved.users[0].username, 'ReleaseTest');
    assert.ok(fs.existsSync(path.join(directory, 'data', 'players', saved.users[0].id + '.json')));
    if (process.argv.includes('--admin-activation') || process.argv.includes('--moderation')) {
        await sleep(1600);
        const position = await evaluate(`(() => {
            const r = document.querySelector('#game-container > canvas').getBoundingClientRect();
            return { x: r.left + 976 * r.width / 1280, y: r.top + 676 * r.height / 720 };
        })()`);
        const clickSettings = async () => {
            await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...position, button: 'left', clickCount: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...position, button: 'left', clickCount: 1 });
        };
        await clickSettings();
        await until('!!document.querySelector(".settings-admin-activation")');
        await evaluate(`(() => {
            const f = document.querySelector('.settings-admin-activation');
            f.elements.secret.value = ${JSON.stringify(activationSecret)};
            f.requestSubmit();
        })()`);
        await until('!document.querySelector(".settings-screen")');
        await sleep(1600);
        const record = JSON.parse(fs.readFileSync(path.join(directory, 'data', 'accounts.json'), 'utf8')).users[0];
        assert.ok(record.bootstrapAdminHash);
        const { Accounts } = require('../server/accounts.cjs');
        const account = await new Accounts(path.join(directory, 'data', 'accounts.json'))
            .login({ username: 'ReleaseTest', password: 'release-test-password' });
        assert.equal(account.user.isAdmin, true);
        await clickSettings();
        await until('!!document.querySelector(".settings-screen")');
        assert.equal(await evaluate('!!document.querySelector(".settings-admin-activation")'), false);
        console.log('PASS: owner activates admin through Settings and reconnects with the activated account');
    }
    if (process.argv.includes('--moderation')) {
        await evaluate(`document.querySelector('.settings-screen .resident-close').click()`);
        await until('!document.querySelector(".settings-screen")');
        const { io: connect } = require('socket.io-client');
        const connectPeer = async auth => {
            const peer = connect(origin, { auth, transports: ['websocket'], reconnection: false }); peers.push(peer);
            const event = auth.account ? 'connect' : 'currentPlayers';
            const initial = await new Promise(resolve => peer.once(event, resolve));
            return { peer, initial };
        };
        const request = (peer, name, data) => new Promise((resolve, reject) =>
            peer.timeout(4000).emit(name, data, (error, value) => error ? reject(error) : resolve(value)));
        const accountPeer = (await connectPeer({ account: true })).peer;
        const auth = await request(accountPeer, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'BrowserPeer', password: 'browser-peer-password' });
        const { peer, initial } = await connectPeer({ token: auth.token, room: 'Game', player: { x: 742, y: 500 } });
        const clickWorld = async (x, y) => {
            const position = await evaluate(`(() => { const r = document.querySelector('#game-container > canvas').getBoundingClientRect();
                return { x: r.left + ${x} * r.width / 1280, y: r.top + ${y} * r.height / 720 }; })()`);
            await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...position, button: 'left', clickCount: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...position, button: 'left', clickCount: 1 });
        };
        await sleep(500);
        assert.equal(Object.values(initial).some(player => player.username === 'ReleaseTest'), false);
        const ownerJoined = new Promise(resolve => peer.once('playerJoined', resolve));
        await clickWorld(50, 644);
        const ownerId = (await ownerJoined).id;
        await clickWorld(40, 684);
        await until('!!document.querySelector("[data-moderation-owner=staffModal]")');
        await until('!!document.querySelector("[data-moderation-owner=staffModal] select[name=enabled]")');
        await evaluate(`(() => {
            const form = document.querySelector('[data-moderation-owner=staffModal] select[name=enabled]').form;
            form.elements.username.value = 'BrowserPeer'; form.requestSubmit();
        })()`);
        await until(`document.querySelector('[data-moderation-owner=staffModal] .moderation-status').textContent.includes('עודכנה')`);
        const peerRole = await request(accountPeer, 'auth:resume', auth.token);
        assert.equal(peerRole.user.isModerator, true); assert.equal(peerRole.inventory.unlimitedItems, false);
        await evaluate(`Array.from(document.querySelectorAll('[data-moderation-owner=staffModal] button')).find(button => button.textContent === 'יומן צ׳אט וכניסות').click()`);
        await until('!!document.querySelector(".staff-chatlog-entry")');
        assert.equal(await evaluate('document.querySelector(".staff-chatlog-entries").textContent.includes("BrowserPeer")'), true);
        assert.equal((await request(peer, 'chatMessage', 'Chatlog refresh check')).ok, true);
        await evaluate(`Array.from(document.querySelectorAll('[data-moderation-owner=staffChatlogModal] button')).find(button => button.textContent === 'רענון').click()`);
        await until('document.querySelector(".staff-chatlog-entries").textContent.includes("Chatlog refresh check")');
        await evaluate('document.querySelector("[data-moderation-owner=staffChatlogModal] .resident-close").click()');
        await until('!document.querySelector("[data-moderation-owner=staffChatlogModal]")');
        await evaluate(`(() => {
            const form = document.querySelector('.staff-announcement-form');
            form.elements.scope.value = 'all'; form.elements.message.value = 'Browser <img src=x> announcement'; form.requestSubmit();
        })()`);
        await until('!!document.querySelector(".staff-announcement-screen")');
        assert.equal(await evaluate('document.querySelector("#staff-announcement-title").textContent'), 'המנהל ReleaseTest מוסר:');
        assert.equal(await evaluate('document.querySelector(".staff-announcement-message").textContent'), 'Browser <img src=x> announcement');
        assert.equal(await evaluate('document.querySelectorAll(".staff-announcement-message img").length'), 0);
        assert.equal(await evaluate('document.querySelector(".staff-announcement-avatar")?.getAttribute("aria-label")'), 'ReleaseTest');
        assert.equal(await evaluate('document.querySelector(".staff-announcement-avatar").getBoundingClientRect().height > 0'), true);
        assert.equal(await evaluate('document.querySelectorAll(".staff-announcement-label").length'), 0);
        assert.equal(await evaluate('document.querySelector(".staff-announcement-badge")?.getAttribute("aria-label")'), 'מנהל');
        assert.equal((await request(peer, 'staff:announce', { id: 'browser-mod-announcement', scope: 'room', message: 'Second announcement' })).ok, true);
        await evaluate('document.querySelector(".staff-announcement-screen [data-quest-action=close]").click()');
        await until(`document.querySelector('.staff-announcement-message')?.textContent === 'Second announcement'`);
        assert.equal(await evaluate('document.querySelector("#staff-announcement-title").textContent'), 'המפקח BrowserPeer מוסר:');
        assert.equal(await evaluate('document.querySelector(".staff-announcement-badge")?.getAttribute("aria-label")'), 'מפקח');
        await evaluate('document.querySelector(".staff-announcement-screen [data-quest-action=close]").click()');
        await until('!document.querySelector(".staff-announcement-screen")');
        await evaluate(`document.querySelector('[data-moderation-owner=staffModal] .resident-close').click()`);
        await until('!document.querySelector("[data-moderation-owner=staffModal]")');
        await sleep(400);
        await clickWorld(742, 500);
        await sleep(450);
        await clickWorld(478, 518);
        await until('!!document.querySelector("[data-moderation-owner=reportModal]")');
        await evaluate(`(() => {
            const form = document.querySelector('[data-moderation-owner=reportModal] form');
            form.elements.details.value = '<img src=x onerror=alert(1)> browser report';
            form.requestSubmit();
        })()`);
        await until(`document.querySelector('[data-moderation-owner=reportModal] .moderation-body').textContent.includes('נשלח')`);
        await evaluate(`document.querySelector('[data-moderation-owner=reportModal] .resident-close').click()`);
        await until('!document.querySelector("[data-moderation-owner=reportModal]")');
        await clickWorld(40, 684);
        await until('!!document.querySelector(".moderation-report")');
        assert.ok(await evaluate(`document.querySelector('.moderation-report').textContent.includes('<img src=x')`));
        assert.equal(await evaluate(`document.querySelectorAll('.moderation-report img').length`), 0);
        await evaluate(`Array.from(document.querySelectorAll('.moderation-report button')).find(b => b.textContent.includes('פעולות')).click()`);
        await until('!!document.querySelector("[data-moderation-owner=sanctionModal]")');
        assert.deepEqual(await evaluate(`(() => {
            const form = document.querySelector('[data-moderation-owner=sanctionModal] form');
            form.elements.action.value = 'ipban'; form.elements.action.dispatchEvent(new Event('change'));
            form.elements.reason.value = 'IP action UI check';
            const result = { durationHidden: form.querySelector('.moderation-duration').hidden,
                warningVisible: !form.querySelector('.moderation-ip-notice').hidden,
                rejectsMissingConfirmation: !form.checkValidity() };
            form.elements.confirmIp.checked = true; result.acceptsConfirmation = form.checkValidity();
            form.elements.action.value = 'mute'; form.elements.action.dispatchEvent(new Event('change'));
            return result;
        })()`), { durationHidden: true, warningVisible: true, rejectsMissingConfirmation: true, acceptsConfirmation: true });
        await evaluate(`(() => {
            const form = document.querySelector('[data-moderation-owner=sanctionModal] form');
            form.elements.reason.value = 'browser moderation test'; form.requestSubmit();
        })()`);
        await until(`document.querySelector('[data-moderation-owner=sanctionModal] .moderation-status').textContent.includes('נשמרה')`);
        assert.equal((await request(peer, 'chatMessage', 'muted')).ok, false);
        await evaluate(`(() => {
            const form = document.querySelector('[data-moderation-owner=sanctionModal] form');
            form.elements.action.value = 'unmute'; form.requestSubmit();
        })()`);
        await until(`document.querySelector('[data-moderation-owner=sanctionModal] .moderation-status').textContent.includes('נשמרה')`);
        await evaluate(`document.querySelector('[data-moderation-owner=sanctionModal] .resident-close').click()`);
        await until('!document.querySelector("[data-moderation-owner=sanctionModal]")');
        await evaluate(`document.querySelector('[data-moderation-owner=staffModal] .resident-close').click()`);
        await until('!document.querySelector("[data-moderation-owner=staffModal]")');
        const received = []; peer.on('chatMessage', data => received.push(data.message));
        await evaluate(`(() => { const input = document.querySelector('.game-chat-input'); input.value = 'מניאק'; input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
        await sleep(600);
        assert.deepEqual(received, []);
        assert.equal(await evaluate(`document.querySelector('.game-chat-input').value`), 'מניאק');
        await evaluate(`(() => { const input = document.querySelector('.game-chat-input'); input.value = 'hello browser'; input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
        await until(`document.querySelector('.game-chat-input').value === ''`);
        assert.deepEqual(received, ['hello browser']);
        const invited = await request(peer, 'trade:request', { targetId: ownerId });
        assert.equal(invited.ok, true);
        await until('!!document.querySelector(".trade-request-actions")');
        await evaluate(`document.querySelector('[data-quest-action="trade-accept"]')?.click() || document.querySelector('.trade-request-actions button').click()`);
        await until('!!document.querySelector(".trade-chat-form")');
        await sleep(1000);
        await evaluate(`(() => { const f = document.querySelector('.trade-chat-form'); f.querySelector('input').value = 'מניאק'; f.requestSubmit(); })()`);
        await until(`document.querySelector('.trade-message').textContent.includes('מתאימות')`);
        assert.equal(await evaluate(`Array.from(document.querySelectorAll('.trade-speech')).some(e => e.textContent.includes('מניאק'))`), false);
        await sleep(1000);
        await evaluate(`(() => { const f = document.querySelector('.trade-chat-form'); f.querySelector('input').value = 'hello trade'; f.requestSubmit(); })()`);
        await until(`Array.from(document.querySelectorAll('.trade-speech')).some(e => e.textContent === 'hello trade')`);
        console.log('PASS: staff role UI, report card, safe report text, nested sanctions, mute/unmute, server-approved room/trade chat and blocked profanity');
    }
    assert.deepEqual(await evaluate('releaseErrors'), []);
    console.log('PASS: production bundle loads, registration reaches same-origin server, enters Game and persists private account/profile');
    await send('Browser.close').catch(() => {});
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    websocket?.close();
    peers.forEach(peer => peer.disconnect());
    if (io) await new Promise(resolve => io.close(resolve));
    if (browser && browser.exitCode === null) {
        browser.kill();
        await new Promise(resolve => { browser.once('exit', resolve); setTimeout(resolve, 2000); });
    }
    await sleep(500);
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected test directory');
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
