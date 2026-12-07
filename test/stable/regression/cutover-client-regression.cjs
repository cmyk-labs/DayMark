// Frozen pre-cutover page/controller against native synthetic OPFS and IndexedDB.
// NOT a committer; never grants a desktop business-directory or personal-profile handle.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {connectTestBrowser}=require('../tools/test-browser.cjs'),P=require('../tools/paths.cjs');
const fixtureDir=path.join(__dirname,'../fixtures/pre-cutover-v2'),source=fs.readFileSync(path.join(fixtureDir,'daymark.html'),'utf8'),provenance=JSON.parse(fs.readFileSync(path.join(fixtureDir,'provenance.json')));
assert.equal(crypto.createHash('sha256').update(source).digest('hex'),provenance.sha256,'frozen old client must not drift');
assert.equal(source.split('await bootFiles();').length,2,'one explicit fixture boot interception');
const bridge=String.raw`
 // Explicit synthetic clock and disabled scheduling/binding persistence only.
 now='2026-11-13';const actualToday=C.today;C.today=date=>actualToday(date||new Date('2026-11-13T10:30:00Z'));
 ensureYear=async()=>{};scheduleSave=()=>{};saveBinding=async()=>{};clockNow=()=> '18:30:00';
 db=await new Promise((resolve,reject)=>{const r=indexedDB.open('cutover-client-fixture',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 let nativeFolder=null,originalHead='',fenceText='',legacyCalls=0,conversionCalls=0,creationCalls=0;
 const oldActivateFile=activateFile,oldConversion=autoMigrateMonthly,oldCreation=startProject;
 activateFile=(...args)=>{legacyCalls++;return oldActivateFile(...args);};autoMigrateMonthly=(...args)=>{conversionCalls++;return oldConversion(...args);};startProject=(...args)=>{creationCalls++;return oldCreation(...args);};
 async function fileInventory(dir,prefix=''){const out={};for await(const [name,h]of dir.entries()){if(h.kind==='directory')Object.assign(out,await fileInventory(h,prefix+name+'/'));else out[prefix+name]=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await (await h.getFile()).arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');}return out;}
 window.cf={
  async init(layout){const root=await navigator.storage.getDirectory(),name=layout==='legacy'?'工作记录系统':'daymark-data';nativeFolder=await root.getDirectoryHandle(name,{create:true});
   const main=C.make('2026-11-01');main.datasetId='native-cutover-'+layout;main.records=[{id:'d:2026-11-13',date:'2026-11-13',order:0,work:'original',project:'Demo'}];
   const h=emptyHours();h.settings.autoStart=false;h.settings.autoEnd=false;h.records={'2026-11-13':{start:'09:00:00',end:''}};
   const c={version:1,years:{},marks:{},flags:{autoMergedProjects:true}},p={version:1,projects:{Demo:{description:'old',status:'active',versions:[]}}};
   for(const [file,value]of [[MAIN,main],[HOURS_FILE,h],[PROJECTS_FILE,p],[CALENDAR_FILE,c]]){const target=await nativeFolder.getFileHandle(file,{create:true}),w=await target.createWritable({mode:'exclusive'});await w.write(M.json(value));await w.close();}
   await M.Store.migrate(nativeFolder,{data:main,hours:h,calendar:c,catalog:p},monthlyHooks(),{layout});await activateMonthly(nativeFolder,'synthetic-opfs');originalHead=monthly.text;legacyCalls=conversionCalls=creationCalls=0;return {name,key:cacheKey,manifest:monthly.layout.manifest,inventory:await fileInventory(nativeFolder)};
  },
  async dirty(){mutate(()=>C.setValue(data,'d:2026-11-13','work','pending synthetic work'));await monthlyPersistDraft();return this.state();},
  async fence(){const h=await nativeFolder.getFileHandle(monthly.layout.manifest),w=await h.createWritable({mode:'exclusive',keepExistingData:false});try{
    const same=await nativeFolder.getFileHandle(monthly.layout.manifest);let second=null,error='';try{second=await same.createWritable({mode:'exclusive'});}catch(e){error=e.name;}finally{if(second)await second.abort();}if(error!=='NoModificationAllowedError')throw Error('Native OPFS exclusive stream contract not established: '+error);
    if(await (await h.getFile()).text()!==originalHead)throw Error('Unexpected synthetic head change');fenceText=M.json({format:'worklog-cutover-fence',protocol:1,datasetId:data.datasetId,expectedHeadSha256:await M.digest(originalHead)});await w.write(fenceText);await w.close();
   }finally{await w.abort().catch(()=>{});}if(await M.readText(nativeFolder,monthly.layout.manifest)!==fenceText)throw Error('Synthetic fence readback mismatch');return {exclusiveStreamVerified:true,fenceSha256:await M.digest(fenceText)};},
  async attemptSave(){await flush();await monthlyPersistDraft();return this.state();},
  async state(){const draft=await idbGet(cacheKey);return {dirty:anyDirty(),saving,error:storageError(),work:C.getRow(data,'d:2026-11-13')?.work,draft,inventory:nativeFolder?await fileInventory(nativeFolder):null,legacyCalls,conversionCalls,creationCalls};},
  async reopen(name,key){const root=await navigator.storage.getDirectory();nativeFolder=await root.getDirectoryHandle(name);const before=await fileInventory(nativeFolder);let code='',message='';try{await useFolder(nativeFolder);}catch(e){code=e.code;message=e.message;}return {code,message,before,after:await fileInventory(nativeFolder),draft:await idbGet(key),legacyCalls,conversionCalls,creationCalls};},
  async release(){clearTimeout(saveTimer);clearTimeout(retryTimer);clearTimeout(autoEndTimer);clearTimeout(monthlyDraftTimer);await monthlyDraftQueue.catch(()=>{});if(releaseOwner){releaseOwner();releaseOwner=null;await ownerDone;}},
  async cleanup(name){await this.release();clearTimeout(monthlyDraftTimer);monthly=null;dir=null;folder=null;nativeFolder=null;const root=await navigator.storage.getDirectory();await root.removeEntry(name,{recursive:true});}
 };
`;
const html=source.replace('await bootFiles();',()=>bridge);
const payload=d=>({pending:d.pending,bundle:d.bundle,base:d.base});
const unchangedExcept=(before,after,manifest)=>{for(const [name,value]of Object.entries(before))if(name!==manifest)assert.equal(after[name],value,name+' changed');assert.deepEqual(Object.keys(after).sort(),Object.keys(before).sort(),'no blank dataset, fallback conversion or new formal objects');};
(async()=>{const browser=await connectTestBrowser(),out=P.outputDir(__filename),report={frozenSource:provenance.sha256,checks:[],boundary:'Only this frozen page in one Chrome context per layout; native OPFS, not Windows desktop FSA, cross-profile ownership, arbitrary historical clients or power-loss recovery'};
 try{for(const layout of ['legacy','en']){const context=await browser.newContext({viewport:{width:1440,height:960}}),errors=[];let info;
  try{await context.route('https://cutover-client.test/**',r=>r.fulfill({contentType:'text/html',body:html}));const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('https://cutover-client.test/');await page.waitForFunction(()=>!!window.cf);info=await page.evaluate(layout=>cf.init(layout),layout);
   const dirty=await page.evaluate(()=>cf.dirty());assert.equal(dirty.dirty,true);assert.equal(dirty.draft.pending,true);assert.equal(dirty.draft.base.data.records.find(r=>r.id==='d:2026-11-13').work,'original');assert.equal(dirty.draft.bundle.data.records.find(r=>r.id==='d:2026-11-13').work,'pending synthetic work');
   const fence=await page.evaluate(()=>cf.fence());assert.equal(fence.exclusiveStreamVerified,true);const failed=await page.evaluate(()=>cf.attemptSave());assert.equal(failed.dirty,true);assert.equal(failed.saving,false);assert.ok(failed.error);assert.equal(failed.work,'pending synthetic work');assert.deepEqual(payload(failed.draft),payload(dirty.draft));assert.equal(failed.inventory[info.manifest],fence.fenceSha256);unchangedExcept(info.inventory,failed.inventory,info.manifest);assert.equal(failed.legacyCalls+failed.conversionCalls+failed.creationCalls,0);
   await page.evaluate(()=>cf.release());const reopened=await context.newPage();reopened.on('pageerror',e=>errors.push(e.message));await reopened.goto('https://cutover-client.test/');await reopened.waitForFunction(()=>!!window.cf);const result=await reopened.evaluate(({name,key})=>cf.reopen(name,key),info);assert.equal(result.code,'MONTHLY');assert.ok(result.message);assert.deepEqual(result.after,result.before);assert.equal(result.after[info.manifest],fence.fenceSha256);assert.deepEqual(payload(result.draft),payload(dirty.draft));assert.equal(result.legacyCalls+result.conversionCalls+result.creationCalls,0);assert.deepEqual(errors,[]);
   report.checks.push({layout,exclusiveStream:true,failedSaveKeepsMemoryAndIdbBase:true,reopenRejectsFence:true,noLegacyFallbackOrBlankCreation:true,formalBytesExceptTestFenceUnchanged:true});
   await reopened.close();await page.evaluate(name=>cf.cleanup(name),info.name);
  }finally{await context.close();}
 }}finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}assert.equal(report.checks.length,2);console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
