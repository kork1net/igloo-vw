const assert = require('node:assert/strict');
const { clientIp, normalizeIp } = require('../server/client-ip.cjs');
assert.equal(normalizeIp('::ffff:192.0.2.1'), '192.0.2.1');
assert.equal(normalizeIp('::ffff:c000:201'), '192.0.2.1');
assert.equal(normalizeIp('2001:0db8:0000:0:0:0:0:1'), '2001:db8::1');
for (const value of ['unknown', '192.0.2.1, 192.0.2.2', '127.0.0.1:80', 'fe80::1%eth0', null]) assert.equal(normalizeIp(value), null);
const socket = { request: { socket: { remoteAddress: '::ffff:192.0.2.1' }, headers: {
    'x-forwarded-for': '198.51.100.99', 'cf-connecting-ip': '203.0.113.10'
} } };
assert.equal(clientIp(socket, {}), '192.0.2.1', 'Direct deployments ignore spoofed proxy headers');
assert.equal(clientIp(socket, { RENDER: 'true' }), '203.0.113.10');
delete socket.request.headers['cf-connecting-ip'];
assert.equal(clientIp(socket, { RENDER: 'true' }), null, 'Never ban a shared Render proxy when its edge header is missing');
console.log('PASS: IP canonicalization, mapped IPv4, IPv6, malformed headers and deployment-specific proxy trust');
