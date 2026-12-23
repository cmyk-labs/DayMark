/* Monthly storage, embedded in the single-file application. No runtime imports. */
(function(root){
'use strict';
const C=root.WorklogCore,FORMAT=2,CALC=1,SYSTEM='系统.json';
const LAYOUTS=Object.freeze({legacy:Object.freeze({id:'legacy',manifest:SYSTEM,months:'月份',objects:'对象',history:'历史版本V2',inbox:'待应用更新',receipts:'更新回执'}),en:Object.freeze({id:'en',manifest:'manifest.json',months:'months',objects:'objects',history:'history',inbox:'inbox',receipts:'receipts'})});
function layoutOf(id){if(!Object.hasOwn(LAYOUTS,id))throw fail(storageText('storage.unsupportedLayout',"不支持的存储布局"),'LAYOUT');return LAYOUTS[id];}
async function optionalDirectory(dir,name){try{return await dir.getDirectoryHandle(name);}catch(e){if(e.name==='NotFoundError')return null;throw e;}}
// Presence, not truthiness: an empty or corrupt second manifest is still ambiguous.
async function detectLayout(dir){
 const legacy=await readText(dir,SYSTEM),english=await readText(dir,LAYOUTS.en.manifest);
 if(legacy!==null&&english!==null)throw fail(storageText('storage.ambiguousManifests',"发现两份系统清单，已停止读取"),'LAYOUT_AMBIGUOUS');
 for(const key of ['months','objects','history','inbox','receipts'])if(await optionalDirectory(dir,LAYOUTS.legacy[key])&&await optionalDirectory(dir,LAYOUTS.en[key]))throw fail(storageText('storage.ambiguousDirectories',"存储目录存在歧义：")+key,'LAYOUT_AMBIGUOUS');
 const layout=english!==null?LAYOUTS.en:legacy!==null?LAYOUTS.legacy:null;if(layout)await assertLayoutDirectories(dir,layout);return layout;
}
async function assertLayoutDirectories(dir,layout){const other=layout.id==='en'?LAYOUTS.legacy:LAYOUTS.en;for(const key of ['months','objects','history','inbox','receipts'])if(await optionalDirectory(dir,other[key]))throw fail(storageText('storage.directoryMismatch',"存储目录与清单布局不一致：")+key,'LAYOUT_AMBIGUOUS');}
async function resolveRoot(parent,{legacyRoot,englishRoot}){
 if(!legacyRoot||!englishRoot||legacyRoot===englishRoot||[legacyRoot,englishRoot].some(n=>typeof n!=='string'||/[\/]/.test(n)||n==='.'||n==='..'))throw fail(storageText('storage.invalidRootNames',"数据根目录名称无效"),'LAYOUT');
 const legacy=await optionalDirectory(parent,legacyRoot),english=await optionalDirectory(parent,englishRoot);
 if(legacy&&english)throw fail(storageText('storage.ambiguousRoots',"发现两套数据根目录，已停止读取"),'LAYOUT_AMBIGUOUS');
 return english||legacy;
}
function storageText(key,fallback,params={}){const locale=root.WorklogLocale;return locale?locale.t(key,params):fallback.replace(/\{(\w+)\}/g,(_,k)=>String(params[k]??''));}
function storageHTML(key,fallback,params={}){const locale=root.WorklogLocale;if(locale)return locale.h(key,params);return storageText(key,fallback,params).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const json=x=>JSON.stringify(x,null,2)+'\n',copy=x=>JSON.parse(JSON.stringify(x));
const fail=(message,code='MONTHLY')=>Object.assign(Error(message),{code});
async function digest(text){const bytes=new TextEncoder().encode(text);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');}
function safePath(p){if(typeof p!=='string'||! /^((?:月份|months)\/\d{4}-\d{2}|对象|objects|历史版本V2|history)\/[a-zA-Z0-9_.-]+\.json$/.test(p))throw fail(storageText('storage.invalidStoragePath',"非法存储路径"));return p.split('/');}
async function fileAt(dir,p,create=false){const parts=[SYSTEM,LAYOUTS.en.manifest].includes(p)?[p]:safePath(p);try{for(const part of parts.slice(0,-1))dir=await dir.getDirectoryHandle(part,{create});return await dir.getFileHandle(parts.at(-1),{create});}catch(e){if(!create&&e.name==='NotFoundError')return null;throw e;}}
async function readText(dir,p){const h=await fileAt(dir,p);return h?await (await h.getFile()).text():null;}
async function writeAtomic(handle,text,expected,beforeCommit){let stream;try{stream=await handle.createWritable({keepExistingData:false,mode:'exclusive'});const old=await (await handle.getFile()).text();if(expected!==undefined&&old!==expected)throw fail(storageText('storage.theFileChangedInAnotherWindowOrProgram',"文件在其他窗口或程序中发生变化；未覆盖，请导出草稿后重新连接。"),'CONFLICT');if(beforeCommit)await beforeCommit();await stream.write(text);await stream.close();stream=null;if(await (await handle.getFile()).text()!==text)throw fail(storageText('storage.verificationAfterWritingFailedReconnectAndReview',"写入后校验失败；请重新连接核对。"),'CONFLICT');}catch(e){try{await stream?.abort();}catch{}throw e;}}
async function put(dir,p,value){const text=json(value),h=await fileAt(dir,p,true);if((await h.getFile()).size)throw fail(storageText('storage.immutableVersionFileAlreadyExists',"不可变版本文件已存在：")+p);await writeAtomic(h,text,'');return {path:p,sha256:await digest(text)};}
async function get(dir,ref){if(!ref||typeof ref.sha256!=='string')throw fail(storageText('storage.invalidVersionReference',"版本引用无效"));const text=await readText(dir,ref.path);if(text===null||await digest(text)!==ref.sha256)throw fail(storageText('storage.fileMissingOrChecksumFailed',"文件缺失或校验失败：")+ref.path+storageText('storage.preserveTheCurrentFilesAndRestoreFromA',"。请保留现场，从完整历史版本恢复。"));return JSON.parse(text);}
function metaOf(data){const m=copy(data);delete m.records;delete m.merges;delete m.snapshotVersion;return m;}
function monthsOf(bundle){return [...new Set([...bundle.data.records.map(r=>r.date.slice(0,7)),...Object.keys(bundle.hours.records).map(d=>d.slice(0,7)),...(bundle.data.archiveMonths||[])])].sort();}
function split(bundle,month){const ids=new Set(bundle.data.records.filter(r=>r.date.startsWith(month+'-')).map(r=>r.id));return {version:FORMAT,datasetId:bundle.data.datasetId,month,records:bundle.data.records.filter(r=>ids.has(r.id)),merges:bundle.data.merges.filter(g=>g.rowIds.every(id=>ids.has(id))),hours:Object.fromEntries(Object.entries(bundle.hours.records).filter(([date])=>date.startsWith(month+'-')))};}
function crossOf(data){const dates=new Map(data.records.map(r=>[r.id,r.date.slice(0,7)]));return data.merges.filter(g=>new Set(g.rowIds.map(id=>dates.get(id))).size>1).map(g=>({...copy(g),months:[...new Set(g.rowIds.map(id=>dates.get(id)))].sort()}));}
function validateRoot(s){if(!s||s.format!==FORMAT||typeof s.datasetId!=='string'||s.metadata?.datasetId!==s.datasetId||!Number.isInteger(s.revision)||!s.index||!s.config)throw fail(storageText('storage.invalidManifestLegacyFilesWereNotUsedAs',"系统清单无效；未读取旧格式文件代替新数据。"));C.validate({...s.metadata,records:[],merges:[]});return s;}
function validateIndex(index,id){if(index?.version!==FORMAT||index.datasetId!==id||!index.months||!Array.isArray(index.cross))throw fail(storageText('storage.invalidStatisticsIndexFormat',"统计索引格式无效"));for(const [m,v]of Object.entries(index.months)){if(!C.validMonth(m)||!v.file||!v.stats||!Array.isArray(v.stats.entries)||!Array.isArray(v.stats.actualDates)||!v.projects)throw fail(storageText('storage.invalidMonthIndex',"月份索引无效：")+m);safePath(v.file.path);if(v.recordDates!==undefined&&(!Array.isArray(v.recordDates)||v.recordDates.some(d=>!C.validDate(d)||!d.startsWith(m+'-'))||new Set(v.recordDates).size!==v.recordDates.length))throw fail(storageText('storage.invalidMonthRecordDateIndex',"月份记录日期索引无效：")+m);}for(const g of index.cross)if(!g||!Array.isArray(g.months)||!g.months.length||g.months.some(m=>!C.validMonth(m)||!index.months[m]))throw fail(storageText('storage.invalidCrossMonthAssociation',"跨月关联无效"));return index;}
// Anti-replay state is monotonic even when business content is restored.
function mergeUpdateLedgers(manifests){
 const ledger={};for(const manifest of manifests){const updates=manifest.metadata.externalUpdates;if(updates===undefined)continue;if(!updates||typeof updates!=='object'||Array.isArray(updates))throw fail(storageText('storage.invalidUpdateLedger','更新防重放记录无效'),'UPDATE_LEDGER_CONFLICT');
  for(const [id,value]of Object.entries(updates)){if(!/^[-a-zA-Z0-9]{8,80}$/.test(id)||!value||! /^[a-f0-9]{64}$/.test(value.digest)||!['applied','skipped'].includes(value.status))throw fail(storageText('storage.invalidUpdateLedger','更新防重放记录无效'),'UPDATE_LEDGER_CONFLICT');
   if(Object.hasOwn(ledger,id)){if(ledger[id].digest!==value.digest||ledger[id].status!==value.status)throw fail(storageText('storage.conflictingUpdateLedger','更新防重放编号的摘要或状态冲突：')+id,'UPDATE_LEDGER_CONFLICT');}
   else Object.defineProperty(ledger,id,{value:copy(value),enumerable:true,writable:true,configurable:true});
  }
 }return ledger;
}
class Store{
 constructor(dir,manifest,index,config,text,hooks,layout=LAYOUTS.legacy){this.layout=layout;this.dir=dir;this.manifest=manifest;this.index=index;this.config=config;this.text=text;this.hooks=hooks;this.reads=0;this.writes=0;this.cache=new Map();}
 static async exists(dir){return !!(await detectLayout(dir));}
 async assertHead(){const layout=await detectLayout(this.dir);if(layout?.id!==this.layout.id||await readText(this.dir,this.layout.manifest)!==this.text)throw fail(storageText('storage.headChanged',"系统清单已变化；请保留草稿并重新连接"),'CONFLICT');}
 static async open(dir,hooks){
  const layout=await detectLayout(dir);const text=layout&&await readText(dir,layout.manifest);if(!text)throw fail(storageText('storage.aCompleteManifestCouldNotBeFound',"找不到完整的系统清单"));const s=validateRoot(JSON.parse(text)),config=await get(dir,s.config);hooks.validateConfig(config);let index,rebuild=false;
  try{index=validateIndex(await get(dir,s.index),s.datasetId);}catch(e){if(!s.months||!Array.isArray(s.cross))throw e;rebuild=true;index={version:FORMAT,datasetId:s.datasetId,calcVersion:CALC,months:{},cross:s.cross};for(const [m,file]of Object.entries(s.months)){if(!C.validMonth(m))throw fail(storageText('storage.invalidManifestMonthInventory',"系统月份目录无效"));index.months[m]={file,stats:{entries:[],actualDates:[]},projects:{}};}validateIndex(index,s.datasetId);}
  const store=new Store(dir,s,index,config,text,hooks,layout);
  if(rebuild||index.calcVersion!==CALC){for(const m of store.months()){const b=await store.load([m]),p=split(b,m),projects={};for(const r of p.records)if(r.project.trim()){const name=r.project.trim();if(!Object.hasOwn(projects,name))Object.defineProperty(projects,name,{value:[],enumerable:true});if(!projects[name].includes(r.date))projects[name].push(r.date);}index.months[m].stats=hooks.summarize(b,m);index.months[m].projects=projects;}index.calcVersion=CALC;store.indexRecovered=true;store.cache.clear();}
  // Older indexes already contain all project dates. Only unassigned-work months
  // with an incomplete date union need a checked body read; never fabricate dots
  // from attendance or actual-work totals. Persist this derived field on next save.
  for(const month of store.months()){
   const item=index.months[month];if(item.recordDates)continue;
   const dates=[...new Set(Object.values(item.projects).flat())].sort();
   item.recordDates=dates.length===item.stats.days?dates:[...new Set(C.useful({records:(await store.month(month)).records}).map(r=>r.date))].sort();
  }
  await store.assertHead();return store;
 }
 months(){return Object.keys(this.index.months).sort();}
 closure(months){const set=new Set(months);let again=true;while(again){again=false;for(const g of this.index.cross)if(g.months.some(m=>set.has(m)))for(const m of g.months)if(!set.has(m)){set.add(m);again=true;}}return [...set].sort();}
 async month(month,{cache=true}={}){
  if(!C.validMonth(month))throw fail(storageText('storage.invalidMonth',"月份无效"));
  const ref=this.index.months[month]?.file;
  if(!ref)return {version:FORMAT,datasetId:this.manifest.datasetId,month,records:[],merges:[],hours:{}};
  const key=ref.path;
  if(this.cache.has(key)){const x=this.cache.get(key);this.cache.delete(key);this.cache.set(key,x);return copy(x);}
  const x=await get(this.dir,ref);this.reads++;
  if(x.version!==FORMAT||x.datasetId!==this.manifest.datasetId||x.month!==month||!Array.isArray(x.records)||x.records.some(r=>!r.date.startsWith(month+'-')))throw fail(storageText('storage.monthFileIdentityOrDateDiffers',"月文件身份或日期不一致：")+month);
  C.validate({...this.manifest.metadata,records:x.records,merges:x.merges});
  this.hooks.parseHours(json({version:1,settings:this.config.settings,records:x.hours}));
  // Streaming readers own fresh bodies outright. Do not retain a second copy in the LRU.
  if(!cache)return x;
  this.cache.set(key,x);while(this.cache.size>3)this.cache.delete(this.cache.keys().next().value);
  return copy(x);
 }
 async load(months,{signal,progress,cache=true}={}){
  const needed=this.closure(months),parts=[];
  for(let i=0;i<needed.length;i++){
   if(signal?.aborted)throw new DOMException(storageText('storage.cancelled',"已取消"),'AbortError');
   parts.push(await this.month(needed[i],{cache}));progress?.(i+1,needed.length);
  }
  const set=new Set(needed),data={...copy(this.manifest.metadata),records:parts.flatMap(p=>p.records),merges:[...parts.flatMap(p=>p.merges),...this.index.cross.filter(g=>g.months.every(m=>set.has(m))).map(({months,...g})=>g)]};
  const hours=this.hooks.parseHours(json({version:1,settings:this.config.settings,records:Object.assign({},...parts.map(p=>p.hours))}));return {data:C.validate(data),hours,calendar:copy(this.config.calendar),catalog:copy(this.config.catalog),loaded:needed};
 }
 async history(){let dir;try{dir=await this.dir.getDirectoryHandle(this.layout.history);}catch(e){if(e.name==='NotFoundError')return [];throw e;}const list=[];for await(const [name,h]of dir.entries())if(h.kind==='file'&&/\.json$/.test(name)){try{const v=JSON.parse(await (await h.getFile()).text());if(v.version===FORMAT&&v.manifest.datasetId===this.manifest.datasetId)list.push({...v,name});}catch{}}return list.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
 async snapshot(kind='daily'){const day=C.today();if(kind==='daily'&&(await this.history()).some(v=>v.kind==='daily'&&v.day===day))return;await put(this.dir,this.layout.history+'/'+Date.now()+'_'+C.uid()+'.json',{version:FORMAT,kind,day,createdAt:new Date().toISOString(),manifest:this.manifest});}
 async save(bundle,{progress,forceReindex=false,backup=true}={}){
  bundle={...bundle,data:C.validate(bundle.data),hours:this.hooks.parseHours(json(bundle.hours))};
  if(bundle.data.datasetId!==this.manifest.datasetId)throw fail(storageText('storage.datasetMismatch',"数据集不匹配"));C.validate(bundle.data);this.hooks.validateConfig({settings:bundle.hours.settings,calendar:bundle.calendar,catalog:bundle.catalog});
  if(await readText(this.dir,this.layout.manifest)!==this.text)throw fail(storageText('storage.anotherProgramChangedTheManifestExportTheDraft',"系统清单已被其他程序修改，请先导出草稿再重新连接。"),'CONFLICT');
  await this.assertHead();
  const staged=[],loaded=new Set(bundle.loaded),index=copy(this.index),allMonths=new Set([...this.months(),...monthsOf(bundle),...loaded]);
  for(const r of bundle.data.records)if(!loaded.has(r.date.slice(0,7)))throw fail(storageText('storage.cannotSaveAnUnloadedMonth',"试图保存未加载月份"));
  for(const date of Object.keys(bundle.hours.records))if(!loaded.has(date.slice(0,7)))throw fail(storageText('storage.cannotSaveHoursInAnUnloadedMonth',"试图保存未加载月份的工时"));
  const newCross=crossOf(bundle.data);index.cross=[...index.cross.filter(g=>!g.months.some(m=>loaded.has(m))),...newCross];
  for(const g of this.index.cross)if(g.months.some(m=>loaded.has(m))&&!g.months.every(m=>loaded.has(m)))throw fail(storageText('storage.crossMonthAssociationsAreNotFullyLoadedPartial',"跨月关联尚未全部加载，禁止部分修改"));
  const reindex=forceReindex||index.calcVersion!==CALC,affected=new Set();
  const oldCalendar=this.config.calendar,newCalendar=bundle.calendar;
  const changedYears=new Set([...new Set([...Object.keys(oldCalendar.years),...Object.keys(newCalendar.years)])].filter(y=>json(oldCalendar.years[y]?.days||[])!==json(newCalendar.years[y]?.days||[])));
  for(const m of allMonths)if(changedYears.has(m.slice(0,4)))affected.add(m);
  for(const date of new Set([...Object.keys(oldCalendar.marks),...Object.keys(newCalendar.marks)]))if(json(oldCalendar.marks[date]||null)!==json(newCalendar.marks[date]||null))affected.add(date.slice(0,7));
  let grew=true;while(grew){grew=false;for(const g of index.cross)if(g.months.some(m=>affected.has(m)))for(const m of g.months)if(!affected.has(m)){affected.add(m);grew=true;}}
  const config={settings:copy(bundle.hours.settings),calendar:copy(bundle.calendar),catalog:copy(bundle.catalog)};
  let i=0;for(const month of [...allMonths].sort()){
   const has=loaded.has(month);if(!has&&!reindex&&!affected.has(month))continue;
   const part=has?split(bundle,month):await this.month(month),old=this.index.months[month];
   let statsBundle=bundle;
   if(!has){statsBundle=await this.load([month]);statsBundle.calendar=config.calendar;statsBundle.catalog=config.catalog;}
   const stats=this.hooks.summarize(statsBundle,month);part.results=copy(stats);
   const changed=!old||json(part)!==json(await this.month(month));
   const projects={};for(const r of part.records)if(r.project.trim()){const p=r.project.trim();if(!Object.hasOwn(projects,p))Object.defineProperty(projects,p,{value:[],enumerable:true,writable:true,configurable:true});if(!projects[p].includes(r.date))projects[p].push(r.date);}
   const file=changed?await put(this.dir,this.layout.months+'/'+month+'/'+C.uid()+'.json',part):old.file;if(changed){this.writes++;staged.push(file);}
   index.months[month]={file,stats,projects,recordDates:[...new Set(C.useful({records:part.records}).map(r=>r.date))].sort()};progress?.(++i,allMonths.size);
  }
  index.calcVersion=CALC;
  const next={format:FORMAT,datasetId:this.manifest.datasetId,revision:this.manifest.revision+1,updatedAt:new Date().toISOString(),metadata:metaOf(bundle.data)};
  const ledger=mergeUpdateLedgers([this.manifest,{metadata:next.metadata}]);if(Object.keys(ledger).length)next.metadata.externalUpdates=ledger;
  next.metadata.revision=next.revision;next.metadata.commitId=C.uid();next.metadata.updatedAt=next.updatedAt;
  next.config=json(config)===json(this.config)?this.manifest.config:await put(this.dir,this.layout.objects+'/'+C.uid()+'.json',config);
  next.index=await put(this.dir,this.layout.objects+'/'+C.uid()+'.json',index);
  next.months=Object.fromEntries(Object.entries(index.months).map(([m,v])=>[m,v.file]));next.cross=copy(index.cross);
  staged.push(next.index);if(next.config.path!==this.manifest.config.path)staged.push(next.config);
  const nextText=json(next),handle=await fileAt(this.dir,this.layout.manifest,true);await writeAtomic(handle,nextText,this.text,async()=>{await this.assertHead();for(const ref of staged)await get(this.dir,ref);if(backup)await this.snapshot();await this.assertHead();});
  this.text=nextText;this.manifest=next;this.index=index;this.config=config;this.cache.clear();
  this.commitCount=(this.commitCount||0)+1;if(this.commitCount%10===0)try{await this.collectGarbage({dryRun:false});this.gcWarning='';}catch(e){this.gcWarning=storageText('storage.intermediateVersionsWereNotCleanedUp',"未清理中间版本：")+e.message;}
  return next;
 }
 async collectGarbage({dryRun=true,minAgeMs=60000}={}){
  await this.assertHead();const lease=await (await fileAt(this.dir,this.layout.manifest)).createWritable({keepExistingData:true,mode:'exclusive'});
  try{
  if(await readText(this.dir,this.layout.manifest)!==this.text)throw fail(storageText('storage.theManifestChangedCleanupCancelled',"系统清单变化，取消整理"),'CONFLICT');
  const keep=new Set(),remember=async s=>{validateRoot(s);if(s.datasetId!==this.manifest.datasetId)throw fail(storageText('storage.historyIdentityDiffers','历史数据集身份不一致'),'MONTHLY');safePath(s.index.path);safePath(s.config.path);keep.add(s.index.path);keep.add(s.config.path);const config=await get(this.dir,s.config);this.hooks.validateConfig(config);const index=validateIndex(await get(this.dir,s.index),s.datasetId);if(!s.months)throw fail(storageText('storage.theOlderManifestHasNoMonthInventoryCleanup','旧清单缺少月份目录，取消整理'));
   for(const [month,ref]of [...Object.entries(s.months),...Object.entries(index.months).map(([month,v])=>[month,v.file])]){safePath(ref.path);keep.add(ref.path);const part=await get(this.dir,ref);if(part.version!==FORMAT||part.datasetId!==s.datasetId||part.month!==month||!Array.isArray(part.records)||part.records.some(r=>!r.date.startsWith(month+'-')))throw fail(storageText('storage.monthFileIdentityOrDateDiffers','月文件身份或日期不一致：')+month);C.validate({...s.metadata,records:part.records,merges:part.merges});this.hooks.parseHours(json({version:1,settings:config.settings,records:part.hours}));}
  };await remember(this.manifest);
  let hist;try{hist=await this.dir.getDirectoryHandle(this.layout.history);}catch(e){if(e.name!=='NotFoundError')throw e;}
  if(hist)for await(const [name,h]of hist.entries())if(h.kind==='file'&&name.endsWith('.json')){const item=JSON.parse(await (await h.getFile()).text());if(item.version!==FORMAT)throw fail(storageText('storage.invalidHistoricalManifestCleanupCancelled',"历史清单异常，取消整理"));await remember(item.manifest);}
  const candidates=[];async function scan(dir,prefix){for await(const [name,h]of dir.entries()){if(h.kind==='directory'){if(['月份/','months/'].includes(prefix)&&C.validMonth(name))await scan(h,prefix+name+'/');continue;}if(!/^[a-f0-9-]{36}\.json$/.test(name)||keep.has(prefix+name))continue;const file=await h.getFile();if(Date.now()-file.lastModified<minAgeMs)continue;candidates.push({dir,name,path:prefix+name,bytes:file.size});}}
  for(const name of [this.layout.months,this.layout.objects]){let dir;try{dir=await this.dir.getDirectoryHandle(name);}catch(e){if(e.name==='NotFoundError')continue;throw e;}await scan(dir,name+'/');}
  if(!dryRun){await this.assertHead();if(await readText(this.dir,this.layout.manifest)!==this.text)throw fail(storageText('storage.theManifestChangedCleanupCancelled',"系统清单变化，取消整理"),'CONFLICT');for(const c of candidates)await c.dir.removeEntry(c.name);}
  return {files:candidates.length,bytes:candidates.reduce((sum,c)=>sum+c.bytes,0)};
  }finally{await lease.abort();}
 }
 // Read-only preparation, NOT a cutover capability. Indexes and history manifests
 // contain hashed path references and must be rebuilt bottom-up in a fenced target.
 async prepareLayoutMigration({target='en'}={}){
  const destination=layoutOf(target);await this.assertHead();
  // Prove text round-trips byte-for-byte before using it as migration input.
  // File.text() alone can strip a BOM or replace malformed UTF-8.
  const capture=async(handle,path)=>{const file=await handle.getFile();if(typeof file.arrayBuffer!=='function')throw fail(storageText('storage.unsupportedInventory','迁移清单包含不支持的材料：')+path+' (bytes)','MIGRATION_UNSUPPORTED');const bytes=new Uint8Array(await file.arrayBuffer()),text=await file.text(),encoded=new TextEncoder().encode(text);if(bytes.length!==encoded.length||bytes.some((v,i)=>v!==encoded[i]))throw fail(storageText('storage.unsupportedInventory','迁移清单包含不支持的材料：')+path+' (UTF-8)','MIGRATION_UNSUPPORTED');return {path,text,sha256:await digest(text)};};
  const files=[],directories=[];const scan=async(dir,prefix='')=>{for await(const [name,h]of dir.entries()){
   const path=prefix+name;if(h.kind==='directory'){directories.push(path);await scan(h,path+'/');}
   else {if(!name.endsWith('.json'))throw fail(storageText('storage.unsupportedInventory',"迁移清单包含不支持的材料：")+path,'MIGRATION_UNSUPPORTED');files.push(await capture(h,path));}
  }};await scan(this.dir);
  const validate=async manifest=>{validateRoot(manifest);if(manifest.datasetId!==this.manifest.datasetId)throw fail(storageText('storage.historyIdentityDiffers',"历史数据集身份不一致"),'MIGRATION_INVALID');
   const index=validateIndex(await get(this.dir,manifest.index),manifest.datasetId),config=await get(this.dir,manifest.config);this.hooks.validateConfig(config);
   if(!manifest.months||json(Object.keys(manifest.months).sort())!==json(Object.keys(index.months).sort()))throw fail(storageText('storage.monthInventoryDiffers',"清单月份目录不一致"),'MIGRATION_INVALID');
   for(const [month,item]of Object.entries(index.months))if(json(manifest.months[month])!==json(item.file))throw fail(storageText('storage.monthReferenceDiffers',"清单月份引用不一致"),'MIGRATION_INVALID');
   const check=new Store(this.dir,manifest,index,config,json(manifest),this.hooks,this.layout);await check.load(check.months());
  };await validate(this.manifest);
  for(const file of files)if(file.path.startsWith(this.layout.history+'/')){const snapshot=JSON.parse(file.text);if(snapshot.version!==FORMAT)throw fail(storageText('storage.invalidSnapshot',"历史快照无效"),'MIGRATION_INVALID');await validate(snapshot.manifest);}
  // Canonical UTF-8 round-trip was checked above. Preserve this exact text, never
  // parse/serialize requests or receipts: dedupe binds their original byte digest.
  const mapPath=path=>{if(path===this.layout.manifest)return destination.manifest;for(const key of ['months','objects','history','inbox','receipts'])if(path.startsWith(this.layout[key]+'/'))return destination[key]+path.slice(this.layout[key].length);return path;};
  await this.assertHead();const latest=[],latestDirectories=[];const checkInventory=async(dir,prefix='')=>{for await(const [name,h]of dir.entries()){const path=prefix+name;if(h.kind==='directory'){latestDirectories.push(path);await checkInventory(h,path+'/');}else {const file=await capture(h,path);latest.push({path,sha256:file.sha256});}}};await checkInventory(this.dir);await this.assertHead();
  if(json(directories.sort())!==json(latestDirectories.sort())||json(latest.sort((a,b)=>a.path.localeCompare(b.path)))!==json(files.map(({path,sha256})=>({path,sha256})).sort((a,b)=>a.path.localeCompare(b.path))))throw fail(storageText('storage.inventoryChanged',"迁移清单在读取期间发生变化"),'CONFLICT');
  return {version:1,datasetId:this.manifest.datasetId,revision:this.manifest.revision,sourceLayout:this.layout.id,targetLayout:destination.id,headSha256:await digest(this.text),directories:directories.map(path=>({path,targetPath:mapPath(path+'/').slice(0,-1)})),files:files.map(file=>({...file,targetPath:mapPath(file.path)})),canCommit:false,blockers:['PAGE_WRITE_AUTHORITY','OLD_TAB_AND_EXTERNAL_WRITER_FENCE','ATOMIC_ROOT_BINDING_CUTOVER','REHASH_INDEX_AND_HISTORY_REFERENCES']};
 }
 async openSnapshot(version,{current=false}={}){
  const head=this.text;
  await this.assertHead();
  const v=current?{manifest:copy(this.manifest)}:(await this.history()).find(s=>s.name===version.name);
  if(!v||json(v.manifest)!==json(version.manifest))throw fail(storageText('storage.invalidSnapshot',"历史快照无效"));
  const s=validateRoot(v.manifest);
  const index=validateIndex(await get(this.dir,s.index),s.datasetId),config=await get(this.dir,s.config);
  this.hooks.validateConfig(config);
  if(!s.months||Object.keys(s.months).length!==Object.keys(index.months).length||Object.entries(index.months).some(([m,item])=>json(s.months[m])!==json(item.file)))throw fail(storageText('storage.monthInventoryDiffers',"清单月份目录不一致"));
  // A malformed digest must never qualify two unread months as identical.
  for(const ref of Object.values(s.months))if(typeof ref.sha256!=='string'||!/^[a-f0-9]{64}$/.test(ref.sha256))throw fail(storageText('storage.invalidVersionReference',"版本引用无效"));
  // Pin the active head even when reading a historical manifest.
  const reader=new SnapshotReader(this.dir,s,index,config,head,this.hooks,this.layout);
  await reader.assertHead();return reader;
 }
 async readSnapshot(version,options){
  const reader=await this.openSnapshot(version,options);
  const result=await reader.load(reader.months());await reader.assertHead();return result;
 }
 async restore(version){validateRoot(version.manifest);if(version.manifest.datasetId!==this.manifest.datasetId)throw fail(storageText('storage.theHistoricalVersionBelongsToAnotherDataset',"历史版本属于另一份数据"));const candidate=version.manifest,index=validateIndex(await get(this.dir,candidate.index),candidate.datasetId),config=await get(this.dir,candidate.config);this.hooks.validateConfig(config);const check=new Store(this.dir,candidate,index,config,json(candidate),this.hooks,this.layout);for(const m of check.months())await check.load([m]);const next={...candidate,revision:this.manifest.revision+1,updatedAt:new Date().toISOString()};next.metadata={...next.metadata,revision:next.revision,commitId:C.uid(),updatedAt:next.updatedAt};const ledger=mergeUpdateLedgers([this.manifest,candidate,...(await this.history()).map(v=>v.manifest)]);if(Object.keys(ledger).length)next.metadata.externalUpdates=ledger;const text=json(next);await writeAtomic(await fileAt(this.dir,this.layout.manifest),text,this.text,async()=>{await this.assertHead();await this.snapshot('restore');await this.assertHead();});this.manifest=next;this.index=index;this.config=config;this.text=text;this.cache.clear();}
 static async migrate(dir,bundle,hooks,{progress,beforeCommit,layout:layoutId='legacy'}={}){
  const layout=layoutOf(layoutId);await assertLayoutDirectories(dir,layout);
  bundle={...bundle,data:C.validate(bundle.data),hours:hooks.parseHours(json(bundle.hours))};
  if(await Store.exists(dir))throw fail(storageText('storage.aCurrentManifestAlreadyExistsMigrationCannotOverwrite',"已有新版系统清单，不能重复覆盖迁移"));C.validate(bundle.data);hooks.validateConfig({settings:bundle.hours.settings,calendar:bundle.calendar,catalog:bundle.catalog});
  const config={settings:copy(bundle.hours.settings),calendar:copy(bundle.calendar),catalog:copy(bundle.catalog)},index={version:FORMAT,datasetId:bundle.data.datasetId,calcVersion:CALC,months:{},cross:crossOf(bundle.data)},months=monthsOf(bundle);
  for(let i=0;i<months.length;i++){const m=months[i],part=split(bundle,m),projects={};part.results=hooks.summarize(bundle,m);for(const r of part.records)if(r.project.trim()){const name=r.project.trim();if(!Object.hasOwn(projects,name))Object.defineProperty(projects,name,{value:[],enumerable:true,writable:true,configurable:true});if(!projects[name].includes(r.date))projects[name].push(r.date);}index.months[m]={file:await put(dir,layout.months+'/'+m+'/'+C.uid()+'.json',part),stats:part.results,projects,recordDates:[...new Set(C.useful({records:part.records}).map(r=>r.date))].sort()};progress?.(i+1,months.length);}
  const manifest={format:FORMAT,datasetId:bundle.data.datasetId,revision:bundle.data.revision,updatedAt:new Date().toISOString(),metadata:metaOf(bundle.data),config:await put(dir,layout.objects+'/'+C.uid()+'.json',config),index:await put(dir,layout.objects+'/'+C.uid()+'.json',index)};
  manifest.months=Object.fromEntries(Object.entries(index.months).map(([m,v])=>[m,v.file]));manifest.cross=copy(index.cross);
  const candidate=new Store(dir,manifest,index,config,'',hooks,layout),roundtrip=await candidate.load(months);
  if(C.content(roundtrip.data)!==C.content(bundle.data)||json(Object.entries(roundtrip.hours.records).sort())!==json(Object.entries(bundle.hours.records).sort())||json(roundtrip.calendar)!==json(bundle.calendar)||json(roundtrip.catalog)!==json(bundle.catalog))throw fail(storageText('storage.migrationVerificationFailedTheManifestWasNotSwitched',"迁移逐项核对失败，未切换系统清单，旧文件未改动"));
  // Original legacy files remain untouched. Only this final pointer activates v2.
  const text=json(manifest);await candidate.snapshot('migration');if(beforeCommit)await beforeCommit();if(await Store.exists(dir))throw fail(storageText('storage.headAppeared',"迁移期间出现另一份系统清单"),'CONFLICT');await writeAtomic(await fileAt(dir,layout.manifest,true),text,'',async()=>{const detected=await detectLayout(dir);if(detected?.id!==layout.id)throw fail(storageText('storage.layoutChanged',"存储布局发生变化"),'CONFLICT');for(const ref of [manifest.config,manifest.index,...Object.values(manifest.months)])await get(dir,ref);if(beforeCommit)await beforeCommit();if((await detectLayout(dir))?.id!==layout.id||await readText(dir,layout.manifest)!=='')throw fail(storageText('storage.layoutChanged','存储布局发生变化'),'CONFLICT');});candidate.text=text;return candidate;
 }
}
class SnapshotReader extends Store{
 async save(){throw new TypeError('Read-only snapshot');}
 async snapshot(){throw new TypeError('Read-only snapshot');}
 async restore(){throw new TypeError('Read-only snapshot');}
 async collectGarbage(){throw new TypeError('Read-only snapshot');}
}
const api={Store,FORMAT,CALC,SYSTEM,LAYOUTS,detectLayout,resolveRoot,t:storageText,h:storageHTML,digest,readText,json};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WorklogMonthly=api;
})(globalThis);
