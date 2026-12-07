/* Synthetic, pure Node graph tests. Reads local source only; no browser or writes. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');
const {rewrite}=require('../src/worklog-layout-graph.js');
const digest=text=>createHash('sha256').update(text,'utf8').digest('hex');
const clone=x=>JSON.parse(JSON.stringify(x));
const json=x=>JSON.stringify(x,null,2)+'\n';
const source=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const html=require('../tools/paths.cjs').readApplication();
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('root.WorklogCore=api'));
assert.ok(core,'Use the actual local core and monthly reader, not a substitute reader');
const context=vm.createContext({crypto:webcrypto,TextEncoder,DOMException,console});context.window=context;
vm.runInContext(core,context,{filename:'embedded-core.js'});
vm.runInContext(source('worklog-monthly.js'),context,{filename:'worklog-monthly.js'});
const {WorklogCore:C,WorklogMonthly:M}=context;
const USER_TEXT='系统.json 月份/2025-12/original.json 对象/config.json 历史版本V2 待应用更新 更新回执 months manifest.json 中文原文';
const hooks={
 validateConfig(c){assert.ok(c.settings&&c.calendar&&c.catalog);},
 parseHours(text){const value=JSON.parse(text);assert.equal(value.version,1);return value;},
 summarize(){throw Error('Valid indexes must not require rebuilding');}
};
function fixture(layout='legacy'){
 const names=M.LAYOUTS[layout],files=[];
 const add=(p,value,raw=false)=>{const text=raw?value:json(value),file={path:p,targetPath:p,text,sha256:digest(text)};files.push(file);return {path:p,sha256:file.sha256};};
 const base=C.make('2025-12-31');base.datasetId='synthetic-layout-graph';base.commitId='synthetic-commit';base.updatedAt='2026-02-01T00:00:00.000Z';
 for(const date of ['2025-12-31','2026-01-01','2026-02-01']){const r=C.ensure(base,'d:'+date);r.project=USER_TEXT;r.work=USER_TEXT;r.workRich={version:1,blocks:[{type:'p',inlines:[{text:USER_TEXT}]}]};}
 // Real core generates the cross-year merge representation.
 C.merge(base,base.records.slice(0,2).map(r=>r.id),'work',USER_TEXT);
 const config=add(names.objects+'/config.json',{settings:{note:USER_TEXT},calendar:{years:{},marks:{}},catalog:{version:1,projects:{[USER_TEXT]:{status:'active'}}}});
 const configNew=add(names.objects+'/config-new.json',{settings:{note:USER_TEXT,newSetting:true},calendar:{years:{},marks:{}},catalog:{version:1,projects:{}}});
 const monthRefs={};
 for(const month of ['2025-12','2026-01','2026-02'])monthRefs[month]=add(names.months+'/'+month+'/original.json',{version:2,datasetId:base.datasetId,month,records:base.records.filter(r=>r.date.startsWith(month)),merges:[],hours:{[month==='2025-12'?'2025-12-31':month+'-01']:{start:'23:00:00',end:'01:00:00',note:USER_TEXT}},userString:USER_TEXT});
 const changedPart=JSON.parse(files.find(f=>f.path===monthRefs['2026-01'].path).text);changedPart.records[0].plan=USER_TEXT+' newer';
 const changedRef=add(names.months+'/2026-01/new.json',changedPart);
 function manifest(revision,refs,configRef,indexName){
  const cross=clone(base.merges).map(g=>({...g,months:['2025-12','2026-01']}));
  const index={version:2,datasetId:base.datasetId,calcVersion:1,cross,months:{},userString:USER_TEXT};
  for(const [month,ref]of Object.entries(refs))index.months[month]={file:clone(ref),stats:{days:1,entries:[],actualDates:[]},projects:{[USER_TEXT]:[month==='2025-12'?'2025-12-31':month+'-01']},recordDates:[month==='2025-12'?'2025-12-31':month+'-01']};
  const metadata=clone(base);delete metadata.records;delete metadata.merges;metadata.revision=revision;
  metadata.externalUpdates={'request-historical':{digest:'a'.repeat(64),status:'skipped',at:'2025-12-31T00:00:00.000Z'}};
  if(revision===9)metadata.externalUpdates['request-current']={digest:'b'.repeat(64),status:'applied',at:'2026-02-01T00:00:00.000Z'};
  return {format:2,datasetId:base.datasetId,revision,updatedAt:base.updatedAt,metadata,config:clone(configRef),index:add(names.objects+'/'+indexName+'.json',index),months:clone(refs),cross,userString:USER_TEXT};
 }
 const historical=manifest(0,monthRefs,config,'index-old'),historical2=clone(historical);historical2.revision=3;historical2.metadata.revision=3;historical2.metadata.commitId='historical-3';
 const current=manifest(9,{...monthRefs,'2026-01':changedRef},configNew,'index-current');
 const head=add(names.manifest,current);
 for(const [name,kind,day,m]of [['first','migration','2025-12-31',historical],['second','daily','2026-01-01',historical2],['third','restore','2026-02-01',current]])add(names.history+'/'+name+'.json',{version:2,kind,day,createdAt:day+'T09:13:27.123Z',time:123456,custom:{note:USER_TEXT},manifest:m});
 add(names.inbox+'/pending.json',' \t{ "id": "request-pending", "note": "'+USER_TEXT+'" }\r\n',true);
 add(names.receipts+'/applied.json','{\r\n  "status" : "applied", "digest" : "'+('b'.repeat(64))+'"\r\n}\n\n',true);
 add(names.objects+'/orphan.json',{unreferenced:true,note:USER_TEXT});
 add('旧历史/old-v1.json',{version:1,note:USER_TEXT});
 add('unknown/material.json',{arbitrary:'keep',note:USER_TEXT});
 add('工作记录.json',{schemaVersion:1,records:[]});
 const directories=new Set(['retained-empty','旧历史/empty']);
 for(const file of files){const parts=file.path.split('/');for(let i=1;i<parts.length;i++)directories.add(parts.slice(0,i).join('/'));}
 const targetPath=p=>{if(p===names.manifest)return M.LAYOUTS.en.manifest;for(const key of ['months','objects','history','inbox','receipts'])if(p===names[key]||p.startsWith(names[key]+'/'))return M.LAYOUTS.en[key]+p.slice(names[key].length);return p;};
 return {version:1,datasetId:base.datasetId,revision:9,sourceLayout:layout,targetLayout:'en',headSha256:head.sha256,canCommit:false,blockers:['PAGE_WRITE_AUTHORITY','OLD_TAB_AND_EXTERNAL_WRITER_FENCE','ATOMIC_ROOT_BINDING_CUTOVER','REHASH_INDEX_AND_HISTORY_REFERENCES'],files:files.map(f=>({...f,targetPath:targetPath(f.path)})),directories:[...directories].map(p=>({path:p,targetPath:targetPath(p)}))};
}
// Read-only handles deliberately have no createWritable/removeEntry capability.
function directory(files,prefix='',directories=[]){
 const entries=new Map(files.map(f=>[f.path,f.text]));
 const missing=()=>new DOMException('synthetic missing','NotFoundError');
 const handle={kind:'directory',
  async getFileHandle(name){if(!entries.has(prefix+name))throw missing();return {kind:'file',async getFile(){const text=entries.get(prefix+name),bytes=new TextEncoder().encode(text);return {size:bytes.length,text:async()=>text,arrayBuffer:async()=>bytes.buffer};}};},
  async getDirectoryHandle(name){const next=prefix+name+'/';if(!files.some(f=>f.path.startsWith(next))&&!directories.some(p=>p===prefix+name||p.startsWith(next)))throw missing();return directory(files,next,directories);},
  async *entries(){
   const children=new Set([...files.map(f=>f.path),...directories].filter(p=>p.startsWith(prefix)&&p!==prefix.slice(0,-1)).map(p=>p.slice(prefix.length).split('/')[0]));
   for(const name of [...children].sort())yield [name,entries.has(prefix+name)?await handle.getFileHandle(name):await handle.getDirectoryHandle(name)];
  }
 };return handle;
}
async function readGraph(files,manifest,layout){
 const dir=directory(files),index=JSON.parse(files.find(f=>f.path===manifest.index.path).text),config=JSON.parse(files.find(f=>f.path===manifest.config.path).text);
 const store=new M.Store(dir,clone(manifest),clone(index),clone(config),json(manifest),hooks,M.LAYOUTS[layout]);
 return clone(await store.load(store.months()));
}
function assertGraphHashes(files,manifest){
 const get=ref=>{const file=files.find(f=>f.path===ref.path);assert.ok(file,ref.path);assert.equal(digest(file.text),ref.sha256);return JSON.parse(file.text);};
 const index=get(manifest.index);get(manifest.config);
 assert.deepEqual(Object.keys(index.months).sort(),Object.keys(manifest.months).sort());
 for(const [month,ref]of Object.entries(manifest.months)){assert.deepEqual(index.months[month].file,ref);assert.equal(get(ref).month,month);}
}
function frozen(value){if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));for(const v of Object.values(value))frozen(v);}}
function editJSON(plan,p,fn){const file=plan.files.find(f=>f.path===p),value=JSON.parse(file.text);fn(value);file.text=json(value);file.sha256=digest(file.text);if(p===M.LAYOUTS[plan.sourceLayout].manifest)plan.headSha256=file.sha256;return file;}
let checks=0;function pass(message){checks++;console.log('PASS:',message);}
async function rejection(label,change,pattern){const plan=fixture();change(plan);await assert.rejects(()=>rewrite(plan,{digest}),pattern);pass(label);}
(async()=>{
 for(const layout of ['legacy','en']){
  const plan=fixture(layout),before=clone(plan),result=await rewrite(plan,{digest});
  assert.deepEqual(plan,before);assert.deepEqual(await rewrite(plan,{digest}),result);
  const actualStore=await M.Store.open(directory(plan.files,'',plan.directories.map(x=>x.path)),hooks);
  const prepared=clone(await actualStore.prepareLayoutMigration());
  assert.deepEqual(await rewrite(prepared,{digest}),result,'Accept the actual read-only Store.prepareLayoutMigration output');
  const reordered=clone(plan);reordered.files.reverse();reordered.directories.reverse();assert.deepEqual(await rewrite(reordered,{digest}),result);
  frozen(result);assert.equal(result.canCommit,false);
  for(const blocker of ['OLD_TAB_AND_EXTERNAL_WRITER_FENCE','REAL_UNSAVED_DRAFT_RECONCILIATION','SOURCE_AND_TARGET_STABILITY','ATOMIC_ROOT_BINDING_CUTOVER','DUAL_ROOT_SWITCH_COORDINATION'])assert.ok(result.blockers.includes(blocker));
  assert.ok(!result.blockers.includes('REHASH_INDEX_AND_HISTORY_REFERENCES'));
  const head=JSON.parse(result.files.find(f=>f.path==='manifest.json').text),originalHead=JSON.parse(plan.files.find(f=>f.path===M.LAYOUTS[layout].manifest).text);
  assert.equal(head.revision,9);assert.deepEqual(head.metadata,originalHead.metadata);assert.equal(head.userString,USER_TEXT);
  assertGraphHashes(result.files,head);assert.deepEqual(await readGraph(result.files,head,'en'),await readGraph(plan.files,originalHead,layout));
  for(const file of result.files){
   const original=plan.files.find(f=>f.path===file.sourcePath);assert.equal(file.sha256,digest(file.text));
   if(['month','config','request','receipt'].includes(file.role)){assert.equal(file.text,original.text);assert.equal(file.sha256,original.sha256);assert.deepEqual(Buffer.from(file.text),Buffer.from(original.text));}
   if(file.role==='index'){const a=JSON.parse(file.text),b=JSON.parse(original.text);assert.equal(a.userString,USER_TEXT);for(const month of Object.keys(a.months)){const x=clone(a.months[month]),y=clone(b.months[month]);delete x.file;delete y.file;assert.deepEqual(x,y);}assert.deepEqual(a.cross,b.cross);}
   if(file.role==='history'){
    const a=JSON.parse(file.text),b=JSON.parse(original.text);assertGraphHashes(result.files,a.manifest);
    assert.deepEqual(await readGraph(result.files,a.manifest,'en'),await readGraph(plan.files,b.manifest,layout));
    assert.equal(a.manifest.revision,b.manifest.revision);assert.deepEqual(a.manifest.metadata,b.manifest.metadata);
    delete a.manifest;delete b.manifest;assert.deepEqual(a,b,'All history envelope semantics must remain unchanged');
   }
  }
  assert.equal(result.files.filter(f=>f.role==='index').length,2,'Shared historical indexes emitted once');
  assert.equal(result.files.filter(f=>f.role==='config').length,2);assert.equal(result.files.filter(f=>f.role==='month').length,4);assert.equal(result.files.filter(f=>f.role==='history').length,3);
  assert.equal(result.sourceMaterials.length,plan.files.length+plan.directories.length);
  assert.deepEqual(result.sourceMaterials.map(x=>x.path).sort(),[...plan.files,...plan.directories].map(x=>x.path).sort());
  assert.equal(result.digestMappings.length,plan.files.length);
  for(const item of result.sourceMaterials){assert.equal(item.sourceRetentionRequired,true);if(item.targetPath)assert.ok(result.files.some(f=>f.path===item.targetPath));else assert.equal(item.classification,'retentionRequired');}
  for(const p of [M.LAYOUTS[layout].objects+'/orphan.json','旧历史/old-v1.json','unknown/material.json','工作记录.json','retained-empty','旧历史/empty'])assert.equal(result.sourceMaterials.find(x=>x.path===p).classification,'retentionRequired');
  for(const mapping of result.digestMappings){assert.equal(mapping.sourceSha256,plan.files.find(f=>f.path===mapping.sourcePath).sha256);if(mapping.targetPath)assert.equal(mapping.targetSha256,result.files.find(f=>f.path===mapping.targetPath).sha256);else assert.equal(mapping.targetSha256,null);}
  assert.throws(()=>{result.files[0].text='mutated';},TypeError);assert.throws(()=>{result.sourceMaterials.push({});},TypeError);
  plan.files[0].text='caller changed input';assert.deepEqual(await rewrite(before,{digest}),result);
  pass(layout+': complete current/history reads, hashes, cross-year merges, raw user/protocol bytes, revisions, metadata, shared objects, retention and immutable deterministic results');
 }
 const concurrent=fixture(),stable=clone(concurrent);let changed=false;
 const concurrentResult=await rewrite(concurrent,{digest:async text=>{if(!changed){changed=true;concurrent.files[0].text='mutated during await';concurrent.directories.length=0;}await Promise.resolve();return digest(text);}});
 assert.deepEqual(concurrentResult,await rewrite(stable,{digest}));pass('Input snapshot is detached before the first digest await');
 const embedded=vm.createContext({crypto:webcrypto,TextEncoder});vm.runInContext(source('worklog-layout-graph.js'),embedded);
 assert.deepEqual(clone(await embedded.WorklogLayoutGraph.rewrite(stable)),clone(await rewrite(stable,{digest})));pass('Embedded global API and default crypto.subtle match Node require/injected digest');
 await rejection('Bad inventory digest',p=>{p.files[0].text+=' ';},/Content digest mismatch/);
 await rejection('Bad reference digest',p=>editJSON(p,'系统.json',x=>{x.index.sha256='f'.repeat(64);}),/reference or digest mismatch/);
 await rejection('Missing current dependency',p=>{p.files=p.files.filter(x=>x.path!=='对象/config-new.json');},/Missing reference/);
 await rejection('Missing history-only dependency',p=>{p.files=p.files.filter(x=>x.path!=='对象/config.json');},/Missing reference/);
 await rejection('Corrupt history-only month',p=>{p.files.find(x=>x.path==='月份/2026-01/original.json').text+=' ';},/Content digest mismatch/);
 await rejection('Dual manifest even if empty',p=>p.files.push({path:'manifest.json',targetPath:'manifest.json',text:'',sha256:digest('')}),/Mixed layout/);
 await rejection('Mixed-layout directories',p=>p.directories.push({path:'inbox',targetPath:'inbox'}),/Mixed layout/);
 await rejection('Case-alias mixed-layout directories',p=>p.directories.push({path:'INBOX',targetPath:'INBOX'}),/Mixed layout/);
 await rejection('Mixed-layout references',p=>editJSON(p,'系统.json',x=>{x.index.path='objects/index-current.json';}),/Wrong reference layout/);
 for(const unsafe of ['../escape.json','对象/../escape.json','/absolute.json','C:/escape.json','对象\\escape.json','对象/%2e%2e.json','对象/aux.json','对象/a.json.','对象//a.json','对象/a\u0000.json'])await rejection('Unsafe path '+JSON.stringify(unsafe),p=>{p.files[0].path=unsafe;p.files[0].targetPath=unsafe;},/Unsafe path/);
 await rejection('Duplicate file paths',p=>p.files.push(clone(p.files[0])),/Duplicate/);
 await rejection('Case-alias paths',p=>p.files.push({...p.files[0],path:'对象/CONFIG.json',targetPath:'objects/CONFIG.json'}),/aliased path/);
 await rejection('Duplicate directory paths',p=>p.directories.push(clone(p.directories[0])),/Duplicate/);
 await rejection('File/directory collision',p=>p.directories.push({path:p.files[0].path,targetPath:p.files[0].targetPath}),/Duplicate/);
 await rejection('Incomplete parent inventory',p=>{p.directories=p.directories.filter(x=>x.path!=='对象');},/Missing directory/);
 await rejection('Tampered target hint',p=>{p.files[0].targetPath='objects/wrong.json';},/Incorrect target/);
 await rejection('Different current dataset',p=>editJSON(p,'系统.json',x=>{x.datasetId='other';}),/manifest identity/);
 await rejection('Different historical dataset',p=>editJSON(p,'历史版本V2/first.json',x=>{x.manifest.datasetId='other';x.manifest.metadata.datasetId='other';}),/manifest identity/);
 await rejection('Unknown historical format',p=>editJSON(p,'历史版本V2/first.json',x=>{x.version=1;}),/Unknown history/);
 await rejection('Malformed historical envelope',p=>editJSON(p,'历史版本V2/first.json',x=>{delete x.kind;}),/Unknown history/);
 await rejection('Invalid historical JSON',p=>{const f=p.files.find(x=>x.path==='历史版本V2/first.json');f.text='{';f.sha256=digest(f.text);},/Invalid JSON/);
 await rejection('Manifest/index month mismatch',p=>editJSON(p,'系统.json',x=>{delete x.months['2026-02'];}),/month inventory mismatch/);
 await rejection('Manifest/index reference mismatch',p=>editJSON(p,'系统.json',x=>{x.months['2026-01']=clone(x.months['2026-02']);}),/month reference mismatch/);
 await rejection('Plan head hash mismatch',p=>{p.headSha256='0'.repeat(64);},/mismatched head/);
 await rejection('Plan revision mismatch',p=>{p.revision=10;},/revision mismatch/);
 await rejection('Non-English destination',p=>{p.targetLayout='legacy';},/Unsupported layout/);
 await rejection('Committable input is not trusted',p=>{p.canCommit=true;},/non-committable/);
 await assert.rejects(()=>rewrite(stable,{digest:()=>new Uint8Array(32)}),/Invalid digest provider/);pass('Invalid digest injection fails closed');
 // Re-seal all ancestors so dataset/schema checks, not merely stale hashes, reject the graph.
 function changeObject(p,objectPath,fn){
  const file=editJSON(p,objectPath,fn);
  for(const indexFile of p.files.filter(x=>/index-.*\.json$/.test(x.path))){editJSON(p,indexFile.path,x=>{for(const item of Object.values(x.months))if(item.file.path===objectPath)item.file.sha256=file.sha256;});}
  const refresh=m=>{for(const ref of [m.index,m.config,...Object.values(m.months)])ref.sha256=p.files.find(f=>f.path===ref.path).sha256;};
  editJSON(p,'系统.json',refresh);for(const f of p.files.filter(x=>x.path.startsWith('历史版本V2/')))editJSON(p,f.path,x=>refresh(x.manifest));
 }
 await rejection('Different month dataset with valid hashes',p=>changeObject(p,'月份/2026-01/original.json',x=>{x.datasetId='other';}),/Invalid month object/);
 await rejection('Different index dataset with valid hashes',p=>changeObject(p,'对象/index-old.json',x=>{x.datasetId='other';}),/Invalid index/);
 await rejection('Different config dataset with valid hashes',p=>changeObject(p,'对象/config.json',x=>{x.datasetId='other';}),/Invalid config/);
 await rejection('Month body identity mismatch with valid hashes',p=>changeObject(p,'月份/2026-01/original.json',x=>{x.month='2025-01';}),/Invalid month object/);
 await rejection('Month record outside its month with valid hashes',p=>changeObject(p,'月份/2026-01/original.json',x=>{x.records[0].date='2025-12-31';}),/date mismatch/);
 await rejection('Cross-month dependency outside inventory',p=>changeObject(p,'对象/index-old.json',x=>{x.cross[0].months.push('2099-01');}),/cross-month reference/);
 console.log('PASS:',checks,'layout graph checks; no commit, cleanup, browser or business filesystem operations');
})().catch(error=>{console.error(error);process.exitCode=1;});
