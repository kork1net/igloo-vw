process.env.VW_WHITELIST_DEFAULT_ENABLED = 'false';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io: connect } = require('socket.io-client');
const { Accounts } = require('../server/accounts.cjs');
const { characterAgeDays, characterAgeLabel } = require('../shared/character-age.js');
const consent = require('./helpers/registration-consent.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'igloo-admin-age-'));
Object.assign(process.env, { NODE_ENV: 'test', VW_DATA_DIR: directory, VW_PORT: '0' });
let server; const clients = [];
const event = (socket, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timeout: ' + name)), 5000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
});
const request = (socket, name, data) => new Promise((resolve, reject) =>
    socket.timeout(5000).emit(name, data, (error, result) => error ? reject(error) : resolve(result)));
function client(auth) {
    const socket = connect(`http://localhost:${server.httpServer.address().port}`, { auth, transports: ['websocket'], reconnection: false });
    clients.push(socket); return socket;
}
(async () => {
    const accountsFile = path.join(directory, 'accounts.json'), accounts = new Accounts(accountsFile);
    const users = {};
    for (const username of ['Koko', 'AgeModerator', 'AgeTarget', 'AgeOffline']) {
        users[username] = (await accounts.register({ username, password: 'admin-age-password', birthDate: '2000-01-01', legalConsent: consent })).user;
    }
    accounts.setModerator(users.Koko, users.AgeModerator, true);
    const original = { ...accounts.users.get('agetarget') };
    const edit = { username: 'AgeTarget', userId: users.AgeTarget.id, expectedCreatedAt: original.createdAt, days: 37 };
    assert.throws(() => accounts.setCharacterAge(users.AgeTarget, edit));
    assert.throws(() => accounts.setCharacterAge(accounts.findUser('AgeModerator'), edit));
    for (const days of [-1, 1.5, 36501, Infinity, '37', null]) assert.throws(() => accounts.setCharacterAge(users.Koko, { ...edit, days }));
    assert.throws(() => accounts.setCharacterAge(users.Koko, { ...edit, userId: 'stale-account-id' }));
    assert.throws(() => accounts.setCharacterAge(users.Koko, { ...edit, expectedCreatedAt: null }));
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => { if (from === accountsFile + '.tmp') throw Error('Simulated save failure'); return rename(from, to); };
    try { assert.throws(() => accounts.setCharacterAge(users.Koko, edit)); }
    finally { fs.renameSync = rename; }
    assert.equal(accounts.findUser('AgeTarget').createdAt, original.createdAt, 'Failed saves do not publish a changed age');
    const edited = accounts.setCharacterAge(users.Koko, edit);
    assert.equal(characterAgeDays(edited.createdAt), 37);
    assert.equal(characterAgeLabel(edited.createdAt, true), '37 ימים');
    assert.equal(accounts.users.get('agetarget').birthDate, original.birthDate);
    assert.equal(accounts.users.get('agetarget').hash, original.hash);
    assert.equal(accounts.users.get('agetarget').ageChangeHistory.at(-1).actorId, users.Koko.id);
    assert.equal(Object.hasOwn(edited, 'ageChangeHistory'), false);
    const old = accounts.users.get('ageoffline');
    accounts.persistUser({ ...old, createdAt: undefined, legalConsent: undefined });
    assert.equal(accounts.findUser('AgeOffline').createdAt, null);
    const batch={id:'selected-ages-test-001',confirmed:true,days:12,
        targets:['AgeTarget','AgeOffline'].map(name=>({id:users[name].id,createdAt:accounts.findUser(name).createdAt}))};
    assert.throws(()=>accounts.setCharacterAges(users.AgeTarget,batch));
    assert.throws(()=>accounts.setCharacterAges(accounts.findUser('AgeModerator'),batch));
    assert.throws(()=>accounts.setCharacterAges(users.Koko,{...batch,confirmed:false}));
    for(const days of [-1,1.5,36501,'12',null]) assert.throws(()=>accounts.setCharacterAges(users.Koko,{...batch,days}));
    for(const targets of [[],[batch.targets[0],batch.targets[0]],[{id:'missing',createdAt:null}]]) {
        assert.throws(()=>accounts.setCharacterAges(users.Koko,{...batch,targets}));
    }
    const beforeBatch=fs.readFileSync(accountsFile,'utf8');
    const inMemoryBefore=accounts.findUser('AgeTarget').createdAt;
    fs.renameSync=(from,to)=>{if(from===accountsFile+'.tmp')throw Error('Batch save failure');return rename(from,to);};
    try{assert.throws(()=>accounts.setCharacterAges(users.Koko,batch));}
    finally{fs.renameSync=rename;}
    assert.equal(fs.readFileSync(accountsFile,'utf8'),beforeBatch);
    assert.equal(accounts.findUser('AgeTarget').createdAt,inMemoryBefore,'Failed bulk save does not partially reset memory');
    server = require('../server/index.cjs').io;
    const authSocket = client({ account: true }); await event(authSocket, 'connect');
    const login = username => request(authSocket, 'auth:login', { username, password: 'admin-age-password' });
    const adminAuth = await login('Koko'), moderatorAuth = await login('AgeModerator'), targetAuth = await login('AgeTarget');
    const admin = client({ token: adminAuth.token, room: 'Game' }); await event(admin, 'currentPlayers');
    const moderator = client({ token: moderatorAuth.token, room: 'Game' }); await event(moderator, 'currentPlayers');
    const target = client({ token: targetAuth.token, room: 'Game' }); await event(target, 'currentPlayers');
    const current = (await request(admin, 'admin:playerInventory', { username: 'AgeTarget' })).user;
    const update = { username: current.username, userId: current.id, expectedCreatedAt: current.createdAt, days: 55 };
    assert.equal((await request(target, 'admin:setCharacterAge', { ...update, isAdmin: true })).ok, false);
    assert.equal((await request(moderator, 'admin:setCharacterAge', update)).ok, false);
    const publicUpdate = event(moderator, 'playerMoved'), ownUpdate = event(target, 'account:ageUpdated');
    const result = await request(admin, 'admin:setCharacterAge', update);
    assert.equal(result.ok, true); assert.equal(characterAgeDays(result.user.createdAt), 55);
    assert.equal((await publicUpdate).createdAt, result.user.createdAt);
    assert.equal((await ownUpdate).createdAt, result.user.createdAt);
    assert.equal((await request(admin, 'admin:setCharacterAge', update)).ok, false, 'Stale edits are rejected');
    const resumed = await request(authSocket, 'auth:resume', targetAuth.token);
    assert.equal(resumed.user.createdAt, result.user.createdAt, 'Existing sessions see the new age');
    const offline = await request(admin, 'admin:setCharacterAge', { username: 'AgeOffline', userId: users.AgeOffline.id, expectedCreatedAt: null, days: 0 });
    assert.equal(offline.ok, true); assert.equal(characterAgeDays(offline.user.createdAt), 0);
    const restored = new Accounts(accountsFile);
    assert.equal(characterAgeDays(restored.findUser('AgeTarget').createdAt), 55);
    assert.equal(characterAgeDays(restored.findUser('AgeOffline').createdAt), 0);
    assert.equal((await request(target,'admin:characterAgeList',{})).ok,false);
    assert.equal((await request(moderator,'admin:characterAgeList',{})).ok,false);
    const ageList=await request(admin,'admin:characterAgeList',{});
    assert.equal(ageList.users.length,4);
    assert.deepEqual(ageList.users.map(user=>user.username),['AgeOffline','AgeTarget','AgeModerator','Koko'],'Newest registrations appear first, independently of edited age');
    for(const listed of ageList.users) assert.deepEqual(Object.keys(listed).sort(),['createdAt','id','username']);
    batch.targets=ageList.users.filter(user=>['AgeTarget','AgeOffline'].includes(user.username)).map(({id,createdAt})=>({id,createdAt}));
    assert.equal((await request(target,'admin:setCharacterAges',{...batch,isAdmin:true})).ok,false);
    assert.equal((await request(moderator,'admin:setCharacterAges',batch)).ok,false);
    assert.equal((await request(admin,'admin:setCharacterAges',{...batch,confirmed:false})).ok,false);
    assert.equal((await request(admin,'admin:setCharacterAges',{...batch,targets:batch.targets.map(t=>({...t,createdAt:null}))})).ok,false);
    const profileFile=path.join(directory,'players',users.AgeTarget.id+'.json');
    const profileBefore=fs.readFileSync(profileFile,'utf8');
    const targetReset=event(target,'account:ageUpdated');
    const reset=await request(admin,'admin:setCharacterAges',batch);
    assert.equal(reset.ok,true);assert.equal(reset.count,2);
    assert.equal((await targetReset).createdAt,reset.createdAt);
    assert.equal((await request(authSocket,'auth:resume',targetAuth.token)).user.createdAt,reset.createdAt);
    const afterReset=new Accounts(accountsFile);
    for(const name of ['AgeTarget','AgeOffline']) assert.equal(characterAgeDays(afterReset.findUser(name).createdAt),12);
    for(const name of ['Koko','AgeModerator']) assert.equal(afterReset.findUser(name).createdAt,restored.findUser(name).createdAt,'Unselected players remain unchanged');
    assert.equal(afterReset.users.get('agetarget').birthDate,original.birthDate);
    assert.equal(afterReset.users.get('agetarget').hash,original.hash);
    assert.equal(fs.readFileSync(profileFile,'utf8'),profileBefore,'Bulk age reset cannot change progression or items');
    assert.equal((await request(admin,'admin:setCharacterAges',batch)).replayed,true);
    assert.equal((await request(admin,'admin:setCharacterAges',{...batch,days:13})).ok,false,'A receipt cannot be reused with different days');
    assert.equal(afterReset.setCharacterAges(afterReset.findUser('Koko'),batch).replayed,true,'Request receipts survive restart');
    assert.equal(afterReset.findUser('AgeOffline').createdAt,reset.createdAt);
    assert.deepEqual(afterReset.listCharacterAges(afterReset.findUser('Koko')).map(user=>user.username),afterReset.recentRegistrations(),'Registration order survives batch age edits and restart');
    console.log('PASS: selected players only, offline ages, private-safe list, admin-only confirmation, atomic rollback, preserved unselected accounts/progression, live sync and durable duplicate protection');
    console.log('PASS: admin-only age edits, whole-day validation, stale targets/edits, save rollback, private audit, online broadcasts, session sync and offline/restart persistence');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    clients.forEach(socket => socket.disconnect());
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
});
