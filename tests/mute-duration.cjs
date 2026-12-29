const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Moderation}=require('../server/moderation.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-mute-duration-'));
try {
    let now=1000;const filename=path.join(directory,'moderation.json');
    const store=new Moderation(filename,()=>now),admin={id:'admin',username:'Admin',isAdmin:true},user={id:'user',username:'Player'};
    assert.equal(store.muteMessage(user.id),null);
    for(const [minutes,label] of [[5,'5 דקות'],[30,'30 דקות'],[60,'שעה אחת'],[1440,'יום אחד'],[10080,'7 ימים']]) {
        store.sanction(admin,user,{action:'mute',minutes,reason:'test'});
        assert.equal(store.muteMessage(user.id),`הצאט שלך הושתק ל-${label}.`);
    }
    store.sanction(admin,user,{action:'mute',minutes:5,reason:'test'});
    now+=60000;
    assert.equal(store.muteMessage(user.id),'הצאט שלך הושתק ל-4 דקות.');
    assert.throws(()=>store.chat(user,'Game','שלום'),/הצאט שלך הושתק ל-4 דקות/);
    assert.equal(new Moderation(filename,()=>now).muteMessage(user.id),store.muteMessage(user.id));
    now+=239001;assert.equal(store.muteMessage(user.id),'הצאט שלך הושתק ל-שנייה אחת.');
    now+=999;assert.equal(store.muteMessage(user.id),null);assert.equal(store.chat(user,'Game','שלום'),'שלום');
    store.sanction(admin,user,{action:'mute',minutes:0,reason:'test'});
    assert.equal(store.muteMessage(user.id),'הצאט שלך הושתק ללא הגבלת זמן.');
    store.sanction(admin,user,{action:'unmute',reason:'test'});assert.equal(store.muteMessage(user.id),null);
    console.log('PASS: mute durations, remaining time, permanent mute, expiry, unmute and persistence');
}finally{fs.rmSync(directory,{recursive:true,force:true});}
