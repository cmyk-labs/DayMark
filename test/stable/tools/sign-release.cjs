// Run only in the protected release job. No signing key is stored in a build artifact.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const publicKey=key=>crypto.createPublicKey(key).export({format:'der',type:'spki'}).toString('base64');
function prepare(source,version,notes,privateKey,pinned,requiresMigration){
 assert.ok(privateKey.type==='private'&&privateKey.asymmetricKeyDetails?.namedCurve==='prime256v1','Expected an ECDSA P-256 signing key');
 assert.ok(publicKey(privateKey)===pinned,'Signing key does not match the trusted release public key');
 assert.ok(/^v\d+\.\d+\.\d+$/.test(version)&&source.includes('<meta name="daymark-version" content="'+version+'">'));
 const keyTag='<meta name="daymark-key" content="unbound">',zero='0'.repeat(64);
 const selfTag='<meta name="daymark-self" content="'+zero+'">';
 assert.equal(source.split(keyTag).length,2);assert.equal(source.split(selfTag).length,2);
 const bound=source.replace(keyTag,keyTag.replace('unbound',pinned));
 const bytes=Buffer.from(bound.replace(selfTag,selfTag.replace(zero,digest(bound))));
 assert.equal(typeof requiresMigration,'boolean');
 for(const lang of ['zh-CN','en'])assert.ok(Array.isArray(notes[lang])&&notes[lang].length&&notes[lang].every(x=>typeof x==='string'&&x.trim()&&x.length<300));
 const manifest=Buffer.from(JSON.stringify({product:'DayMark',version,sha256:digest(bytes),size:bytes.length,requiresMigration,notes})+'\n');
 const signature=crypto.sign('sha256',manifest,{key:privateKey,dsaEncoding:'ieee-p1363'});
 assert.ok(crypto.verify('sha256',manifest,{key:crypto.createPublicKey(privateKey),dsaEncoding:'ieee-p1363'},signature));
 return {bytes,manifest,signature};
}
function publish(){
 const root=path.resolve(__dirname,'../../..'),version='v'+require(path.join(root,'package.json')).version;
 assert.equal(process.env.RELEASE_TAG,version);
 const key=process.env.DAYMARK_UPDATE_SIGNING_KEY;
 assert.ok(key&&process.env.DAYMARK_UPDATE_PUBLIC_KEY,'Configure the protected signing environment first');
 const {notes,requiresMigration,tag}=require(path.join(root,'test/stable/fixtures/update-summary.json'));
 assert.equal(tag,version,'Review update highlights and migration policy for this release');
 const {bytes,manifest,signature}=prepare(fs.readFileSync(path.join(root,'DayMark.html'),'utf8'),version,notes,
  crypto.createPrivateKey(key),process.env.DAYMARK_UPDATE_PUBLIC_KEY,requiresMigration);
 const out=path.join(root,'test/temp/release');
 fs.mkdirSync(out,{recursive:true});
 for(const [name,file] of Object.entries({'DayMark.html':bytes,'latest.json':manifest,'latest.sig':signature,'SHA256SUMS.txt':digest(bytes)+'  DayMark.html\n'}))
  fs.writeFileSync(path.join(out,name),file);
}
module.exports={prepare,publicKey};
if(require.main===module)publish();
