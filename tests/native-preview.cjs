const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { Server } = require('socket.io');
const { io: connect } = require('socket.io-client');
const { configureHosting, createGameServer } = require('../server/hosting.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-native-test-'));
let server;
const clients = [];
const connected = (origin, event) => new Promise((resolve, reject) => {
    const socket = connect(`http://localhost:${server.httpServer.address().port}`, {
        transports: ['websocket'], reconnection: false, extraHeaders: { Origin: origin }
    });
    clients.push(socket);
    const timer = setTimeout(() => reject(Error('Timed out: ' + origin)), 4000);
    socket.once(event, () => { clearTimeout(timer); resolve(); });
});
(async () => {
    const config = configureHosting({ VW_ALLOWED_ORIGINS: 'capacitor://localhost,https://igloo-world.co.il' });
    assert.deepEqual(config.origins, ['capacitor://localhost', 'https://igloo-world.co.il']);
    for (const value of ['capacitor://evil', 'capacitor://localhost:12', 'null', 'file://localhost', 'capacitor://user@localhost']) {
        assert.throws(() => configureHosting({ VW_ALLOWED_ORIGINS: value }), undefined, value);
    }
    server = createGameServer(Server, { production: true, origins: config.origins, port: 0, staticDirectory: directory });
    await new Promise(resolve => server.httpServer.once('listening', resolve));
    await connected('capacitor://localhost', 'connect');
    await connected('https://igloo-world.co.il', 'connect');
    await connected('capacitor://evil', 'connect_error');
    await connected('null', 'connect_error');
    const source = fs.readFileSync('src/game/ui/MobileDisplay.js', 'utf8')
        .replace(/^import .*;\r?\n/gm, '').replaceAll('export function ', 'function ').replaceAll('export const ', 'const ');
    const context = vm.createContext({ isNativeApp: () => false,
        navigator: { userAgent: 'iPhone', maxTouchPoints: 5 } });
    vm.runInContext(source, context);
    assert.equal(vm.runInContext('isPhoneBrowser()', context), true);
    context.isNativeApp = () => true;
    assert.equal(vm.runInContext('isPhoneBrowser()', context), false);
    const app = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
    assert.equal(app.webDir, 'dist-native');
    assert.equal(app.server?.url, 'https://igloo-world.co.il', 'Only the fixed HTTPS game origin hosts the personal preview');
    assert.equal(app.server?.allowNavigation, undefined, 'Do not allow arbitrary websites inside the native bridge');
    assert.equal(app.server?.cleartext, undefined);
    assert.equal(app.server?.errorPath, 'native-offline.html');
    const offline = fs.readFileSync('public/' + app.server.errorPath, 'utf8');
    assert.ok(offline.includes(`href="${app.server.url}/"`));
    assert.ok(offline.includes('content="noindex"'));
    // Hosted pages must run deployment detection even inside Capacitor;
    // reloading a legacy bundled page cannot replace its packaged assets.
    const mainSource = fs.readFileSync('src/main.js', 'utf8').replace(/^import .*;\r?\n/gm, '')
        .replaceAll('import.meta.env.PROD', 'true');
    for (const protocol of ['https:', 'http:', 'capacitor:']) {
        let boot, checks = 0;
        const runtime = vm.createContext({ window: { location: { protocol } },
            document: { addEventListener: (name, callback) => { if (name === 'DOMContentLoaded') boot = callback; },
                body: { classList: { add() {} } }, fonts: { load: async () => [] } },
            __IGLOO_BUILD_VERSION__: 'native-test-build', isNativeApp: () => true,
            installPhonePage() {}, installAutoUpdate() { checks++; }, StartGame() {}, console });
        vm.runInContext(mainSource, runtime); await boot();
        assert.equal(checks, protocol === 'capacitor:' ? 0 : 1);
    }
    console.log('PASS: native/browser availability, exact allowed origins, fixed HTTPS hosted preview and local retry page');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (server) await new Promise(resolve => server.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
