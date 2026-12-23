// Node only. Run the embedded readers and controller functions against synthetic handles.
'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const html=require('../tools/paths.cjs').readApplication();
const plain=x=>JSON.parse(JSON.stringify(x)),noop=()=>{};
const ui={dialog:{open:false},'as-days':{isConnected:true},'as-diff':{}};
const notes=[],calls=[],scope=['2026-04'];
const ctx=vm.createContext({
 crypto:require('node:crypto').webcrypto,TextEncoder,Blob,DOMException,AbortController,setTimeout,clearTimeout,
 now:'2026-04-15',monthlyLoaded:new Set(scope),monthlyDeriving:false,monthlyBusy:false,monthlyReadError:'',
 inlineEdit:null,projectRichEditor:null,storageLoading:false,saving:false,dialogGeneration:0,holidayDays:new Map(),
 undoStack:[],redoStack:[],MONTHLY_UNDO_BUDGET:32*1024*1024,selection:{ids:['synthetic']},
 guard:()=>true,anyDirty:()=>false,storageError:()=>false,isFiltering:()=>false,monthlyBeforeSwitch:async()=>{},
 monthlyNeed:()=>false,monthlyScopeForView:()=>scope,monthlyTask:fn=>fn(),monthlySwitch:()=>calls.push('trim'),
 monthlyNeedAll:fn=>{ctx.deferred=fn;return true;},exportAllWorkExcel:noop,exportProjects:noop,renameProject:noop,removeProject:noop,
 pasteText:()=>calls.push(ctx.selection.ids[0]),clearSelection:noop,autoMergeProjects:noop,changed:noop,
 renderAll:noop,saveHours:noop,saveCalendar:noop,saveProjects:noop,storageMessage:k=>k,notify:x=>notes.push(x),
 $:id=>ui[id],L:{message:k=>k,t:k=>k},ah:k=>k,at:(k,p)=>k==='counts'?JSON.stringify(p):k,esc:String,
 fmtStamp:noop,showMonthlyHistory:noop,confirm:()=>true,navigate:noop,openDialog(){ui.dialog.open=true;ui['as-days'].innerHTML='';},
 closeDialog(){ui.dialog.open=false;},REST_WORDS:['休息日','请假','休假','年假','调休']
});
ctx.window=ctx;
const run=code=>vm.runInContext(code,ctx);
for(const [,script] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){
 if(/root\.Worklog(?:Rich|Core|Monthly)=api/.test(script))run(script);
}
const {WorklogCore:C,WorklogMonthly:M,WorklogRich:R,WorklogSync:WS}=ctx;
Object.assign(ctx,{C,R,WS});
function part(start,end,source=html){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,start);return source.slice(a,b);
}
const fixture=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8');
run('let writeLog=[],diskDelay=null;\n'+part('class MemoryFile {','window.storageTest=',fixture));
run([
 part('let rowIndexSource=','const baseHourEntry='),part('function withReportBundle(','function filterSnapshot('),
 part('const isRestWord=','function dayStatus('),part('function calendarDates(','function isShownRow('),
 part('function searchTerms(','\n'),part('function emptyHours(','\n'),part('function padTime(','function inAutoWindow('),
 part('function workedHours(','function hourKind('),part('function parseHours(','async function loadHours('),
 part('function taskBlocks(','function summaryTaskList('),part('function collectAssistantRows(','function assistantRecords('),
 part('function assistButton(','function assistSelect('),part('const sameSnapshotValue=','/* MONTHLY_CONTROLLER_END'),
 part('let undoSequence=','function changed('),part('function mutate(','function scheduleSave('),
 part('function undoRedo(','let projectContextTarget='),part('function monthlyUndoBudget(','async function monthlySearchStart('),
 part('function monthlyRebaseUndo(','async function monthlyRestoreDraft('),part('let monthlyHolds=','function deferMonthlyNavigation('),
 part('function wrapAll(','const originalRenderAll='),part('let monthlyTrimTimer=','const originalCloseDialog=')
].join('\n'));
const hooks={parseHours:ctx.parseHours,validateConfig(c){assert.ok(c.calendar&&c.catalog&&c.settings);},
 summarize:()=>({entries:[],actualDates:[],days:1,projects:1})};
