'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function prepare(source,version,notes,requiresMigration){
 assert.ok(/^v\d+\.\d+\.\d+$/.test(version)&&source.includes('<meta name="daymark-version" content="'+version+'">'));
 const zero='0'.repeat(64);
 const selfTag='<meta name="daymark-self" content="'+zero+'">';
 assert.equal(source.split(selfTag).length,2);
 const bytes=Buffer.from(source.replace(selfTag,selfTag.replace(zero,digest(source))));
 assert.equal(typeof requiresMigration,'boolean');
 for(const lang of ['zh-CN','en'])assert.ok(Array.isArray(notes[lang])&&notes[lang].length&&notes[lang].every(x=>typeof x==='string'&&x.trim()&&x.length<300));
 const manifest=Buffer.from(JSON.stringify({product:'DayMark',version,sha256:digest(bytes),size:bytes.length,requiresMigration,notes})+'\n');
 return {bytes,manifest};
}
function publish(){
 const root=path.resolve(__dirname,'../../..'),version='v'+require(path.join(root,'package.json')).version;
 assert.equal(process.env.RELEASE_TAG,version);
 const {notes,requiresMigration,tag}=require(path.join(root,'test/stable/fixtures/update-summary.json'));
 assert.equal(tag,version,'Review update highlights and migration policy for this release');
 const {bytes,manifest}=prepare(fs.readFileSync(path.join(root,'DayMark.html'),'utf8'),version,notes,requiresMigration);
 const out=path.join(root,'test/temp/release');
 fs.mkdirSync(out,{recursive:true});
 for(const [name,file] of Object.entries({'DayMark.html':bytes,'latest.json':manifest,'SHA256SUMS.txt':digest(bytes)+'  DayMark.html\n'}))
  fs.writeFileSync(path.join(out,name),file);
}
module.exports={prepare};
if(require.main===module)publish();
