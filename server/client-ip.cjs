const { isIP } = require('node:net');

function normalizeIp(value) {
    if (typeof value !== 'string') return null;
    let ip = value.trim();
    if (!isIP(ip) || ip.includes('%')) return null;
    if (isIP(ip) === 6) {
        ip = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
        const mapped = ip.match(/^::ffff:([a-f0-9]+):([a-f0-9]+)$/);
        if (mapped) {
            const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
            return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
        }
    }
    return ip;
}

function clientIp(socket, env = process.env) {
    if (env.RENDER === 'true') {
        // Render's public edge runs behind Cloudflare. Only trust these headers
        // on that deployment; never trust client-supplied X-Forwarded-For.
        const headers = socket.request?.headers || socket.handshake?.headers || {};
        return normalizeIp(headers['cf-connecting-ip']);
    }
    return normalizeIp(socket.request?.socket?.remoteAddress || socket.handshake?.address);
}
module.exports = { clientIp, normalizeIp };
