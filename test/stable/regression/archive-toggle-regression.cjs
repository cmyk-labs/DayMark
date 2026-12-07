'use strict';
// Synthetic monthly store only; exercises the real archive renderer and button handlers.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const base=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const fixture=String.raw`
 testFolder=new MemoryDirectory(PROJECT);
 const sample=C.make('2024-11-13');sample.datasetId='archive-toggle-synthetic';sample.archiveYears=[2027];
 sample.records=['2024-11-13','2025-11-13','2026-11-13'].map(date=>({...C.dayRow(date),project:'Demo',work:'Synthetic archive navigation'}));
 const h=emptyHours();h.settings.autoStart=false;h.settings.autoEnd=false;
 await M.Store.migrate(testFolder,{data:sample,hours:h,calendar:{version:1,years:{},marks:{},flags:{autoMergedProjects:true}},catalog:emptyCatalog()},monthlyHooks(),{layout:'en'});
 await activateMonthly(testFolder,'Synthetic');writeLog=[];
 const originalMonth=monthly.month.bind(monthly),normalYears=C.archiveYears;let monthCalls=0;
 monthly.month=async(...args)=>{monthCalls++;return originalMonth(...args);};
 const recordRoot=$('recordsView'),recordChild=recordRoot.firstElementChild;
 const filler=document.createElement('div');filler.style.cssText='height:1800px;flex-shrink:0';recordRoot.appendChild(filler);recordRoot.scrollTop=60;
 window.archiveTest={
  state(){return JSON.stringify({data,hours,calendar,catalog,dirty,auxState,writes:writeLog,viewMode,viewMonth,viewYear,loaded:[...monthlyLoaded],reads:monthly.reads,monthCalls,scroll:recordRoot.scrollTop,sameContent:recordRoot.firstElementChild===recordChild});},
  ui(){const b=$('collapseYears');return{years:C.archiveYears(data,now),open:[...document.querySelectorAll('.year-disclosure[aria-expanded="true"]')].map(e=>e.dataset.expandYear),title:b.title,aria:b.getAttribute('aria-label'),expanded:b.getAttribute('aria-expanded'),controls:b.getAttribute('aria-controls'),disabled:b.disabled,rotation:b.querySelector('svg').style.transform};},
  stale(){yearsOpen=new Set(['2099']);renderNav();},
  empty(value){C.archiveYears=value?()=>[]:normalYears;renderNav();}
 };
`;
const html=P.readApplication().replace('await bootFiles();',()=>base+fixture);
(async()=>{const browser=await connectTestBrowser(),errors=[],checks=[],out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||P.outputDir(__filename));fs.mkdirSync(out,{recursive:true});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});page.on('pageerror',e=>errors.push(e.message));await page.route('https://archive-toggle.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await page.clock.setFixedTime(new Date('2026-11-13T18:30:00+08:00'));await page.goto('https://archive-toggle.test/');await page.waitForFunction(()=>!!window.archiveTest);
 const before=await page.evaluate(()=>archiveTest.state()),button=page.locator('#collapseYears');assert.ok(JSON.parse(before).scroll>0,'fixture must exercise a scrolled main content area');
 const check=async(name,open,locale='zh-CN')=>{const s=await page.evaluate(()=>archiveTest.ui());assert.deepEqual([...s.open].sort(),[...open].sort(),name);const label=locale==='en'?(open.length?'Collapse all years':'Expand all years'):(open.length?'收起全部年份':'展开全部年份');assert.equal(s.title,label,name);assert.equal(s.aria,label,name);assert.equal(s.expanded,String(!!open.length),name);assert.equal(s.controls,'archive',name);assert.equal(s.rotation,open.length?'rotate(0deg)':'rotate(180deg)',name);assert.equal(await page.evaluate(()=>archiveTest.state()),before,name+' must not navigate, scroll, rebuild content, write data, or load month bodies');checks.push(name);return s;};
 const years=(await check('initial partial state',['2026'])).years;assert.deepEqual([...years].sort(),['2024','2025','2026','2027']);
 await button.click();await check('collapse all',[]);assert.ok(await button.evaluate(e=>e===document.activeElement),'button keeps focus');await page.locator('.sidebar').screenshot({path:path.join(out,'all-collapsed.png')});
 await page.locator('#languageToggle').click();await check('closed state translated in place',[],'en');
 await button.focus();await page.keyboard.press('Enter');await check('keyboard expands every year',years,'en');await page.locator('.sidebar').screenshot({path:path.join(out,'all-expanded-en.png')});
 await page.locator('[data-expand-year="2024"]').click();await check('manual partial close updates bulk action',years.filter(y=>y!=='2024'),'en');
 for(const year of years.filter(y=>y!=='2024'))await page.locator('[data-expand-year="'+year+'"]').click();await check('last manual close changes direction',[],'en');
 await page.locator('[data-expand-year="2025"]').click();await check('manual open changes direction',['2025'],'en');
 await page.locator('#languageToggle').click();await check('open state translated in place',['2025']);
 await button.focus();await page.keyboard.press('Space');await check('keyboard collapses partial state',[]);
 await button.click();await check('pointer expands all',years);
 await page.evaluate(()=>archiveTest.stale());await check('stale hidden year does not determine action',[]);
 await button.click();await check('expansion uses current archive years',years);
 await page.evaluate(()=>archiveTest.empty(true));const empty=await check('no available years',[]);assert.equal(empty.disabled,true);
 await page.evaluate(()=>archiveTest.empty(false));assert.equal((await check('available years restored',years)).disabled,false);
 await button.click();await check('repeat collapse',[]);await button.click();await check('repeat expand',years);
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors,scope:'Real UI with synthetic memory directory; no business handles'},null,2));console.log('PASS: '+checks.length+' archive toggle checks; no navigation, scrolling, writes or month-body loads');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
