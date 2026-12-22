// Dependency-free: also runs on the Render disk, independently of deployments.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const dailyName = /^igloo-daily-\d{4}-\d{2}-\d{2}\.json\.gz$/;
const allowed = filename => filename === 'accounts.json' || filename === 'accounts.json.whitelist.json' || filename === 'accounts.json.coupons.json' || filename === 'item-rarities.json' || filename === 'moderation.json'
    || filename.startsWith('players/') || /^quests\/(leo-quests|resident-quests)\.json$/.test(filename);

function collect(root) {
    const files = {};
    const read = filename => {
        const stat = fs.lstatSync(path.join(root, filename));
        if (stat.isSymbolicLink()) throw new Error('Backup refuses symbolic links');
        if (stat.isDirectory()) {
            for (const entry of fs.readdirSync(path.join(root, filename)).sort()) read(`${filename}/${entry}`);
        } else if (filename.endsWith('.json') && allowed(filename)) {
            const text = fs.readFileSync(path.join(root, filename), 'utf8');
            JSON.parse(text);
            files[filename] = { text, sha256: hash(text) };
        }
    };
    for (const name of ['accounts.json', 'accounts.json.whitelist.json', 'accounts.json.coupons.json', 'players', 'item-rarities.json', 'moderation.json', 'quests']) {
        if (fs.existsSync(path.join(root, name))) read(name);
    }
    if (!files['accounts.json']) throw new Error('Accounts file missing');
    return files;
}

function verifyArchive(bytes) {
    const bundle = JSON.parse(zlib.gunzipSync(bytes, { maxOutputLength: 64 * 1024 * 1024 }).toString('utf8'));
    if (bundle.version !== 1 || !bundle.files || typeof bundle.files !== 'object') throw new Error('Invalid backup format');
    for (const [filename, value] of Object.entries(bundle.files)) {
        if (!allowed(filename) || filename.includes('\\') || filename.split('/').some(part => !part || part.startsWith('.'))
            || !/^[a-zA-Z0-9_./-]+$/.test(filename) || typeof value.text !== 'string' || hash(value.text) !== value.sha256) {
            throw new Error('Invalid backup contents');
        }
        JSON.parse(value.text);
    }
    const accounts = JSON.parse(bundle.files['accounts.json']?.text || '{}').users;
    if (!Array.isArray(accounts) || new Set(accounts.map(user => user.id)).size !== accounts.length) throw new Error('Invalid accounts');
    for (const user of accounts) {
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(user.id) || typeof user.username !== 'string') throw new Error('Invalid account');
    }
    return bundle;
}

function createBackup(dataRoot, backupRoot, { now = new Date(), keep = 14 } = {}) {
    dataRoot = fs.realpathSync(dataRoot);
    fs.mkdirSync(backupRoot, { recursive: true, mode: 0o700 });
    backupRoot = fs.realpathSync(backupRoot);
    const relative = path.relative(dataRoot, backupRoot);
    if (!relative || (!relative.startsWith('..') && !path.isAbsolute(relative))) throw new Error('Backup directory must be outside data');
    const name = `igloo-daily-${now.toISOString().slice(0, 10)}.json.gz`;
    const filename = path.join(backupRoot, name);
    if (!fs.existsSync(filename)) {
        // The SSH process can overlap writes by the game: retry rather than publish a changing snapshot.
        let files;
        for (let attempt = 0; attempt < 3; attempt++) {
            const first = collect(dataRoot), second = collect(dataRoot);
            if (JSON.stringify(first) === JSON.stringify(second)) { files = first; break; }
        }
        if (!files) throw new Error('Data changed during backup; retry later');
        const bytes = zlib.gzipSync(JSON.stringify({ version: 1, createdAt: now.toISOString(), files }));
        verifyArchive(bytes);
        const temporary = `${filename}.${crypto.randomUUID()}.tmp`;
        try {
            fs.writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
            fs.renameSync(temporary, filename);
        } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
    }
    const bytes = fs.readFileSync(filename);
    const bundle = verifyArchive(bytes);
    const archives = fs.readdirSync(backupRoot).filter(file => dailyName.test(file)).sort().reverse();
    for (const old of archives.slice(keep)) if (old !== name) fs.unlinkSync(path.join(backupRoot, old));
    return { filename, sha256: hash(bytes), bytes: bytes.length, createdAt: bundle.createdAt,
        accounts: JSON.parse(bundle.files['accounts.json'].text).users.length };
}

function restoreArchive(bytes, destination) {
    const bundle = verifyArchive(bytes);
    destination = path.resolve(destination);
    if (fs.existsSync(destination)) throw new Error('Restore target must not exist; never overwrite live data');
    fs.mkdirSync(destination, { recursive: true, mode: 0o700 });
    for (const [filename, value] of Object.entries(bundle.files)) {
        const target = path.join(destination, filename);
        fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
        fs.writeFileSync(target, value.text, { flag: 'wx', mode: 0o600 });
    }
    return destination;
}

if (require.main === module) {
    try {
        if (process.argv[2] === '--restore') {
            console.log(restoreArchive(fs.readFileSync(process.argv[3]), process.argv[4]));
        } else {
            console.log(JSON.stringify(createBackup(process.argv[2], process.argv[3])));
        }
    } catch (error) { console.error(`Backup failed: ${error.message}`); process.exitCode = 1; }
}
module.exports = { createBackup, verifyArchive, restoreArchive, dailyName };
