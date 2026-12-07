const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const source=require('../tools/paths.cjs').readApplication();
const fixture=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const extra=String.raw`
window.fixTest={
 setHours(value){hours=parseHours(JSON.stringify(value));},
 hours(){return C.clone(hours);},
 duration(date){return workedHours(date);},
 sum(a,b){return sumRange(a,b);},
 ruleChange(){mutate(()=>{hours.settings.lunchEnd='13:00';hours.settings.standardHours=7;});},
 newHours(date){mutate(()=>{hours.records[date]={start:'09:00:00',end:'19:00:00'};});},
 edit(date){editHours(date);},
 undo(){undoRedo();},
 label(date){return hourEntry(date).end;},
 summary(){
  data=C.make('2026-11-01');for(const [date,project]of [['2026-11-01','A'],['2026-11-02','B'],['2026-11-03','A']])data.records.push({...C.dayRow(date),work:'shared task',project});
  C.merge(data,data.records.map(r=>r.id),'work','shared task');
  return [buildSummaryData({start:'2026-11-01',end:'2026-11-03'}),buildSummaryData({start:'2026-11-01',end:'2026-11-03',project:'B'})];
 },
 async interrupted(count,missing=false){
  const old=JSON.parse(testFolder.children.get(MAIN).text),next=C.clone(old);next.revision++;next.commitId=C.uid();next.records[0].work='committed';
  const entries=[];for(const key of Object.keys(AUX_FILES)){
   const name=AUX_FILES[key],before=missing&&key==='catalog'?null:testFolder.children.get(name).text;
   if(before===null)testFolder.children.delete(name);
   const value=auxValue(key);if(key==='catalog')value.projects.Demo.description='committed';if(key==='hours')value.records[now].end='20:00:00';if(key==='calendar')value.marks['2026-11-14']={type:'work'};
   entries.push({name,before,after:JSON.stringify(value,null,2)+'\n'});
  }
  entries.push({name:MAIN,before:testFolder.children.get(MAIN).text,after:JSON.stringify(next,null,2)+'\n'});
  const tx={version:1,id:C.uid(),datasetId:data.datasetId,entries};
  testFolder.children.set(TRANSACTION_FILE,new MemoryFile(TRANSACTION_FILE,JSON.stringify(tx)));
  for(const entry of entries.slice(0,count))testFolder.children.set(entry.name,new MemoryFile(entry.name,entry.after));
  localStorage.clear();return tx;
 },
 async journal(){return transactionText(testFolder,TRANSACTION_FILE);},
 keepNewerDraft(){C.setValue(data,'d:'+now,'work','newer draft');dirty=true;hours.records[now].end='21:00:00';auxState.hours.dirty=true;cache();},
 async breakRollback(){
  const original=MemoryFile.prototype.createWritable;
  MemoryFile.prototype.createWritable=async function(options){const stream=await original.call(this,options);if(this.name===MAIN){stream.write=async()=>{testFolder.children.get('项目.json').failWrites=1;throw Error('crash followed by rollback failure');};}return stream;};
  try{await flush();}finally{MemoryFile.prototype.createWritable=original;clearTimeout(retryTimer);}
  return storageTest.state();
 },
 rawAll(){return Object.fromEntries([MAIN,...Object.values(AUX_FILES)].map(n=>[n,testFolder.children.get(n)?.text??null]));},
 setFail(name,count){testFolder.children.get(name).failWrites=count;},
 async repairRetry(){await retryStorage();return storageTest.state();},
 corruptJournal(){testFolder.children.get(TRANSACTION_FILE).text='{broken';},
 parse(text){return parseHours(text);}
};`;
(async()=>{
 const browser=await connectTestBrowser();
 const errors=[];let checks=0;const pass=s=>{checks++;console.log('PASS:',s);};
 try{
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://fix.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>fixture+extra)}));await page.goto('https://fix.test/');
  const setup=()=>page.evaluate(()=>storageTest.setup());
  await setup();
  const settings={standardHours:8,lunchStart:'12:00',lunchEnd:'14:00',autoStart:false,autoEnd:false};
  const setHours=records=>page.evaluate(v=>fixTest.setHours(v),{version:1,settings,records});
  await setHours({'2026-11-12':{start:'22:00:00',end:'01:00:00',endDate:'2026-11-13'}});
  assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),3);assert.equal(await page.evaluate(()=>fixTest.label('2026-11-12')),'次日 01:00');
  await setHours({'2026-11-12':{start:'13:00:00',end:'13:00:00',endDate:'2026-11-13'}});
  assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),22);
  await assert.rejects(setHours({'2026-11-12':{start:'22:00',end:'01:00'}}),/打卡时间无效/);
  await assert.rejects(setHours({'2026-11-12':{start:'09:00',end:'10:00',endDate:'2026-11-13'}}),/24 小时/);
  pass('cross-midnight duration, next-day labels, both-day lunch overlap and invalid spans');
  await setHours({'2026-11-12':{start:'22:00',end:''}});
  await page.evaluate(()=>fixTest.edit('2026-11-12'));await page.fill('#hourEnd','01:00');await page.check('#hourNextDay');await page.locator('#dialogFooter .primary').click();
  assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),3);
  const saved=await page.evaluate(()=>fixTest.hours());assert.equal(saved.records['2026-11-12'].endDate,'2026-11-13');
  await page.evaluate(v=>fixTest.setHours(v),saved);assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),3);
  pass('cross-midnight editing UI and JSON roundtrip');
  const records={};for(let i=1;i<=30;i++)records['2026-10-'+String(i).padStart(2,'0')]={start:'09:00:00',end:'19:02:00'};
  await setHours(records);assert.equal((await page.evaluate(()=>fixTest.sum('2026-10-01','2026-10-30'))).total,241);
  pass('30 × 8h02m sums to exactly 241h without per-day rounding');
  await setHours({'2026-11-12':{start:'09:00',end:'19:00'}});
  await page.evaluate(()=>fixTest.ruleChange());assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),8);
  await page.evaluate(()=>fixTest.newHours('2026-11-13'));assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-13')),9);
  const h=await page.evaluate(()=>fixTest.hours());await page.evaluate(v=>fixTest.setHours(v),h);
  assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),8);assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-13')),9);
  assert.equal((await page.evaluate(()=>fixTest.sum('2026-11-12','2026-11-12'))).ot,0);assert.equal((await page.evaluate(()=>fixTest.sum('2026-11-13','2026-11-13'))).ot,2);
  await page.evaluate(()=>fixTest.edit('2026-11-12'));await page.fill('#hourEnd','20:00');await page.locator('#dialogFooter .primary').click();assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),9);
  await page.evaluate(()=>fixTest.undo());assert.equal(await page.evaluate(()=>fixTest.duration('2026-11-12')),8);
  pass('historical rule snapshots survive settings changes, edits, undo and reload; new records use new rules');
  const summaries=await page.evaluate(()=>fixTest.summary());assert.equal(summaries[0].projectCount,2);assert.equal(summaries[0].entries.length,2);assert.equal(summaries[1].entries.length,1);assert.equal(summaries[1].entries[0].dateStart,'2026-11-02');
  pass('merged work spanning projects is grouped once per project, including filtered summary');
  await setup();const before=await page.evaluate(()=>fixTest.rawAll());
  await page.evaluate(()=>{storageTest.mutateHours('2026-11-13','20:00:00');storageTest.mutateProject('changed');storageTest.mutateMark();storageTest.editWork('changed');storageTest.fail('工作记录数据.json');});
  let state=await page.evaluate(()=>storageTest.commit());assert.ok(state.dirty);assert.deepEqual(await page.evaluate(()=>fixTest.rawAll()),before);assert.equal(await page.evaluate(()=>fixTest.journal()),null);
  state=await page.evaluate(()=>storageTest.retry());assert.equal(state.dirty,false);
  pass('failure on last file rolls back every prior file byte-for-byte; retry commits whole bundle');
  for(let count=0;count<=4;count++){
   await setup();await page.evaluate(count=>fixTest.interrupted(count,true),count);state=await page.evaluate(()=>storageTest.reopen());
   assert.equal(state.data.records[0].work,'committed');assert.equal(state.catalog.projects.Demo.description,'committed');assert.equal(state.hours.records['2026-11-13'].end,'20:00:00');assert.equal(state.calendar.marks['2026-11-14'].type,'work');assert.equal(await page.evaluate(()=>fixTest.journal()),null);
  }
  pass('startup completes interrupted transaction at each of 5 write boundaries, including new companion creation');
  await setup();await page.evaluate(()=>fixTest.interrupted(2));await page.evaluate(()=>fixTest.keepNewerDraft());state=await page.evaluate(()=>storageTest.reopen());
  assert.equal(state.data.records[0].work,'newer draft');assert.equal(state.hours.records['2026-11-13'].end,'21:00:00');assert.equal(state.error,'');assert.ok(state.dirty);state=await page.evaluate(()=>storageTest.commit());assert.equal(state.dirty,false);
  pass('interrupted commit recovery rebases and preserves newer unsaved edits');
  await setup();await page.evaluate(()=>{storageTest.mutateHours('2026-11-13','20:00:00');storageTest.mutateProject('changed');storageTest.editWork('changed');});state=await page.evaluate(()=>fixTest.breakRollback());
  assert.match(state.error,/事务日志/);assert.ok(await page.evaluate(()=>fixTest.journal()));state=await page.evaluate(()=>fixTest.repairRetry());assert.equal(state.error,'');assert.equal(state.dirty,false);assert.equal(state.data.records[0].work,'changed');assert.equal(await page.evaluate(()=>fixTest.journal()),null);
  pass('rollback failure keeps durable journal; explicit retry completes whole commit');
  await setup();await page.evaluate(()=>fixTest.interrupted(1));await page.evaluate(()=>storageTest.external('项目.json','external change'));
  const external=await page.evaluate(()=>fixTest.rawAll());await assert.rejects(page.evaluate(()=>storageTest.reopen()),/事务恢复失败/);assert.deepEqual(await page.evaluate(()=>fixTest.rawAll()),external);assert.ok(await page.evaluate(()=>fixTest.journal()));
  pass('external change during interrupted transaction blocks recovery without overwriting any file');
  await setup();await page.evaluate(()=>fixTest.interrupted(1));await page.evaluate(()=>fixTest.corruptJournal());const corrupt=await page.evaluate(()=>fixTest.rawAll());await assert.rejects(page.evaluate(()=>storageTest.reopen()),/事务日志无法读取/);assert.deepEqual(await page.evaluate(()=>fixTest.rawAll()),corrupt);
  pass('corrupt transaction journal fails closed and preserves business bytes');
  assert.deepEqual(errors,[]);console.log(`PASS: ${checks} reliability scenarios; no browser errors.`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