const adopt=b=>{Object.assign(ctx,C.clone(b));ctx.rebuildHolidays();ctx.monthlyLoaded=new Set(b.loaded);};
const click=(assist,index)=>ui['as-days'].onclick({target:{closest:()=>({dataset:{assist,index}})}});
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
(async()=>{
 const dir=run("new MemoryDirectory('synthetic')"),data=C.make('2025-12-31'),hours=ctx.emptyHours();
 const row=d=>C.ensure(data,'d:'+d),date='2026-04-02',jan='2026-01-01',dec='2025-12-31';
 row(dec).project='Alpha';row(jan).project='Beta';
 C.merge(data,['d:'+dec,'d:'+jan],'work','- [ ] Inspect\n- [x] Done');
 row('2026-03-02').work='Untouched';
 row(date).work='- [ ] Later';row(date).workRich=R.fromText(row(date).work);row(date).project='Alpha';
 const other=C.addRow(data,date);other.work='Second';
 hours.records[date]={start:'23:00:00',end:'01:00:00',endDate:'2026-04-03'};
 const initial={data,hours,catalog:{version:1,projects:{}},calendar:{years:{},marks:{}}};
 const store=ctx.monthly=await M.Store.migrate(dir,initial,hooks,{layout:'en'}),version=(await store.history())[0];
 const reader=await store.openSnapshot(version);
 assert.equal(reader.reads,0);await assert.rejects(()=>reader.save(initial),/read.only/i);
 const full=await store.readSnapshot(version);adopt(full);store.cache.clear();
 assert.equal(C.content(full.data),C.content(data));
 const loads=[],load=M.Store.prototype.load;
 M.Store.prototype.load=function(months,options){loads.push([...months]);return load.call(this,months,options);};
 const f={start:dec,end:date,project:'',type:'any',term:'',exclude:''};
 const search=async(tab,status,extra={})=>{
  const filters={...f,status,...extra},progress=[];
  const expected=ctx.collectAssistantRows(tab,filters);loads.length=0;
  const result=await new Promise((resolve,reject)=>ctx.reportReader(ui['as-days'],ctx.streamAssistantRows.bind(null,tab,filters))(
   filters.start,filters.end,resolve,reject,(i,n)=>progress.push([i,n])));
  assert.deepEqual(plain(result),plain(expected));
  assert.ok(loads.every(m=>m.length<=1));assert.equal(progress.at(-1)[0],progress.at(-1)[1]);
  return plain(result);
 };
 assert.deepEqual((await search('search','open')).map(r=>r.date),[date,dec]);
 assert.deepEqual((await search('search','done',{project:'Beta'})).map(r=>r.date),[jan]);
 assert.deepEqual((await search('search','open',{start:jan,term:'inspect'})).map(r=>r.date),[jan]);
 assert.ok((await search('search','noText')).some(r=>r.date==='2026-02-01'));
 assert.ok((await search('review','any')).some(r=>r.kind==='noProject'));
 assert.equal((await search('search','any',{exclude:'later'}))[0].row.work,'Second');
 assert.equal(store.cache.size,0,'streaming must not populate the editor cache');
 const cancel=new AbortController();loads.length=0;
 await ctx.streamAssistantRows('search',{...f,status:'any'},store,store.months(),{signal:cancel.signal,progress:()=>cancel.abort()},()=>false);
 assert.equal(loads.length,1);
 await assert.rejects(()=>ctx.streamAssistantRows('review',f,store,store.months(),{signal:new AbortController().signal,progress:noop},()=>true),/changed/);
 console.log('PASS streamed search, task deduplication, review, calendar gaps, cancellation and stale reads');

 const edit=await store.load(scope),primary=C.getRow(edit.data,'d:'+date);
 primary.work='Changed';delete primary.workRich;primary.project='Beta';
 edit.data.records=edit.data.records.filter(r=>r.id!==other.id);C.addRow(edit.data,date).work='Replacement';
 edit.hours.records[date].end='02:30:00';edit.catalog.projects.Beta={status:'active'};
 await store.save(edit);adopt(await store.load(scope));
 await assert.rejects(()=>reader.assertHead(),e=>e.code==='CONFLICT');
 loads.length=0;
 await ctx.showSnapshotDiff(version);
 assert.deepEqual(loads,[scope,scope]);
 assert.equal(ui['as-diff'].textContent,'{"a":1,"b":1,"c":1,"d":1,"p":1,"h":"1.50"} catalog');
 assert.match(ui['as-days'].innerHTML,/data-assist="row"/);
 const handle=async ref=>{
  let node=dir;for(const name of ref.path.split('/'))node=node.children.get(name);return node;
 };
 const oldMonth=await handle(version.manifest.months[scope[0]]),originalText=oldMonth.text;
 oldMonth.text+=' ';await click('row',0);
 assert.equal(ui.dialog.open,true);assert.equal(ctx.data.records[0].work,'Changed');
 assert.equal((await store.history()).filter(v=>v.kind==='restore').length,0);
 oldMonth.text=originalText;
 await click('row',0);
 assert.deepEqual(plain(C.getRow(ctx.data,'d:'+date)),plain(row(date)));
 assert.equal(ctx.data.records[1].work,'Replacement');assert.equal(ctx.hours.records[date].end,'02:30:00');
 assert.equal((await store.history()).filter(v=>v.kind==='restore').length,1);
 await store.save({data:ctx.data,hours:ctx.hours,catalog:ctx.catalog,calendar:ctx.calendar,loaded:scope});
 adopt(await store.load(scope));await ctx.showSnapshotDiff(version);await click('date',0);
 assert.deepEqual(plain(ctx.data.records),plain(full.data.records.filter(r=>r.date===date)));
 assert.deepEqual(plain(ctx.hours.records),plain(full.hours.records));
 assert.equal((await store.history()).filter(v=>v.kind==='restore').length,2);
 console.log('PASS skipped identical months, exact counts, overnight delta, verified row and day restore');

 const cross=await store.load(['2026-01']);C.split(cross.data,'d:'+jan,'work');C.getRow(cross.data,'d:'+jan).project='Alpha';
 await store.save(cross);loads.length=0;
 const diff=await ctx.streamSnapshotDiff(store,version,noop);
 assert.ok(diff.configs.includes('merges'));assert.ok(diff.sorted.find(d=>d.date===jan).locked);
 assert.ok(loads.some(m=>m[0]==='2025-12'));assert.ok(loads.every(m=>m.length===1&&!m.includes('2026-03')));
 const settings=await store.load(scope);settings.hours.settings.standardHours=7;await store.save(settings);loads.length=0;
 const rules=await ctx.streamSnapshotDiff(store,version,noop);
 assert.ok(rules.configs.includes('rules'));assert.ok(loads.some(m=>m[0]==='2026-03'));
 settings.hours.settings.standardHours=8;settings.calendar.marks[date]={type:'rest'};await store.save(settings);loads.length=0;
 const calendar=await ctx.streamSnapshotDiff(store,version,noop);
 assert.ok(calendar.configs.includes('calendar'));assert.ok(!calendar.configs.includes('rules'));
 assert.ok(loads.some(m=>m[0]==='2026-03'));
 const head=await dir.getFileHandle('manifest.json');await ctx.showSnapshotDiff(version);
 head.text+=' ';await click('row',0);assert.equal(ui.dialog.open,true);
 assert.equal((await store.history()).filter(v=>v.kind==='restore').length,2);head.text=store.text;
 M.Store.prototype.load=async function(...args){ctx.closeDialog();return load.apply(this,args);};
 await ctx.showSnapshotDiff(version);assert.equal(ui['as-days'].innerHTML,'');M.Store.prototype.load=load;
 console.log('PASS merge locks, configuration changes, concurrent head rejection and closed dialog');

 const base=await store.load(scope);adopt(base);ctx.undoStack=[];ctx.redoStack=[];
 const editText=text=>ctx.mutate(()=>{ctx.data.records[0].work=text;});
 for(const t of ['one','two','tri'])assert.ok(editText(t));
 const entries=ctx.undoStack;assert.ok(entries.every(e=>e._bytes>0&&!('marks' in e)));
 entries[0].toJSON=()=>{throw Error('cached history was serialized again');};
 ctx.MONTHLY_UNDO_BUDGET=entries.at(-1)._bytes*2;
 ctx.undoRedo();assert.equal(ctx.data.records[0].work,'two');
 assert.equal(ctx.undoStack.length,1);assert.equal(ctx.redoStack.length,1);
 const undo=ctx.undoStack[0],redo=ctx.redoStack[0],before=JSON.stringify([ctx.data,ctx.hours,ctx.calendar,ctx.catalog]);
 assert.ok(ctx.mutate(noop));
 assert.equal(ctx.mutate(()=>{ctx.data.records=[];ctx.calendar.years={x:{}};ctx.hours.records={};ctx.catalog.projects={};throw Error('stop');}),false);
 assert.equal(JSON.stringify([ctx.data,ctx.hours,ctx.calendar,ctx.catalog]),before);
 assert.equal(ctx.undoStack[0],undo);assert.equal(ctx.redoStack[0],redo);
 ctx.undoRedo(true);assert.equal(ctx.data.records[0].work,'tri');
 ctx.MONTHLY_UNDO_BUDGET=1;ctx.undoRedo();assert.equal(ctx.redoStack.length,1);assert.equal(ctx.undoStack.length,0);
 ctx.undoRedo(true);assert.equal(ctx.undoStack.length,1);assert.equal(ctx.redoStack.length,0);
 assert.match(notes.at(-1),/thisOperationIsLarge/);
 ctx.monthlyValidateBundle=b=>C.validate(b.data);
 const remote=C.clone(base);remote.catalog.projects.Alpha={description:'more'.repeat(100)};
 const bytes=ctx.undoStack[0]._bytes;
 ctx.monthlyRebaseUndo(base,remote);assert.ok(ctx.undoStack[0]._bytes>bytes);assert.ok(!('marks' in ctx.undoStack[0]));
 delete ctx.undoStack[0].calendar;ctx.undoStack[0].marks=JSON.stringify({[date]:{type:'rest'}});
 ctx.undoRedo();assert.equal(ctx.calendar.marks[date].type,'rest');
 console.log('PASS rollback, no-op history, combined budget, oversized step, legacy marks and rebase');

 ctx.monthlyLoaded=new Set(store.months());ctx.closeDialog();
 ctx.exportAllWorkExcel();ctx.deferred();await tick();assert.deepEqual(calls,['trim']);
 ctx.exportProjects();ctx.deferred();ui.dialog.open=true;await tick();assert.equal(calls.length,1);
 ctx.closeDialog();ctx.pasteText('sample');ctx.selection={ids:[]};ctx.anyDirty=()=>true;
 ctx.deferred();await tick();assert.deepEqual(calls,['trim','synthetic']);
 const release=ctx.monthlyHold();ctx.anyDirty=()=>false;ctx.saving=true;
 ctx.monthlyScheduleTrim();await tick();assert.equal(calls.length,2);
 ctx.saving=false;release();await tick();assert.deepEqual(calls,['trim','synthetic','trim']);
 ctx.monthlyNeedAll=()=>false;ctx.inlineEdit={};ctx.exportProjects();await tick();assert.equal(calls.length,3);
 ctx.inlineEdit=null;ctx.isFiltering=()=>true;ctx.exportAllWorkExcel();await tick();assert.equal(calls.length,3);
 ctx.isFiltering=()=>false;ctx.exportProjects();await tick();assert.equal(calls.length,4);
 console.log('PASS export/paste trim, selection preservation and dialog/save deferral');
})().catch(e=>{console.error(e);process.exitCode=1;});
