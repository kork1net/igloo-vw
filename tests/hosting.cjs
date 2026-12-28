const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
// Existing feature fixtures run with open entry; beta access has its own tests.
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: connect } = require('socket.io-client');
const { configureHosting } = require('../server/hosting.cjs');
const { backupData } = require('../scripts/backup-data.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-hosting-'));
const clients = [];
let io;
const request = (socket, event, value) => new Promise((resolve, reject) =>
    socket.timeout(4000).emit(event, value, (error, result) => error ? reject(error) : resolve(result)));
const once = (socket, event) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout: ${event}`)), 5000);
    socket.once(event, value => { clearTimeout(timer); resolve(value); });
});
(async () => {
    const site = path.join(directory, 'dist'), data = path.join(directory, 'data');
    fs.mkdirSync(site);
    fs.writeFileSync(path.join(site, 'index.html'), '<h1>Igloo</h1>');
    fs.writeFileSync(path.join(site, 'app.js'), 'console.log("ok");');
    fs.writeFileSync(path.join(site, 'version.json'), JSON.stringify({ version: 'test-build-version' }));
    fs.writeFileSync(path.join(site, '.env'), 'PRIVATE');
    assert.throws(() => configureHosting({ NODE_ENV: 'production' }), /VW_DATA_DIR/);
    assert.throws(() => configureHosting({ NODE_ENV: 'production', VW_DATA_DIR: data }), /VW_PUBLIC_URL/);
    assert.equal(configureHosting({ PORT: '4567' }).port, 4567);
    assert.equal(configureHosting({ PORT: '4567', VW_PORT: '0' }).port, 0);
    Object.assign(process.env, { NODE_ENV: 'production', VW_DATA_DIR: data, VW_STATIC_DIR: site,
        VW_PUBLIC_URL: 'https://igloo.example', VW_PORT: '0', VW_ADMIN_IDS: '' });
    ({ io } = require('../server/index.cjs'));
    const origin = `http://localhost:${io.httpServer.address().port}`;
    assert.equal((await fetch(origin)).status, 200);
    assert.equal(await (await fetch(origin)).text(), '<h1>Igloo</h1>');
    assert.equal((await fetch(origin + '/app.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal((await fetch(origin + '/app.js', { method: 'HEAD' })).status, 200);
    assert.equal((await fetch(origin, { method: 'POST' })).status, 405);
    assert.equal((await fetch(origin + '/healthz')).status, 200);
    const versionResponse = await fetch(origin + '/version.json');
    assert.equal(versionResponse.headers.get('cache-control'), 'no-store');
    assert.equal((await versionResponse.json()).version, 'test-build-version');
    for (const url of ['/server/data/accounts.json', '/.env', '/%2e%2e/server/accounts.cjs', '/%5c..%5caccounts.json', '/missing.png']) {
        assert.equal((await fetch(origin + url)).status, 404, url);
    }
    const client = auth => {
        const socket = connect(origin, { auth, reconnection: false, transports: ['websocket'],
            extraHeaders: { Origin: 'https://igloo.example' } });
        clients.push(socket); return socket;
    };
    const denied = connect(origin, { reconnection: false, transports: ['websocket'], extraHeaders: { Origin: 'https://untrusted.example' } });
    clients.push(denied);
    await once(denied, 'connect_error');
    const auth = client({ account: true }); await once(auth, 'connect');
    const registered = await request(auth, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username: 'Koko', password: 'hosting-test-password' });
    assert.equal(registered.ok, true);
    assert.equal(registered.user.isAdmin, false, 'The public server never grants admin by name');
    process.env.VW_ADMIN_IDS = registered.user.id;
    const login = await request(auth, 'auth:login', { username: 'Koko', password: 'hosting-test-password' });
    assert.equal(login.user.isAdmin, true);
    assert.equal(login.inventory.level, 8);
    const player = client({ token: login.token, room: 'Game' }); await once(player, 'currentPlayers');
    for (const event of ['payments:catalog', 'payments:create', 'payments:simulate']) {
        assert.equal((await request(player, event, {})).ok, false, 'No public simulation endpoint');
    }
    const { Inventories } = require('../server/inventory.cjs');
    const { buildCatalog } = require('../scripts/item-catalog.cjs');
    const profiles = new Inventories(path.join(data, 'players'));
    profiles.rememberRoom(login.user, 'Cafe');
    profiles.persist(login.user, { ...profiles.load(login.user), currency: 321, superCoins: 8 });
    const { QuestEditor } = require('../server/quest-editor.cjs');
    const editor = new QuestEditor(path.join(data, 'quests'));
    const edited = editor.list('leo')[0];
    editor.save('leo', { chainId: edited.id, revision: edited.revision, changes: { title: 'Persisted test title' } });
    // Stop the process before taking a consistent filesystem backup.
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve)); io = null;
    assert.throws(() => backupData(data, path.join(data, 'backups')), /outside/);
    const backup = backupData(data, path.join(directory, 'backups'));
    assert.ok(fs.existsSync(path.join(backup, 'backup-complete.json')));
    assert.ok(fs.existsSync(path.join(backup, 'accounts.json')));
    assert.ok(fs.existsSync(path.join(backup, 'players', login.user.id + '.json')));
    // Recreate the full service with the same disk; progress and edited quests must survive.
    delete require.cache[require.resolve('../server/index.cjs')];
    ({ io } = require('../server/index.cjs'));
    const restarted = connect(`http://localhost:${io.httpServer.address().port}`, { auth: { account: true },
        transports: ['websocket'], reconnection: false });
    clients.push(restarted); await once(restarted, 'connect');
    const restored = await request(restarted, 'auth:login', { username: 'Koko', password: 'hosting-test-password' });
    assert.equal(restored.inventory.currency, 321);
    assert.equal(restored.inventory.superCoins, 8);
    assert.equal(restored.inventory.lastRoom, 'Cafe');
    assert.equal(restored.inventory.quests[edited.id].title, 'Persisted test title');
    assert.equal(restored.user.isAdmin, true);
    console.log('PASS: production HTTP, private-file isolation, origin validation, admin IDs, demo disabled, backup and restart persistence');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (io) await new Promise(resolve => io.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw new Error('Unexpected test directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
