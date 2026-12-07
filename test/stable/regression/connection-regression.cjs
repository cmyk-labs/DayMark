// Real boot/connection/controller paths with synthetic memory handles. No formal directory access.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const source=require('../tools/paths.cjs').readApplication();
const fixture=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const extra=String.raw`
const scenario=new URL(location.href).searchParams.get('case');
const DATASET='11111111-1111-4111-8111-111111111111';
let armed=false,permissionState='granted',lost=false,requests=0,pickers=0,bindings=0,creates=0,deletes=0,permissionRelease=null;
function checkMemoryAccess(){if(!armed)return;if(lost)throw new DOMException('test directory disappeared','NotFoundError');if(permissionState!=='granted')throw new DOMException('test permission denied','NotAllowedError');}
async function requestPermission(){if(!armed)return 'granted';requests++;if(scenario==='delay')await new Promise(r=>permissionRelease=r);if(scenario==='abort')throw new DOMException('cancelled','AbortError');if(scenario==='denied'||(['permissionRetry','permissionPick'].includes(scenario)&&requests===1))return 'denied';permissionState='granted';return 'granted';}
for(const proto of [MemoryDirectory.prototype,MemoryFile.prototype]){proto.queryPermission=async()=>permissionState;proto.requestPermission=requestPermission;}
for(const method of ['getFileHandle','getDirectoryHandle','removeEntry']){const original=MemoryDirectory.prototype[method];MemoryDirectory.prototype[method]=async function(name,options){checkMemoryAccess();if(armed&&method==='removeEntry')deletes++;const missing=!this.children.has(name);const result=await original.call(this,name,options);if(armed&&missing&&options?.create)creates++;return result;};}
for(const method of ['getFile','createWritable']){const original=MemoryFile.prototype[method];MemoryFile.prototype[method]=async function(...args){checkMemoryAccess();return original.apply(this,args);};}
const originalEntries=MemoryDirectory.prototype.entries;MemoryDirectory.prototype.entries=async function*(){checkMemoryAccess();yield* originalEntries.call(this);};
function disk(node=testFolder,prefix=''){const result={};for(const [name,child]of node.children){const key=prefix+name;if(child.kind==='directory'){result[key+'/']=null;Object.assign(result,disk(child,key+'/'));}else result[key]=child.text;}return result;}
testFolder=new MemoryDirectory(PROJECT);
const sample=C.make('2026-11-01');sample.datasetId=DATASET;sample.records=[{id:'d:2026-11-13',date:'2026-11-13',order:0,work:'连接测试正文',workRich:R.fromText('连接测试正文'),project:'Demo'}];
const sampleHours=emptyHours();sampleHours.settings.autoStart=false;sampleHours.settings.autoEnd=false;sampleHours.records={'2026-11-13':{start:'09:00:00',end:'19:00:00',rule:{standardHours:8,lunchStart:'12:00',lunchEnd:'14:00'}}};
const sampleCalendar={version:1,years:{},marks:{},flags:{autoMergedProjects:true}},sampleCatalog={version:2,projects:{Demo:{description:'连接夹具',status:'active',versions:[]}},groups:[]};
if(scenario==='legacy'){for(const [name,value]of [[MAIN,sample],[HOURS_FILE,sampleHours],[CALENDAR_FILE,sampleCalendar],[PROJECTS_FILE,sampleCatalog]])testFolder.children.set(name,new MemoryFile(name,JSON.stringify(value)));}
else await M.Store.migrate(testFolder,{data:sample,hours:sampleHours,calendar:sampleCalendar,catalog:sampleCatalog},monthlyHooks(),{layout:['permissionRetry','permissionPick','bindingSaveError'].includes(scenario)?'en':'legacy'});
if(scenario==='corrupt')testFolder.children.get(M.SYSTEM).text='{broken';
const initialDisk=disk();writeLog=[];armed=true;
permissionState=['prompt','denied','abort','delay','permissionRetry','permissionPick'].includes(scenario)?'prompt':'granted';lost=scenario==='lost';
const sentinel={pending:true,note:'unrelated recovery draft must survive connection'};
loadBinding=async()=>{await idbSet('connection-sentinel',sentinel);if(scenario==='badDraft')await idbSet('work-journal:monthly:'+DATASET,{pending:true,modifiedAt:Date.now(),invalid:'keep original bytes'});if(scenario==='bindingError')throw Error('test binding cache unavailable');return scenario==='initial'?null:{handle:testFolder,parentName:'隔离目录',datasetId:DATASET};};
saveBinding=async()=>{bindings++;if(scenario==='bindingSaveError')throw Error('synthetic binding persistence failure');};
window.showDirectoryPicker=async()=>{pickers++;if(scenario==='permissionPick')permissionState='granted';return testFolder;};
window.connectionTest={
 state(){return {noticeVisible:!$('notice').hidden,noticeText:$('notice').textContent,connected:!!dir,monthly:!!monthly,busy:monthlyBusy,needsPermission,readOnly,requests,pickers,bindings,writes:[...writeLog],creates,deletes,error:storageError()||monthlyReadError,rejected:!!monthlyRejectedDraft,dialog:$('dialog').open,title:$('dialogTitle').textContent,work:data.records.find(r=>r.date==='2026-11-13')?.work,record:C.clone(hours.records['2026-11-13']||{}),unchanged:JSON.stringify(disk())===JSON.stringify(initialDisk)};},
 sentinel:()=>idbGet('connection-sentinel'),draft:()=>idbGet('work-journal:monthly:'+DATASET),
 release(){const r=permissionRelease;permissionRelease=null;r();},waiting:()=>!!permissionRelease,
 mutate(){return mutate(()=>C.setValue(data,'d:2026-11-13','work','must be blocked'));},
 async flush(){await flush();return this.state();},
 expire(){permissionState='prompt';needsPermission=true;hours.settings.autoStart=true;hours.settings.autoEnd=true;maybeAutoStart();maybeAutoEnd();renderClock();},
 async all(){return (await monthly.load(monthly.months())).data.records;},
 legacyIntact(){return Object.entries(initialDisk).every(([name,text])=>disk()[name]===text);}
};
if(scenario==='bindingSaveError')setupError(new DOMException('synthetic prior permission failure','NotAllowedError'));
await bootFiles();window.connectionReady=true;
`;
const html=source.replace('await bootFiles();',()=>fixture+extra);
(async()=>{const browser=await connectTestBrowser(),results=[];try{
 async function context(){const c=await browser.newContext({viewport:{width:1280,height:850},timezoneId:'Asia/Shanghai'});await c.addInitScript(()=>{window.showDirectoryPicker=async()=>{};window.showOpenFilePicker=async()=>{};});await c.route('https://connection.test/**',r=>r.fulfill({contentType:'text/html',body:html}));return c;}
 async function page(c,scenario){const p=await c.newPage();await p.clock.setFixedTime(new Date('2026-11-13T18:30:00+08:00'));p.on('pageerror',e=>errors.push(e.message));await p.goto('https://connection.test/?case='+scenario);await p.waitForFunction(()=>window.connectionReady);return p;}
 const errors=[];
 const state=p=>p.evaluate(()=>connectionTest.state());
 const resume=p=>p.locator('#dialogFooter').getByRole('button',{name:'授权并继续',exact:true}).click();
 const assertNoWrite=s=>{assert.deepEqual(s.writes,[]);assert.equal(s.creates,0);assert.equal(s.deletes,0);assert.equal(s.unchanged,true);};
 for(const scenario of ['initial','granted','prompt','denied','abort','delay','lost','corrupt','bindingError','legacy','badDraft','permissionRetry','permissionPick','bindingSaveError']){
  const c=await context();try{const p=await page(c,scenario);let s=await state(p);assert.equal(s.requests,0,'startup may query but must not request permission');assert.equal(s.pickers,0);
   if(scenario==='initial'||scenario==='bindingError'){assert.equal(s.connected,false);assert.equal(s.title,'开始记录工作');assertNoWrite(s);await p.locator('#dialogFooter').getByRole('button',{name:'选择文件夹',exact:true}).click();await p.waitForFunction(()=>connectionTest.state().monthly);s=await state(p);assert.equal(s.pickers,1);assert.equal(s.requests,0);assert.equal(s.work,'连接测试正文');assertNoWrite(s);}
   else if(['permissionRetry','permissionPick'].includes(scenario)){
    assert.equal(s.connected,false);assert.equal(s.needsPermission,true);assertNoWrite(s);
    await resume(p);await p.waitForFunction(()=>connectionTest.state().noticeVisible);s=await state(p);
    assert.equal(s.requests,1);assert.equal(s.connected,false);assert.equal(s.needsPermission,true);assert.match(s.noticeText,/需要授权/);assertNoWrite(s);
    if(scenario==='permissionRetry')await resume(p);else await p.locator('#dialogFooter').getByRole('button',{name:'选择文件夹',exact:true}).click();
    await p.waitForFunction(()=>{const s=connectionTest.state();return s.monthly&&s.connected&&!s.dialog;});s=await state(p);
    assert.equal(s.needsPermission,false);assert.equal(s.noticeVisible,false,'successful connection must retire the previous permission banner without a refresh');assert.equal(s.work,'连接测试正文');assert.equal(s.requests,scenario==='permissionRetry'?2:1);assert.equal(s.pickers,scenario==='permissionPick'?1:0);assertNoWrite(s);
   }else if(scenario==='bindingSaveError'){
    assert.equal(s.monthly,true);assert.equal(s.needsPermission,false);assert.equal(s.noticeVisible,true);assert.match(s.noticeText,/浏览器未记住目录/,'a fresh binding warning must survive successful activation');assertNoWrite(s);
   }else if(['prompt','denied','abort','delay'].includes(scenario)){
    assert.equal(s.connected,false);assert.equal(s.needsPermission,true);assertNoWrite(s);assert.equal(await p.locator('#punchIn').isDisabled(),true);assert.equal(await p.evaluate(()=>connectionTest.mutate()),false);await resume(p);
    if(scenario==='delay'){await p.waitForFunction(()=>connectionTest.waiting());assert.equal((await state(p)).connected,false);assert.equal(await p.evaluate(()=>connectionTest.mutate()),false);assertNoWrite(await state(p));await p.evaluate(()=>connectionTest.release());}
    if(['prompt','delay'].includes(scenario)){await p.waitForFunction(()=>connectionTest.state().monthly);s=await state(p);assert.equal(s.work,'连接测试正文');assert.equal(s.needsPermission,false);}
    else {s=await state(p);assert.equal(s.connected,false);assert.equal(s.needsPermission,true);assert.equal(s.dialog,true);}
    assert.equal(s.requests,1);assert.equal(s.pickers,0);assertNoWrite(s);
   }else if(['lost','corrupt'].includes(scenario)){assert.equal(s.connected,false);assertNoWrite(s);assert.equal(await p.evaluate(()=>connectionTest.mutate()),false);assertNoWrite(await p.evaluate(()=>connectionTest.flush()));assert.equal(await p.locator('#dialogFooter').getByRole('button',{name:'新建空白记录',exact:true}).count(),0);}
   else if(scenario==='legacy'){assert.equal(s.monthly,true);assert.equal(s.work,'连接测试正文');assert.ok(s.writes.length>0,'authorized legacy conversion legitimately writes');assert.ok(await p.evaluate(()=>connectionTest.legacyIntact()));assert.ok((await p.evaluate(()=>connectionTest.all())).some(r=>r.work==='连接测试正文'));}
   else if(scenario==='badDraft'){assert.equal(s.monthly,true);assert.equal(s.rejected,true);assert.ok(s.error);assert.equal(await p.evaluate(()=>connectionTest.mutate()),false);assertNoWrite(await p.evaluate(()=>connectionTest.flush()));assert.deepEqual(await p.evaluate(()=>connectionTest.draft()),{pending:true,modifiedAt:new Date('2026-11-13T18:30:00+08:00').getTime(),invalid:'keep original bytes'});}
   else {assert.equal(s.monthly,true);assert.equal(s.dialog,false);assert.equal(s.work,'连接测试正文');assertNoWrite(s);const record=s.record;await p.evaluate(()=>connectionTest.expire());assert.equal((await state(p)).requests,0);assert.equal((await state(p)).dialog,false);await p.locator('#punchOut').click();s=await state(p);assert.equal(s.dialog,true,'expired connected page routes manual punch to authorization UI: '+JSON.stringify(s));assert.equal(s.requests,0,'manual punch must not silently request permission');assert.deepEqual(s.record,record,'permission guard prevents an apparent punch from editing attendance');assertNoWrite(await p.evaluate(()=>connectionTest.flush()));await resume(p);await p.waitForFunction(()=>!connectionTest.state().needsPermission);s=await state(p);assert.equal(s.requests,1);assert.deepEqual(s.record,record);assertNoWrite(s);}
   assert.deepEqual(await p.evaluate(()=>connectionTest.sentinel()),{pending:true,note:'unrelated recovery draft must survive connection'});results.push(scenario);console.log('PASS: connection '+scenario);
  }finally{await c.close();}
 }
 const c=await context();try{const first=await page(c,'granted'),second=await page(c,'granted');assert.equal((await state(first)).readOnly,false);assert.equal((await state(second)).readOnly,true);assert.equal((await state(second)).noticeVisible,true);assert.match((await state(second)).noticeText,/另一窗口正在编辑/);assert.equal(await second.evaluate(()=>connectionTest.mutate()),false);assertNoWrite(await second.evaluate(()=>connectionTest.flush()));assert.equal((await state(first)).work,'连接测试正文');console.log('PASS: actual navigator.locks ownership makes second window read-only without any formal write');results.push('read-only-owner');}finally{await c.close();}
 const rawContext=await browser.newContext({timezoneId:'Asia/Shanghai'});try{const p=await rawContext.newPage();p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-11-13T18:30:00+08:00'));await rawContext.route('**/*',r=>r.fulfill(r.request().url()==='https://startup-connection.test/'?{contentType:'text/html',body:source}:{status:404,body:''}));await p.goto('https://startup-connection.test/');await p.locator('#dialog[open]').waitFor();assert.equal(await p.locator('#dialogTitle').innerText(),'开始记录工作');assert.ok(await p.locator('#dialogFooter').getByRole('button',{name:'选择文件夹',exact:true}).isVisible());assert.ok(await p.locator('#punchIn').isDisabled());results.push('unmodified-startup');console.log('PASS: unmodified HTML boots in clean context without any fixture or business directory');}finally{await rawContext.close();}
 assert.deepEqual(errors,[]);const out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||require('../tools/paths.cjs').outputDir(__filename));fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({scenarios:results,errors},null,2));console.log('ALL CONNECTION CHECKS PASSED');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
