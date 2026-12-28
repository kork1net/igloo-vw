const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {BetaWhitelist}=require('../server/beta-whitelist.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'igloo-update-mode-'));
try {
    const file=path.join(directory,'access.json');
    const player={id:'approved'},admin={id:'owner',isAdmin:true},moderator={id:'mod',isModerator:true};
    fs.writeFileSync(file,JSON.stringify({enabled:false,maintenance:false,updateModeVersion:1,users:[{id:player.id,username:'Approved'}]}));
    const access=new BetaWhitelist(file,{maintenance:true});
    for(const user of [player,moderator]) {
        assert.equal(access.access(user).allowed,false);
        assert.equal(access.access(user).maintenance,true);
        assert.throws(()=>access.update(user,{action:'setMaintenance',enabled:false}));
    }
    assert.equal(access.access(admin).allowed,true);
    assert.equal(access.list(admin).maintenance,true);
    access.update(admin,{action:'setMaintenance',enabled:false});
    assert.equal(new BetaWhitelist(file,{maintenance:true}).access(player).allowed,true);
    access.update(admin,{action:'setMaintenance',enabled:true});
    assert.equal(new BetaWhitelist(file,{maintenance:false}).access(player).allowed,false);
    const rename=fs.renameSync;fs.renameSync=()=>{throw Error('disk failure');};
    try{assert.throws(()=>access.update(admin,{action:'setMaintenance',enabled:false}),/disk failure/);}
    finally{fs.renameSync=rename;}
    assert.equal(access.access(player).allowed,false);
    console.log('PASS: first-release update lock, approved-player/moderator exclusion, admin-only control, persisted opening/closing and disk rollback');
}finally{fs.rmSync(directory,{recursive:true,force:true});}
