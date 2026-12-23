/* Pure storage/layout regression. Synthetic in-memory handles only; no browser or disk business IO. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const root=path.join(__dirname,'../../..'),src=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const html=require('../tools/paths.cjs').readApplication();
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('root.WorklogCore=api'));
assert.ok(core,'real embedded core must be available');
const context=vm.createContext({crypto:webcrypto,TextEncoder,Blob,DOMException,console});context.window=context;
for(const [name,source]of [['core',core],['rich',src('worklog-rich.js')],['monthly',src('worklog-monthly.js')],['sync',src('worklog-sync.js')]])vm.runInContext(source,context,{filename:name});
const {WorklogCore:C,WorklogMonthly:M,WorklogSync:WS,WorklogRich:R}=context;
const plain=x=>JSON.parse(JSON.stringify(x));
const missing=()=>new DOMException('missing','NotFoundError');
class FileHandle{
 constructor(name,text=''){this.kind='file';this.name=name;this.text=text;this.locked=false;this.writes=0;this.readHook=null;}
 async getFile(){const text=this.text,bytes=this.rawBytes?Uint8Array.from(this.rawBytes):new TextEncoder().encode(text);await this.readHook?.();return {size:bytes.length,lastModified:0,text:async()=>text,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
 async createWritable(options){assert.equal(options.mode,'exclusive');if(this.locked)throw new DOMException('locked','NoModificationAllowedError');this.locked=true;let staged=this.text;return {write:async text=>{staged=text;},close:async()=>{if(this.failClose){this.locked=false;throw Error('injected close failure');}this.text=staged;this.writes++;this.locked=false;},abort:async()=>{this.locked=false;}};}
}
class DirectoryHandle{
 constructor(name='synthetic'){this.kind='directory';this.name=name;this.children=new Map();}
 async getDirectoryHandle(name,{create=false}={}){let h=this.children.get(name);if(!h&&create){h=new DirectoryHandle(name);this.children.set(name,h);}if(!h)throw missing();if(h.kind!=='directory')throw new DOMException('wrong type','TypeMismatchError');return h;}
 async getFileHandle(name,{create=false}={}){let h=this.children.get(name);if(!h&&create){h=new FileHandle(name);this.children.set(name,h);}if(!h)throw missing();if(h.kind!=='file')throw new DOMException('wrong type','TypeMismatchError');return h;}
 async *entries(){yield* this.children;}
 async removeEntry(name){this.children.delete(name);}
}
async function at(dir,p){const parts=p.split('/');for(const n of parts.slice(0,-1))dir=await dir.getDirectoryHandle(n);return dir.getFileHandle(parts.at(-1));}
async function inventory(dir,prefix=''){const out={};for await(const [name,h]of dir.entries()){const p=prefix+name;if(h.kind==='directory'){out[p+'/']=null;Object.assign(out,await inventory(h,p+'/'));}else out[p]=h.text;}return out;}
const hooks={parseHours(text){const v=JSON.parse(text);assert.equal(v.version,1);assert.equal(typeof v.records,'object');return v;},validateConfig(c){assert.ok(c.settings&&c.calendar&&c.catalog);},summarize(b,m){return {entries:[],actualDates:[],days:b.data.records.filter(r=>r.date.startsWith(m)).length,projects:1};}};
function bundle(){const data=C.make('2025-12-31');data.datasetId='synthetic-layout-dataset';data.updatedAt='2026-01-01T00:00:00.000Z';for(const day of ['2025-12-31','2026-01-01']){const r=C.ensure(data,'d:'+day);r.work='用户正文 <保留>';r.project='用户项目';r.workRich=R.fromText(r.work);}C.merge(data,data.records.map(r=>r.id),'work','用户正文 <保留>');data.externalUpdates={'request-old-1':{digest:'a'.repeat(64),status:'applied',at:'2026-01-01T00:00:00.000Z'}};return {data,hours:{version:1,settings:{},records:{'2025-12-31':{start:'23:00:00',end:'01:00:00',endDate:'2026-01-01'}}},calendar:{years:{},marks:{}},catalog:{version:1,projects:{}}};}
let checks=0;const pass=label=>{checks++;console.log('PASS:',label);};
(async()=>{
 for(const layout of ['legacy','en']){
  const dir=new DirectoryHandle(),original=bundle(),store=await M.Store.migrate(dir,original,hooks,{layout});
  assert.equal(store.layout.id,layout);assert.equal((await M.detectLayout(dir)).id,layout);assert.equal(await M.Store.exists(dir),true);
  const all=await store.load(store.months());assert.equal(C.content(all.data),C.content(original.data));assert.deepEqual(plain(all.hours),plain(original.hours));assert.deepEqual(plain(all.data.externalUpdates),plain(original.data.externalUpdates));assert.equal(all.data.datasetId,original.data.datasetId);
  const other=M.LAYOUTS[layout==='en'?'legacy':'en'];assert.equal(dir.children.has(other.manifest),false);assert.equal(dir.children.has(other.months),false);assert.equal(dir.children.has(other.objects),false);
  assert.equal((await store.history()).length,1);assert.ok(store.manifest.index.path.startsWith(store.layout.objects+'/'));
  const index=JSON.parse((await at(dir,store.manifest.index.path)).text);assert.ok(Object.values(index.months).every(x=>x.file.path.startsWith(store.layout.months+'/')));
  assert.equal(await M.digest((await at(dir,store.manifest.index.path)).text),store.manifest.index.sha256);
  pass(layout+': identity, rich text, cross-year merge, overnight hours, dedupe markers and hashed references preserved');
  const request=' {"id":"request-raw-1", "datasetId":"synthetic-layout-dataset", "version":1}\r\n';
  const receipt=' {"id":"request-old-1", "status":"applied", "digest":"'+('a'.repeat(64))+'"}\n';
  (await dir.getDirectoryHandle(store.layout.inbox,{create:true})).children.set('request-raw-1.json',new FileHandle('request-raw-1.json',request));
  (await dir.getDirectoryHandle(store.layout.receipts,{create:true})).children.set('request-old-1.json',new FileHandle('request-old-1.json',receipt));
  await dir.getDirectoryHandle('retained-empty',{create:true});const before=await inventory(dir),plan=await store.prepareLayoutMigration();assert.equal(plan.canCommit,false);assert.ok(plan.blockers.includes('OLD_TAB_AND_EXTERNAL_WRITER_FENCE'));assert.ok(plan.blockers.includes('REHASH_INDEX_AND_HISTORY_REFERENCES'));
  assert.deepEqual(await inventory(dir),before,'preparation must not write or delete anything');assert.equal(plan.headSha256,await M.digest(store.text));
  for(const [suffix,raw]of [['request-raw-1.json',request],['request-old-1.json',receipt]]){const f=plan.files.find(f=>f.path.endsWith(suffix));assert.equal(f.text,raw);assert.equal(f.sha256,await M.digest(raw));assert.match(f.targetPath,/^(inbox|receipts)\//);}
  assert.ok(plan.directories.some(x=>x.path==='retained-empty'));assert.equal(plan.datasetId,original.data.datasetId);
  pass(layout+': read-only migration inventory preserves exact request/receipt text digests, histories and empty directories; cutover explicitly blocked');
  const rawHandle=await at(dir,store.layout.inbox+'/request-raw-1.json'),canonicalBytes=new TextEncoder().encode(request),rawWrites=rawHandle.writes;
  for(const prefix of [[0xef,0xbb,0xbf],[0xff]]){rawHandle.rawBytes=Uint8Array.from([...prefix,...canonicalBytes]);await assert.rejects(()=>store.prepareLayoutMigration(),e=>e.code==='MIGRATION_UNSUPPORTED');assert.equal(rawHandle.writes,rawWrites);assert.equal(rawHandle.text,request);}delete rawHandle.rawBytes;await store.prepareLayoutMigration();pass(layout+': BOM/invalid-UTF-8 byte mismatch is rejected without rewriting request text');
  const currentRef=plain(store.manifest.months['2025-12']),priorText=store.text;
  const full=await store.load(store.months());C.setValue(full.data,'d:2025-12-31','work','changed');await store.save(full);assert.equal(store.manifest.revision,1);assert.equal((await at(dir,currentRef.path)).text,before[currentRef.path]);
  const stale=new M.Store(dir,JSON.parse(priorText),index,store.config,priorText,hooks,store.layout);await assert.rejects(()=>stale.save(full),e=>e.code==='CONFLICT');
  const history=await store.history();await store.restore(history.find(x=>x.kind==='migration'));assert.equal(C.content((await store.load(store.months())).data),C.content(original.data));assert.equal(store.manifest.revision,2);
  const head=await dir.getFileHandle(store.layout.manifest),lease=await head.createWritable({mode:'exclusive'});await assert.rejects(()=>store.save(full),e=>e.name==='NoModificationAllowedError');await lease.abort();
  pass(layout+': immutable old objects, CAS conflicts, exclusive locks, complete history restore and monotonic revision preserved');
  const failed=await store.load(store.months()),stable=store.text;C.setValue(failed.data,'d:2025-12-31','work','must not commit');head.failClose=true;await assert.rejects(()=>store.save(failed),/injected close failure/);assert.equal(head.text,stable);head.failClose=false;assert.equal(C.content((await (await M.Store.open(dir,hooks)).load(store.months())).data),C.content(original.data));
  pass(layout+': failed final-pointer write leaves the prior complete snapshot authoritative');
  dir.children.set(other.manifest,new FileHandle(other.manifest,''));await assert.rejects(()=>M.Store.exists(dir),e=>e.code==='LAYOUT_AMBIGUOUS');await assert.rejects(()=>store.save(failed),e=>e.code==='LAYOUT_AMBIGUOUS');dir.children.delete(other.manifest);
  await dir.getDirectoryHandle(other.inbox,{create:true});await assert.rejects(()=>M.Store.open(dir,hooks),e=>e.code==='LAYOUT_AMBIGUOUS');dir.children.delete(other.inbox);
  pass(layout+': dual manifests (including empty) and dual protocol directories fail closed');
  const ref=store.manifest.months['2025-12'],file=await at(dir,ref.path),old=file.text;file.text+=' ';await assert.rejects(()=>store.prepareLayoutMigration(),/校验|checksum/);file.text=old;
  const snap=await dir.getDirectoryHandle(store.layout.history);snap.children.set('invalid.json',new FileHandle('invalid.json','{}'));await assert.rejects(()=>store.prepareLayoutMigration(),e=>e.code==='MIGRATION_INVALID');snap.children.delete('invalid.json');
  const config=await at(dir,store.manifest.config.path);config.readHook=async()=>{head.text+=' ';};await assert.rejects(()=>M.Store.open(dir,hooks),e=>e.code==='CONFLICT');config.readHook=null;head.text=store.text;
  pass(layout+': preparation rejects corrupt objects/history and open rechecks latest head');
 }
 for(const layout of ['legacy','en']){
  const dir=new DirectoryHandle(),original=bundle();delete original.data.externalUpdates;const store=await M.Store.migrate(dir,original,hooks,{layout}),initial=(await store.history())[0];
  const id='request-receipt-failed',raw=' {"id":"request-receipt-failed"}'+String.fromCharCode(13,10),digest=await M.digest(raw),applied=await store.load(store.months());applied.data.externalUpdates={[id]:{digest,status:'applied',at:'2026-01-02T00:00:00.000Z'}};C.setValue(applied.data,'d:2025-12-31','work','applied once');await store.save(applied);
  // No receipt file: model a crash/permission failure after the manifest committed.
  assert.equal(dir.children.has(store.layout.receipts),false);await store.restore(initial);assert.equal(store.manifest.metadata.externalUpdates[id].digest,digest);assert.equal(C.content((await store.load(store.months())).data),C.content(original.data));
  const stale=await store.load(store.months());delete stale.data.externalUpdates;await store.save(stale);assert.equal(store.manifest.metadata.externalUpdates[id].status,'applied','ordinary saves cannot drop ledger markers either');
  for(const change of [{digest:'b'.repeat(64)},{status:'skipped'}]){const bad=plain(initial);bad.manifest.metadata.externalUpdates={[id]:{digest,status:'applied',...change}};const head=store.text;await assert.rejects(()=>store.restore(bad),e=>e.code==='UPDATE_LEDGER_CONFLICT');assert.equal(store.text,head);}
  // Historical markers predating this client also survive a restore.
  const historic=plain(initial);historic.manifest.metadata.externalUpdates={'request-history-only':{digest:'c'.repeat(64),status:'skipped'}};const histDir=await dir.getDirectoryHandle(store.layout.history);histDir.children.set('retained-ledger.json',new FileHandle('retained-ledger.json',M.json(historic)));await store.restore(initial);assert.equal(store.manifest.metadata.externalUpdates['request-history-only'].status,'skipped');
  pass(layout+': restoring before an update cannot replay it after a receipt failure; ledger union is monotonic and rejects digest/status collisions');
  // GC must validate every current AND historical config/month dependency before deletion.
  const changed=await store.load(store.months());changed.catalog.projects.synthetic={status:'active'};C.setValue(changed.data,'d:2025-12-31','work','new snapshot');await store.save(changed);
  const objects=await dir.getDirectoryHandle(store.layout.objects),garbageName=webcrypto.randomUUID()+'.json';objects.children.set(garbageName,new FileHandle(garbageName,'{}'));
  for(const ref of [store.manifest.config,store.manifest.months['2025-12'],initial.manifest.config,initial.manifest.months['2025-12']]){const h=await at(dir,ref.path),text=h.text;h.text='corrupt';await assert.rejects(()=>store.collectGarbage({dryRun:false,minAgeMs:0}),/校验|checksum/);assert.equal(objects.children.has(garbageName),true,'no deletion before full protected-graph validation');h.text=text;}
  const historicalConfig=initial.manifest.config.path.split('/'),historicalConfigDir=await dir.getDirectoryHandle(historicalConfig[0]),historicalConfigFile=await historicalConfigDir.getFileHandle(historicalConfig[1]);historicalConfigDir.children.delete(historicalConfig[1]);await assert.rejects(()=>store.collectGarbage({dryRun:false,minAgeMs:0}),/校验|checksum/);assert.equal(objects.children.has(garbageName),true);historicalConfigDir.children.set(historicalConfig[1],historicalConfigFile);
  const originalHead=store.text,head=await dir.getFileHandle(store.layout.manifest),create=head.createWritable.bind(head);let injected=false;
  head.createWritable=async options=>{if(!injected){injected=true;await store.collectGarbage({dryRun:false,minAgeMs:0});}return create(options);};
  const paused=await store.load(store.months());C.setValue(paused.data,'d:2025-12-31','work','staged then aged out');await assert.rejects(()=>store.save(paused),/校验|checksum/);assert.equal(head.text,originalHead);head.createWritable=create;
  await M.Store.open(dir,hooks);pass(layout+': GC fails closed on protected config/month corruption, and final staged-reference verification blocks a writer whose staged files were collected');
 }
 const parent=new DirectoryHandle();await parent.getDirectoryHandle('LegacyRoot',{create:true});assert.equal((await M.resolveRoot(parent,{legacyRoot:'LegacyRoot',englishRoot:'EnglishRoot'})).name,'LegacyRoot');await parent.getDirectoryHandle('EnglishRoot',{create:true});await assert.rejects(()=>M.resolveRoot(parent,{legacyRoot:'LegacyRoot',englishRoot:'EnglishRoot'}),e=>e.code==='LAYOUT_AMBIGUOUS');await assert.rejects(()=>M.resolveRoot(parent,{legacyRoot:'../bad',englishRoot:'EnglishRoot'}),e=>e.code==='LAYOUT');
 const dir=new DirectoryHandle();await assert.rejects(()=>M.Store.migrate(dir,bundle(),hooks,{layout:'en',beforeCommit:async()=>{throw Error('authority revoked');}}),/authority revoked/);assert.equal(await M.Store.exists(dir),false);assert.equal(dir.children.has('manifest.json'),false);await M.Store.migrate(dir,bundle(),hooks,{layout:'en'});pass('ambiguous outer roots rejected; interrupted staging retains no active manifest and safely retries');
 for(const name of ['worklog-monthly.js','worklog-monthly-controller.js','worklog-sync.js','worklog-sync-controller.js'])new vm.Script(src(name),{filename:name});
 const pack=JSON.parse(src('i18n/storage.json'));for(const name of ['worklog-monthly.js','worklog-monthly-controller.js','worklog-sync.js','worklog-sync-controller.js'])for(const match of src(name).matchAll(/['"](storage\.[A-Za-z0-9]+)['"]/g))assert.ok(pack.en[match[1]],'missing translation '+match[1]);assert.deepEqual(Object.keys(pack.en).sort(),Object.keys(pack['zh-CN']).sort());for(const key of Object.keys(pack.en)){assert.match(key,/^storage\./);assert.deepEqual((pack.en[key].match(/\{\w+\}/g)||[]).sort(),(pack['zh-CN'][key].match(/\{\w+\}/g)||[]).sort());}
 const key='storage.invalidUpdateIdentityOrStructure';context.WorklogLocale={t:(k,p={})=>pack.en[k].replace(/\{(\w+)\}/g,(_,n)=>String(p[n]??'')),h:(k)=>'<span data-i18n="'+k+'">'+pack.en[k]+'</span>'};assert.throws(()=>WS.validateRequest({},'synthetic'),e=>e.message===pack.en[key]);await assert.rejects(()=>M.readText(new DirectoryHandle(),'../bad.json'),e=>e.code==='MONTHLY'&&e.message===pack.en['storage.invalidStoragePath']);assert.match(M.h('storage.close','关闭'),/data-i18n/);delete context.WorklogLocale;
 pass('translation pack parity, interpolation fields, lazy locale fallback and canonical error codes');
 const base=bundle(),local=plain(base),remote=plain(base);C.setValue(local.data,'d:2025-12-31','work','用户当前编辑');C.setValue(remote.data,'d:2025-12-31','work','用户文件内容');const chinese=WS.merge(base,local,remote).conflicts;context.WorklogLocale={t:key=>pack.en[key]};const english=WS.merge(base,local,remote).conflicts;assert.equal(WS.equal(chinese,english),true);assert.ok(chinese.length);assert.match(chinese[0].path,/^记录\./);assert.equal(chinese[0].presentation.key,'storage.conflictField');assert.ok(pack.en[chinese[0].presentation.key]);assert.equal(chinese[0].local.work,'用户当前编辑');delete context.WorklogLocale;pass('conflict labels localize through presentation metadata while canonical conflict identity and user prose remain unchanged');

 const controller=src('worklog-monthly-controller.js');const messageContext=vm.createContext({storageT:(key,fallback)=>fallback,WorklogLocale:{message:(key,params)=>({key,params})}});vm.runInContext(controller.split(String.fromCharCode(10)).find(line=>line.startsWith('function storageMessage')),messageContext);assert.deepEqual(plain(messageContext.storageMessage('storage.pendingUpdatesCount','待处理更新 {count} 项',{count:3})),{key:'storage.pendingUpdatesCount',params:{count:3}});delete messageContext.WorklogLocale;assert.equal(messageContext.storageMessage('storage.close','关闭'),'关闭');pass('common UI labels use explicit message descriptors with a pure Chinese fallback');
 const wrapper=controller.slice(controller.indexOf('function wrapAll('),controller.indexOf('exportAllWorkExcel=wrapAll'));let language='en',deferred;const exports=[];const exportContext=vm.createContext({monthly:true,monthlyScheduleTrim(){},monthlyNeedAll:fn=>{deferred=fn;return true;},WorklogLocale:{getLanguage:()=>language,withLanguage:(captured,fn)=>{const old=language;language=captured;try{return fn();}finally{language=old;}}}});vm.runInContext(wrapper,exportContext);exportContext.wrapAll('exportAll',captured=>exports.push({captured,live:language}))();language='zh-CN';deferred();assert.deepEqual(exports,[{captured:'en',live:'zh-CN'}]);assert.equal(language,'zh-CN');pass('asynchronous file export captures initiating locale explicitly while UI retains current language');for(const name of ['export','summary','rename','removeProject']){language='en';let observed;exportContext.wrapAll(name,()=>observed=language)();language='zh-CN';deferred();assert.equal(observed,'zh-CN');}pass('deferred dialog and editing actions use current language rather than a stale export locale');
 console.log('PASS:',checks,'pure storage/layout checks');
})().catch(error=>{console.error(error);process.exitCode=1;});
