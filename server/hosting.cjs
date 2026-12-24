const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const projectRoot = path.resolve(__dirname, '..');

function allowedOrigin(value) {
    const url = new URL(value.trim());
    // Capacitor's local iOS origin is a custom scheme; URL.origin returns "null"
    // for it. Keep this one exact origin, only when explicitly configured.
    if (url.protocol === 'capacitor:' && url.hostname === 'localhost' && !url.port
        && !url.username && !url.password && (!url.pathname || url.pathname === '/')
        && !url.search && !url.hash) return 'capacitor://localhost';
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Unsupported allowed origin');
    return url.origin;
}

function configureHosting(env = process.env) {
    const production = env.NODE_ENV === 'production';
    const dataDirectory = env.VW_DATA_DIR ? path.resolve(env.VW_DATA_DIR) : undefined;
    if (production && !dataDirectory) throw new Error('Production requires VW_DATA_DIR on persistent storage.');
    const origins = [env.VW_PUBLIC_URL || env.RENDER_EXTERNAL_URL, ...(env.VW_ALLOWED_ORIGINS || '').split(',')]
        .filter(Boolean).map(allowedOrigin);
    if (production && !origins.length) throw new Error('Production requires VW_PUBLIC_URL or RENDER_EXTERNAL_URL.');
    const port = Number(env.VW_PORT ?? env.PORT ?? 3001);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid server port');
    const staticDirectory = path.resolve(env.VW_STATIC_DIR || path.join(projectRoot, 'dist'));
    if (production && !fs.existsSync(path.join(staticDirectory, 'index.html'))) {
        throw new Error('Build the client with npm run build-nolog before starting production.');
    }
    let questsDirectory = env.VW_QUESTS_DIR;
    if (dataDirectory) {
        fs.mkdirSync(dataDirectory, { recursive: true });
        fs.accessSync(dataDirectory, fs.constants.W_OK);
        questsDirectory ||= path.join(dataDirectory, 'quests');
        fs.mkdirSync(questsDirectory, { recursive: true });
        for (const filename of ['leo-quests.json', 'resident-quests.json']) {
            const destination = path.join(questsDirectory, filename);
            if (!fs.existsSync(destination)) fs.copyFileSync(path.join(projectRoot, 'shared', filename), destination, fs.constants.COPYFILE_EXCL);
        }
    }
    return { production, port, origins, staticDirectory, dataDirectory, questsDirectory,
        couponDefinitionsFile: path.join(__dirname, 'coupon-definitions.json'),
        accountsFile: env.VW_ACCOUNTS_FILE || (dataDirectory ? path.join(dataDirectory, 'accounts.json') : undefined),
        playersDirectory: env.VW_PLAYERS_DIR || (dataDirectory ? path.join(dataDirectory, 'players')
            : env.VW_ACCOUNTS_FILE ? env.VW_ACCOUNTS_FILE + '.players' : undefined),
        raritiesFile: env.VW_RARITIES_FILE || (dataDirectory ? path.join(dataDirectory, 'item-rarities.json')
            : env.VW_ACCOUNTS_FILE ? env.VW_ACCOUNTS_FILE + '.rarities.json' : undefined) };
}

const mime = { '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
    '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
    '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2' };

function staticHandler(directory) {
    const root = path.resolve(directory);
    const inside = filename => {
        const relative = path.relative(root, filename);
        return !relative.startsWith('..') && !path.isAbsolute(relative);
    };
    return (request, response) => {
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Referrer-Policy', 'same-origin');
        if (!['GET', 'HEAD'].includes(request.method)) {
            response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return;
        }
        let pathname;
        try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
        catch { response.writeHead(400); response.end(); return; }
        if (pathname === '/healthz') {
            response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(request.method === 'HEAD' ? undefined : '{"ok":true}'); return;
        }
        if (pathname.includes('\0') || pathname.includes('\\') || pathname.split('/').some(part => part.startsWith('.'))) {
            response.writeHead(404); response.end(); return;
        }
        let filename = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
        try {
            if (!inside(filename)) throw new Error('Outside static root');
            filename = fs.realpathSync(filename);
            if (!inside(filename)) throw new Error('Outside static root');
            const stat = fs.statSync(filename);
            if (!stat.isFile()) throw new Error('Not a file');
            response.writeHead(200, { 'Content-Type': mime[path.extname(filename).toLowerCase()] || 'application/octet-stream',
                'Content-Length': stat.size, 'Cache-Control': pathname === '/version.json' ? 'no-store' : 'no-cache' });
            if (request.method === 'HEAD') { response.end(); return; }
            const stream = fs.createReadStream(filename);
            stream.on('error', () => response.destroy());
            response.once('close', () => stream.destroy());
            stream.pipe(response);
        } catch { response.writeHead(404); response.end(); }
    };
}

function createGameServer(Server, config) {
    const httpServer = http.createServer(staticHandler(config.staticDirectory));
    const permitted = origin => !config.production || !origin || config.origins.includes(origin);
    const io = new Server(httpServer, {
        cors: { origin: (origin, reply) => reply(null, permitted(origin)) },
        allowRequest: (request, reply) => reply(null, permitted(request.headers.origin))
    });
    httpServer.listen(config.port);
    httpServer.once('listening', () => console.log(`Game server running on port ${httpServer.address().port}`));
    return io;
}

module.exports = { configureHosting, staticHandler, createGameServer };
