const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const root=path.join(__dirname,'../../..'),source=require('../tools/paths.cjs').readApplication();
const sample=require('../fixtures/ui-records.cjs')();
const bridge=String.raw`
scheduleSave=()=>{};cache=()=>{};saveHours=()=>{};saveCalendar=()=>{};saveProjects=()=>{};ensureYear=async()=>{};maybeAutoStart=()=>{};maybeAutoEnd=()=>{};
data=C.validate(SAMPLE);now='2026-11-19';viewMonth='2026-11';viewYear='2026';dir={name:MAIN};folder=null;calendar=emptyAux('calendar');hours=emptyHours();hours.settings.autoStart=false;hours.settings.autoEnd=false;catalog={version:1,projects:{}};renderAll();
const snapshot=label=>({label,y:scrollY,height:document.documentElement.scrollHeight,cellTop:findCell('d:2026-11-19','work')?.getBoundingClientRect().top,editing:inlineEdit?.id,selection:[...selection.ids]});
window.scrollTest={snapshot,reset(){stopEdit();clearSelection();},data:()=>C.clone(data)};
`.replace('SAMPLE',JSON.stringify(sample));
(async()=>{const browser=await connectTestBrowser();try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-11-19T18:30:00+08:00'));
 await page.route('https://scroll.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',bridge)}));await page.goto('https://scroll.test/');await page.waitForFunction(()=>!!window.scrollTest);
 for(const width of [1440,1920]){
  await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTest.reset());await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(100);
  const cell=page.locator('[data-row="d:2026-11-19"][data-col="work"]');await cell.scrollIntoViewIfNeeded();
  const before=await page.evaluate(()=>scrollTest.snapshot('before double click')),original=await page.evaluate(()=>scrollTest.data());
  await cell.dblclick({position:{x:90,y:45}});await page.waitForTimeout(100);
  const after=await page.evaluate(()=>scrollTest.snapshot('after double click'));
  assert.equal(after.editing,'d:2026-11-19');assert.deepEqual(after.selection,['d:2026-11-19']);
  assert.ok(Math.abs(after.y-before.y)<=2,'double click keeps scroll position at width '+width);
  assert.ok(Math.abs(after.cellTop-before.cellTop)<=2,'edited row stays in place at width '+width);
  assert.deepEqual(await page.evaluate(()=>scrollTest.data()),original,'opening editor does not alter data');
  await page.evaluate(()=>scrollTest.reset());await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await cell.click({position:{x:90,y:45}});
  const beforeKey=await page.evaluate(()=>scrollTest.snapshot('before F2'));await page.keyboard.press('F2');await page.waitForTimeout(50);const afterKey=await page.evaluate(()=>scrollTest.snapshot('after F2'));
  assert.equal(afterKey.editing,'d:2026-11-19');assert.ok(Math.abs(afterKey.y-beforeKey.y)<=2,'F2 keeps scroll position');
  console.log('PASS: double-click and F2 preserve viewport, selected row and data at width '+width);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
