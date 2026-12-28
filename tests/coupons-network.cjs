const acceptedRegistrationConsent = require('./helpers/registration-consent.cjs');
process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { io: connect } = require('socket.io-client');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-coupon-network-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
const { io } = require('../server/index.cjs');
const clients = [];
const client = async auth => {
    const socket = connect(`http://localhost:${io.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
    clients.push(socket);
    await new Promise(resolve => socket.once(auth.account ? 'connect' : 'currentPlayers', resolve)); return socket;
};
const request = (socket, name, data) => new Promise((resolve, reject) => socket.timeout(4000).emit(name, data,
    (error, result) => error ? reject(error) : resolve(result)));
(async () => {
    const account = await client({ account: true });
    const register = username => request(account, 'auth:register', { legalConsent: acceptedRegistrationConsent, birthDate: '2000-01-01', username, password: 'coupon-test-password' });
    const owner = await register('Koko'), first = await register('CouponUser'), second = await register('CouponTwo'), moderator = await register('Moderator');
    const admin = await client({ token: owner.token, room: 'Game' });
    const a = await client({ token: first.token, room: 'Shop' }), b = await client({ token: second.token, room: 'Cafe' });
    const mod = await client({ token: moderator.token, room: 'Game' });
    assert.equal((await request(admin, 'staff:role', { username: 'Moderator', enabled: true })).ok, true);
    const code = { code: 'LIMITONE', maxRedemptions: 1, rewards: { currency: 40, rankingPoints: 15, superCoins: 2, itemId: 'shirt/black-shirt' } };
    for (const socket of [a, mod]) {
        assert.equal((await request(socket, 'admin:couponCreate', code)).ok, false);
        assert.equal((await request(socket, 'admin:couponList', {})).ok, false);
    }
    const created = await request(admin, 'admin:couponCreate', code);
    assert.equal(created.ok, true);
    const id = created.codes[0].id;
    assert.equal((await request(mod, 'admin:couponDisable', { id })).ok, false);
    const results = await Promise.all([request(a, 'coupon:redeem', { code: 'limitone', rewards: { currency: 999999 } }),
        request(b, 'coupon:redeem', { code: 'LIMITONE' })]);
    assert.equal(results.filter(result => result.ok).length, 1, 'A global cap holds for concurrent users');
    const winner = results[0].ok ? a : b, auth = results[0].ok ? first : second;
    const redeemed = await request(winner, 'coupon:redeem', { code: 'LIMITONE' });
    assert.equal(redeemed.redemption.replayed, true);
    const profile = (await request(account, 'auth:resume', auth.token)).inventory;
    assert.equal(profile.currency, auth.inventory.currency + 40);
    assert.equal(profile.rankingPoints, 15); assert.equal(profile.superCoins, 2);
    assert.equal(profile.quantities['shirt/black-shirt'], 1);
    assert.equal((await request(admin, 'admin:couponList', {})).codes[0].redeemedCount, 1);
    assert.equal((await request(admin, 'admin:couponDisable', { id })).ok, true);
    winner.emit('coupon:redeem', { code: 'LIMITONE' });
    assert.equal((await request(admin, 'admin:couponList', {})).ok, true, 'Missing acknowledgement does not crash the server');
    console.log('PASS: coupon API admin-only controls, moderator denial, cross-room redemption, concurrent cap, server-owned rewards, duplicate safety and missing acknowledgements');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
    assert.equal(path.dirname(fs.realpathSync(directory)), fs.realpathSync(os.tmpdir()));
    fs.rmSync(directory, { recursive: true });
});
