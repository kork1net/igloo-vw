const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('src/game/network/AutoUpdate.js', 'utf8').replace('export function', 'function');
const context = vm.createContext({ URL, AbortController });
vm.runInContext(source, context);
function fixture(storage = new Map()) {
    const timers = new Map(), notices = [], listeners = new Map();
    let serial = 0, reloads = 0, result = { version: 'build-original' }, failure = false;
    const doc = { hidden: false, addEventListener() {}, removeEventListener() {},
        createElement: () => ({ setAttribute() {} }), body: { append: value => notices.push(value) } };
    const host = { document: doc, location: { href: 'https://example.test/', reload: () => reloads++ },
        sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
        setTimeout: (fn, delay) => { timers.set(++serial, { fn, delay }); return serial; },
        clearTimeout: id => timers.delete(id),
        addEventListener: (event, fn) => listeners.set(event, fn), removeEventListener: event => listeners.delete(event) };
    const update = context.installAutoUpdate('build-original', { window: host, fetch: async (url, options) => {
        assert.equal(url, 'https://example.test/version.json'); assert.equal(options.cache, 'no-store');
        if (failure) throw new Error('offline');
        return { ok: true, json: async () => result };
    } });
    return { update, doc, notices, timers, listeners, storage,
        version: value => { result = { version: value }; }, fail: value => { failure = value; },
        reloads: () => reloads, runReload: () => {
            for (const [id, timer] of timers) if (timer.delay === 600) { timers.delete(id); timer.fn(); }
        } };
}
(async () => {
    const test = fixture();
    await test.update.check(); assert.equal(test.notices.length, 0);
    test.fail(true); await test.update.check(); assert.equal(test.notices.length, 0);
    test.fail(false); test.version('build-new-version');
    await test.update.check(); assert.equal(test.notices.length, 0, 'Confirm a new build before refreshing');
    test.doc.hidden = true; await test.update.check(); assert.equal(test.notices.length, 0);
    test.doc.hidden = false; await test.update.check(); assert.equal(test.notices.length, 1);
    test.runReload(); assert.equal(test.reloads(), 1);
    await test.update.check(); test.runReload(); assert.equal(test.reloads(), 1);
    const stale = fixture(test.storage); stale.version('build-new-version');
    await stale.update.check(); await stale.update.check(); stale.runReload();
    assert.equal(stale.reloads(), 0, 'A stale cached document must not enter a reload loop');
    test.update.stop(); stale.update.stop(); assert.equal(test.timers.size, 0);
    assert.equal(test.listeners.size, 0);
    const interrupted = fixture(); interrupted.version('build-new-version'); await interrupted.update.check();
    interrupted.fail(true); await interrupted.update.check(); interrupted.fail(false);
    await interrupted.update.check(); assert.equal(interrupted.notices.length, 0, 'Failed checks reset confirmation');
    interrupted.update.stop();
    console.log('PASS: deployment detection, offline recovery, hidden tabs, confirmation, single reload and stale-cache loop prevention');
})().catch(error => { console.error(error); process.exitCode = 1; });
