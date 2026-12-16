// Sidebar/mobile help: isolated memory fixture, no formal business directory writes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {connectTestBrowser}=require('../tools/test-browser.cjs');
const root=path.resolve(__dirname,'../../..'),read=n=>fs.readFileSync(path.resolve(root,n),'utf8'),source=require('../tools/paths.cjs').readApplication();
const fixture=read('test/stable/regression/persistence-regression.cjs').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1],bridge=read('test/stable/regression/monthly-regression.cjs').match(/const bridge=String.raw`([\s\S]*?)`;\r?\n\(async/)[1],layout=read('test/stable/regression/fixed-layout-regression.cjs').match(/const extra=String.raw`([\s\S]*?)`;\r?\n\(async/)[1],hours=read('test/stable/regression/hours-workbench-regression.cjs').match(/^const extra=String.raw`([\s\S]*?)`;/m)[1],dialogs=read('test/stable/regression/hours-dialog-regression.cjs').match(/^const extra=String.raw`([\s\S]*?)`;/m)[1];
const out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||require('../tools/paths.cjs').outputDir(__filename));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await connectTestBrowser();try{
 const errors=[],measurements=[];const make=async(html)=>{const p=await browser.newPage({viewport:{width:1440,height:960}});p.on('pageerror',e=>errors.push(e.message));await p.route('https://sidebar-help.test/**',r=>r.fulfill({contentType:'text/html',body:html.replace('await bootFiles();',()=>fixture+bridge+layout+hours+dialogs)}));await p.goto('https://sidebar-help.test/');await p.waitForFunction(()=>!!window.hd);return p;};
 const page=await make(source);await page.evaluate(()=>{window.helpLanguageButton=document.getElementById('languageToggle');window.helpLanguageFooter=document.querySelector('.sidebar-foot');});
 const content=async p=>{await p.locator('#help').click();const html=await p.locator('.help-doc').innerHTML();await p.locator('#dialogClose').click();return html;};
 const legacy=await content(page);await page.evaluate(()=>hw.init());const monthly=await content(page);assert.notEqual(legacy,monthly,'both storage-specific help branches exercised');
 const version=await page.locator('meta[name="daymark-version"]').getAttribute('content'),releaseDate=await page.locator('meta[name="daymark-release-date"]').getAttribute('content');assert.match(version,/^v\d+\.\d+\.\d+$/);assert.match(releaseDate,/^\d{4}-\d{2}-\d{2}$/);
 const cleanHelp=async()=>{assert.equal(await page.locator('#dialogLanguageToggle').count(),0,'help has no language button node');assert.equal(await page.locator('[data-language-toggle],.language-toggle').count(),1);assert.equal(await page.locator('.page-heading [data-language-toggle]').count(),0);assert.equal(await page.locator('#languageToggle').evaluate(el=>el===window.helpLanguageButton&&el.parentElement===window.helpLanguageFooter&&el.parentElement===document.querySelector('.sidebar-foot')),true);assert.equal(await page.locator('#dialogEyebrow').innerText(),'');const text=await page.locator('#dialog').innerText();assert.ok(!text.includes(version)&&!text.includes(releaseDate),'version metadata is internal only');assert.equal(await page.locator('[data-i18n="shell.helpAppVersion"],[data-i18n="shell.helpReleaseNotes"]').count(),0);};
 await page.locator('#help').click();await cleanHelp();await page.locator('#dialogClose').click();await page.locator('#languageToggle').click();await page.locator('#help').click();await cleanHelp();const englishHelp=await page.locator('.help-doc').innerText();assert.ok(englishHelp.includes('Independent backup'));assert.ok(englishHelp.includes('development copy'));assert.ok(englishHelp.includes('do not include browser input'));assert.ok(englishHelp.includes('existing complete data folder'));await page.screenshot({path:path.join(out,'help-en.png'),animations:'disabled'});await page.setViewportSize({width:320,height:568});await page.screenshot({path:path.join(out,'help-mobile-en.png'),animations:'disabled'});assert.equal(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);await page.setViewportSize({width:1440,height:960});
 // API mechanism verification while modal: the sole sidebar button is intentionally inert.
 await page.evaluate(()=>hd.open('guide'));assert.equal(await page.locator('#dialogLanguageToggle').count(),0,'other dialogs also have no language entry');await page.evaluate(()=>globalThis.DayMarkLanguageUI.toggle());assert.equal(await page.evaluate(()=>WorklogLocale.getLanguage()),'zh-CN');assert.equal(await page.locator('#dialog').evaluate(el=>el.matches(':modal')),true,'API translation keeps the existing native modal open');await page.locator('#dialogClose').click();
 if(process.env.WORKLOG_TEST_BASELINE){const old=await make(read(process.env.WORKLOG_TEST_BASELINE));await old.evaluate(()=>hw.init());
  const entry=async p=>{await p.setViewportSize({width:844,height:390});return p.locator('#help').evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,inside:r.top>=0&&r.bottom<=innerHeight};});};const oldEntry=await entry(old),currentEntry=await entry(page);assert.deepEqual(currentEntry,oldEntry,'pre-existing low-height sidebar entry geometry unchanged');fs.writeFileSync(path.join(out,'low-height-entry-baseline.json'),JSON.stringify({viewport:{width:844,height:390},baseline:oldEntry,current:currentEntry},null,2));await page.setViewportSize({width:1440,height:960});await old.close();console.log('PASS: sidebar entry matches baseline');}
 const before=await page.evaluate(async()=>await mt.all());
 const reader=page.locator('.help-reader');
 const jump=async id=>{
  await page.locator('nav [data-jump="'+id+'"]').click();
  await page.waitForFunction(id=>document.querySelector('.help-side [aria-current]')?.dataset.jump===id,id);
  await page.waitForFunction(id=>{
   const el=document.getElementById('guide-'+id),r=el.parentElement;
   return Math.abs((id==='start'?0:el.offsetTop)-r.scrollTop)<1 || (el===r.lastElementChild&&r.scrollTop+r.clientHeight+1>=r.scrollHeight);
  },id);
 };
 const shot=name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 await page.locator('#help').click();
 await jump('hours');
 const top=await reader.evaluate(n=>n.scrollTop);
 await page.locator('#dialogClose').click();
 await page.locator('#help').click();
 assert.equal(await reader.evaluate(n=>n.scrollTop),top,'reading position restored');
 await shot('hours');
 await jump('data');await shot('data');
 await reader.evaluate(n=>n.scrollTop=document.getElementById('guide-work').offsetTop);
 await page.waitForSelector('.help-side [aria-current][data-jump="work"]');
 await page.click('#guide-work [data-jump="keys"]');
 await page.waitForSelector('.help-side [aria-current][data-jump="keys"]');
 const query=page.locator('#guide-query');
 await query.fill('换电脑');
 assert.equal(await page.locator('.help-match').count(),1);
 assert.equal(await page.evaluate(()=>[...CSS.highlights.get('guide-match')][0].toString()),'换电脑');
 await query.press('Enter');
 await page.waitForSelector('#guide-faq details[open] .help-match');
 await shot('search');
 await query.press('Shift+Enter');
 assert.equal(await page.locator('#guide-data .help-match').count(),1);
 await query.fill('no_such_topic');
 assert.equal(await page.locator('.help-results [role=status]').innerText(),'无匹配内容');
 await page.click('#guide-clear');assert.equal(await query.inputValue(),'');
 await page.click('#guide-faq details[open] summary');
 await jump('start');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.activeElement===document.getElementById('help'));
 for(const viewport of [{width:2560,height:1271},{width:1440,height:960},{width:1000,height:650},{width:760,height:800},{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
  const mobile=viewport.width<=760;
  for(const theme of ['light','dark']){
   await page.setViewportSize(viewport.height<500?{...viewport,height:800}:viewport);
   await page.evaluate(t=>hw.theme(t),theme);
   if(mobile){
    await page.locator('#mobileNav [data-view="more"]').click();
    await page.locator('#dialogFooter').getByRole('button',{name:'使用说明',exact:true}).click();
   }else await page.locator('#help').click();
   if(viewport.height<500)await page.setViewportSize(viewport);
   await page.waitForFunction(()=>getComputedStyle(document.getElementById('dialog')).transform==='none');
   await cleanHelp();
   assert.equal(await page.locator('.help-group').count(),11);
   assert.equal(await page.locator('.help-side nav button').count(),11);
   assert.equal(await page.locator('#guide-faq details').count(),14);
   assert.equal(await page.locator('.help-doc kbd').count(),15);
   assert.equal(await page.locator('#guide-picker').isVisible(),mobile);
   assert.equal(await page.locator('.help-side nav').isVisible(),!mobile);
   const geometry=await reader.evaluate(r=>{
    const d=document.querySelector('#dialog'),box=d.getBoundingClientRect(),style=s=>getComputedStyle(r.querySelector(s));
    return {width:box.width,available:document.documentElement.clientWidth,header:d.querySelector('.dialog-header').getBoundingClientRect().top,
     footer:document.querySelector('#dialogFooter').getBoundingClientRect().bottom,inside:box.left>=0&&box.top>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1,
     fits:[r,...d.querySelectorAll('.help-doc,.help-group,.help-table,td,th')].every(e=>e.scrollWidth<=e.clientWidth+1),
     height:r.clientHeight,indent:['ol','ul'].map(s=>style(s).paddingInlineStart),sizes:['h3','h4','li','table'].map(s=>style(s).fontSize),
     links:[...d.querySelectorAll('[data-jump]')].every(e=>!!document.getElementById('guide-'+e.dataset.jump)),
     translated:[...d.querySelectorAll('[data-i18n^="manual."]')].every(e=>!!e.textContent.trim())};
   });
   assert.ok(geometry.inside&&geometry.fits&&geometry.height>80&&geometry.footer<=viewport.height+1&&geometry.links&&geometry.translated,JSON.stringify({viewport,geometry}));
   assert.equal(geometry.width,Math.min(1080,viewport.width-(mobile?24:48)));
   assert.deepEqual(geometry.indent,['24px','20px']);
   assert.deepEqual(geometry.sizes,['18px','14px','13px','13px']);
   const suffix=viewport.width+'x'+viewport.height+'-'+theme;
   await shot('help-'+suffix);
   if(mobile){
    await page.selectOption('#guide-picker','hours');
    await page.waitForSelector('.help-side [aria-current][data-jump="hours"]',{state:'attached'});
    await query.fill('午休');assert.equal(await page.locator('#guide-hours tr.help-match').count(),1);await shot('clock-'+suffix);await page.click('#guide-clear');
   }
   const end=await reader.evaluate(r=>{
    r.scrollTo({top:r.scrollHeight,behavior:'instant'});
    return {scrolled:r.scrollTop>0,last:r.lastElementChild.getBoundingClientRect().bottom,footer:document.getElementById('dialogFooter').getBoundingClientRect().top,header:document.querySelector('#dialog .dialog-header').getBoundingClientRect().top};
   });
   assert.ok(end.scrolled&&end.last<=end.footer+1);
   assert.equal(end.header,geometry.header);
   await page.waitForSelector('.help-side [aria-current][data-jump="faq"]',{state:'attached'});
   await shot('help-bottom-'+suffix);
   await reader.evaluate(r=>r.scrollTop=0);
   await page.locator('#dialogFooter').getByRole('button',{name:'关闭',exact:true}).click();
   assert.equal(await page.locator('#dialog').isVisible(),false);
   await page.waitForFunction(mobile=>document.activeElement===document.querySelector(mobile?'#mobileNav [data-view="more"]':'#help'),mobile);
   measurements.push({viewport,theme,...geometry});
  }
  console.log('PASS: navigation, sizing, table layout, scroll and focus at '+viewport.width+'x'+viewport.height);
 }
 await page.setViewportSize({width:1440,height:960});await page.locator('#help').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#dialog').isVisible(),false);await page.waitForFunction(()=>document.activeElement===document.getElementById('help'));assert.deepEqual(await page.evaluate(async()=>await mt.all()),before,'reading and closing help does not alter persisted fixture data');assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(measurements,null,2));console.log('ALL SIDEBAR HELP CHECKS PASSED');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
