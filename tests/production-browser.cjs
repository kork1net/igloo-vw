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
(async () => {
    const probe = net.createServer();
    await new Promise(resolve => probe.listen(0, resolve));
    const port = probe.address().port;
    await new Promise(resolve => probe.close(resolve));
    const origin = `http://localhost:${port}`;
    Object.assign(process.env, { NODE_ENV: 'production', VW_DATA_DIR: path.join(directory, 'data'),
        VW_PORT: String(port), VW_PUBLIC_URL: origin, VW_ADMIN_IDS: '' });
    const activationSecret = randomBytes(24).toString('hex');
    if (process.argv.includes('--admin-activation')) Object.assign(process.env, {
        VW_BOOTSTRAP_ADMIN_USERNAME: 'ReleaseTester', VW_BOOTSTRAP_ADMIN_SECRET: activationSecret
    });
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
    await send('Page.navigate', { url: origin });
    await until('!!document.querySelector(".account-panel")');
    await evaluate(`document.querySelector('[data-mode="register"]').click()`);
    await sleep(650);
    await evaluate(`
        const form = document.querySelector('.account-panel form');
        form.elements.username.value = 'ReleaseTester';
        form.elements.password.value = form.elements.confirm.value = 'release-test-password';
        form.requestSubmit();
    `);
    await until('!!document.querySelector(".game-chat-input")');
    assert.equal(await evaluate('document.querySelectorAll(".account-screen").length'), 0);
    // Saved credentials use the built bundle's same-origin server URL, never localhost:3001.
    const saved = JSON.parse(fs.readFileSync(path.join(directory, 'data', 'accounts.json'), 'utf8'));
    assert.equal(saved.users[0].username, 'ReleaseTester');
    assert.ok(fs.existsSync(path.join(directory, 'data', 'players', saved.users[0].id + '.json')));
    if (process.argv.includes('--admin-activation')) {
        await sleep(1600);
        const position = await evaluate(`(() => {
            const r = document.querySelector('#game-container > canvas').getBoundingClientRect();
            return { x: r.left + 920 * r.width / 1280, y: r.top + 673 * r.height / 720 };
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
            .login({ username: 'ReleaseTester', password: 'release-test-password' });
        assert.equal(account.user.isAdmin, true);
        await clickSettings();
        await until('!!document.querySelector(".settings-screen")');
        assert.equal(await evaluate('!!document.querySelector(".settings-admin-activation")'), false);
        console.log('PASS: owner activates admin through Settings and reconnects with the activated account');
    }
    assert.deepEqual(await evaluate('releaseErrors'), []);
    console.log('PASS: production bundle loads, registration reaches same-origin server, enters Game and persists private account/profile');
    await send('Browser.close').catch(() => {});
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    websocket?.close();
    if (io) await new Promise(resolve => io.close(resolve));
    if (browser && browser.exitCode === null) {
        browser.kill();
        await new Promise(resolve => { browser.once('exit', resolve); setTimeout(resolve, 2000); });
    }
    await sleep(500);
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected test directory');
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
