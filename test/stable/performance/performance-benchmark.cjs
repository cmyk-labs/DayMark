const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const source=require('../tools/paths.cjs').readApplication();
const fixture=fs.readFileSync(path.join(__dirname,'../regression/persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const bridge=String.raw`
// Dedicated origin and in-memory business handles: never access real work files.
await storageTest.setup();
db=await new Promise((resolve,reject)=>{const r=indexedDB.open('benchmark-drafts',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
window.bench={
 async generate(years){
  await waitSaving();clearTimeout(saveTimer);clearTimeout(retryTimer);localStorage.clear();undoStack=[];redoStack=[];await storageTest.setup();
  const days=years*365,start=C.addDays(now,1-days);data=C.make(start);hours=emptyHours();hours.settings.autoStart=false;hours.settings.autoEnd=false;
  calendar=emptyAux('calendar');calendar.flags.autoMergedProjects=true;catalog=emptyCatalog();
  const text='完成业务需求分析与方案设计，整理接口文档并同步项目进度。针对边界条件补充自动化回归测试，修复异常处理与数据一致性问题。\n- 联调接口并记录验证结果\n- 更新交付说明，跟踪待办事项';
  for(let i=0;i<days;i++){
   const date=C.addDays(start,i);hours.records[date]={start:'09:00:00',end:'19:02:00',endDate:date,endSource:'manual',rule:hourRule()};
   for(let order=0;order<3;order++){const work=text+'\n记录编号 '+i+'-'+order;data.records.push({id:order?'row-'+i+'-'+order:'d:'+date,date,order,project:'项目 '+((i+order)%12),work,workRich:R.fromText(work)});}
  }
  for(let i=0;i<12;i++)catalog.projects['项目 '+i]={description:'模拟项目介绍',status:'active',versions:[]};
  data=C.validate(data);cacheKey='benchmark:'+data.datasetId;baseToken=C.token(data);dirty=false;auxState=newAuxState();
  testFolder.children.get(MAIN).text=JSON.stringify(data,null,2)+'\n';
  for(const [key,name]of Object.entries(AUX_FILES)){testFolder.children.get(name).text=JSON.stringify(auxValue(key),null,2)+'\n';auxState[key].baseText=testFolder.children.get(name).text;}
  now='2026-11-13';viewMode='month';viewMonth=now.slice(0,7);viewYear='2026';yearsOpen=new Set(['2026']);expanded=new Set([viewMonth]);$('search').value='';$('projectFilter').value='';
  return {years,days,records:data.records.length,mainBytes:new Blob([testFolder.children.get(MAIN).text]).size,envelopeBytes:new Blob([JSON.stringify(envelope())]).size,workChars:text.length};
 },
 async run(name,n=5){
  const samples=[];for(let i=0;i<n;i++){
   await new Promise(r=>setTimeout(r,20));const begin=performance.now();
   if(name==='monthRender'){viewMode='month';renderAll();document.body.offsetHeight;}
   if(name==='hoursRender'){viewMode='hours';renderAll();document.body.offsetHeight;}
   if(name==='yearRender'){viewMode='year';expanded=new Set(Array.from({length:12},(_,i)=>'2026-'+C.pad(i+1)));renderAll();document.body.offsetHeight;}
   if(name==='search'){viewMode='month';$('search').value='接口 测试';renderRecords();document.body.offsetHeight;$('search').value='';}
   if(name==='editDraft'){C.setValue(data,'d:'+now,'work','编辑模拟 '+i);changed({render:false});}
   if(name==='editAndRender'){viewMode='month';mutate(()=>C.setValue(data,'d:'+now,'work','保存编辑 '+i));document.body.offsetHeight;}
   samples.push(performance.now()-begin);await idbGet(cacheKey);
  }
  return samples;
 },
 async cacheInfo(){cache();await idbGet(cacheKey);return {draftError,localStorageChars:localStorage.getItem(cacheKey)?.length||0,indexedDBAvailable:!!(await idbGet(cacheKey)),status:$('saveText').textContent};},
 async fillUndo(){undoStack=[];redoStack=[];const begin=performance.now();for(let i=0;i<40;i++)pushUndo();return {steps:undoStack.length,ms:performance.now()-begin};},
 clearUndo(){undoStack=[];redoStack=[];},
 async save(){backupCheckedDay=now;const begin=performance.now();await flush();clearTimeout(retryTimer);return {ms:performance.now()-begin,error:storageError(),dirty:anyDirty()};}
};`;
function stats(values){const v=[...values].sort((a,b)=>a-b);return {medianMs:+v[Math.floor(v.length/2)].toFixed(1),maxMs:+v.at(-1).toFixed(1),samplesMs:values.map(n=>+n.toFixed(1))};}
(async()=>{
 const browser=await connectTestBrowser();
 const report={date:new Date().toISOString(),browser:browser.version(),node:process.version,cpu:os.cpus()[0]?.model,ramGB:+(os.totalmem()/1024**3).toFixed(1),method:'Headless Edge, 1440x960, 3 rich-text records/day, 365 days/year, 12 projects, isolated origin, real localStorage+IndexedDB, memory business file handles. Five repetitions per operation; layout forced for render. Disk save timing is NOT measured. Undo memory measured after explicit GC.',results:[],errors:[]};
 try{
  for(const years of [1,5,10]){
   const context=await browser.newContext({viewport:{width:1440,height:960}}),page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
   await page.route('https://bench.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>fixture+bridge)}));await page.goto('https://bench.test/');await page.waitForFunction(()=>!!window.bench);
   const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
   const memory=async()=>{await cdp.send('HeapProfiler.collectGarbage');const metrics=(await cdp.send('Performance.getMetrics')).metrics;return +(metrics.find(m=>m.name==='JSHeapUsedSize').value/1024**2).toFixed(1);};
   const result=await page.evaluate(y=>bench.generate(y),years);result.timings={};console.log('Dataset:',years,'years',result.records,'records');
   for(const name of ['monthRender','yearRender','hoursRender','search','editDraft','editAndRender']){result.timings[name]=stats(await page.evaluate(name=>bench.run(name),name));console.log(name,result.timings[name]);}
   result.cache=await page.evaluate(()=>bench.cacheInfo());result.heapBeforeUndoMB=await memory();result.undo=await page.evaluate(()=>bench.fillUndo());result.heapWith40UndoMB=await memory();
   result.memoryFileCommit=await page.evaluate(()=>bench.save());report.results.push(result);await context.close();
  }
 }finally{await browser.close();fs.writeFileSync(path.join(require('../tools/paths.cjs').outputDir(__filename),'performance-results.json'),JSON.stringify(report,null,2));}
 console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
