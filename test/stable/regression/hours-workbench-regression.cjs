// Isolated in-memory monthly store; never opens the formal business directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const root=path.resolve(__dirname,'../../..'),read=n=>fs.readFileSync(path.resolve(root,n),'utf8');
const source=require('../tools/paths.cjs').readApplication();
const fixture=read('test/stable/regression/persistence-regression.cjs').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const bridge=read('test/stable/regression/monthly-regression.cjs').match(/const bridge=String.raw`([\s\S]*?)`;\r?\n\(async/)[1];
const layout=read('test/stable/regression/fixed-layout-regression.cjs').match(/const extra=String.raw`([\s\S]*?)`;\r?\n\(async/)[1];
const out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||require('../tools/paths.cjs').outputDir(__filename));fs.mkdirSync(out,{recursive:true});
const extra=String.raw`
let testClock='10:15:00',testDownload=null;clockNow=()=>testClock;checkDay=()=>{};
download=(bytes,name,type)=>{testDownload={bytes:Array.from(bytes),name,type};};
window.hw={async init(){await mt.setup();layoutTest.seed();
 hours.records['2026-11-20'].end='';hours.records['2026-11-20'].endDate='';
 hours.records['2026-11-05'].start='09:00:01';hours.records['2026-11-05'].end='18:00:02';
 hours.records['2026-11-06'].start='';
 hours.records['2026-10-31']={start:'22:00:00',end:'06:00:00',endDate:'2026-11-01',endSource:'manual',rule:{standardHours:8,lunchStart:'00:00',lunchEnd:'01:00'}};
 await mt.migrate();now='2026-11-24';hoursMonth='2026-11';hoursCardMonth='';hoursCardWeek='';showHours();},
 snapshot(){return {entries:allHourEntries(),weeks:allWeeklySummaries(),months:allMonthlySummaries(),selection:hoursExportSelection('all')};},
 state(){return {tab:hoursTab,scope:hoursDetailScope,month:hoursMonth,week:hoursWeek,cardMonth:activeCardMonth(),cardWeek:activeCardWeek(),settings:C.clone(hours.settings),record:C.clone(hours.records['2026-11-24']||{}),rule:recordRule('2026-11-24'),worked:hourEntry('2026-11-24').worked,error:storageError()};},
 daily(){hoursTab='daily';hoursDetailScope='month';hoursMonth='2026-11';hoursMissingOnly=false;renderHours();},
 history(){hoursOverviewOpen=true;hoursCardMonth='2026-10';hoursCardWeek='2026-11-16';this.daily();},
 theme(t){applyTheme(t,false);},pulse(){monthlyHourMemo=null;refreshHoursLive();},
 live(){hours.records[now]={start:'09:00:00',end:'',rule:hourRule()};testClock='10:15:00';monthlyHourMemo=null;this.daily();},
 later(){testClock='11:15:00';this.pulse();},
 clock(t){testClock=t;},emptyToday(){delete hours.records[now];monthlyHourMemo=null;this.daily();},
 emptyAll(){monthly=null;hours.records={};hoursOverviewOpen=null;hoursCardMonth='';hoursCardWeek='';this.daily();renderAll();},
 readonly(value){readOnly=value;renderHours();},lastDownload(){return testDownload;},openOverview(){hoursOverviewOpen=true;renderHours();}
};`;
function unzip(buf){const out={};let p=0;while(buf.readUInt32LE(p)===0x04034b50){const method=buf.readUInt16LE(p+8),size=buf.readUInt32LE(p+18),nameLen=buf.readUInt16LE(p+26),extraLen=buf.readUInt16LE(p+28),name=buf.subarray(p+30,p+30+nameLen).toString(),start=p+30+nameLen+extraLen;assert.equal(method,0);out[name]=buf.subarray(start,start+size).toString();p=start+size;if(p+4>buf.length)break;}return out;}
(async()=>{const browser=await connectTestBrowser();try{
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://hours-workbench.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>fixture+bridge+layout+extra)}));
 await page.goto('https://hours-workbench.test/');await page.waitForFunction(()=>!!window.hw);await page.evaluate(()=>hw.init());await page.waitForTimeout(350);
 const snapshot=await page.evaluate(()=>hw.snapshot());fs.writeFileSync(path.join(out,'calculation-snapshot.json'),JSON.stringify(snapshot,null,2));
 assert.equal(snapshot.entries.find(r=>r.date==='2026-10-31').worked,7,'overnight lunch overlap');
 assert.equal(Math.round(snapshot.entries.find(r=>r.date==='2026-11-05').worked*3600),25201,'integer-second accumulation');
 assert.equal(snapshot.entries.find(r=>r.date==='2026-11-06').worked,null,'missing start is not zero work');
 if(process.env.WORKLOG_HOURS_CALC_ONLY){console.log('PASS: calculation snapshot captured');return;}
 const shot=async name=>{await page.waitForTimeout(220);await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});};
 const save=()=>page.locator('#dialogFooter').getByRole('button',{name:'保存',exact:true}).click();
 const close=()=>page.locator('#dialogClose').click();
 assert.equal(await page.locator('#hoursTodayBar .primary').count(),0,'ended shift has no primary punch button');
 assert.equal(await page.locator('[data-hour-date] .hours-row-edit').count(),0);
 assert.equal(await page.locator('tr[data-hour-date][data-project-tip="可以双击修改"]').count(),24);
 assert.equal(await page.locator('tr[data-hour-date][title]').count(),0,'no duplicate native tooltip');
 const colors=await page.evaluate(()=>{const probe=document.createElement('span');document.querySelector('#hoursSummary').append(probe);probe.style.color='var(--text)';const text=getComputedStyle(probe).color;probe.style.color='var(--primary-ink)';const blue=getComputedStyle(probe).color;probe.style.background='var(--surface-2)';const neutral=getComputedStyle(probe).backgroundColor;probe.remove();return {neutral,tiles:[...document.querySelectorAll('#hoursSummary .hours-stat')].map(e=>getComputedStyle(e).backgroundColor),numbers:[...document.querySelectorAll('.hours-figure b')].map(e=>getComputedStyle(e).color),text,blue,action:getComputedStyle(document.querySelector('.hours-card-nav .text-button')).color};});
 assert.deepEqual(colors.tiles,Array(4).fill(colors.neutral),'both periods use the same neutral surface for total hours and overtime');
 assert.ok(colors.numbers.every(c=>c===colors.text));assert.notEqual(colors.action,colors.blue);
 await shot('daily-1440-light');
 const groups=await page.evaluate(()=>({top:document.querySelector('.hours-view-row').getBoundingClientRect().bottom,filter:document.querySelector('.hours-filter-row').getBoundingClientRect().top}));assert.ok(groups.filter>=groups.top);
 assert.equal(await page.locator('#hoursPageGuide').count(),1);assert.equal(await page.locator('#hoursSummary [data-action="hoursGuide"]').count(),0);
 await page.locator('#hoursPageGuide').click();assert.match(await page.locator('#dialogBody').innerText(),/独立浏览/);assert.match(await page.locator('#dialogBody').innerText(),/鼠标停留在行上/);await close();
 console.log('PASS: two-row controls, ended-shift action level, row hover hint without pencils and shared guide');
 await page.evaluate(()=>hw.history());let state=await page.evaluate(()=>hw.state());assert.equal(state.month,'2026-11');assert.equal(state.cardMonth,'2026-10');
 assert.match(await page.locator('#hoursMonthSummary').innerText(),/明细范围：2026年11月/);await shot('history-independent');
 await page.locator('[data-action="drillCardMonth"]').click();state=await page.evaluate(()=>hw.state());assert.equal(state.month,'2026-10');assert.equal(state.scope,'month');assert.equal(state.cardWeek,'2026-11-16');
 await page.locator('[data-action="drillCardWeek"]').click();state=await page.evaluate(()=>hw.state());assert.equal(state.week,'2026-11-16');assert.equal(state.scope,'week');
 await page.evaluate(()=>hw.daily());await page.locator('[data-action="hoursMissing"]').click();assert.equal(await page.locator('tr[data-hour-date]').count(),2);assert.match(await page.locator('#hoursMonthSummary').innerText(),/统计含该周期全部记录/);await page.locator('[data-action="hoursMissing"]').click();
 console.log('PASS: independent overview ranges, explicit drilldown and pending-only denominator hint');
 for(const tab of ['weekly','monthly']){await page.locator('[data-action="setHoursTab"][data-tab="'+tab+'"]').click();assert.equal(await page.locator('#hoursYear').count(),0);assert.ok(await page.locator('#hoursSummaryYear').isVisible());await page.selectOption('#hoursSummaryYear','2025');assert.ok(await page.locator('tr[data-summary-'+(tab==='weekly'?'week':'month')+']').count()>0);await page.selectOption('#hoursSummaryYear','');await shot(tab+'-1440');}
 await page.locator('#exportExcel').click();await page.locator('input[name="hoursExportType"][value="workbook"]').check();await page.locator('input[name="hoursExportScope"][value="all"]').check();await page.locator('#dialogFooter').getByRole('button',{name:'导出',exact:true}).click();
 let dl=await page.evaluate(()=>hw.lastDownload()),files=unzip(Buffer.from(dl.bytes));assert.match(dl.name,/工时综合报表/);assert.match(files['xl/workbook.xml'],/打卡明细[\s\S]*按周汇总[\s\S]*按月汇总/);assert.match(files['xl/worksheets/sheet1.xml'],/次日 06:00/);assert.match(files['xl/worksheets/sheet3.xml'],/2026年10月/);
 console.log('PASS: summary year filters and real three-sheet XLSX export');
 await page.evaluate(()=>hw.daily());const row=page.locator('tr[data-hour-date="2026-11-24"]');
 await page.mouse.move(0,0);await row.hover();await page.waitForTimeout(180);assert.equal(await page.locator('#projectToolTip').isVisible(),false,'hint waits for dwell');await page.waitForTimeout(250);assert.equal(await page.locator('#projectToolTip').innerText(),'可以双击修改');assert.ok(await page.locator('#projectToolTip').isVisible());await shot('row-hover');
 await page.evaluate(()=>hw.pulse());assert.ok(await page.locator('#projectToolTip').isVisible());assert.match(await row.getAttribute('aria-describedby'),/projectToolTip/);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#projectToolTip').isVisible(),false);await page.mouse.move(0,0);await row.hover();await page.waitForTimeout(400);await page.mouse.move(0,0);await page.waitForTimeout(160);assert.equal(await page.locator('#projectToolTip').isVisible(),false,'leaving row dismisses hint');
 await row.click();assert.equal(await page.locator('#dialog').isVisible(),false,'single click does not edit');
 await row.locator('td').first().dblclick();assert.ok(await page.locator('#dialog.hours-dialog').isVisible());await page.locator('#hourEnd').fill('19:00');await save();await page.evaluate(()=>mt.commit());
 state=await page.evaluate(()=>hw.state());assert.equal(state.record.end,'19:00:00');assert.equal(state.worked,8);
 await page.evaluate(()=>mt.undo());await page.waitForFunction(()=>hw.state().record.end==='18:00:00');await page.evaluate(()=>mt.commit());
 await row.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#hourStart').inputValue(),'09:00');await close();
 await row.locator('td').first().dblclick();assert.ok(await page.locator('#hourEnd').isVisible());await close();
 await page.locator('#hoursPageGuide').focus();await page.keyboard.press('Tab');await row.focus();await page.waitForTimeout(220);assert.ok(await page.locator('#projectToolTip').isVisible());assert.equal(await page.locator('#projectToolTip').innerText(),'可以双击修改');await page.keyboard.press('Escape');
 console.log('PASS: row dwell / keyboard hint / dismissal / live refresh; double-click and row Enter share editor; save and monthly undo');
 const original=await page.evaluate(()=>hw.state());await page.locator('#hoursPageSettings').click();
 assert.ok(await page.getByText('已有记录保留原午休和标准工时规则。',{exact:true}).isVisible());assert.equal(await page.locator('.hours-rule-details').getAttribute('open'),null);
 const from=await page.locator('#autoStartFrom').inputValue();await page.locator('#autoStart').uncheck();assert.ok(await page.locator('#autoStartFrom').isDisabled());await page.locator('#autoStart').check();assert.equal(await page.locator('#autoStartFrom').inputValue(),from);
 await page.locator('#standardHours').fill('6');await page.locator('#lunchStart').fill('12:30');await shot('settings-light');await save();await page.evaluate(()=>mt.commit());
 state=await page.evaluate(()=>hw.state());assert.equal(state.settings.standardHours,6);assert.deepEqual(state.rule,original.rule);assert.equal(state.worked,original.worked);
 await page.evaluate(()=>mt.undo());await page.waitForFunction(v=>hw.state().settings.standardHours===v,original.settings.standardHours);await page.evaluate(()=>mt.commit());
 await page.locator('#hoursPageSettings').click();await page.locator('#standardHours').fill('5');await page.evaluate(()=>hw.readonly(true));await save();assert.ok(await page.locator('#dialog').isVisible());assert.equal(await page.locator('#standardHours').inputValue(),'5');assert.equal((await page.evaluate(()=>hw.state())).settings.standardHours,original.settings.standardHours);await page.evaluate(()=>hw.readonly(false));await close();
 console.log('PASS: settings retain disabled range values, expose history notice, preserve frozen historical rules and keep input when save is refused');
 await page.evaluate(()=>hw.live());await page.evaluate(()=>hw.openOverview());
 await page.evaluate(()=>{window.retained={buttons:[...document.querySelectorAll('#hoursTodayBar button,#hoursSummary button,tr[data-hour-date="2026-11-24"] button')],row:document.querySelector('tr[data-hour-date="2026-11-24"]'),text:document.getElementById('hoursTodayBar').textContent,scroll:document.querySelector('.hours-table-wrap').scrollTop};retained.buttons[0].focus();});
 await page.evaluate(()=>hw.later());const pulse=await page.evaluate(()=>({same:retained.buttons.every(b=>b.isConnected),focused:document.activeElement===retained.buttons[0],sameRow:retained.row===document.querySelector('tr[data-hour-date="2026-11-24"]'),changed:retained.text!==document.getElementById('hoursTodayBar').textContent,scroll:document.querySelector('.hours-table-wrap').scrollTop===retained.scroll,value:document.querySelector('tr[data-hour-date="2026-11-24"] .hours-dur').textContent}));
 assert.deepEqual(pulse,{same:true,focused:true,sameRow:true,changed:true,scroll:true,value:'2.3'});
 const tipButton=page.locator('[data-action="cardPrevMonth"]');await tipButton.hover();await page.waitForTimeout(400);assert.ok(await page.locator('#projectToolTip').isVisible());await page.evaluate(()=>hw.pulse());assert.ok(await page.locator('#projectToolTip').isVisible());assert.match(await tipButton.getAttribute('aria-describedby'),/projectToolTip/);
 await page.locator('#hoursTodayBar [data-action="editHours"]').click();await page.locator('#hourEnd').fill('17:42');await page.evaluate(()=>hw.pulse());assert.equal(await page.locator('#hourEnd').inputValue(),'17:42');await close();
 for(const tab of ['weekly','monthly']){await page.locator('[data-action="setHoursTab"][data-tab="'+tab+'"]').click();const result=await page.evaluate(tab=>{hw.clock('14:15:00');hw.pulse();const selector=tab==='weekly'?'tr[data-summary-week="2026-11-23"]':'tr[data-summary-month="2026-11"]',row=document.querySelector(selector),cells=[...row.children],text=row.textContent;row.focus();hw.clock('15:15:00');hw.pulse();return {same:row===document.querySelector(selector)&&cells.every(c=>c.isConnected),changed:text!==row.textContent,focus:document.activeElement===row};},tab);assert.deepEqual(result,{same:true,changed:true,focus:true});}
 await page.evaluate(()=>hw.emptyToday());assert.equal(await page.locator('#hoursTodayBar .primary').getAttribute('data-action'),'hoursPunchIn');await page.locator('#hoursTodayBar [data-action="hoursPunchIn"]').click();assert.equal(await page.locator('#hoursTodayBar .primary').getAttribute('data-action'),'hoursPunchOut');await page.evaluate(()=>hw.clock('18:00:00'));await page.locator('#hoursTodayBar [data-action="hoursPunchOut"]').click();assert.equal(await page.locator('#hoursTodayBar .primary').count(),0);await page.evaluate(()=>mt.commit());
 fs.writeFileSync(path.join(out,'live-refresh.json'),JSON.stringify(pulse,null,2));
 console.log('PASS: real-time values update without replacing buttons/row or disturbing focus, tooltip, scroll and open editor; punch state transitions');
 for(const viewport of [{width:1440,height:960},{width:1000,height:800},{width:390,height:844},{width:320,height:700},{width:1440,height:560}]){
  await page.setViewportSize(viewport);await page.evaluate(()=>hw.daily());
  for(const theme of ['light','dark']){await page.evaluate(t=>hw.theme(t),theme);await page.waitForTimeout(150);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no page overflow '+JSON.stringify(viewport));
   const pairs=await page.locator('.hours-step-pair:visible').evaluateAll(es=>es.map(e=>{const [a,b]=[...e.children].map(n=>n.getBoundingClientRect());return Math.abs(a.top-b.top)<1&&a.right<=b.left+1;}));assert.ok(pairs.every(Boolean),'paired arrows never split');
   await shot('daily-'+viewport.width+'x'+viewport.height+'-'+theme);
   await page.locator('[data-action="setHoursDetailScope"][data-scope="week"]').click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot('week-range-'+viewport.width+'-'+theme);
   await page.evaluate(()=>hw.daily());
   if(viewport.width<=390){const first=page.locator('tr[data-hour-date]').first();await first.scrollIntoViewIfNeeded();const separate=await first.evaluate(r=>{const d=r.querySelector('.hours-date>b').getBoundingClientRect(),a=r.querySelector('td:last-child').getBoundingClientRect();return d.right<=a.left;});assert.ok(separate,'mobile date and type must not overlap');await shot('mobile-rows-'+viewport.width+'-'+theme);await first.locator('td').first().dblclick();assert.ok(await page.locator('#hourStart').isVisible());await shot('mobile-editor-'+viewport.width+'-'+theme);await close();}
  }
  if(viewport.width<=390){await page.evaluate(()=>hw.openOverview());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.ok(await page.locator('.hours-period-heading').evaluateAll(es=>es.every(e=>e.clientWidth>=126&&e.clientHeight<65)),'overview heading must not collapse to a vertical column');await shot('overview-'+viewport.width+'-dark');}
  await page.locator('#hoursPageSettings').click();assert.ok(await page.locator('#dialogFooter').getByRole('button',{name:'保存',exact:true}).isVisible());assert.ok(await page.evaluate(()=>{const r=document.getElementById('dialog').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1;}));await shot('settings-'+viewport.width+'x'+viewport.height);await close();
 }
 console.log('PASS: 1440 / 1000 / 390 / 320, low-height, light/dark, grouped arrows, mobile overview and bounded settings dialog');
 await page.setViewportSize({width:1440,height:960});await page.evaluate(()=>{hw.theme('light');hw.readonly(true);});assert.equal(await page.locator('.hours-row-edit').count(),0);assert.ok(await page.locator('[data-action="addHours"]').isDisabled());assert.equal(await page.locator('tr[data-hour-date]').first().getAttribute('data-project-tip'),'当前只读，无法修改');await page.locator('tr[data-hour-date]').first().dblclick();assert.equal(await page.locator('#dialog').isVisible(),false,'read-only double-click still blocked');await page.evaluate(()=>hw.readonly(false));
 await page.evaluate(()=>hw.emptyAll());assert.equal(await page.locator('tr[data-hour-date]').count(),0);assert.ok(await page.locator('.hours-records .empty').isVisible());assert.match(await page.locator('#hoursTodayBar').innerText(),/未打卡/);assert.equal(await page.locator('#hoursTodayBar .today-reading>b').textContent(),'—');await shot('empty-state');
 await page.locator('#sideHours').click();await page.waitForFunction(()=>{const r=document.getElementById('hoursTodayBar').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;});assert.equal(await page.locator('tr[data-hour-date]').count(),0);
 await page.waitForFunction(()=>document.querySelector('#hoursTodayBar.highlight-today')?.getAnimations().some(a=>a.animationName==='flash'&&a.effect.getTiming().duration===1400),null,{timeout:4000});
 await page.locator('#exportExcel').click();assert.ok(await page.locator('#dialogFooter .primary').isDisabled());await close();
 await page.locator('#sideProjects').click();assert.ok(await page.locator('body').evaluate(b=>b.classList.contains('is-projects')));await page.locator('#punchIn').click();assert.ok(await page.locator('body').evaluate(b=>b.classList.contains('is-projects')));const firstStart=(await page.evaluate(()=>hw.state())).record.start;assert.equal(firstStart,'18:00:00');await page.locator('#punchIn').click();assert.equal((await page.evaluate(()=>hw.state())).record.start,firstStart);await page.locator('#punchOut').click();assert.equal((await page.evaluate(()=>hw.state())).record.end,'18:00:00');assert.ok(await page.locator('body').evaluate(b=>b.classList.contains('is-projects')));
 console.log('PASS: migrated empty-today navigation, empty export disabled, sidebar punches do not switch views or overwrite existing start');
 console.log('PASS: read-only controls and empty-state placeholders');assert.deepEqual(errors,[]);console.log('ALL HOURS WORKBENCH CHECKS PASSED');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
