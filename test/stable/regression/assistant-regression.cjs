// Isolated synthetic monthly workspace. No system clipboard, personal files or live network.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,n+'-regression.cjs'),'utf8');
const fixture=read('persistence').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1]
 .replace('size:new Blob([text]).size','arrayBuffer:async()=>new TextEncoder().encode(text).buffer,size:new Blob([text]).size');
const monthlyFixture=read('monthly').match(/const bridge=String.raw`([\s\S]*?)`;/)[1];
const extra=String.raw`
 MemoryDirectory.prototype.resolve=async function(other){return other===this?[]:null;};
 MemoryDirectory.prototype.isSameEntry=async function(other){return other===this;};
 const destination=new MemoryDirectory('synthetic');
 window.showDirectoryPicker=async({mode})=>mode==='readwrite'?destination:[...destination.children.values()][0].getDirectoryHandle(testFolder.name);
 window.assistantTest={
  async init(){
   await mt.setup();data.startDate='2024-12-30';
   hours.records['2026-08-03'].end='20:00:00';
   hours.records['2026-09-03'].end='18:30:00';
   calendar.years['2026']={days:[{date:'2026-10-01',isOffDay:true,name:'国庆节'}]};
   Object.assign(calendar.marks,{
    '2026-08-09':{type:'work'},'2026-08-14':{type:'rest'},
    '2026-08-17':{type:'off'},'2026-08-18':{type:'off',name:"<i>&\"'"}
   });
   ['年假','调休','请假','休假'].forEach((word,i)=>C.setValue(data,'d:2026-08-'+(10+i),'work',word));
   rebuildHolidays();await mt.migrate();closeDialog();pickPeriod('month','2026-11');
  },
  find(q){$('search').value=q;renderView();},
  matches:()=>monthlySearch?.done?filteredRows().length:-1,
  prefs:()=>prefs(),
  inline(){openEditor('d:'+now,'work');},
  gap(){mutate(()=>{C.setValue(data,'d:2026-11-12','work','Synthetic gap');C.setValue(data,'d:2026-11-12','project','Example');});},
  setTask(){mutate(()=>C.setValue(data,'d:'+now,'work','- [ ] Synthetic task'));},
  background:()=>[...monthlyLoaded],
  summaryReady:()=>!$('summaryMarkdown').readOnly,
  theme:(name='dark')=>applyTheme(name,false),
  inventory:async()=>inspectFolder(monthly),
  async snapshot(){await showSnapshotDiff((await monthly.history()).find(v=>v.kind==='migration'));},
  async concurrentBackup(){
   const report=await inspectFolder(monthly),extra='synthetic-change.json';
   let changed=false;
   try{
    await saveVerifiedBackup(monthly,new MemoryDirectory('independent'),report,()=>{
     if(!changed){testFolder.children.set(extra,new MemoryFile(extra,'{}'));changed=true;}
     return true;
    });
    return 'unexpected success';
   }catch(e){return e.message;}finally{testFolder.children.delete(extra);}
  },
  async damage(){const dir=await window.showDirectoryPicker({mode:'read'});dir.children.get(M.SYSTEM).text='broken';}
 };
`;
const source=P.readApplication().replace('await bootFiles();',()=>fixture+monthlyFixture+extra);
(async()=>{
 const browser=await connectTestBrowser(),out=P.outputDir(__filename);fs.mkdirSync(out,{recursive:true});
 try{
 const context=await browser.newContext({viewport:{width:1440,height:960}}),page=await context.newPage(),errors=[];
 page.setDefaultTimeout(5000);page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
 await page.route('**/*',r=>r.request().url()==='https://assistant.test/'?r.fulfill({contentType:'text/html',body:source}):r.abort());
 const click=s=>page.locator(s).first().click(),act=n=>click('[data-assist="'+n+'"]'),close=()=>click('#dialogClose');
 const shot=async name=>{await page.screenshot({animations:'disabled',path:path.join(out,name+'.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&(!document.getElementById('dialog').open||document.getElementById('dialogBody').scrollWidth<=document.getElementById('dialogBody').clientWidth+1)),name+' overflow');};
 const ready=()=>page.waitForFunction(()=>!mt.state().busy);
 await page.goto('https://assistant.test/');await page.waitForFunction(()=>!!window.assistantTest);await page.evaluate(()=>assistantTest.init());await ready();
 await page.evaluate(()=>assistantTest.find('SYNTHETIC_NO_HIT'));await page.waitForFunction(()=>assistantTest.matches()===0);
 await click('#exportExcel');await page.waitForFunction(()=>document.getElementById('workExportPreview').textContent.includes('没有'));
 assert.equal(await page.locator('input[name="workExportScope"]:checked').inputValue(),'filtered');
 assert.ok(await page.locator('#dialogFooter button').last().isDisabled());await close();
 await page.evaluate(()=>{assistantTest.find('2026-');document.getElementById('exportExcel').click();});
 assert.equal(await page.locator('dialog[open]').count(),0);
 await page.waitForFunction(()=>assistantTest.matches()===3);await click('#exportExcel');
 await page.waitForFunction(()=>!document.getElementById('dialogFooter').lastElementChild.disabled);
 assert.match(await page.locator('#workExportPreview').innerText(),/3 行/);
 const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#dialogFooter button').last().click()]);
 const xlsx=path.join(out,'filtered.xlsx');await dl.saveAs(xlsx);const bytes=fs.readFileSync(xlsx);assert.equal((bytes.toString().match(/<row\b/g)||[]).length,4);
 await page.evaluate(()=>assistantTest.find(''));await ready();
 console.log('PASS empty, pending and completed filtered XLSX');
 await page.evaluate(()=>assistantTest.setTask());await page.evaluate(()=>mt.commit());
 await page.evaluate(()=>{window.readMonths=[];const store=WorklogMonthly.Store.prototype,original=store.month;store.month=function(m){readMonths.push(m);return original.call(this,m);};});
 await click('#summaryButton');await page.waitForFunction(()=>assistantTest.summaryReady());
 assert.match(await page.locator('#summaryMarkdown').inputValue(),/### 待办/);
 assert.deepEqual(await page.evaluate(()=>[...new Set(readMonths)]),['2026-11']);
 await page.locator('#summaryMarkdown').fill('## Synthetic **draft**');
 page.once('dialog',d=>d.dismiss());await click('#summaryHours');assert.ok(await page.locator('#summaryHours').isChecked());
 page.once('dialog',d=>d.accept());await click('#summaryHours');await page.waitForFunction(()=>assistantTest.summaryReady());
 await click('#summaryRecover');await page.waitForFunction(()=>assistantTest.summaryReady());
 assert.equal(await page.locator('#summaryMarkdown').inputValue(),'## Synthetic **draft**');
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('blocked');}}});document.execCommand=()=>false;});
 await page.locator('#dialogFooter button').nth(2).click();
 assert.equal(await page.locator('#summaryManualCopy').inputValue(),'Synthetic draft');
 assert.match(await page.locator('#toast').innerText(),/复制未完成/);await close();
 console.log('PASS scoped summary, task appendix, draft protection and copy failure');
 assert.equal(await page.locator('#assistantOpen,#mobileAssistant').count(),0);
 assert.ok(await page.locator('#reviewHint').isHidden(),'no notice for an open task or today in progress');
 await page.evaluate(()=>assistantTest.gap());await page.evaluate(()=>mt.commit());
 await page.setViewportSize({width:2560,height:1272});
 await page.waitForSelector('#reviewHint');
 const hintBox=await page.locator('#reviewHint').boundingBox(),countBox=await page.locator('#headingSub').boundingBox();
 assert.ok(hintBox.x>=countBox.x+countBox.width-1&&hintBox.y<countBox.y+countBox.height&&countBox.y<hintBox.y+hintBox.height,'wide month view keeps the reminder beside the record count');
 await shot('wide-work');
 await page.setViewportSize({width:1440,height:960});
 await click('#reviewHint');await page.waitForSelector('[data-assist="ignore"]');assert.equal(await page.inputValue('#as-end'),'2026-11-12');await shot('review');
 await act('ignore');await page.waitForFunction(()=>assistantTest.prefs().ignored.length===1);await ready();await close();
 assert.ok(await page.locator('#reviewHint').isHidden());
 const taskFilter=async()=>{await click('#advancedSearch');await page.selectOption('#as-status','open');};
 await taskFilter();await page.waitForSelector('[data-assist="toggle"]');await act('toggle');
 await page.waitForFunction(()=>document.getElementById('assistStatus').textContent.includes('0 条'));
 await page.selectOption('#as-status','done');await page.waitForSelector('[data-assist="toggle"]');await close();
 await click('#advancedSearch');await page.fill('#as-term','Synthetic');await act('run');await page.waitForSelector('.assist-go');
 page.once('dialog',d=>d.accept('Synthetic filter'));await act('save');await page.waitForFunction(()=>assistantTest.prefs().filters.length===1);await close();await ready();
 const openTemplates=async()=>{await click('#addDate');await click('.rt-insert summary');await click('[data-rt="templates"]');};
 await openTemplates();await page.fill('#scheduleDate','2026-11-13');await page.fill('#scheduleProject','Demo');
 await page.fill('#as-name','Synthetic template');await page.fill('#as-body','[[date]] [[project]] [[topic]]');await act('save');
 await page.fill('#as-var0','Synthetic result');await shot('template');await act('insert');
 await click('#dialogFooter .primary');await page.waitForSelector('dialog[open]',{state:'hidden'});await page.evaluate(()=>mt.commit());
 const bundle=await page.evaluate(()=>mt.all());assert.ok(bundle.data.records.some(r=>r.work.trim()==='2026-11-13 Demo Synthetic result'));
 assert.ok(bundle.data.records.some(r=>r.work==='- [x] Synthetic task'));assert.equal(bundle.catalog.assistant.templates.length,1);
 await page.evaluate(()=>assistantTest.inline());
 await click('.rt-insert summary');await click('[data-rt="templates"]');await page.selectOption('#as-template',{label:'Synthetic template'});
 await page.fill('#as-var0','Inline trial');await act('insert');
 assert.match(await page.locator('.rt-editor').innerText(),/Synthetic task[\s\S]+Inline trial/);
 await click('[data-rt="undo"]');await click('[data-rt="done"]');await page.evaluate(()=>mt.commit());
 assert.equal((await page.evaluate(()=>mt.all())).data.records.find(r=>r.id==='d:2026-11-13').work,'- [x] Synthetic task');
 console.log('PASS conditional notice, task filters, search, in-editor template and persistence');
 const stats=async selector=>{await click(selector);await page.waitForSelector('.assist-heat');assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await page.locator('[data-stats-date]').count(),365);};
 const tip=page.locator('#projectToolTip'),caption=page.locator('#heatReadout'),cell=date=>page.locator('[data-stats-date="'+date+'"]');
 const checkWeek=async english=>{
  const labels=page.locator('.heat-weekdays > span');
  assert.deepEqual(await labels.allTextContents(),english?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:[...'日一二三四五六']);
  assert.ok(await labels.evaluateAll(days=>{
   const center=el=>{const r=el.getBoundingClientRect();return r.top+r.height/2;};
   const rows=days.map(center);
   return days.every(el=>getComputedStyle(el).visibility==='visible')&&[...document.querySelectorAll('[data-stats-date]')].every(el=>{
    const weekday=new Date(el.dataset.statsDate).getUTCDay();
    return Math.abs(center(el)-rows[weekday])<1;
   });
  }),'each date should align with its visible Sunday-first weekday label');
 };
 const hoverStats=async target=>{
  // A cell behind the fixed mobile nav is still in the viewport. Finish scrolling before hover.
  await target.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
  await target.hover();await tip.waitFor({state:'visible'});
  assert.equal(await tip.innerText(),await target.getAttribute('aria-label'));
  assert.ok(await target.evaluate(el=>{
   const bubble=document.getElementById('projectToolTip'),b=bubble.getBoundingClientRect(),r=el.getBoundingClientRect();
   const style=getComputedStyle(bubble),arrow=getComputedStyle(bubble,'::after'),size=parseFloat(arrow.width);
   const x=b.left+bubble.clientLeft+parseFloat(arrow.left)+size/2;
   const gap=r.top-b.bottom,point=b.bottom-bubble.clientTop-parseFloat(arrow.bottom)+size*(Math.SQRT2-1)/2;
   const label=el.querySelector('span')?.getBoundingClientRect();
   return bubble.matches('.stats-tip.reading-tip[data-side="above"]')&&style.pointerEvents==='none'
    &&(!label||label.top-point>=7)
    &&style.fontVariantNumeric==='tabular-nums'&&style.padding==='5px 10px'&&style.borderRadius==='8px'
    &&b.left>=7&&b.right<=document.documentElement.clientWidth-7&&b.top>=0&&b.bottom<=innerHeight
    &&bubble.scrollWidth<=bubble.clientWidth+1&&size===7&&Math.abs(gap-14)<1&&r.top-point>=8&&Math.abs(x-r.left-r.width/2)<1;
  }),'the arrow should clear the outline and point to the center without viewport overflow');
 };
 const checkNumbers=async (total,ot)=>{
  const parts=await tip.locator('.stats-tip-hours,.stats-tip-ot').evaluateAll(nodes=>nodes.map(el=>{
   const s=getComputedStyle(el);return [el.className,el.textContent,s.fontWeight,s.color];
  }));
  const expected=[['stats-tip-hours',total+' h','600','rgb(29, 91, 214)']];
  if(ot)expected.push(['stats-tip-ot',ot+' h','600','rgb(179, 66, 43)']);
  assert.deepEqual(parts,expected);
 };
 const checkSilent=async (date,label)=>{
  const target=cell(date);
  assert.ok(await target.isDisabled());assert.ok((await target.getAttribute('aria-label')).endsWith(label));
  assert.equal(await target.getAttribute('data-stats-tip'),null);
  await target.hover();assert.ok(await tip.isHidden(),'clear the previous bubble even within the same grid');
  await page.waitForTimeout(150);assert.ok(await tip.isHidden(),'no delayed bubble over a striped cell');
 };
 await page.evaluate(()=>{
  const store=WorklogMonthly.Store.prototype,load=store.load;
  window.statsLoads=[];
  store.load=function(months,options){
   if(document.querySelector('#statsContent[aria-busy="true"]'))statsLoads.push([...months]);
   return load.call(this,months,options);
  };
 });
 await stats('#sideStats');await shot('stats');
 const batches=await page.evaluate(()=>statsLoads);
 assert.ok(batches.some(m=>m.includes('2026-01'))&&batches.some(m=>m.includes('2026-08')));
 assert.ok(batches.every(m=>m.length<=1),'each stats load requests at most one month before merge expansion');
 assert.equal(await page.locator('[data-stats-project="跨年项目"] strong').innerText(),'1');
 assert.equal(await page.locator('.assist-heat [tabindex="0"]').count(),1);
 assert.equal(await tip.count(),1);
 const heatDay=cell('2026-11-13'),overtimeDay=cell('2026-08-03'),nextDay=cell('2026-08-04');
 const bar=page.locator('.stats-month[data-stats-month="2026-08"]'),regularBar=page.locator('.stats-month[data-stats-month="2026-09"]');
 const checkStates=async english=>{
  await checkWeek(english);
  for(const [date,zh,en] of [
   ['08-04','无工作记录','No work logged'],['08-08','休息日','Rest day'],['08-09','补班 · 无工作记录','Make-up workday · No work logged'],
   ['08-10','年假','Annual leave'],['08-11','调休','Time off in lieu'],['08-12','请假','Leave'],['08-13','休假','Vacation'],
   ['08-14','休息日','Rest day'],['08-17','节假日','Holiday'],['08-18',"<i>&\"'","Holiday-<i>&\"'"],
   ['10-01','国庆节','Holiday-国庆节'],['11-12','已记录工作','Work logged']
  ]){
   await hoverStats(cell('2026-'+date));
   const label=english?en:zh;
   assert.equal((await tip.innerText()).split(' · ').slice(1).join(' · '),label);
   assert.equal((await tip.locator('.stats-tip-status').allTextContents()).join(' · '),label);
   assert.equal(await tip.locator('i,.stats-tip-hours,.stats-tip-ot').count(),0);
  }
  await hoverStats(cell('2026-09-03'));await checkNumbers('7.5');
  await hoverStats(regularBar);await checkNumbers('7.5');
  assert.equal(await tip.innerText(),english?'2026-09 · Total 7.5 h':'2026-09 · 总工时 7.5 h');
  // The fixture ends at 19:02. Two extra minutes round to 0.0 h in both tips.
  await hoverStats(cell('2026-10-05'));await checkNumbers('8.0');
  assert.equal(await tip.innerText(),english?'2026-10-05 Mon · 8.0 h':'2026-10-05 周一 · 8.0 h');
  if(!english)await shot('stats-rounded-zh');
  await hoverStats(page.locator('[data-stats-month="2026-10"]'));await checkNumbers('8.0');
  assert.equal(await tip.innerText(),english?'2026-10 · Total 8.0 h':'2026-10 · 总工时 8.0 h');
  await hoverStats(heatDay);await checkSilent('2026-11-14',english?'Future date':'未来日期');
  assert.equal(await heatDay.getAttribute('aria-describedby'),null);
 };
 const guidance=await caption.innerText();
 await hoverStats(overtimeDay);assert.equal(await tip.innerText(),'2026-08-03 周一 · 9.0 h · 加班 1.0 h');
 await checkNumbers('9.0','1.0');await shot('stats-day-zh');
 assert.equal(await tip.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(248, 249, 251)');
 assert.equal(await caption.innerText(),guidance);
 const a=await overtimeDay.boundingBox(),b=await nextDay.boundingBox();
 await page.mouse.move(a.x+a.width/2,(a.y+a.height+b.y)/2);
 await page.waitForTimeout(150); // Longer than the shared tooltip's normal leave delay.
 assert.ok(await tip.isVisible(),'the 3px gap must not hide the bubble');
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
 assert.ok(await tip.isVisible());assert.equal(await tip.innerText(),await nextDay.getAttribute('aria-label'),'no second dwell');
 assert.equal(await overtimeDay.getAttribute('aria-describedby'),null);
 await page.keyboard.press('Escape');assert.ok(await tip.isHidden());
 await overtimeDay.dispatchEvent('pointerover',{pointerType:'touch'});await page.waitForTimeout(150);
 assert.ok(await tip.isHidden(),'touch must not open a stats tooltip');
 assert.equal(await page.locator('.stats-month[title]').count(),0);
 await hoverStats(bar);assert.match(await tip.innerText(),/2026-08.*总工时 9\.0 h.*加班 1\.0 h/);
 await checkNumbers('9.0','1.0');await shot('stats-month-zh');await checkStates(false);
 await page.mouse.move(0,0);await tip.waitFor({state:'hidden'});
 const checkFocus=async date=>{
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.statsDate),date);
  assert.ok(await tip.isVisible());assert.equal(await tip.innerText(),await page.locator(':focus').getAttribute('aria-label'));
  assert.ok((await tip.innerText()).includes(date));assert.equal(await caption.innerText(),guidance);
 };
 await heatDay.focus();await heatDay.press('ArrowUp');
 await checkFocus('2026-11-12');
 assert.equal(await page.locator(':focus').evaluate(el=>getComputedStyle(el).outlineWidth),'2px');
 await page.keyboard.press('ArrowLeft');await checkFocus('2026-11-05');
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-stats-date')),false);
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.statsMonth),'2026-01');
 assert.ok(await tip.isVisible());assert.equal(await tip.innerText(),await page.locator('.stats-month:focus').getAttribute('aria-label'));
 assert.equal(await page.locator('[data-kind="futureDay"]:disabled').count(),48);
 assert.equal(await page.locator('.assist-heat :disabled[data-stats-tip]').count(),0);
 await click('#languageToggle');assert.match(await page.locator('#statsSummary').innerText(),/Annual summary/);assert.match(await page.locator('.stats-cards small').first().innerText(),/vs. last year/);
 assert.ok(await tip.isHidden());await hoverStats(bar);assert.match(await tip.innerText(),/2026-08.*Total 9\.0 h.*Overtime 1\.0 h/);
 assert.match(await overtimeDay.getAttribute('aria-label'),/Overtime 1\.0 h/);
 await checkNumbers('9.0','1.0');await checkStates(true);
 await page.selectOption('#statsYear','2024');await hoverStats(cell('2024-12-30'));await checkSilent('2024-12-29','Before tracking began');
 await checkWeek(true);
 assert.equal(await page.locator('[data-kind="beforeStart"]:disabled[aria-label]:not([data-stats-tip])').count(),364);
 await page.selectOption('#statsYear','2026');await page.waitForSelector('[data-stats-date="2026-01-01"]');
 console.log('PASS localized holiday, leave, make-up, missing and text-only days, escaped names, zero overtime and silent out-of-range cells');
 await click('#languageToggle');assert.equal(await page.locator('.stats-cards small').count(),4);assert.match(await page.locator('.stats-cards small').first().innerText(),/较去年同期/);await page.selectOption('#statsYear','2025');await page.waitForSelector('[data-stats-date="2025-01-01"]');await page.selectOption('#statsYear','2026');await page.waitForSelector('[data-stats-date="2026-01-01"]');assert.ok(await page.locator('.assist-rank i').first().isVisible());
 await click('#statsSummary');await page.waitForFunction(()=>assistantTest.summaryReady());assert.equal(await page.inputValue('#summaryStart'),'2026-01-01');assert.equal(await page.inputValue('#summaryEnd'),'2026-11-13');await close();
 const rank=page.locator('button.assist-rank[data-stats-project="历史项目"]');
 assert.equal(await rank.locator('strong').innerText(),'3');
 await rank.click();await ready();await page.waitForSelector('body.is-projects .project-item.active');
 assert.equal(await page.locator('.project-item.active').getAttribute('data-name'),'历史项目');
 assert.equal(await page.inputValue('#projectListStatus'),'');
 await stats('#sideStats');await ready();
 await click('[data-stats-date="2026-11-13"]');await ready();
 console.log('PASS streamed stats, shared pointer and keyboard tips, language switch, annual summary and ranked project navigation');
 const maintenance=async()=>{await click('#saveStatus');assert.ok(await page.locator('[data-assist="audit"]').isHidden());await click('.storage-details>summary');};
 await maintenance();await act('audit');await page.waitForSelector('.assist-metrics');await shot('health');assert.doesNotMatch(await page.locator('.assist-metrics').innerText(),/NaN/);
 await act('backup');await page.waitForFunction(()=>document.getElementById('assistStatus').textContent.includes('已创建'));
 await act('verify');await page.waitForFunction(()=>document.getElementById('assistStatus').textContent.includes('完全一致'));
 await page.evaluate(()=>assistantTest.damage());await act('verify');await page.waitForFunction(()=>!document.querySelector('[data-assist="verify"]').disabled);
 assert.doesNotMatch(await page.locator('#assistStatus').innerText(),/完全一致/);
 console.log('PASS dashboard, audit, verified backup and corrupt copy rejection');
 await page.evaluate(()=>assistantTest.snapshot());await page.waitForSelector('#as-days details');await click('#as-days summary');await shot('diff');
 page.once('dialog',d=>d.accept());await act('row');await page.waitForSelector('dialog[open]',{state:'hidden'});await page.evaluate(()=>mt.commit());
 const after=await page.evaluate(()=>mt.all());assert.ok(after.data.records.some(r=>r.work==='original'));assert.ok(after.data.records.some(r=>r.work.trim()==='2026-11-13 Demo Synthetic result'));
 assert.ok((await page.evaluate(()=>mt.history())).some(v=>v.kind==='restore'));
 console.log('PASS verified partial restore preserves unrelated rows');
 await maintenance();await act('audit');await page.waitForSelector('.assist-metrics');await shot('health');await close();
 assert.match(await page.evaluate(()=>assistantTest.concurrentBackup()),/未通过完整核验/);
 await page.evaluate(()=>mt.pick('2026-08'));await ready();
 await page.evaluate(()=>mt.edit('- [ ] Carry this task'));await page.evaluate(()=>mt.commit());
 await taskFilter();await page.waitForSelector('[data-assist="carry"]');
 page.once('dialog',d=>d.accept());await act('carry');await page.waitForSelector('dialog[open]',{state:'hidden'});await ready();await page.evaluate(()=>mt.commit());
 const carried=await page.evaluate(()=>mt.all());
 assert.deepEqual(carried.data.records.filter(r=>r.work.includes('Carry this task')).map(r=>r.date).sort(),['2026-08-03','2026-11-13']);
 await page.evaluate(()=>assistantTest.snapshot());
 const day=page.locator('#as-days details').filter({hasText:'2026-08-03'});
 await day.locator('summary').click();page.once('dialog',d=>d.accept());await day.locator('[data-assist="date"]').click();
 await page.waitForSelector('dialog[open]',{state:'hidden'});await ready();await page.evaluate(()=>mt.commit());
 const restored=await page.evaluate(()=>mt.all());
 assert.deepEqual(restored.data.records.filter(r=>r.work.includes('Carry this task')).map(r=>r.date),['2026-11-13']);
 assert.deepEqual(restored.hours.records['2026-08-03'],bundle.hours.records['2026-08-03']);
 assert.equal(restored.data.records.find(r=>r.date==='2026-08-03').work,bundle.data.records.find(r=>r.date==='2026-08-03').work);
 console.log('PASS concurrent backup rejection, cross-month carry and day restore');
 await click('#languageToggle');await page.evaluate(()=>assistantTest.theme());
 for(const width of [390,320]){
  await page.setViewportSize({width,height:820});
  await stats('[data-view="stats"]');
  assert.ok(await page.locator('.stats-scroll').evaluate(scroller=>{
   const rect=scroller.getBoundingClientRect(),last=[...scroller.querySelectorAll('[data-kind="active"]')].pop().getBoundingClientRect();
   return scroller.scrollLeft>0&&last.left>=rect.left&&last.right<=rect.right;
  }),'the latest activity should be visible without scrolling');
  await shot('stats'+width);
  await checkWeek(true);
  await hoverStats(heatDay);await shot('stats-tip'+width);await page.keyboard.press('Escape');
  await hoverStats(overtimeDay);await checkNumbers('9.0','1.0');await shot('stats-day-en'+width);
  assert.equal(await tip.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(229, 231, 235)');
  await hoverStats(bar);await checkNumbers('9.0','1.0');await shot('stats-month-en'+width);await page.keyboard.press('Escape');
  await click('#languageToggle');await page.evaluate(()=>assistantTest.theme('light'));
  await hoverStats(cell('2026-08-09'));assert.match(await tip.innerText(),/补班 · 无工作记录$/);await shot('stats-state-zh'+width);
  await hoverStats(bar);await checkNumbers('9.0','1.0');await shot('stats-month-zh'+width);
  await click('#languageToggle');await page.evaluate(()=>assistantTest.theme());
  await click('[data-view="work"]');await ready();
  await taskFilter();await page.waitForFunction(()=>document.getElementById('assistStatus').textContent.startsWith('Results'));await shot('tasks'+width);await close();
  await click('#advancedSearch');await shot('search'+width);await act('review');await page.waitForFunction(()=>document.getElementById('assistStatus').textContent.startsWith('Results'));await shot('review'+width);await close();
  await openTemplates();await shot('templates'+width);await close();
  await maintenance();await shot('health'+width);await close();
 }
 assert.deepEqual(errors,[]);console.log('PASS narrow bilingual stats tips, light/dark themes and dark English layouts');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
