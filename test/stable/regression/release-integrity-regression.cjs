'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm'),fs=require('node:fs');
const P=require('../tools/paths.cjs'),{inspect}=require('../tools/check-privacy.cjs');
const {prepare}=require('../tools/prepare-release.cjs');
const summary=require('../fixtures/update-summary.json'),{SYNTHETIC_DATASETS:datasets}=require('../fixtures/demo-dataset.cjs');
const src=P.readApplication();
const context=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,atob});
vm.runInContext(fs.readFileSync(require.resolve('../src/worklog-update.js'),'utf8'),context);
const {parseManifest,validateFile,newer,replaceProgram}=context.DayMarkUpdater;
const packaged=prepare(src,summary.tag,summary.notes,summary.requiresMigration);
assert.throws(()=>prepare(src,summary.tag,{en:[]},false));
assert.throws(()=>prepare(src,'v0.0.0',summary.notes,false));
assert.throws(()=>prepare(src,summary.tag,summary.notes,'false'));
assert.equal(newer('v1.10.0','v1.9.9'),true);
assert.equal(newer('v1.4.4','v1.5.0'),false);
assert.throws(()=>newer('v1.5.0-preview','v1.5.0'));
assert.equal(inspect('test/temp/case',''),'private-path');
assert.equal(inspect('fixture','abc',['ABC']),'local-term');
assert.equal(inspect('fixture','ghp_'+'a'.repeat(30)),'token');
assert.equal(inspect('fixture','B:/'+'Users/Example/synthetic'),'local-path');
assert.equal(inspect('fixture','hello @example.org'),undefined);
const [zh,en]=[datasets['zh-CN'],datasets.en];
assert.deepEqual(zh.hours,en.hours);assert.deepEqual(zh.merges,en.merges);
const counts=spec=>{
 const total={};
 for(const r of spec.records){
  const items=r.work.match(/^\d+\. /gm)?.length||0;
  if(items)total[r.date]=(total[r.date]||0)+items;
 }
 assert.deepEqual(Object.keys(total).sort(),Object.keys(spec.hours).sort());
 assert.ok(Object.values(total).every(n=>n>=3&&n<=5));
 return total;
};
assert.deepEqual(counts(zh),counts(en));
assert.deepEqual(zh.records.map(r=>[r.date,r.order,r.tasks?.map(t=>t.checked)]),en.records.map(r=>[r.date,r.order,r.tasks?.map(t=>t.checked)]));
(async()=>{
 const {manifest,bytes}=packaged;
 const meta=parseManifest(manifest.toString());
 assert.equal(meta.version,summary.tag);
 for(const invalid of [{product:'Other'},{version:'../app'},{size:0},{sha256:'bad'},{requiresMigration:0},{notes:{en:[]}}]){
  assert.throws(()=>parseManifest(JSON.stringify({...meta,...invalid})),/untrusted/);
 }
 assert.throws(()=>parseManifest('{'),/untrusted/);
 assert.equal(meta.sha256,crypto.createHash('sha256').update(bytes).digest('hex'));
 assert.equal(meta.size,bytes.length);
 await validateFile(bytes,meta.version);
 await assert.rejects(validateFile(bytes,meta.version,'0'.repeat(64)));
 await assert.rejects(validateFile(Buffer.concat([bytes,Buffer.from('\n')]),meta.version));
 await assert.rejects(validateFile(bytes,'v0.0.0'));
 const handle=content=>({getFile:async()=>new Blob([content]),createWritable:async()=>{throw Error('no access')}});
 const root={getFileHandle:async()=>handle(bytes),getDirectoryHandle:async()=>({getFileHandle:async()=>handle('unrelated')})};
 await assert.rejects(replaceProgram(root,{version:meta.version},bytes,()=>{},()=>{}),/modified/);
 console.log('PASS: public-file boundaries, bilingual workday parity, release checksums, identity and tamper checks');
})().catch(e=>{console.error(e);process.exitCode=1});
