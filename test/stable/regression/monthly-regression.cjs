const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const source=require('../tools/paths.cjs').readApplication();
const fixture=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const bridge=String.raw`
 db=await new Promise((resolve,reject)=>{const r=indexedDB.open('monthly-test',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 window.mt={
 async setup(){monthly=null;monthlyReadError='';monthlyBusy=false;await storageTest.setup();
  for(const date of ['2025-12-31','2026-01-01','2026-08-03','2026-09-03','2026-10-05']){const r=C.ensure(data,'d:'+date);r.work='历史正文 '+date;r.workRich=R.fromText(r.work);r.project=date<'2026-02'?'跨年项目':'历史项目';hours.records[date]={start:'09:00:00',end:'19:02:00',endDate:date,endSource:'manual',rule:hourRule()};}
  C.merge(data,['d:2025-12-31','d:2026-01-01'],'work','跨年合并正文');
  hours=parseHours(JSON.stringify(hours));data=C.validate(data);for(const [name,value]of [[MAIN,data],[HOURS_FILE,hours],[PROJECTS_FILE,catalog],[CALENDAR_FILE,calendar]])testFolder.children.get(name).text=JSON.stringify(value,null,2)+'\n';
  baseToken=C.token(data);auxState=newAuxState();for(const key of Object.keys(AUX_FILES))auxState[key].baseText=testFolder.children.get(AUX_FILES[key]).text;
  return {records:data.records.length,content:C.content(data),hours:C.clone(hours),original:Object.fromEntries([...testFolder.children].filter(([n,h])=>h.kind==='file').map(([n,h])=>[n,h.text]))};
 },
 fileStatus(){showFileStatus();},
 async connect(){await openProject(testFolder,null,'测试');return this.state();},
 async automaticGuards(){const result={};readOnly=true;await autoMigrateMonthly();result.readOnly=await M.Store.exists(testFolder);readOnly=false;await autoMigrateMonthly({invalidDraft:true});result.invalidDraft=await M.Store.exists(testFolder);saveError='simulated conflict';await autoMigrateMonthly();result.conflict=await M.Store.exists(testFolder);saveError='';return result;},
 async interruptedMigration(){const target=new MemoryDirectory('staging'),bundle=await monthly.load(monthly.months());let rejected=false;try{await M.Store.migrate(target,bundle,monthlyHooks(),{beforeCommit:async()=>{throw Error('source changed');}});}catch(e){rejected=e.message==='source changed';}const existed=await M.Store.exists(target);const retried=await M.Store.migrate(target,bundle,monthlyHooks());return {rejected,existed,content:C.content((await retried.load(retried.months())).data),expected:C.content(bundle.data)};},
 async migrate(){const bundle={data:C.clone(data),hours:C.clone(hours),calendar:C.clone(calendar),catalog:C.clone(catalog)};await M.Store.migrate(testFolder,bundle,monthlyHooks());await activateMonthly(testFolder,'测试');return this.state();},
 state(){return {loaded:[...monthlyLoaded],records:data.records.map(r=>r.date),dirty:anyDirty(),error:storageError()||monthlyReadError,busy:monthlyBusy,revision:monthly?.manifest.revision,reads:monthly?.reads,cache:monthly?.cache.size,month:viewMonth,undo:undoStack.length};},
 async all(){return monthly.load(monthly.months());},
 raw(name){return testFolder.children.get(name)?.text;},
 async pick(month){pickPeriod('month',month);},
 edit(text){mutate(()=>C.setValue(data,data.records.find(r=>r.date.startsWith(viewMonth))?.id||'d:'+now,'work',text));},
 async commit(){await flush();return this.state();},
 async reopen(){await activateMonthly(testFolder,'测试');return this.state();},
 async draft(){await monthlyPersistDraft();return idbGet(cacheKey);},
 async discardBrowserDraft(){await idbSet(cacheKey,{pending:false});},
 async history(){return monthly.history();},
 async restore(v){await monthly.restore(v);await activateMonthly(testFolder,'测试');},
 failPointer(){testFolder.children.get(M.SYSTEM).failWrites=1;},
 async root(){return M.readText(testFolder,M.SYSTEM);},
 async retry(){saveError='';monthlyReadError='';conflictPending=false;await flush();return this.state();},
 entries(){return allHourEntries();},
 async monthReads(){return monthly.reads;},
 showHours(){showHours();},
 summary(){return buildSummaryData({start:'2025-01-01',end:'2026-12-31'});},
 async loadAll(){await monthlySwitch(monthly.months());renderAll();},
 async badMonth(m){const ref=monthly.index.months[m].file,parts=ref.path.split('/');let dir=testFolder;for(const p of parts.slice(0,-1))dir=await dir.getDirectoryHandle(p);(await dir.getFileHandle(parts.at(-1))).text='{corrupt';monthly.cache.clear();},
 async reindex(){await monthly.save(monthlyBundle(),{forceReindex:true});},
 async corruptIndex(){const ref=monthly.manifest.index,parts=ref.path.split('/');let dir=testFolder;for(const p of parts.slice(0,-1))dir=await dir.getDirectoryHandle(p);(await dir.getFileHandle(parts.at(-1))).text='{corrupt-index';},
 async browserFiles(){const root=await navigator.storage.getDirectory(),name='monthly-'+C.uid(),disk=await root.getDirectoryHandle(name,{create:true});try{const bundle=await monthly.load(monthly.months());const s=await M.Store.migrate(disk,bundle,monthlyHooks());const b=await s.load(['2026-11']);for(let i=0;i<12;i++){b.data.records[0].work='real browser file write '+i;await s.save(b);}const garbage=await s.collectGarbage({minAgeMs:0});await s.collectGarbage({dryRun:false,minAgeMs:0});const reopened=await M.Store.open(disk,monthlyHooks());const history=await reopened.history(),work=(await reopened.load(['2026-11'])).data.records[0].work;await reopened.restore(history.find(v=>v.kind==='migration'));return {work,history:history.length,garbage:garbage.files,restored:(await reopened.load(['2026-11'])).data.records[0].work};}finally{await root.removeEntry(name,{recursive:true});}},
 addDates(){addDate('2026-09-30');},
 select(date,extend=false){selectCell('d:'+date,'work',extend);},
 selection(){return C.clone(selection);},
 merge(){mergeSelected();},
 undo(){undoRedo();},
 async exported(){const b=await monthly.load(monthly.months());return {content:C.content(b.data),hours:b.hours};}
 };
`;
(async()=>{const browser=await connectTestBrowser();let checks=0;const pass=s=>{checks++;console.log('PASS:',s);};const errors=[];
try{const page=await browser.newPage({viewport:{width:1440,height:960}});page.on('pageerror',e=>errors.push(e.message));await page.route('https://monthly.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>fixture+bridge)}));await page.goto('https://monthly.test/');await page.waitForFunction(()=>!!window.mt);
const wait=()=>page.waitForFunction(()=>!mt.state().busy);
const legacy=await page.evaluate(()=>mt.setup());assert.deepEqual(await page.evaluate(()=>mt.automaticGuards()),{readOnly:false,invalidDraft:false,conflict:false});pass('automatic conversion skips read-only windows, invalid drafts and unresolved storage errors');
await page.evaluate(()=>mt.fileStatus());assert.equal(await page.getByRole('button',{name:/升级|开始升级/}).count(),0);
let state=await page.evaluate(()=>mt.connect());assert.deepEqual(state.loaded,['2026-11']);assert.equal(state.records.length,1);assert.equal(state.reads,1);
const round=await page.evaluate(()=>mt.exported());assert.equal(round.content,legacy.content);assert.deepEqual(round.hours,legacy.hours);for(const [name,text]of Object.entries(legacy.original))assert.equal(await page.evaluate(name=>mt.raw(name),name),text);
pass('connection automatically migrates old data without an upgrade button; preserves rich records, hours, cross-year merges and legacy bytes');
const currentRoot=await page.evaluate(()=>mt.root());state=await page.evaluate(()=>mt.connect());assert.equal(await page.evaluate(()=>mt.root()),currentRoot);assert.deepEqual(state.loaded,['2026-11']);pass('already-current format opens directly without another migration or revision change');
const reads=await page.evaluate(()=>mt.monthReads());await page.evaluate(()=>mt.showHours());assert.equal((await page.evaluate(()=>mt.entries())).length,6);assert.equal(await page.evaluate(()=>mt.monthReads()),reads);pass('historical hours and all-period summaries use persisted index without loading historical body files');
await page.evaluate(()=>mt.pick('2026-09'));await wait();state=await page.evaluate(()=>mt.state());assert.deepEqual(state.loaded,['2026-09','2026-11']);assert.ok(state.records.includes('2026-09-03'));assert.equal(state.records.length,2);
await page.evaluate(()=>mt.edit('九月更新'));state=await page.evaluate(()=>mt.commit());assert.equal(state.error,'');assert.equal(state.dirty,false);let all=await page.evaluate(()=>mt.all());assert.equal(all.data.records.find(r=>r.date==='2026-09-03').work,'九月更新');assert.equal(all.data.records.find(r=>r.date==='2026-10-05').work,'历史正文 2026-10-05');pass('historical navigation loads selected month plus today; saving preserves unloaded months');
await page.evaluate(()=>mt.pick('2025-12'));await wait();state=await page.evaluate(()=>mt.state());assert.deepEqual(state.loaded,['2025-12','2026-01','2026-11']);await page.evaluate(()=>mt.edit('跨年同步修改'));await page.evaluate(()=>mt.commit());all=await page.evaluate(()=>mt.all());assert.equal(all.data.records.find(r=>r.date==='2025-12-31').work,'跨年同步修改');assert.equal(all.data.records.find(r=>r.date==='2026-01-01').work,'跨年同步修改');pass('cross-year merged group closure loads both months; edits commit both together');
await page.evaluate(()=>mt.pick('2026-11'));await wait();await page.evaluate(()=>mt.undo());await wait();state=await page.evaluate(()=>mt.commit());assert.equal(state.error,'');all=await page.evaluate(()=>mt.all());assert.equal(all.data.records.find(r=>r.date==='2025-12-31').work,'跨年合并正文');pass('undo after navigation reloads the original scope without deleting unrelated months');
await page.evaluate(()=>mt.pick('2026-11'));await wait();const rootBefore=await page.evaluate(()=>mt.root());await page.evaluate(()=>{mt.edit('故障测试');mt.failPointer();});state=await page.evaluate(()=>mt.commit());assert.ok(state.error);assert.equal(await page.evaluate(()=>mt.root()),rootBefore);state=await page.evaluate(()=>mt.retry());assert.equal(state.error,'');assert.equal(state.dirty,false);pass('failed final manifest write leaves complete previous snapshot authoritative; retry succeeds');
await page.evaluate(()=>mt.edit('崩溃后草稿'));const draft=await page.evaluate(()=>mt.draft());assert.ok(draft.pending);state=await page.evaluate(()=>mt.reopen());assert.ok(state.dirty);assert.equal(state.error,'');all=await page.evaluate(()=>mt.state());await page.evaluate(()=>mt.commit());assert.equal((await page.evaluate(()=>mt.all())).data.records.find(r=>r.date==='2026-11-13').work,'崩溃后草稿');pass('month-scoped IndexedDB draft restores pending edits after reopen');
await page.fill('#search','历史正文');await page.waitForFunction(()=>document.getElementById('viewDescription').textContent.includes('已搜索全部月份'));assert.equal(await page.locator('.result-row').count(),2);await page.locator('.result-row').first().click();await wait();assert.equal(await page.inputValue('#search'),'');pass('all-history search scans unloaded files with completion status and navigates to a result');
const hist=await page.evaluate(()=>mt.history());assert.ok(hist.some(v=>v.kind==='migration'));await page.evaluate(v=>mt.restore(v),hist.find(v=>v.kind==='migration'));assert.equal((await page.evaluate(()=>mt.exported())).content,legacy.content);pass('manifest history restores the complete dataset, not only currently loaded months');
await page.evaluate(()=>mt.corruptIndex());state=await page.evaluate(()=>mt.reopen());assert.equal(state.error,'');assert.equal((await page.evaluate(()=>mt.entries())).length,6);assert.equal((await page.evaluate(()=>mt.exported())).content,legacy.content);await page.evaluate(()=>mt.reindex());pass('damaged derived index is rebuilt from manifest month references with body validation; original records preserved');
const real=await page.evaluate(()=>mt.browserFiles());assert.equal(real.work,'real browser file write 11');assert.ok(real.history>=1);assert.ok(real.garbage>0);assert.equal(real.restored,'original');pass('real browser OPFS: migration, 12 atomic commits, safe orphan cleanup, reopen and complete history restore');
await page.evaluate(()=>mt.addDates());await wait();await page.fill('#scheduleEnd','2026-10-01');await page.fill('#scheduleProject','跨月新增');await page.locator('#dialogFooter .primary').click();await wait();await page.evaluate(()=>mt.commit());all=await page.evaluate(()=>mt.all());assert.ok(all.data.records.some(r=>r.date==='2026-09-30'&&r.project==='跨月新增'));assert.ok(all.data.records.some(r=>r.date==='2026-10-01'&&r.project==='跨月新增'));assert.equal(all.data.records.find(r=>r.date==='2026-10-05').work,'历史正文 2026-10-05');pass('cross-month date-range creation loads target months before mutation and preserves existing content');
await page.evaluate(()=>mt.pick('2026-09'));await wait();await page.evaluate(()=>mt.select('2026-09-30'));await page.evaluate(()=>mt.pick('2026-10'));await wait();assert.equal((await page.evaluate(()=>mt.selection())).anchor,'d:2026-09-30');await page.evaluate(()=>mt.select('2026-10-01',true));assert.equal((await page.evaluate(()=>mt.selection())).ids.length,2);await page.evaluate(()=>mt.merge());await page.locator('#dialogFooter .primary').click();await wait();await page.evaluate(()=>mt.commit());all=await page.evaluate(()=>mt.all());assert.ok(all.data.merges.some(g=>g.col==='work'&&g.rowIds.includes('d:2026-09-30')&&g.rowIds.includes('d:2026-10-01')));pass('cross-month selection anchor survives navigation; a new cross-month merge can be created and committed');
const aborted=await page.evaluate(()=>mt.interruptedMigration());assert.equal(aborted.rejected,true);assert.equal(aborted.existed,false);assert.equal(aborted.content,aborted.expected);pass('source-change precommit check prevents format switch; a later migration retry reuses no partial files');
const beforeBad=await page.evaluate(()=>mt.root());await page.evaluate(()=>mt.badMonth('2026-08'));await page.evaluate(()=>mt.pick('2026-08'));await wait();state=await page.evaluate(()=>mt.state());assert.match(state.error,/校验失败/);assert.equal(await page.evaluate(()=>mt.root()),beforeBad);pass('missing/corrupted historical body fails closed instead of treating an unloaded month as empty');
assert.deepEqual(errors,[]);console.log(`PASS: ${checks} monthly integration scenarios; no browser errors.`);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
