const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function backupData(source, backupRoot, questSource = path.join(__dirname, '../shared')) {
    source = fs.realpathSync(source);
    backupRoot = path.resolve(backupRoot);
    const relative = path.relative(source, backupRoot);
    if (!relative || (!relative.startsWith('..') && !path.isAbsolute(relative))) {
        throw new Error('Backup destination must be outside the data directory.');
    }
    const destination = path.join(backupRoot, `igloo-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`);
    const copy = (from, to) => fs.cpSync(from, to, { recursive: true, errorOnExist: true, force: false,
        filter: filename => {
            if (fs.lstatSync(filename).isSymbolicLink()) throw new Error('Backups do not follow symbolic links.');
            return !filename.endsWith('.tmp');
        } });
    fs.mkdirSync(backupRoot, { recursive: true });
    copy(source, destination);
    const quests = path.join(destination, 'quests');
    if (!fs.existsSync(quests)) {
        fs.mkdirSync(quests);
        for (const name of ['leo-quests.json', 'resident-quests.json']) copy(path.join(questSource, name), path.join(quests, name));
    }
    fs.writeFileSync(path.join(destination, 'backup-complete.json'), JSON.stringify({ version: 1, createdAt: new Date().toISOString() }));
    return destination;
}

if (require.main === module) {
    try {
        const source = process.argv[2] || process.env.VW_DATA_DIR || path.join(__dirname, '../server/data');
        const output = process.argv[3] || path.join(__dirname, '../backups');
        console.log(`Private backup created: ${backupData(source, output, process.env.VW_QUESTS_DIR || undefined)}`);
    } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { backupData };
