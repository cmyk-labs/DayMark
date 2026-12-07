/* Pure V2 reference-graph planning; no handles, IO, commit or cleanup capability. */
(function(root){
'use strict';
const LAYOUTS={legacy:{manifest:'系统.json',months:'月份',objects:'对象',history:'历史版本V2',inbox:'待应用更新',receipts:'更新回执'},en:{manifest:'manifest.json',months:'months',objects:'objects',history:'history',inbox:'inbox',receipts:'receipts'}};
const HASH=/^[a-f0-9]{64}$/,MONTH=/^\d{4}-(0[1-9]|1[0-2])$/;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const copy=x=>JSON.parse(JSON.stringify(x));
const json=x=>JSON.stringify(x,null,2)+'\n';
const order=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
function check(ok,message){if(!ok)throw Object.assign(new Error(message),{code:'LAYOUT_GRAPH_INVALID'});}
function freeze(x){if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
function safePath(path){
 check(typeof path==='string'&&path.length>0,'Invalid path');
 for(const part of path.split('/'))check(part&&part!=='.'&&part!=='..'&&!/[\\<>:"|?*%\u0000-\u001f\u007f]/.test(part)&&!/[. ]$/.test(part)&&! /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),'Unsafe path: '+path);
 return path;
}
function parse(file){try{return JSON.parse(file.text);}catch{check(false,'Invalid JSON: '+file.path);}}
async function sha256(text){
 check(!!root.crypto?.subtle,'Provide options.digest(text) or global crypto.subtle');
 const bytes=new TextEncoder().encode(text);
 return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
/**
 * rewrite(prepareLayoutMigrationPlan, {digest?: async (UTF8Text) => lowercaseSHA256})
 * snapshots input before awaiting. Returns deeply frozen files, digestMappings,
 * sourceMaterials (including directories), and blockers. Only known system
 * reference fields are rewritten; opaque config/month/protocol text stays exact.
 * The caller must retain the entire source inventory, including copied materials.
 * Byte fidelity relies on prepareLayoutMigration's UTF-8 round-trip validation.
 */
async function rewrite(input,options={}){
 const plan=copy(input),digest=options.digest||sha256;
 check(object(plan)&&plan.version===1&&plan.canCommit===false,'Expected a non-committable preparation plan');
 check(Object.hasOwn(LAYOUTS,plan.sourceLayout)&&plan.targetLayout==='en','Unsupported layout');
 check(typeof plan.datasetId==='string'&&plan.datasetId.length>0&&Number.isSafeInteger(plan.revision)&&plan.revision>=0&&HASH.test(plan.headSha256),'Invalid plan identity');
 check(Array.isArray(plan.files)&&Array.isArray(plan.directories),'Missing inventory');
 const source=LAYOUTS[plan.sourceLayout],target=LAYOUTS.en,other=LAYOUTS[plan.sourceLayout==='en'?'legacy':'en'];
 const mapPath=path=>{
  if(path===source.manifest)return target.manifest;
  for(const key of ['months','objects','history','inbox','receipts'])if(path===source[key]||path.startsWith(source[key]+'/'))return target[key]+path.slice(source[key].length);
  return path;
 };
 const inventory=new Map(),names=new Map(),files=new Map();
 for(const [kind,items]of [['directory',plan.directories],['file',plan.files]])for(const item of items){
  check(object(item),'Invalid inventory item');const path=safePath(item.path),fold=path.normalize('NFC').toLowerCase();
  check(!names.has(fold),'Duplicate or aliased path: '+path);names.set(fold,path);
  const first=path.split('/')[0],firstFold=first.normalize('NFC').toLowerCase();
  check(!Object.values(other).some(name=>firstFold===name.toLowerCase()),'Mixed layout: '+path);
  check(!Object.values(source).some(name=>firstFold===name.toLowerCase()&&first!==name),'Noncanonical layout path: '+path);
  check(item.targetPath===mapPath(path),'Incorrect target path: '+path);
  inventory.set(path,{...item,kind});
  if(kind==='file'){check(typeof item.text==='string'&&HASH.test(item.sha256),'Invalid file inventory: '+path);check(!item.text.startsWith('\ufeff'),'BOM is unsupported: '+path);files.set(path,item);}
 }
 for(const path of inventory.keys()){
  const parts=path.split('/');for(let i=1;i<parts.length;i++)check(inventory.get(parts.slice(0,i).join('/'))?.kind==='directory','Missing directory or file/directory collision: '+path);
 }
 const hash=async text=>{const value=await digest(text);check(typeof value==='string'&&HASH.test(value),'Invalid digest provider result');return value;};
 for(const file of [...files.values()].sort(order))check(await hash(file.text)===file.sha256,'Content digest mismatch: '+file.path);
 const head=files.get(source.manifest);check(head&&head.sha256===plan.headSha256,'Missing or mismatched head');
 const roles=new Map(),outputs=new Map();
 function claim(path,role){check(!roles.has(path)||roles.get(path)===role,'Conflicting object roles: '+path);roles.set(path,role);}
 function reference(ref,role,month){
  check(object(ref)&&typeof ref.path==='string'&&typeof ref.sha256==='string'&&HASH.test(ref.sha256),'Invalid reference');safePath(ref.path);
  const prefix=role==='month'?source.months+'/'+month+'/':source.objects+'/';
  check(ref.path.startsWith(prefix)&&/^[a-zA-Z0-9_.-]+\.json$/.test(ref.path.slice(prefix.length)),'Wrong reference layout or role: '+ref.path);
  const file=files.get(ref.path);check(file&&file.sha256===ref.sha256,'Missing reference or digest mismatch: '+ref.path);claim(ref.path,role);return file;
 }
 async function emit(file,text,role){
  const existing=outputs.get(file.path);if(existing){check(existing.text===text,'Inconsistent shared object rewrite: '+file.path);return existing;}
  const result={path:mapPath(file.path),sourcePath:file.path,sourceSha256:file.sha256,sha256:await hash(text),text,role};outputs.set(file.path,result);return result;
 }
 function withRef(ref,result){return {...ref,path:result.path,sha256:result.sha256};}
 function serialized(file,value){return JSON.stringify(parse(file))===JSON.stringify(value)?file.text:json(value);}
 async function rewriteMonth(ref,month){
  check(MONTH.test(month),'Invalid month');const file=reference(ref,'month',month),part=parse(file);
  check(object(part)&&part.version===2&&part.datasetId===plan.datasetId&&part.month===month&&Array.isArray(part.records)&&Array.isArray(part.merges)&&object(part.hours),'Invalid month object: '+file.path);
  check(part.records.every(r=>object(r)&&typeof r.date==='string'&&r.date.startsWith(month+'-')),'Month record date mismatch: '+file.path);
  return withRef(ref,await emit(file,file.text,'month'));
 }
 async function rewriteManifest(manifest){
  check(object(manifest)&&manifest.format===2&&manifest.datasetId===plan.datasetId&&object(manifest.metadata)&&manifest.metadata.datasetId===plan.datasetId&&Number.isSafeInteger(manifest.revision)&&manifest.revision>=0&&object(manifest.months),'Invalid manifest identity or format');
  const configFile=reference(manifest.config,'config'),config=parse(configFile);
  check(object(config)&&object(config.settings)&&object(config.calendar)&&object(config.catalog)&&(!Object.hasOwn(config,'datasetId')||config.datasetId===plan.datasetId),'Invalid config: '+configFile.path);
  const configResult=await emit(configFile,configFile.text,'config');
  const indexFile=reference(manifest.index,'index'),index=parse(indexFile);
  check(object(index)&&index.version===2&&index.datasetId===plan.datasetId&&object(index.months)&&Array.isArray(index.cross),'Invalid index: '+indexFile.path);
  const months=Object.keys(manifest.months).sort();check(JSON.stringify(months)===JSON.stringify(Object.keys(index.months).sort()),'Manifest/index month inventory mismatch');
  for(const group of index.cross)check(object(group)&&Array.isArray(group.months)&&group.months.length>0&&group.months.every(m=>MONTH.test(m)&&Object.hasOwn(index.months,m)),'Invalid cross-month reference');
  for(const month of months){
   const item=index.months[month],ref=manifest.months[month];
   check(object(item)&&object(item.file)&&object(ref)&&item.file.path===ref.path&&item.file.sha256===ref.sha256,'Manifest/index month reference mismatch');
   check(object(item.stats)&&Array.isArray(item.stats.entries)&&Array.isArray(item.stats.actualDates)&&object(item.projects),'Invalid month index');
   const rewritten=await rewriteMonth(ref,month);manifest.months[month]=rewritten;
   item.file={...item.file,path:rewritten.path,sha256:rewritten.sha256};
  }
  const indexResult=await emit(indexFile,serialized(indexFile,index),'index');
  manifest.index=withRef(manifest.index,indexResult);manifest.config=withRef(manifest.config,configResult);
  return manifest;
 }
 const current=parse(head);check(current.revision===plan.revision,'Head revision mismatch');
 await emit(head,serialized(head,await rewriteManifest(current)),'manifest');
 for(const file of [...files.values()].sort(order)){
  if(file.path.startsWith(source.history+'/')){
   check(/^[a-zA-Z0-9_.-]+\.json$/.test(file.path.slice(source.history.length+1)),'Unsupported history path');
   const snapshot=parse(file);check(object(snapshot)&&snapshot.version===2&&typeof snapshot.kind==='string'&&typeof snapshot.day==='string'&&typeof snapshot.createdAt==='string','Unknown history format: '+file.path);
   snapshot.manifest=await rewriteManifest(snapshot.manifest);await emit(file,serialized(file,snapshot),'history');
  }else if(file.path.startsWith(source.inbox+'/'))await emit(file,file.text,'request');
  else if(file.path.startsWith(source.receipts+'/'))await emit(file,file.text,'receipt');
 }
 const planned=[...outputs.values()].sort(order),targetNames=new Set(),directoryNames=new Set();
 for(const file of planned){
  safePath(file.path);const key=file.path.normalize('NFC').toLowerCase();check(!targetNames.has(key),'Target collision');targetNames.add(key);
  const parts=file.path.split('/');for(let i=1;i<parts.length;i++)directoryNames.add(parts.slice(0,i).join('/'));
 }
 for(const path of directoryNames)check(!targetNames.has(path.normalize('NFC').toLowerCase()),'Target file/directory collision');
 const sourceMaterials=[...inventory.values()].sort(order).map(item=>{
  const result=outputs.get(item.path);
  return {path:item.path,kind:item.kind,classification:result?(result.text===item.text?'preserved':'rewritten'):'retentionRequired',targetPath:result?.path||null,sourceRetentionRequired:true,...(item.kind==='file'?{sha256:item.sha256}:{}),reason:result?'Source retention remains a parent-level decision':'Not emitted; retain original material, not a deletion candidate'};
 });
 return freeze({version:1,datasetId:plan.datasetId,revision:plan.revision,sourceLayout:plan.sourceLayout,targetLayout:'en',headSha256:plan.headSha256,canCommit:false,
  blockers:[...new Set([...(Array.isArray(plan.blockers)?plan.blockers.filter(x=>typeof x==='string'&&x!=='REHASH_INDEX_AND_HISTORY_REFERENCES'):[]),'PAGE_WRITE_AUTHORITY','OLD_TAB_AND_EXTERNAL_WRITER_FENCE','REAL_UNSAVED_DRAFT_RECONCILIATION','SOURCE_AND_TARGET_STABILITY','ATOMIC_ROOT_BINDING_CUTOVER','DUAL_ROOT_SWITCH_COORDINATION','SOURCE_MATERIAL_RETENTION'])].sort(),
  files:planned,directories:[...directoryNames].sort(),sourceMaterials,
  digestMappings:sourceMaterials.filter(x=>x.kind==='file').map(item=>({sourcePath:item.path,sourceSha256:item.sha256,targetPath:item.targetPath,targetSha256:outputs.get(item.path)?.sha256||null,classification:item.classification}))});
}
const api=Object.freeze({rewrite});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.WorklogLayoutGraph=api;
})(globalThis);
