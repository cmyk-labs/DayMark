const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { connectTestBrowser } = require('../tools/test-browser.cjs');
const source = require('../tools/paths.cjs').readApplication();

// Exercise the real page/controller against an in-memory File System Access API.
// No test handle can read or write the user's business files.
const bridge = String.raw`
 // Keep the fixture's today aligned with its punch records, independent of the run date.
 now='2026-11-13';const actualToday=C.today;C.today=date=>actualToday(date||new Date('2026-11-13T10:30:00Z'));
 ensureYear=async()=>{};
 scheduleSave=()=>{};
 saveBinding=async()=>{};
 clockNow=()=> '18:30:00';
 let testFolder,writeLog=[],diskDelay=null;
 class MemoryFile {
  constructor(name,text=''){this.name=name;this.kind='file';this.text=text;this.failWrites=0;this.failReads=false;this.permission='granted';this.writer=false;}
  async queryPermission(){return this.permission;}
  async requestPermission(){return this.permission;}
  async getFile(){if(this.failReads)throw Error('simulated read failure');const text=this.text;return {size:new Blob([text]).size,lastModified:Date.now(),text:async()=>text};}
  async createWritable(options){
   if(this.writer&&options?.mode==='exclusive')throw new DOMException('busy','NoModificationAllowedError');this.writer=true;let staged='';
   return {write:async text=>{if(this.failWrites-->0)throw Error('simulated disk failure');staged=text;if(diskDelay){const wait=diskDelay;diskDelay=null;await wait;}},
    close:async()=>{this.text=staged;this.writer=false;writeLog.push(this.name);},abort:async()=>{this.writer=false;}};
  }
 }
 class MemoryDirectory {
  constructor(name){this.name=name;this.kind='directory';this.children=new Map();}
  async queryPermission(){return 'granted';} async requestPermission(){return 'granted';}
  async getFileHandle(name,{create=false}={}){let h=this.children.get(name);if(h&&h.kind!=='file')throw new DOMException('wrong kind','TypeMismatchError');if(!h){if(!create)throw new DOMException('missing','NotFoundError');h=new MemoryFile(name);this.children.set(name,h);}return h;}
  async getDirectoryHandle(name,{create=false}={}){let h=this.children.get(name);if(h&&h.kind!=='directory')throw new DOMException('wrong kind','TypeMismatchError');if(!h){if(!create)throw new DOMException('missing','NotFoundError');h=new MemoryDirectory(name);this.children.set(name,h);}return h;}
  async *entries(){yield* this.children.entries();} async removeEntry(name){this.children.delete(name);}
 }
 window.storageTest={
  async setup(options={}){
   await waitSaving();clearTimeout(saveTimer);clearTimeout(retryTimer);retryCount=0;localStorage.clear();
   testFolder=new MemoryDirectory('工作记录系统');const main=C.make('2026-11-01');main.datasetId=options.datasetId||C.uid();main.records=[{id:'d:2026-11-13',date:'2026-11-13',order:0,work:'original',project:'Demo'}];
   const h=emptyHours();h.settings.autoStart=false;h.settings.autoEnd=false;h.records={'2026-11-13':{start:'09:00:00',end:''}};
   const c={version:1,years:{},marks:{},flags:{autoMergedProjects:true}};
   for(const [name,value]of [[MAIN,main],[HOURS_FILE,h],[PROJECTS_FILE,{version:1,projects:{Demo:{description:'old',status:'active',versions:[]}}}],[CALENDAR_FILE,c]])testFolder.children.set(name,new MemoryFile(name,JSON.stringify(value,null,2)+'\n'));
   if(options.corrupt)testFolder.children.get(options.corrupt).text='{broken';
   if(options.missing)testFolder.children.delete(options.missing);
   writeLog=[];await activateFile(await testFolder.getFileHandle(MAIN),testFolder,'测试目录');return this.state();
  },
  state(){return {data:C.clone(data),hours:C.clone(hours),catalog:C.clone(catalog),calendar:C.clone(calendar),aux:C.clone(auxState),dirty:anyDirty(),saving,error:storageError(),blocked:readProblem(),status:$('saveText').textContent,readOnly,writeLog:[...writeLog]};},
  async commit(){await flush();clearTimeout(retryTimer);return this.state();},
  async autoCommit(){await flush();return this.state();},
  async retry(){await retryStorage();clearTimeout(retryTimer);return this.state();},
  mutateHours(date,end){mutate(()=>{hours.records[date]={start:'09:00:00',end,endSource:'manual'};});},
  mutateProject(value){mutate(()=>{ensureProject('Demo').description=value;});},
  mutateMark(){mutate(()=>{calendar.marks['2026-11-14']={type:'work'};});},
  editWork(value){mutate(()=>C.setValue(data,'d:2026-11-13','work',value));},
  fail(name){testFolder.children.get(name).failWrites=1;},
  permission(name,value){testFolder.children.get(name).permission=value;},
  raw(name){return testFolder.children.get(name)?.text??null;},
  external(name,text){testFolder.children.get(name).text=text;},
  async reopen(){clearTimeout(retryTimer);await activateFile(await testFolder.getFileHandle(MAIN),testFolder,'测试目录');return this.state();},
  async history(){return (await listHistory()).map(v=>({name:v.name,date:v.date}));},
  async historyFile(name){return (await testFolder.getDirectoryHandle(HISTORY)).children.get(name)?.text??null;},
  async restore(name){const v=await readVersion((await listHistory()).find(v=>v.name===name));if(v.problem)throw Error(v.problem);await restoreVersion(v);return this.state();},
  async removeBackup(name){(await testFolder.getDirectoryHandle(HISTORY)).children.delete(name);},
  async version(name){const v=await readVersion((await listHistory()).find(v=>v.name===name));return {problem:v.problem,missing:v.missing,valid:!!v.data};},
  async legacy(name){const hist=await testFolder.getDirectoryHandle(HISTORY),file=hist.children.get(name),main=JSON.parse(file.text);delete main.snapshotVersion;file.text=JSON.stringify(main);for(const prefix of ['工时','项目','节假日'])hist.children.delete(prefix+name.slice('工作记录数据'.length));},
  async recoverMain(name){const handle=(await testFolder.getDirectoryHandle(HISTORY)).children.get(name);await recoverInitialHistory(testFolder,{name,text:handle.text},'测试目录');return this.state();},
  async rawRecovery(){const hist=await testFolder.getDirectoryHandle(HISTORY);for(const [name,h]of hist.children)if(name.startsWith('恢复原件_'))return Object.fromEntries([...h.children].map(([name,file])=>[name,file.text]));return null;},
  parseExisting(key,text){return key==='main'?C.validate(JSON.parse(text)):parseAux(key,text);},
  async workSheet(){return new TextDecoder().decode(buildWorkbook(data));},
  auto(end,source){hours.settings.autoEnd=true;hours.records[now]={start:'09:00:00',end,...(source?{endSource:source}:{})};maybeAutoEnd();return hours.records[now];},
  async bytes(){return envelope();},
  issue(){showStorageIssues();},
  async resume(){await resumeFile();},
  conflict(key){return reconcileAux(key);},
  async delayWrite(){let release;diskDelay=new Promise(resolve=>release=resolve);window.releaseTestWrite=release;void flush();},
  undo(){undoRedo();},
  setReadonly(value){readOnly=value;},
  async send(){cache();},
  async stop(){clearTimeout(saveTimer);clearTimeout(retryTimer);if(releaseOwner){releaseOwner();releaseOwner=null;await ownerDone;}}
 };
`;
const html = source.replace('await bootFiles();', bridge);

