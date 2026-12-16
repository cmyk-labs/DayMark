// Isolated fixtures only: today marker and whole-date navigation feedback.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {connectTestBrowser}=require('../tools/test-browser.cjs');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8'),source=require('../tools/paths.cjs').readApplication();
const fixture=read('persistence-regression.cjs').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1],bridge=read('monthly-regression.cjs').match(/const bridge=String.raw`([\s\S]*?)`;\r?\n\(async/)[1];
const raw=read('year-calendar-regression.cjs').match(/const extra=String.raw`([\s\S]*?)`;\r?\nconst out/)[1],needle='hours=parseHours(JSON.stringify(hours));';assert.ok(raw.includes(needle));
const extra=raw.replace(needle,`C.ensure(data,'d:'+now).work='今天项目一';C.ensure(data,'d:'+now).project='项目A';const another=C.addRow(data,now);another.work='今天项目二';another.project='项目B';const same=C.rowsBetween(data,'2026-10-15','2026-10-15');C.merge(data,same.map(r=>r.id),'project','同日合并项目');`+needle);
const out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||require('../tools/paths.cjs').outputDir(__filename));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await connectTestBrowser();try{const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://day-highlight.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>fixture+bridge+extra+';window.redrawForTest=()=>renderAll();')}));await page.goto('https://day-highlight.test/');await page.waitForFunction(()=>!!window.yc);await page.evaluate(()=>yc.init());const before=await page.evaluate(()=>yc.all()),root=(await page.evaluate(()=>yc.state())).root;
 // Exercise the real month trim and a long smooth scroll before timing the visible flash.
 const tall=await page.addStyleTag({content:'#recordsView tr[data-date]{height:145px}'});
 await page.locator('#archive [data-month="2026-10"]').click();
 await page.waitForFunction(()=>!yc.state().busy&&yc.state().month==='2026-10');
 const waitFlash=()=>page.waitForFunction(()=>document.querySelector('#recordsView .today-row.highlight-row, #hoursTodayBar.highlight-today')?.getAnimations({subtree:true}).some(a=>a.animationName==='flash'&&a.playState==='running'),null,{timeout:4000});
 await page.locator('#sideToday').click();
 await page.waitForFunction(()=>!yc.state().busy&&yc.state().loaded.length===1&&yc.state().month==='2026-11',null,{timeout:4000});
 await waitFlash();
 const timing=await page.evaluate(async()=>{
  const row=()=>document.querySelector('#recordsView tr.today-row');
  const animation=()=>row().getAnimations({subtree:true}).find(a=>a.animationName==='flash');
  const view=document.getElementById('recordsView'),top=view.scrollTop,rect=row().getBoundingClientRect();
  const start=animation().startTime??document.timeline.currentTime;
  await new Promise(resolve=>setTimeout(resolve,350));
  window.redrawForTest();
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const resumed=animation();
  if(!resumed)return {lost:true};
  await resumed.finished;
  return {visible:rect.top>=view.getBoundingClientRect().top&&rect.bottom<=view.getBoundingClientRect().bottom,
   drift:Math.abs(view.scrollTop-top),duration:resumed.effect.getTiming().duration,shift:Math.abs(resumed.startTime-start)};
 });
 assert.ok(!timing.lost,'work flash survives a redraw');
 assert.ok(timing.visible&&timing.drift<=1,'the flash starts after scrolling stops');
 assert.equal(timing.duration,1400);assert.ok(timing.shift<60,'redraw preserves elapsed time');
 await tall.evaluate(el=>el.remove());
 for(let repeat=0;repeat<2;repeat++){
  await page.locator('#archive [data-month="2026-11"]').click();
  await page.waitForFunction(()=>!yc.state().busy&&document.querySelector('tr.today-row'));
  await waitFlash();
  assert.equal(await page.locator('tr.today-row.highlight-row').count(),2,'clicking the current month flashes every row for today');
  assert.ok(await page.locator('tr.today-row .date-cell').first().evaluate(el=>el.getAnimations().some(a=>a.animationName==='flash'&&a.playState==='running')));
 }
 for(const action of ['#sideHours','[data-action="hoursCurrentMonth"]','[data-action="hoursCurrentWeek"]','t','#mobileNav [data-view="hours"]','#mobileNav [data-view="work"]']){
  if(action.startsWith('#mobileNav'))await page.setViewportSize({width:390,height:800});
  if(action.includes('CurrentMonth'))await page.locator('[data-action="hoursPreviousMonth"]').click();
  if(action.includes('CurrentWeek')){
   await page.locator('.hours-scope-btn[data-scope="week"]').click();
   await page.locator('[data-action="hoursPreviousWeek"]').click();
  }
  if(action==='t')await page.keyboard.press('t');else await page.locator(action).click();
  await waitFlash();
  const result=await page.evaluate(async()=>{
   const target=document.querySelector('#recordsView .today-row.highlight-row, #hoursTodayBar.highlight-today');
   const animation=target.getAnimations({subtree:true}).find(a=>a.animationName==='flash');
   await animation.finished;
   return [yc.state().mode,animation.effect.getTiming().duration];
  });
  assert.deepEqual(result,[action.toLowerCase().includes('hours')?'hours':'month',1400],action);
 }
 await page.setViewportSize({width:1440,height:960});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('#sideToday').click();
 await page.waitForFunction(()=>{const row=document.querySelector('tr.today-row'),view=document.getElementById('recordsView');return row&&row.getBoundingClientRect().top<view.getBoundingClientRect().bottom;});
 assert.equal(await page.locator('tr.today-row').first().evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.animationName==='flash')),false);
 await page.emulateMedia({reducedMotion:'no-preference'});
 console.log('PASS: Work, Hours, keyboard and mobile today navigation share a full 1.4s flash; redraw and reduced motion covered');
 for(const width of [1440,390]){await page.setViewportSize({width,height:960});for(const theme of ['light','dark']){await page.evaluate(t=>yc.theme(t),theme);await page.evaluate(()=>yc.year());await page.waitForFunction(()=>!yc.state().busy&&!yc.facts());const today=page.locator('[data-year-date="2026-11-13"]');const style=await today.evaluate(e=>({dot:getComputedStyle(e,'::after').content,outline:getComputedStyle(e).outlineWidth,background:getComputedStyle(e).backgroundColor,current:e.getAttribute('aria-current'),tip:e.dataset.projectTip,state:e.dataset.state}));assert.equal(style.dot,'none');assert.equal(style.outline,'1px');assert.notEqual(style.background,'rgba(0, 0, 0, 0)');assert.equal(style.current,'date');assert.equal(style.state,'work');assert.match(style.tip,/实际工作/);
 assert.notEqual(await page.locator('[data-year-date="2026-10-09"]').evaluate(e=>getComputedStyle(e,'::after').content),'none','other day retains solid dot');assert.notEqual(await page.locator('[data-year-date="2026-10-13"]').evaluate(e=>getComputedStyle(e,'::after').content),'none','other day retains hollow dot');
 for(const state of ['work','overtime','rest','leave','review','vacation','holiday','pending','none']){await today.evaluate((e,state)=>{e.dataset.state=state;e.classList.add('is-hollow');},state);assert.equal(await today.evaluate(e=>getComputedStyle(e,'::after').content),'none',state+' today');}await page.evaluate(()=>yc.year());await page.waitForFunction(()=>!yc.state().busy&&!yc.facts());await today.scrollIntoViewIfNeeded();await page.mouse.move(5,5);await page.locator('.month-preview[data-month="2026-11"]').screenshot({path:path.join(out,'today-'+width+'-'+theme+'.png'),animations:'disabled'});
 for(const [date,count]of [['2026-10-15',2],['2026-11-13',2],['2026-10-23',1],['2026-10-24',1],['2026-12-15',1]]){
  await page.evaluate(()=>yc.year());await page.waitForFunction(()=>!yc.state().busy);await page.locator('[data-year-date="'+date+'"]').click();await page.waitForFunction(d=>!!document.querySelector('tr[data-date="'+d+'"].highlight-row'),date);
  const rows=await page.locator('#recordsView tr.highlight-row').evaluateAll(es=>es.map(e=>({date:e.dataset.date,cells:[...e.cells].map(c=>({col:c.dataset.col||'date',span:c.rowSpan,end:e.parentElement.rows[e.sectionRowIndex+c.rowSpan-1]?.dataset.date,animation:getComputedStyle(c).animationName,duration:getComputedStyle(c).animationDuration,iterations:getComputedStyle(c).animationIterationCount}))})));assert.equal(rows.length,count);for(const r of rows){assert.equal(r.date,date);for(const c of r.cells){if(c.end!==date)assert.equal(c.animation,'none','cross-date shared cell must not flash');else{assert.equal(c.animation,'flash');assert.equal(c.duration,'1.4s');assert.equal(c.iterations,'1');}}}
  if(width===1440&&date==='2026-10-15'){assert.ok(rows.some(r=>r.cells.some(c=>c.col==='project'&&c.span===2&&c.animation==='flash')),'same-day merged cell still flashes');await page.screenshot({path:path.join(out,'two-projects-'+theme+'.png')});}
  if(width===1440&&date==='2026-10-23')assert.ok(rows[0].cells.some(c=>c.col==='work'&&c.end==='2026-10-26'&&c.animation==='none'));
 }
 await page.waitForTimeout(1500);assert.equal(await page.locator('#recordsView').evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0,'one-shot feedback ends');console.log('PASS: today no dot, other dots retained; all same-date rows flash once; cross-date cells excluded at '+width+' / '+theme);
 }}
 const after=await page.evaluate(()=>yc.all());assert.deepEqual(after.data.records,before.data.records);assert.deepEqual(after.data.merges,before.data.merges);assert.deepEqual(after.hours,before.hours);assert.equal((await page.evaluate(()=>yc.state())).root,root);assert.deepEqual(errors,[]);console.log('PASS: clean navigation does not commit or change records, merges, hours');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
