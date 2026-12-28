const consent=require('./helpers/registration-consent.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {io:connect}=require('socket.io-client');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-render-update-'));
const peers=[];let io;
const event=(socket,key)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Timeout '+key)),4000);
    socket.once(key,value=>{clearTimeout(timer);resolve(value);});
});
const request=(socket,key,data)=>new Promise((resolve,reject)=>socket.timeout(4000).emit(key,data,(error,result)=>error?reject(error):resolve(result)));
(async()=>{
    const data=path.join(dir,'data'),site=path.join(dir,'site');
    fs.mkdirSync(data);fs.mkdirSync(site);fs.writeFileSync(path.join(site,'index.html'),'test');
    fs.writeFileSync(path.join(data,'accounts.json.whitelist.json'),JSON.stringify({enabled:false,users:[],updateModeVersion:1,maintenance:false}));
    Object.assign(process.env,{NODE_ENV:'production',VW_DATA_DIR:data,VW_STATIC_DIR:site,VW_PORT:'0',
        VW_ADMIN_IDS:'',VW_PUBLIC_URL:'https://render-update.example',RENDER_EXTERNAL_URL:'https://render-update.example',
        VW_UPDATE_MODE_DEFAULT_ENABLED:'false'});
    ({io}=require('../server/index.cjs'));
    const origin='http://localhost:'+io.httpServer.address().port;
    const account=connect(origin,{auth:{account:true},transports:['websocket'],reconnection:false});peers.push(account);await event(account,'connect');
    const register=username=>request(account,'auth:register',{username,password:'isolated-test-password',birthDate:'2000-01-01',legalConsent:consent});
    const owner=await register('OwnerTest'),player=await register('PlayerTest');
    assert.equal(player.ok,true);assert.equal(player.access.maintenance,true);assert.equal(player.access.allowed,false);
    process.env.VW_ADMIN_IDS=owner.user.id;
    assert.equal((await request(account,'auth:resume',owner.token)).access.allowed,true);
    const admin=connect(origin,{auth:{token:owner.token},transports:['websocket'],reconnection:false});peers.push(admin);await event(admin,'currentPlayers');
    assert.equal((await request(admin,'staff:inbox',{})).updateMode,true);
    assert.equal((await request(admin,'admin:updateWhitelist',{action:'setMaintenance',enabled:false})).maintenance,false);
    assert.equal((await request(account,'auth:resume',player.token)).access.allowed,true);
    console.log('PASS: Render startup locks previously open version-one data even with default-disabled env; admin enters and explicitly opens access');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
    peers.forEach(peer=>peer.disconnect());if(io)await new Promise(resolve=>io.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true});
});