(async () => {
  const browser = await connectTestBrowser();
  let checks = 0;
  const pass = label => { checks++; console.log('PASS:', label); };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route('https://storage.test/**', route => route.fulfill({ contentType: 'text/html', body: html }));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('https://storage.test/');
    const setup = options => page.evaluate(options => storageTest.setup(options), options);
    await setup();
    await page.click('#punchOut');
    let state = await page.evaluate(() => storageTest.state());
    assert.equal(state.hours.records['2026-11-13'].end, '18:30:00');
    assert.equal(state.dirty, true);assert.match(state.status, /待保存/);
    await page.click('#sideHours');
    assert.match(await page.locator('[data-hour-date="2026-11-13"]').innerText(), /18:30/);
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.dirty, false);assert.match(state.status, /已保存/);
    assert.equal(JSON.parse(await page.evaluate(() => storageTest.raw('工时.json'))).records['2026-11-13'].end, '18:30:00');
    pass('sidebar, work view and hours view share one pending state and one file');

    let history = await page.evaluate(() => storageTest.history());assert.equal(history.length, 1);
    const first = history[0].name, suffix = first.slice('工作记录数据'.length);
    for (const prefix of ['工时', '项目', '节假日']) assert.ok(await page.evaluate(name => storageTest.historyFile(name), prefix + suffix));
    assert.equal(JSON.parse(await page.evaluate(name => storageTest.historyFile(name), '工时' + suffix)).records['2026-11-13'].end, '');
    assert.equal(state.writeLog.at(-1), '工时.json');
    pass('hours-only edit creates a complete pre-change backup before writing');

    await setup();
    await page.evaluate(() => { storageTest.fail('工时.json'); storageTest.mutateHours('2026-11-13', '20:00:00'); });
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.dirty, true);assert.match(state.status, /保存未完成/);assert.match(state.error, /工时/);
    const draft = await page.evaluate(() => storageTest.bytes());assert.equal(draft.aux.hours.dirty, true);
    assert.equal(draft.aux.hours.value.records['2026-11-13'].end, '20:00:00');
    state = await page.evaluate(() => storageTest.reopen());assert.equal(state.hours.records['2026-11-13'].end, '20:00:00');assert.equal(state.dirty, true);
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.dirty, false);
    pass('failed hours write remains unsaved, survives reopen, then retries successfully');

    await setup();await page.evaluate(() => {storageTest.fail('项目.json');storageTest.mutateProject('automatic retry');});
    state=await page.evaluate(() => storageTest.autoCommit());assert.equal(state.dirty,true);
    await page.waitForFunction(() => !storageTest.state().dirty, {timeout:5000});
    assert.equal(JSON.parse(await page.evaluate(() => storageTest.raw('项目.json'))).projects.Demo.description,'automatic retry');
    pass('transient write failures retry automatically without claiming early success');

    await setup();await page.evaluate(() => {storageTest.permission('工时.json','denied');storageTest.mutateHours('2026-11-13','20:00:00');});
    state=await page.evaluate(() => storageTest.commit());assert.equal(state.dirty,true);assert.match(state.status,/授权/);
    await page.evaluate(() => storageTest.permission('工时.json','granted'));
    state=await page.evaluate(() => storageTest.retry());assert.equal(state.dirty,false);
    pass('permission failure retains pending edits and reauthorization can save them');

    for (const name of ['工时.json', '项目.json', '节假日.json']) {
      state = await setup({ corrupt: name });assert.match(state.blocked, /无法读取/);
      await page.evaluate(() => { storageTest.mutateProject('must not write'); });
      state = await page.evaluate(() => storageTest.commit());assert.equal(state.writeLog.length, 0);
      assert.equal(await page.evaluate(name => storageTest.raw(name), name), '{broken');
    }
    pass('all malformed companion files block editing and are never silently overwritten');

    await setup({ missing: '项目.json' });
    await page.evaluate(() => storageTest.mutateProject('new project details'));
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.dirty, false);
    assert.equal(JSON.parse(await page.evaluate(() => storageTest.raw('项目.json'))).projects.Demo.description, 'new project details');
    assert.equal((await page.evaluate(() => storageTest.history())).length, 1);
    pass('missing files can be created safely and project-only edits trigger backups');

    await setup();
    await page.evaluate(() => { storageTest.mutateHours('2026-11-13','20:00:00');storageTest.mutateProject('changed');storageTest.mutateMark();storageTest.editWork('changed'); });
    await page.evaluate(() => storageTest.commit());
    history = await page.evaluate(() => storageTest.history());
    state = await page.evaluate(name => storageTest.restore(name), history[0].name);
    assert.equal(state.data.records[0].work, 'original');assert.equal(state.catalog.projects.Demo.description, 'old');
    assert.equal(state.hours.records['2026-11-13'].end, '');assert.deepEqual(state.calendar.marks, {});assert.equal(state.dirty, false);
    await page.evaluate(() => storageTest.undo());
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.calendar.marks['2026-11-14'].type, 'work');
    assert.equal(state.catalog.projects.Demo.description, 'changed');assert.equal(state.hours.records['2026-11-13'].end, '20:00:00');
    pass('full restore and undo include work, hours, projects and calendar marks');

    const missingName = '节假日' + history[0].name.slice('工作记录数据'.length);
    await page.evaluate(name => storageTest.removeBackup(name), missingName);
    const version = await page.evaluate(name => storageTest.version(name), history[0].name);
    assert.equal(version.valid, false);assert.match(version.problem, /缺少/);
    pass('incomplete new snapshots cannot be restored partially');

    await setup();await page.evaluate(() => storageTest.mutateHours('2026-11-13','20:00:00'));await page.evaluate(() => storageTest.commit());
    history=await page.evaluate(() => storageTest.history());
    await page.evaluate(() => storageTest.external('工时.json','{broken'));state=await page.evaluate(() => storageTest.reopen());assert.ok(state.blocked);
    state=await page.evaluate(name=>storageTest.restore(name),history[0].name);assert.equal(state.blocked,'');assert.equal(state.dirty,false);assert.equal(state.hours.records['2026-11-13'].end,'');
    pass('valid full history can repair a corrupted companion after preserving the original');

    await setup();await page.evaluate(() => {storageTest.mutateProject('new');storageTest.mutateHours('2026-11-13','20:00:00');});await page.evaluate(() => storageTest.commit());
    history=await page.evaluate(() => storageTest.history());await page.evaluate(() => storageTest.external('工作记录数据.json','{broken-main'));
    state=await page.evaluate(name=>storageTest.recoverMain(name),history[0].name);assert.equal(state.data.records[0].work,'original');assert.equal(state.catalog.projects.Demo.description,'old');assert.equal(state.hours.records['2026-11-13'].end,'');
    const original=await page.evaluate(()=>storageTest.rawRecovery());assert.equal(original['工作记录数据.json'],'{broken-main');assert.equal(JSON.parse(original['项目.json']).projects.Demo.description,'new');
    pass('startup main-file repair restores the full snapshot and retains all original bytes');

    await setup();await page.evaluate(() => {storageTest.mutateHours('2026-11-13','20:00:00');storageTest.mutateProject('keep');});await page.evaluate(() => storageTest.commit());
    history=await page.evaluate(() => storageTest.history());await page.evaluate(name=>storageTest.legacy(name),history[0].name);
    const legacy=await page.evaluate(name=>storageTest.version(name),history[0].name);assert.equal(legacy.valid,true);assert.equal(legacy.missing.length,3);
    state=await page.evaluate(name=>storageTest.restore(name),history[0].name);assert.equal(state.catalog.projects.Demo.description,'keep');assert.equal(state.hours.records['2026-11-13'].end,'20:00:00');
    pass('legacy history explicitly identifies missing domains and preserves their current values');

    await setup();
    await page.evaluate(() => {
      storageTest.mutateHours('2026-11-13','19:00:00');
      const other=JSON.parse(storageTest.raw('工时.json'));other.records['2026-11-13'].end='21:00:00';storageTest.external('工时.json',JSON.stringify(other));
    });
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.aux.hours.conflict, true);assert.equal(state.dirty, true);
    assert.equal(JSON.parse(await page.evaluate(() => storageTest.raw('工时.json'))).records['2026-11-13'].end, '21:00:00');
    await page.evaluate(() => storageTest.resume());assert.equal(await page.locator('#dialog').evaluate(el=>el.open),true);assert.equal(await page.locator('#dialogTitle').innerText(),'数据保存与恢复');
    await page.evaluate(() => storageTest.conflict('hours'));
    await page.getByRole('button', { name: '保存当前草稿', exact: true }).click();
    await page.waitForFunction(() => !storageTest.state().saving);
    assert.equal(JSON.parse(await page.evaluate(() => storageTest.raw('工时.json'))).records['2026-11-13'].end, '19:00:00');
    pass('external changes are detected and overwrite requires explicit conflict resolution');

    await setup();
    assert.equal((await page.evaluate(() => storageTest.auto('17:00:00', 'manual'))).end, '17:00:00');
    assert.equal((await page.evaluate(() => storageTest.auto('16:00:00'))).end, '16:00:00');
    assert.equal((await page.evaluate(() => storageTest.auto('15:00:00', 'auto'))).end, '18:30:00');
    assert.equal((await page.evaluate(() => storageTest.auto(''))).endSource, 'auto');
    pass('automatic end preserves manual and legacy end times, updating automatic ones only');

    await setup();
    await page.evaluate(() => storageTest.mutateHours('2026-10-31', '18:00:00'));
    const sheet = await page.evaluate(() => storageTest.workSheet());
    assert.match(sheet, /2026-10-31/);assert.match(sheet, /7\.5/);
    pass('work export includes hours-only dates and the same live duration as the page');

    await setup();
    await page.evaluate(() => storageTest.mutateHours('2026-11-13','19:00:00'));
    await page.evaluate(() => storageTest.delayWrite());
    await page.waitForFunction(() => storageTest.state().saving);
    await page.evaluate(() => { storageTest.mutateHours('2026-11-13','20:00:00');releaseTestWrite(); });
    await page.waitForFunction(() => !storageTest.state().saving);
    assert.equal((await page.evaluate(() => storageTest.state())).dirty, true);
    state = await page.evaluate(() => storageTest.commit());assert.equal(state.dirty, false);
    assert.equal(JSON.parse(await page.evaluate(() => storageTest.raw('工时.json'))).records['2026-11-13'].end, '20:00:00');
    pass('edits made during an in-flight write remain pending and save on the next pass');

    await setup({ datasetId: 'shared-test' });
    const second = await context.newPage();second.on('pageerror', e => errors.push(e.message));await second.goto('https://storage.test/second');
    state = await second.evaluate(() => storageTest.setup({ datasetId: 'shared-test' }));assert.equal(state.readOnly, true);
    await page.evaluate(() => { storageTest.mutateHours('2026-11-13','22:00:00');storageTest.mutateProject('synced');storageTest.mutateMark();storageTest.editWork('synced'); });
    await second.waitForFunction(() => storageTest.state().catalog.projects.Demo.description==='synced');
    state = await second.evaluate(() => storageTest.state());
    assert.equal(state.hours.records['2026-11-13'].end, '22:00:00');assert.equal(state.data.records[0].work, 'synced');assert.equal(state.calendar.marks['2026-11-14'].type, 'work');
    await page.evaluate(() => storageTest.commit());await second.waitForFunction(() => !storageTest.state().dirty);
    pass('read-only window synchronizes all domains and clears pending state after save');
    // Use the explicit synthetic saved files from the shared-test scenario above,
    // not an obsolete/private business directory. Preserve all three parser checks.
    const writesBeforeParsing=(await page.evaluate(()=>storageTest.state())).writeLog;
    for(const [key,name]of [['main','工作记录数据.json'],['hours','工时.json'],['calendar','节假日.json']]){
      const text=await page.evaluate(name=>storageTest.raw(name),name);
      assert.equal(typeof text,'string');
      const parsed=await page.evaluate(({key,text})=>storageTest.parseExisting(key,text),{key,text});
      assert.ok(parsed);
      if(key==='main'){assert.equal(parsed.datasetId,'shared-test');assert.equal(parsed.records[0].work,'synced');}
      if(key==='hours')assert.equal(parsed.records['2026-11-13'].end,'22:00:00');
      if(key==='calendar')assert.equal(parsed.marks['2026-11-14'].type,'work');
      assert.equal(await page.evaluate(name=>storageTest.raw(name),name),text,'parsing must not rewrite saved bytes');
    }
    assert.deepEqual((await page.evaluate(()=>storageTest.state())).writeLog,writesBeforeParsing);
    pass('synthetic saved business domains validate read-only without conversion or rewriting');
    assert.deepEqual(errors, []);
    console.log(`PASS: ${checks} persistence integration scenarios; no browser errors.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error);process.exitCode=1; });
