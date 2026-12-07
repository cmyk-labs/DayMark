// Hours UI refinements; precision toggle later removed by user request. Synthetic memory store; shared Chrome.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const read=n=>fs.readFileSync(path.resolve(__dirname,n),'utf8');
const source=require('../tools/paths.cjs').readApplication(),out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||require('../tools/paths.cjs').outputDir(__filename));
fs.mkdirSync(out,{recursive:true});
const raw=(file,name)=>{const m=read(file).match(new RegExp('^const '+name+'\\s*=\\s*String.raw`([\\s\\S]*?)`;\\r?\\n','m'));assert.ok(m,file+' fixture');return m[1];};
const fixture=raw('persistence-regression.cjs','bridge')+raw('monthly-regression.cjs','bridge')+raw('fixed-layout-regression.cjs','extra')+raw('hours-workbench-regression.cjs','extra');
const hooks=String.raw`
window.h8={resetOverview(){hoursOverviewOpen=null;renderHours();},
 blank(kind){hw.emptyAll();if(kind==='connection')dir=null;if(kind==='permission')needsPermission=true;if(kind==='error')monthlyReadError='隔离测试：月份校验失败';if(kind==='readonly')readOnly=true;if(kind==='filter')hoursMissingOnly=true;renderHours();},
 zero(){hw.emptyAll();hours.records[now]={start:'09:00:00',end:'09:00:00',rule:hourRule()};renderHours();},
 emptyWeek(){hoursWeek=mondayOf(now);hoursDetailScope='week';hoursTab='daily';hoursMissingOnly=false;renderHours();},
 ready(){return !monthlyBusy&&!saving;},snapshot(){return hw.snapshot();},
 emptyPrecision(){return {today:document.querySelector('.today-reading>b').textContent,overview:[...document.querySelectorAll('.hours-figure>b')].map(e=>e.textContent)};}
};`;
(async()=>{const browser=await connectTestBrowser(),errors=[],observations=[];try{
 const open=async(viewport={width:1440,height:960},html=source,touch=false)=>{const p=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,timezoneId:'Asia/Shanghai'});p.on('pageerror',e=>errors.push(e.message));await p.route('https://hours-eight.test/**',r=>r.fulfill({contentType:'text/html',body:html.replace('await bootFiles();',()=>fixture+hooks)}));await p.goto('https://hours-eight.test/');await p.waitForFunction(()=>!!window.h8);await p.evaluate(()=>hw.init());await p.waitForFunction(()=>h8.ready());await p.waitForTimeout(80);return p;};
 const p=await open();const snapshot=await p.evaluate(()=>h8.snapshot());
 assert.ok(await p.locator('.hours-overview').evaluate(e=>e.open));await p.locator('.hours-overview>summary').click();
 await p.setViewportSize({width:390,height:844});await p.setViewportSize({width:1440,height:960});assert.equal(await p.locator('.hours-overview').evaluate(e=>e.open),false);
 await p.locator('.hours-overview>summary').press('Enter');await p.setViewportSize({width:1000,height:700});assert.equal(await p.locator('.hours-overview').evaluate(e=>e.open),true);
 await p.locator('[data-action="sortHours"]').click();assert.equal(await p.locator('.hours-overview').evaluate(e=>e.open),true);
 await p.locator('.hours-overview>summary').click();await p.evaluate(()=>hw.daily());assert.equal(await p.locator('.hours-overview').evaluate(e=>e.open),false);
 assert.deepEqual((await p.evaluate(()=>h8.snapshot())).entries,snapshot.entries,'UI choices must not mutate records');
 console.log('PASS: manual overview choice survives resize, keyboard, rerender and detached toggle events');
 await p.evaluate(()=>hw.history());await p.locator('.hours-overview>summary').click();let brief=await p.locator('#hoursOverviewSummary').innerText();assert.match(brief,/2026.*11.*16/);assert.match(brief,/2026年10月/);assert.doesNotMatch(brief,/本周|本月/);
 const selected=await p.evaluate(()=>hw.state());assert.equal(selected.month,'2026-11');assert.equal(selected.cardMonth,'2026-10');
 await p.evaluate(()=>hw.live());assert.equal(await p.locator('tr[data-hour-date="2026-11-24"] [data-label="下班"]').innerText(),'进行中');assert.equal(await p.locator('tr[data-hour-date="2026-11-06"] [data-label="上班"]').innerText(),'缺上班');assert.equal(await p.locator('tr[data-hour-date="2026-11-20"] [data-label="下班"]').innerText(),'缺下班');
 await p.locator('[data-action="hoursMissing"]').click();assert.equal(await p.locator('[data-action="hoursMissing"]').getAttribute('aria-pressed'),'true');assert.match(await p.locator('[data-action="hoursMissing"]').innerText(),/仅看待补卡 · 2/);assert.equal(await p.locator('tr[data-hour-date]').count(),2);assert.equal(await p.locator('tr[data-hour-date="2026-11-24"]').count(),0);await p.locator('[data-action="hoursMissing"]').click();
 console.log('PASS: historical collapsed periods are explicit; live vs missing clocks and selected filter/count are distinct');
 assert.equal(await p.locator('[data-action="hoursExact"],.hours-exact-note').count(),0);assert.doesNotMatch(source,/hoursExact|hours-exact|精确时长/);assert.equal(await p.locator('tr[data-hour-date="2026-11-05"] .hours-dur').innerText(),'7.0');assert.equal(Math.round(snapshot.entries.find(e=>e.date==='2026-11-05').worked*3600),25201,'removing precision UI must not round stored calculation');assert.equal(await p.locator('tr[data-hour-date="2026-11-24"] .hours-dur').innerText(),'1.3');assert.equal(await p.locator('tr[data-hour-date="2026-11-06"] .hours-dur').innerText(),'—');
 await p.evaluate(()=>{window.held={row:document.querySelector('tr[data-hour-date="2026-11-24"]'),summary:document.getElementById('hoursOverviewSummary'),button:document.querySelector('[data-action="sortHours"]')};held.button.focus();hw.later();});
 assert.equal(await p.locator('tr[data-hour-date="2026-11-24"] .hours-dur').innerText(),'2.3');assert.ok(await p.evaluate(()=>held.row.isConnected&&held.summary.isConnected&&document.activeElement===held.button));
 assert.equal(await p.locator('.hours-exact-note').count(),0);
 await p.locator('[data-action="setHoursTab"][data-tab="weekly"]').click();const row=p.locator('tr[data-summary-week]').first();assert.equal(await row.getAttribute('title'),null);assert.equal(await row.getAttribute('data-project-tip'),'点击查看每日明细');await row.hover();await p.waitForTimeout(430);assert.equal(await p.locator('#projectToolTip').innerText(),'点击查看每日明细');assert.match(await p.locator('#projectToolTip').getAttribute('class'),/hours-row-tip/);await p.keyboard.press('Escape');await row.focus();await row.press('Enter');assert.equal((await p.evaluate(()=>hw.state())).tab,'daily');
 assert.ok(await p.locator('[data-action="sortHours"] svg').count());assert.doesNotMatch(await p.locator('[data-action="sortHours"]').innerText(),/[↑↓]/);
 console.log('PASS: removed precision UI; decimal display and underlying seconds retained; live nodes/focus, tooltip and drilldown intact');
 await p.evaluate(()=>hw.daily());
 for(const width of [761,1000,1440,1920]){await p.setViewportSize({width,height:960});const alignment=await p.evaluate(()=>[document.querySelector('.hours-table th:nth-child(4)'),...document.querySelectorAll('tr[data-hour-date] td:nth-child(4)')].map(e=>{const range=document.createRange();range.selectNodeContents(e);const r=range.getBoundingClientRect(),b=e.getBoundingClientRect();return {align:getComputedStyle(e).textAlign,delta:(r.left+r.right-b.left-b.right)/2};}));assert.ok(alignment.every(e=>e.align==='center'&&Math.abs(e.delta)<1),JSON.stringify({width,alignment}));}
 await p.setViewportSize({width:1440,height:960});
 for(const theme of ['light','dark']){await p.evaluate(t=>hw.theme(t),theme);await p.screenshot({path:path.join(out,`desktop-${theme}.png`)});}
 await p.locator('.hours-overview>summary').click();await p.screenshot({path:path.join(out,'desktop-overview-expanded.png')});
 await p.close();
 // Mobile geometry asserts compact first-row visibility, same-row controls and zero overflow directly.
 for(const width of [320,390,760]){const viewport={width,height:844},m=await open(viewport,source,true);
  const measure=async page=>{await page.waitForTimeout(1600);await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));return page.evaluate(()=>({first:document.querySelector('tr[data-hour-date]').getBoundingClientRect().top,overflow:document.documentElement.scrollWidth>innerWidth,add:document.querySelector('.hours-records-head [data-action="addHours"]').getBoundingClientRect().top,scope:document.querySelector('.hours-scope-control').getBoundingClientRect().top}));};
  const after=await measure(m);assert.equal(after.overflow,false);assert.ok(Math.abs(after.add-after.scope)<6,'add and scope share a row');assert.ok(after.first<(width===760?620:width===390?680:710),`first row visible compactly on ${width}x844 (${after.first})`);observations.push({viewport,after});
  assert.ok(await m.locator('.hours-touch-hint').isVisible());assert.equal(await m.locator('.hours-row-edit').count(),0);
  for(const theme of ['light','dark']){await m.evaluate(t=>hw.theme(t),theme);await m.waitForTimeout(1600);await m.screenshot({path:path.join(out,`mobile-${width}-${theme}.png`),fullPage:false});}
  assert.equal(await m.locator('[data-action="hoursExact"],.hours-exact-note').count(),0);assert.equal(await m.locator('tr[data-hour-date="2026-11-05"] .hours-dur').innerText(),'7.0');assert.equal(await m.locator('tr[data-hour-date]').first().locator('td:nth-child(4)').evaluate(e=>getComputedStyle(e).textAlign),'left','mobile card layout unchanged');await m.evaluate(()=>window.scrollTo({top:180,behavior:'instant'}));const scrollBefore=await m.evaluate(()=>scrollY);await m.evaluate(()=>hw.pulse());assert.equal(await m.evaluate(()=>scrollY),scrollBefore,'live refresh retains mobile scroll');
  const current=m.locator('tr[data-hour-date="2026-11-24"]');await current.scrollIntoViewIfNeeded();const box=await current.locator('td').first().boundingBox();await m.touchscreen.tap(box.x+12,box.y+12);assert.equal(await m.locator('#dialog').isVisible(),false,'single touch must not edit');await m.waitForTimeout(80);await m.touchscreen.tap(box.x+12,box.y+12);assert.ok(await m.locator('#dialog').isVisible(),'native touch double tap opens editor');assert.equal(await m.locator('#projectToolTip').isVisible(),false);await m.locator('#dialogClose').click();
  await m.locator('.hours-overview>summary').click();await m.setViewportSize({width,height:760});assert.ok(await m.locator('.hours-overview').evaluate(e=>e.open));await m.setViewportSize({width:844,height:390});assert.ok(await m.locator('.hours-overview').evaluate(e=>e.open));assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await m.locator('tr[data-hour-date]').first().scrollIntoViewIfNeeded();await m.close();
 }
 console.log('PASS: 320/390/760 mobile first-row improvement, same-row controls, readable touch hint, actual touch double tap, rotation keeps choice');
 for(const kind of ['normal','filter','connection','permission','error','readonly']){const q=await open();await q.evaluate(k=>h8.blank(k),kind);const empty=q.locator('.hours-empty');assert.ok(await empty.isVisible());
  if(kind==='filter'){await empty.locator('[data-action="hoursShowAll"]').click();assert.equal(await q.locator('[data-action="hoursMissing"]').count(),0);}
  if(kind==='normal'){await empty.locator('[data-action="addHours"]').click();assert.ok(await q.locator('#hourDate').isVisible());await q.locator('#dialogClose').click();await q.evaluate(()=>h8.emptyWeek());await q.locator('.hours-empty [data-action="hoursEmptyCurrent"]').click();assert.equal((await q.evaluate(()=>hw.state())).month,'2026-11');}
  if(kind==='connection'||kind==='permission'){assert.match(await empty.innerText(),kind==='connection'?/尚未连接/:/重新授权/);await empty.locator('[data-action="connect"]').click();assert.ok(await q.locator('#dialog').isVisible());}
  if(kind==='error'){assert.match(await empty.innerText(),/月份校验失败/);assert.doesNotMatch(await empty.innerText(),/还没有打卡/);assert.ok(await empty.locator('[data-action="hoursStorageIssue"]').isVisible());}
  if(kind==='readonly')assert.equal(await empty.locator('[data-action="addHours"]').count(),0);
  await q.close();
 }
 const z=await open();await z.evaluate(()=>h8.zero());assert.equal(await z.locator('tr[data-hour-date] .hours-dur').innerText(),'0.0');await z.evaluate(()=>h8.blank('normal'));assert.deepEqual(await z.evaluate(()=>h8.emptyPrecision()),{today:'—',overview:['—','—','—','—']});await z.close();
 console.log('PASS: contextual empty-state actions, permission/error distinct from no data, readonly safety and actual zero vs no valid data');
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(observations,null,2));console.log('ALL CURRENT HOURS REFINEMENTS AND CENTER ALIGNMENT PASSED');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
