const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { verifyArchive, dailyName } = require('./remote-backup.cjs');
const quote = text => "'" + text.replace(/'/g, "'\\''") + "'";

function downloadBackup(config) {
    if (!/^srv-[a-z0-9]+@ssh\.[a-z0-9-]+\.render\.com$/.test(config.host)) throw new Error('Invalid Render SSH host');
    const ssh = command => {
        const result = spawnSync('ssh', ['-T', '-i', config.key, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes',
            '-o', 'ConnectTimeout=20', '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${config.knownHosts}`,
            config.host, command], { windowsHide: true, timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
        if (result.error || result.status !== 0) throw new Error('SSH backup failed; check Render connectivity and the transfer key');
        return result.stdout;
    };
    const remote = '/var/data/igloo-backup-tools/remote-backup.cjs';
    const info = JSON.parse(ssh(`node ${quote(remote)} /var/data/igloo /var/data/backups`).toString('utf8'));
    const name = path.posix.basename(info.filename);
    if (!dailyName.test(name) || info.filename !== `/var/data/backups/${name}`) throw new Error('Unexpected remote backup path');
    const code = `process.stdout.write(require('node:fs').readFileSync(${JSON.stringify(info.filename)}))`;
    const bytes = ssh(`node -e ${quote(code)}`);
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== info.sha256) throw new Error('Download checksum mismatch');
    const bundle = verifyArchive(bytes);
    fs.mkdirSync(config.destination, { recursive: true });
    const destination = path.join(config.destination, name), temporary = destination + '.tmp';
    fs.writeFileSync(temporary, bytes);
    fs.renameSync(temporary, destination);
    const archives = fs.readdirSync(config.destination).filter(file => dailyName.test(file)).sort().reverse();
    for (const old of archives.slice(14)) if (old !== name) fs.unlinkSync(path.join(config.destination, old));
    fs.writeFileSync(path.join(config.destination, 'last-success.json'), JSON.stringify({
        downloadedAt: new Date().toISOString(), backupCreatedAt: bundle.createdAt,
        filename: name, sha256: info.sha256, accounts: info.accounts
    }, null, 2));
    return { filename: destination, accounts: info.accounts, verified: true };
}

if (require.main === module) {
    const configFile = process.argv[2] || path.join(__dirname, '../backups/render-transfer/backup-config.json');
    let config;
    try {
        config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
        console.log(JSON.stringify(downloadBackup(config)));
    } catch (error) {
        if (config?.destination) {
            fs.mkdirSync(config.destination, { recursive: true });
            fs.appendFileSync(path.join(config.destination, 'errors.log'), `${new Date().toISOString()} ${error.message}\n`);
        }
        console.error(error.message); process.exitCode = 1;
    }
}
module.exports = { downloadBackup };
