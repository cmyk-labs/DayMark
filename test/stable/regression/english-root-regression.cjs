// Exercise entry-point selection and the real controller with synthetic directories only.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const source=require('../tools/paths.cjs').readApplication();
const fixture=fs.readFileSync(require.resolve('./persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const bridge=String.raw`
 const bindingSave=saveBinding;
`+fixture+String.raw`
 saveBinding=bindingSave;
 const kv=new Map(),bindingReads=[];idbGet=async key=>{bindingReads.push(key);return kv.get(key);};idbSet=async(key,value)=>{kv.set(key,value);};
 C.today=date=>actualToday(date||new Date('2026-11-14T10:30:00Z'));now=C.today();
 let parentRoot,nativeRoot,nativeName;
 async function rootInventory(dir,prefix=''){const out={};for await(const [name,h]of dir.entries()){const path=prefix+name;if(h.kind==='directory')Object.assign(out,await rootInventory(h,path+'/'));else out[path]=await(await h.getFile()).text();}return out;}
 window.rootTest={
  async create(native){
   if(native){nativeRoot=await navigator.storage.getDirectory();nativeName='english-root-'+C.uid();parentRoot=await nativeRoot.getDirectoryHandle(nativeName,{create:true});}
   else parentRoot=new MemoryDirectory('synthetic-parent');
   await useFolder(parentRoot,{checked:true});const proposal=$('dialogBody').textContent;
   await startProject(null,parentRoot,parentRoot.name,JSON.stringify(C.make('2026-11-14')));
   return {proposal,layout:monthly.layout.id,name:folder.name,manifest:dir.name,revision:monthly.manifest.revision,paths:Object.keys(await rootInventory(folder)),error:storageError()};
  },
  async reopen(){const before=await rootInventory(parentRoot);await useFolder(parentRoot,{checked:true});await useFolder(folder,{checked:true});return {unchanged:JSON.stringify(before)===JSON.stringify(await rootInventory(parentRoot)),layout:monthly.layout.id,name:folder.name};},
  async queue(){
   closeDialog();document.activeElement?.blur();const q={version:1,id:C.uid(),datasetId:data.datasetId,changes:[{date:'2026-11-14',before:null,after:{work:'Synthetic 中文 work with 月份/path and 保存',project:'工作'},merges:[]}]};
   const inbox=await folder.getDirectoryHandle('inbox',{create:true}),f=await inbox.getFileHandle(q.id+'.json',{create:true}),w=await f.createWritable();const raw=' '+JSON.stringify(q)+'\r\n';await w.write(raw);await w.close();await monthlyCheckUpdates();
   const receipt=JSON.parse(await(await(await(await folder.getDirectoryHandle('receipts')).getFileHandle(q.id+'.json')).getFile()).text());
   const saved=await M.Store.open(folder,monthlyHooks()),all=await saved.load(saved.months());
   return {id:q.id,rawDigest:await M.digest(raw),receipt,ledger:saved.manifest.metadata.externalUpdates[q.id],record:all.data.records.find(r=>r.date==='2026-11-14'),paths:Object.keys(await rootInventory(folder)),error:storageError()};
  },
  async restoreWithoutReceipt(id){
   await(await folder.getDirectoryHandle('receipts')).removeEntry(id+'.json');const version=(await monthly.history()).find(v=>v.kind==='migration');await monthly.restore(version);await activateMonthly(folder,parentRoot.name);await monthlyCheckUpdates();
   const saved=await M.Store.open(folder,monthlyHooks()),all=await saved.load(saved.months());return {replayed:all.data.records.some(r=>r.work.includes('Synthetic 中文')),marker:saved.manifest.metadata.externalUpdates[id],error:storageError()};
  },
  async prepare(){const before=await rootInventory(folder),plan=await monthly.prepareLayoutMigration({target:'en'});return {canCommit:plan.canCommit,unchanged:JSON.stringify(before)===JSON.stringify(await rootInventory(folder)),files:plan.files.length};},
  async legacyAndAmbiguous(english=false){
   await storageTest.stop();monthly=null;await storageTest.setup();const legacyFolder=testFolder,p=new MemoryDirectory('legacy-parent');legacyFolder.name=english?'daymark-data':'工作记录系统';p.children.set(legacyFolder.name,legacyFolder);const originals=await rootInventory(legacyFolder);
   await useFolder(p,{checked:true});const legacyLayout=monthly.layout.id,name=folder.name;
   for(const [path,text]of Object.entries(originals)){const parts=path.split('/');let h=legacyFolder;for(const n of parts.slice(0,-1))h=await h.getDirectoryHandle(n);if(await(await(await h.getFileHandle(parts.at(-1))).getFile()).text()!==text)throw Error('legacy source bytes changed');}
   await p.getDirectoryHandle(english?'工作记录系统':'daymark-data',{create:true});const before=await rootInventory(p);let code=null;try{await useFolder(p,{checked:true});}catch(e){code=e.code;}
   return {legacyLayout,name,code,unchanged:JSON.stringify(before)===JSON.stringify(await rootInventory(p))};
  },
  async bindings(){
   kv.clear();bindingReads.length=0;const legacyKey='project-folder:'+new URL('工作记录.html',location.href).pathname,lowerKey='project-folder:'+new URL('daymark.html',location.href).pathname;
   const draft={pending:true,bundle:{data:{datasetId:'old-binding-id',records:[{work:'unsaved 中文'}]}}};kv.set('work-journal:monthly:old-binding-id',draft);const draftBefore=JSON.stringify(draft);
   kv.set(legacyKey,{datasetId:'old-binding-id',handle:{name:'工作记录系统'}});const old=await loadBinding(),oldReads=[...bindingReads];
   kv.set(lowerKey,{datasetId:'lower-binding-id',handle:{name:'daymark-data'}});bindingReads.length=0;const lower=await loadBinding(),lowerReads=[...bindingReads];
   await saveBinding({datasetId:'current-binding-id',handle:{name:'daymark-data'}});bindingReads.length=0;const current=await loadBinding(),currentReads=[...bindingReads];
   kv.delete(folderKey);kv.delete(lowerKey);kv.delete(legacyKey);kv.set('project-folder:/unrelated/工作记录.html',{datasetId:'foreign'});bindingReads.length=0;const none=await loadBinding();
   return {old:old?.datasetId||null,current:current?.datasetId||null,oldReads,currentReads,lower:lower?.datasetId,lowerReads,lowerKey,legacyKey,folderKey,none:none??null,draftUntouched:JSON.stringify(draft)===draftBefore&&kv.get('work-journal:monthly:old-binding-id')===draft};
  },
  async cleanup(){await storageTest.stop();if(nativeRoot)await nativeRoot.removeEntry(nativeName,{recursive:true});}
 };
`;
(async()=>{const browser=await connectTestBrowser();try{
 for(const native of [false,true]){
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://english-root.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>bridge)}));await page.goto('https://english-root.test/safe/DayMark.html');await page.waitForFunction(()=>!!rootTest);
  try{
   const created=await page.evaluate(n=>rootTest.create(n),native);assert.match(created.proposal,/daymark-data/);assert.equal(created.name,'daymark-data');assert.equal(created.layout,'en');assert.equal(created.manifest,'manifest.json');assert.equal(created.revision,0);assert.equal(created.error,'');assert.ok(created.paths.length>3);assert.ok(created.paths.every(p=>/^[a-zA-Z0-9/_.-]+$/.test(p)));
   assert.deepEqual(await page.evaluate(()=>rootTest.reopen()),{unchanged:true,layout:'en',name:'daymark-data'});
   const update=await page.evaluate(()=>rootTest.queue());assert.equal(update.error,'');assert.equal(update.receipt.status,'applied');assert.equal(update.receipt.digest,update.rawDigest);assert.equal(update.ledger.digest,update.rawDigest);assert.equal(update.record.project,'工作');assert.equal(update.record.work,'Synthetic 中文 work with 月份/path and 保存');assert.ok(update.paths.some(p=>p.startsWith('receipts/')));assert.ok(!update.paths.some(p=>/[\u3400-\u9fff]/.test(p)));
   const restored=await page.evaluate(id=>rootTest.restoreWithoutReceipt(id),update.id);assert.equal(restored.error,'');assert.equal(restored.replayed,false);assert.equal(restored.marker.digest,update.rawDigest);
   if(native){const p=await page.evaluate(()=>rootTest.prepare());assert.equal(p.canCommit,false);assert.equal(p.unchanged,true);assert.ok(p.files>3);}
   console.log('PASS:',native?'browser OPFS':'memory FSA','English creation/reopen, controller inbox/receipt commit, lost-receipt history restore without replay');
   if(!native){assert.deepEqual(await page.evaluate(()=>rootTest.legacyAndAmbiguous()),{legacyLayout:'legacy',name:'工作记录系统',code:'LAYOUT_AMBIGUOUS',unchanged:true});assert.deepEqual(await page.evaluate(()=>rootTest.legacyAndAmbiguous(true)),{legacyLayout:'en',name:'daymark-data',code:'LAYOUT_AMBIGUOUS',unchanged:true});console.log('PASS: legacy-format conversion in either root retains original bytes; dual roots fail closed without writes');}
   const bindings=await page.evaluate(()=>rootTest.bindings());assert.equal(bindings.old,'old-binding-id');assert.equal(bindings.current,'current-binding-id');assert.deepEqual(bindings.oldReads,[bindings.folderKey,bindings.lowerKey,bindings.legacyKey]);assert.equal(bindings.lower,'lower-binding-id');assert.deepEqual(bindings.lowerReads,[bindings.folderKey,bindings.lowerKey]);assert.deepEqual(bindings.currentReads,[bindings.folderKey]);assert.equal(bindings.none,null);assert.equal(bindings.draftUntouched,true);
   assert.deepEqual(errors,[]);console.log('PASS: renamed entry only falls back to the same-directory legacy binding, preserves dataset drafts and prioritizes the new binding');
  }finally{await page.evaluate(()=>rootTest.cleanup());await page.close();}
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
