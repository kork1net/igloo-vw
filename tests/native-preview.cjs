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
    assert.equal(app.server?.url, undefined, 'The app must bundle its client, not load an arbitrary website');
    console.log('PASS: native-vs-browser availability, exact opt-in iOS origin, rejected foreign/null origins and bundled client config');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (server) await new Promise(resolve => server.close(resolve));
    if (path.dirname(directory) !== os.tmpdir()) throw Error('Unexpected temporary directory');
    fs.rmSync(directory, { recursive: true, force: true });
});
