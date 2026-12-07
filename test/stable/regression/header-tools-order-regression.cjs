'use strict';
// Shared original button nodes, synthetic memory data, no personal files/profile.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const base=read('persistence-regression.cjs').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1],fixture=read('archive-toggle-regression.cjs').match(/const fixture=String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const bridge=String.raw`window.headerTest={ready:()=>!monthlyBusy,business:()=>JSON.stringify({dirty,auxState,writes:writeLog,manifest:testFolder.children.get('manifest.json').text})};`;
const html=P.readApplication().replace('await bootFiles();',()=>base+fixture+bridge),out=P.outputDir(__filename);fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await connectTestBrowser(),errors=[],cases=[];try{
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith('https://header-tools.test/')?r.fulfill({contentType:'text/html',body:html}):r.abort());await p.clock.setFixedTime(new Date('2026-11-13T18:30:00+08:00'));await p.goto('https://header-tools.test/');await p.waitForFunction(()=>window.headerTest&&headerTest.ready());
 const before=await p.evaluate(()=>{window.originalHeaderNodes=Object.fromEntries(['undo','redo','exportExcel','hoursPageSettings','hoursPageGuide'].map(id=>[id,document.getElementById(id)]));return headerTest.business();});
 for(const width of [1440,1050,800,390,320]){await p.setViewportSize({width,height:960});for(const locale of ['zh-CN','en']){
  if(await p.evaluate(()=>WorklogLocale.getLanguage())!==locale)await p.locator('#languageToggle').click();
  for(const mode of ['work','projects','hours','work']){
   await p.locator(width<=760?'#mobileNav [data-view="'+mode+'"]':'#'+({work:'sideToday',projects:'sideProjects',hours:'sideHours'}[mode])).click();await p.waitForFunction(()=>headerTest.ready());
   const data=await p.evaluate(mode=>{
    const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height};},visible=e=>{const r=rect(e);return r.w>0&&r.h>0;};
    const host=document.querySelector(mode==='work'?'.record-actions':'#hoursHeadTools');
    const buttons=[...host.querySelectorAll('button')].filter(e=>e.id in originalHeaderNodes&&visible(e)).map(e=>({id:e.id,...rect(e),clipped:e.scrollWidth>e.clientWidth+1}));
    return {buttons,original:Object.entries(originalHeaderNodes).every(([id,e])=>document.getElementById(id)===e&&document.querySelectorAll('#'+id).length===1),
     action:rect(document.getElementById('headerActionTools')),support:rect(document.getElementById('headerSupportTools')),save:rect(document.getElementById('saveStatus')),title:rect(document.getElementById('periodTitle')),
     exportPrimary:document.getElementById('exportExcel').classList.contains('primary'),overflow:document.documentElement.scrollWidth>innerWidth+1,business:headerTest.business()};
   },mode);
   const expected=mode==='hours'?['undo','redo','exportExcel','hoursPageSettings','hoursPageGuide']:['undo','redo','exportExcel'];assert.deepEqual(data.buttons.map(b=>b.id),expected);assert.ok(data.original,'same original nodes after navigation/translation');assert.equal(data.business,before);assert.equal(data.exportPrimary,false);assert.equal(data.overflow,false);
   assert.ok(data.title.right<=data.save.x||data.title.x>=data.save.right||data.title.bottom<=data.save.y||data.title.y>=data.save.bottom,'title and full save status must not overlap');
   for(const [i,b]of data.buttons.entries()){assert.ok(b.x>=0&&b.right<=width+1&&!b.clipped,'visible unclipped '+mode+'/'+locale+'/'+width+'/'+b.id);if(i){const a=data.buttons[i-1];assert.ok(b.x>=a.right-1||b.y>=a.bottom-1,'visual order follows DOM order');}if(mode!=='work')assert.ok(b.right<=data.save.x||b.x>=data.save.right||b.bottom<=data.save.y||b.y>=data.save.bottom,'tools do not overlap save status');}
   if(mode!=='work'){const [undo,redo,exp]=data.buttons;assert.ok(exp.x-redo.right>redo.x-undo.right+2,'slightly more space before export');}
   if(mode==='hours'){assert.ok(Math.abs(data.buttons[3].y-data.buttons[4].y)<1,'settings and guide wrap together');if(Math.abs(data.action.y-data.support.y)<1)assert.ok(data.support.x-data.action.right>=11,'settings group separated by whitespace');}
   cases.push({width,locale,mode,buttons:data.buttons});
   if((width===1440&&mode!=='work')||(width===320&&mode==='hours')||(width===1440&&locale==='zh-CN'&&mode==='work'&&cases.length===1))await p.locator(mode==='work'?'.toolbar':'.page-heading').screenshot({path:path.join(out,mode+'-'+width+'-'+locale+'.png')});
  }
 }}
 // Presentation-only healthy-status samples complement the real fixture's long
 // cache warning above. Never clear application error state or suppress that test.
 await p.setViewportSize({width:320,height:960});await p.locator('#mobileNav [data-view="hours"]').click();
 for(const locale of ['zh-CN','en']){
  if(await p.evaluate(()=>WorklogLocale.getLanguage())!==locale)await p.locator('#languageToggle').click();
  const snapshot=await p.evaluate(locale=>{const e=document.getElementById('saveStatus'),text=document.getElementById('saveText'),old={className:e.className,html:text.innerHTML};e.className='save-status';text.textContent=locale==='en'?'Saved 18:30':'已保存 18:30';return old;},locale);
  try{const geometry=await p.evaluate(()=>{const t=document.getElementById('periodTitle').getBoundingClientRect(),s=document.getElementById('saveStatus').getBoundingClientRect();return{centers:Math.abs(t.y+t.height/2-s.y-s.height/2),separated:t.right<s.left,inside:s.right<=innerWidth};});assert.ok(geometry.centers<1&&geometry.separated&&geometry.inside,'short normal status shares the title row');await p.locator('.page-heading').screenshot({path:path.join(out,'hours-320-normal-synthetic-'+locale+'.png')});}
  finally{await p.evaluate(old=>{document.getElementById('saveStatus').className=old.className;document.getElementById('saveText').innerHTML=old.html;},snapshot);}
 }
 // Same actual buttons still invoke their existing dialogs; cancel without writes.
 await p.setViewportSize({width:1440,height:960});await p.locator('#sideHours').click();await p.locator('#exportExcel').focus();await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'hoursPageSettings');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'hoursPageGuide');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'saveStatus');
 for(const [id,selector]of [['exportExcel','input[name="hoursExportType"]'],['hoursPageSettings','#standardHours'],['hoursPageGuide','.hours-guide-section']]){await p.locator('#'+id).click();assert.equal(await p.locator('#dialog').evaluate(e=>e.matches(':modal')),true);assert.ok(await p.locator(selector).count()>0,id+' keeps original action');await p.locator('#dialogClose').click();}
 assert.equal(await p.evaluate(()=>headerTest.business()),before);assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({cases,errors,originalNodesPreserved:true,keyboardOrder:true,existingDialogs:true,businessUnchanged:true,scope:'Synthetic data; desktop/mobile navigation, bilingual toolbar layout and original actions. No personal-browser or real file export acceptance.'},null,2));console.log('PASS: '+cases.length+' toolbar layout/navigation cases, keyboard order and existing dialogs');
}finally{await browser.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
