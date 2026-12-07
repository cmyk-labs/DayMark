'use strict';
// Fixed synthetic English-layout data; no business handles. Actual renderer and language controls.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const source=P.readApplication(),base=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const fixture=String.raw`
 testFolder=new MemoryDirectory(PROJECT);
 const sample=C.make('2026-11-01');sample.datasetId='sidebar-layout-synthetic';sample.records=Array.from({length:13},(_,i)=>({...C.dayRow('2026-11-'+String(i+1).padStart(2,'0')),project:'Demo',work:'Week / Month are user text\nSynthetic viewport detail\nSynthetic final line'}));
 const h=emptyHours();h.settings.autoStart=false;h.settings.autoEnd=false;
 for(const row of sample.records)h.records[row.date]={start:'09:00:00',end:'18:00:00',endSource:'manual',rule:{standardHours:8,lunchStart:'12:00',lunchEnd:'14:00'}};
 const syntheticCatalog=emptyCatalog();syntheticCatalog.projects.Demo={...blankProject(),description:Array.from({length:48},(_,i)=>'Synthetic project description line '+(i+1)).join('\n')};
 await M.Store.migrate(testFolder,{data:sample,hours:h,calendar:{version:1,years:{},marks:{},flags:{autoMergedProjects:true}},catalog:syntheticCatalog},monthlyHooks(),{layout:'en'});
 await activateMonthly(testFolder,'Synthetic');writeLog=[];
 window.sidebarTest={
  width:setSidebarWidth,locale:()=>L.getLanguage(),dialog:showHelp,close:closeDialog,
  // UI-only viewport probes: synthetic records are seeded above, never edited by these methods.
  viewport(view){if(view==='projects')showProjects();else if(view==='hours')showHours();else{viewMode='month';viewMonth='2026-11';clearSelection();renderAll();}},
  selectSample(){selectCell('d:2026-11-13','work');},toast(){notify('Synthetic viewport notification');},ready:()=>!monthlyBusy,
  state:()=>JSON.stringify({data,hours,calendar,catalog,dirty,auxState,writes:writeLog}),
  scenario(kind){hours.records[now]=kind==='empty'?{}:{start:kind==='overnight'?'22:00:00':'09:55:00',...(kind==='ended'?{end:'13:09:00'}:kind==='overnight'?{end:'06:00:00',endDate:'2026-11-14'}:{})};renderClock();},
  measure(){
   // Stress visible totals only; no change to stored or in-memory business values.
   for(const id of ['hoursToday','hoursWeek','hoursMonth','otWeek','otMonth'])$(id).textContent=id==='hoursToday'?'24.0':'999.9';
   const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
   const contentBounds=(el,includeIcons=false)=>{
    const boxes=[],walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
    while(n=walker.nextNode()){if(!n.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(n);for(const r of range.getClientRects())if(r.width&&r.height)boxes.push(r);}
    if(includeIcons)for(const icon of el.querySelectorAll('.ui-icon')){const r=icon.getBoundingClientRect();if(r.width&&r.height)boxes.push(r);}
    const x=Math.min(...boxes.map(r=>r.left)),right=Math.max(...boxes.map(r=>r.right));return{x,right,center:(x+right)/2};
   };
   const overflow=[];
   for(const el of document.querySelectorAll('.hours-grid small,.hours-grid b,.hours-ot,.hours-ot>span,.side-punch-actions .button,.sidebar-foot'))if(el.scrollWidth>el.clientWidth+1)overflow.push(el.className||el.id);
   const punches=[...document.querySelectorAll('.side-punch-actions .button')].map(el=>{
    const r=rect(el),clipped=[],walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
    while(n=walker.nextNode()){if(!n.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(n);for(const t of range.getClientRects())if(t.width&&t.height&&(t.left<r.x+0.5||t.right>r.right-0.5||t.top<r.y||t.bottom>r.bottom))clipped.push(n.textContent);}
    return {id:el.id,...r,text:el.innerText,content:contentBounds(el,true),clipped,title:el.title,aria:el.getAttribute('aria-label')};
   });
   const side=document.querySelector('.sidebar'),footer=[...document.querySelector('.sidebar-foot').children].map(el=>({id:el.id,...rect(el)}));
   return {width:rect(side).w,card:rect($('hoursPanel')),otFontSizes:[...document.querySelectorAll('.hours-ot b')].map(el=>parseFloat(getComputedStyle(el).fontSize)),overflow,punches,footer,ot:[...document.querySelectorAll('.hours-ot>span')].map(el=>({...rect(el),content:contentBounds(el)})),compact:getComputedStyle(document.querySelector('.ot-compact')).display!=='none',mainToggleParent:$('languageToggle').parentElement.className,pageOverflow:document.documentElement.scrollWidth>innerWidth+1};
  }
 };
`;
const html=source.replace('await bootFiles();',()=>base+fixture);
const rememberLanguageEntry=page=>page.evaluate(()=>{window.sidebarLanguageButton=document.getElementById('languageToggle');window.sidebarLanguageFooter=document.querySelector('.sidebar-foot');});
async function assertLanguageEntry(page){
 const entry=await page.locator('#languageToggle').evaluate(el=>{
  const side=document.querySelector('.sidebar'),foot=document.querySelector('.sidebar-foot'),r=el.getBoundingClientRect(),s=side.getBoundingClientRect();
  const visible=e=>{const b=e.getBoundingClientRect(),c=getComputedStyle(e);return b.width>0&&b.height>0&&c.display!=='none'&&c.visibility!=='hidden';};
  return {same:el===window.sidebarLanguageButton&&foot===window.sidebarLanguageFooter&&el.parentElement===foot,
   count:document.querySelectorAll('[data-language-toggle],.language-toggle').length,extra:!!document.querySelector('#dialogLanguageToggle,.heading-actions [data-language-toggle]'),
   inside:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
   reachable:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),mobile:innerWidth<=760,
   side:{position:getComputedStyle(side).position,left:s.left,bottom:s.bottom,height:s.height},viewportHeight:innerHeight,
   visibleSideChildren:[...side.children].filter(visible).map(e=>e.className),visibleFootChildren:[...foot.children].filter(visible).map(e=>e.id),
   bottomPadding:parseFloat(getComputedStyle(document.getElementById('main')).paddingBottom)};
 });
 assert.equal(entry.same,true,'the original button and footer remain connected without relocation');assert.equal(entry.count,1);assert.equal(entry.extra,false);assert.ok(entry.inside&&entry.reachable,'sole language entry is in the viewport and unobscured');
 if(entry.mobile){assert.equal(entry.side.position,'fixed');assert.ok(Math.abs(entry.side.left)<1&&Math.abs(entry.side.bottom-entry.viewportHeight)<1,'compact sidebar stays at bottom left');assert.ok(Math.abs(entry.side.height-48)<1,'mobile compact bar is 48px high');assert.deepEqual(entry.visibleSideChildren,['sidebar-foot']);assert.deepEqual(entry.visibleFootChildren,['languageToggle']);assert.ok(entry.bottomPadding>=88,'main reserves final-cascade space for the compact footer');}
}
async function settleViewport(page){
 await page.evaluate(async()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  await Promise.all(document.getAnimations().filter(a=>a.effect?.target?.closest?.('#selectionBar,#toast')&&Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{})));
 });
}
async function checkMobileOverlaysAndContent(page,width,out){
 await page.evaluate(()=>sidebarTest.viewport('work'));await page.waitForFunction(()=>sidebarTest.ready());await settleViewport(page);
 const before=await page.evaluate(()=>sidebarTest.state());
 await page.evaluate(()=>sidebarTest.selectSample());await settleViewport(page);
 assert.equal(await page.locator('#selectionBar').isVisible(),true,'real record selection shows the action bar');
 const selection=await page.locator('#selectionBar').evaluate(bar=>{
  const r=bar.getBoundingClientRect(),side=document.querySelector('.sidebar').getBoundingClientRect();
  return {top:r.top,bottom:r.bottom,sidebarTop:side.top,buttons:[...bar.querySelectorAll('button:not(:disabled)')].filter(el=>{const b=el.getBoundingClientRect();return b.width>0&&b.height>0;}).map(el=>{const b=el.getBoundingClientRect();return {id:el.id,inside:b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=side.top,hit:el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};})};
 });
 assert.ok(selection.top>=0&&selection.bottom<=selection.sidebarTop,'selection bar clears the compact sidebar at '+width);
 assert.ok(selection.buttons.some(button=>button.id==='selectionEdit')&&selection.buttons.some(button=>button.id==='selectionClear'),'selection exposes actionable edit and clear controls');
 for(const button of selection.buttons)assert.ok(button.inside&&button.hit,'selection button is unobscured at '+width+': '+button.id);
 // Only Clear is clicked: action hit tests must not edit, merge, split or mark synthetic records.
 if(width===320)await page.screenshot({path:path.join(out,'mobile-320-selection.png')});
 await page.locator('#selectionClear').click();assert.equal(await page.locator('#selectionBar').isVisible(),false);
 await page.evaluate(()=>sidebarTest.toast());await settleViewport(page);assert.equal(await page.locator('#toast').isVisible(),true);
 const toast=await page.locator('#toast').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,sidebarTop:document.querySelector('.sidebar').getBoundingClientRect().top}));
 assert.ok(toast.bottom<=toast.sidebarTop,'toast clears the compact sidebar at '+width);await assertLanguageEntry(page);
 if(width===320)await page.screenshot({path:path.join(out,'mobile-320-toast.png')});
 // Let the actual notification lifecycle finish before checking terminal content hit targets.
 await page.waitForFunction(()=>document.getElementById('toast').hidden,{},{timeout:6000});
 const tails=[];
 for(const [view,selector]of [['work','#recordsView .log-table tbody tr:last-child'],['projects','.project-detail > .project-section:last-child'],['hours','.hours-table tbody tr:last-child']]){
  await page.evaluate(view=>sidebarTest.viewport(view),view);await page.waitForFunction(()=>sidebarTest.ready());await settleViewport(page);
  assert.equal(await page.locator(selector).count(),1,'one actual terminal content target for '+view);
  const tail=await page.locator(selector).evaluate(async target=>{
   // Discover the rendered target's actual scroll ancestors, including the document when used.
   const scrollers=[];for(let el=target.parentElement;el;el=el.parentElement)if(/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight+1)scrollers.push(el);
   const root=document.scrollingElement;if(root&&!scrollers.includes(root)&&root.scrollHeight>root.clientHeight+1)scrollers.push(root);
   // Hours viewport metrics may settle on a later frame. Reach the current bottom,
   // rather than asserting against a pre-layout scrollHeight or weakening the end condition.
   let stable=0;for(let attempt=0;attempt<12&&stable<2;attempt++){
    for(const el of scrollers)el.scrollTo({top:el.scrollHeight,behavior:'instant'});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    stable=scrollers.every(el=>Math.abs(el.scrollTop-(el.scrollHeight-el.clientHeight))<=1)?stable+1:0;
   }
   const r=target.getBoundingClientRect(),side=document.querySelector('.sidebar').getBoundingClientRect();
   const clips=scrollers.filter(el=>el!==root).map(el=>{const b=el.getBoundingClientRect();return {top:b.top,bottom:b.bottom};});
   return {top:r.top,bottom:r.bottom,height:r.height,sidebarTop:side.top,hit:target.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
    unclipped:clips.every(b=>r.top>=b.top-1&&r.bottom<=b.bottom+1),scrollers:scrollers.map(el=>({name:el===root?'document':el.id||el.className,top:el.scrollTop,max:el.scrollHeight-el.clientHeight}))};
  });
  assert.ok(tail.scrollers.some(s=>s.max>0&&s.top>0),'fixture exercises real vertical scrolling for '+view+' at '+width);
  for(const scroller of tail.scrollers)assert.ok(Math.abs(scroller.top-scroller.max)<=2,'actual container reaches bottom: '+view+' '+scroller.name+' '+JSON.stringify(tail));
  assert.ok(tail.height>0&&tail.top>=0&&tail.bottom<=tail.sidebarTop&&tail.unclipped&&tail.hit,'terminal '+view+' content scrolls fully above the footer at '+width+': '+JSON.stringify(tail));
  await assertLanguageEntry(page);tails.push({view,...tail});
  if(width===320)await page.screenshot({path:path.join(out,'mobile-320-'+view+'-bottom.png')});
 }
 assert.equal(await page.evaluate(()=>sidebarTest.state()),before,'selection, toast and viewport scrolling do not edit data or write files');
 await page.evaluate(()=>sidebarTest.viewport('work'));await settleViewport(page);
 return {width,selection,toast,tails};
}
(async()=>{const browser=await connectTestBrowser(),errors=[],checks=[],mobileChecks=[],out=path.resolve(process.env.WORKLOG_TEST_OUTPUT||P.outputDir(__filename));fs.mkdirSync(out,{recursive:true});
 try{const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await context.route('https://sidebar-layout.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await page.clock.setFixedTime(new Date('2026-11-13T18:30:00+08:00'));await page.goto('https://sidebar-layout.test/');await page.waitForFunction(()=>!!window.sidebarTest);await rememberLanguageEntry(page);await assertLanguageEntry(page);
 const measure=()=>page.evaluate(()=>sidebarTest.measure());assert.equal((await measure()).width,248,'restored default width');
 const languageStyle=await page.locator('#languageToggle').evaluate(el=>({weight:getComputedStyle(el).fontWeight,color:getComputedStyle(el).color,peer:getComputedStyle(document.getElementById('help')).color}));assert.equal(languageStyle.weight,'500');assert.equal(languageStyle.color,languageStyle.peer,'language button uses medium weight and the same readable text color as Help');
 const brandStyle=await page.locator('.brand').evaluate(el=>{const s=getComputedStyle(el);return {gap:s.columnGap,fontSize:s.fontSize,weight:s.fontWeight,height:el.getBoundingClientRect().height,left:s.paddingLeft,logo:el.querySelector('.brand-mark svg').getBoundingClientRect().width};});assert.deepEqual(brandStyle,{gap:'10px',fontSize:'18px',weight:'700',height:76,left:'20px',logo:34},'only tighten brand gap; retain logo, typography, padding and row height');
 const resetState=await page.evaluate(()=>sidebarTest.state());await page.evaluate(()=>localStorage.setItem('synthetic:preserve','sentinel'));
 const preferences=()=>page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>k!=='work-journal:sidebar-width').sort())));const initialPreferences=await preferences();
 const resetButton=page.locator('#sidebarWidthReset');assert.equal(await resetButton.isVisible(),false,'default width has no reset button');
 await page.locator('#sidebarResize').focus();await page.keyboard.press('ArrowRight');assert.equal((await measure()).width,258);assert.equal(await resetButton.isVisible(),true);await resetButton.hover();assert.equal(await resetButton.evaluate(e=>getComputedStyle(e,'::after').visibility),'visible','hover exposes reset hint');assert.equal(await resetButton.getAttribute('aria-label'),'恢复默认宽度');await page.locator('.sidebar').screenshot({path:path.join(out,'reset-button-zh.png')});await resetButton.click();assert.equal((await measure()).width,248);assert.equal(await resetButton.isVisible(),false);assert.equal(await page.locator('#dialog').isVisible(),false,'reset is immediate, not a confirmation dialog');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarResize','hidden button returns focus to separator');
 for(const key of ['Enter','Space']){await page.evaluate(()=>sidebarTest.width(220));await resetButton.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarWidthReset');assert.equal(await resetButton.evaluate(e=>getComputedStyle(e,'::after').visibility),'visible','keyboard focus exposes reset hint');await page.keyboard.press(key);assert.equal((await measure()).width,248);assert.equal(await resetButton.isVisible(),false);}
 await page.evaluate(()=>sidebarTest.width(320));await page.locator('#sidebarResize').dblclick();assert.equal((await measure()).width,248,'double-click restores default width');assert.equal(await page.locator('#sidebarResize').getAttribute('aria-valuenow'),'248');
 await page.evaluate(()=>sidebarTest.width(360));await page.locator('#sidebarResize').focus();await page.keyboard.press('Home');assert.equal((await measure()).width,248,'keyboard reset');assert.equal(await preferences(),initialPreferences,'reset preserves other preferences and caches');assert.equal(await page.evaluate(()=>sidebarTest.state()),resetState,'reset must not alter business data or write files');assert.equal(await page.evaluate(()=>localStorage.getItem('work-journal:sidebar-width')),'248');
 await page.reload();await page.waitForFunction(()=>!!window.sidebarTest);await rememberLanguageEntry(page);await assertLanguageEntry(page);assert.equal((await measure()).width,248,'reset persists on reload');assert.equal(await preferences(),initialPreferences);
 for(const viewport of [1440,1024,800]){
  await page.setViewportSize({width:viewport,height:1000});
  for(const width of [220,227,228,248,280,295,296,303,304,320,360]){
   await page.evaluate(w=>sidebarTest.width(w),width);
   for(const kind of ['empty','started','ended','overnight']){
    await page.evaluate(k=>sidebarTest.scenario(k),kind);const initial=await page.evaluate(()=>sidebarTest.state());let height;
    for(const locale of ['zh-CN','en']){
     if(await page.evaluate(()=>sidebarTest.locale())!==locale)await page.locator('#languageToggle').click();
     const s=await measure(),label=JSON.stringify({viewport,width,kind,locale});
     const reset=await resetButton.evaluate(e=>{const r=e.getBoundingClientRect(),brand=document.querySelector('.brand').getBoundingClientRect(),text=document.querySelector('.brand').lastElementChild.getBoundingClientRect();return {hidden:e.hidden,x:r.x,right:r.right,brandRight:brand.right,textRight:text.right,label:e.getAttribute('aria-label')};});assert.equal(reset.hidden,width===248,label+' reset visibility follows width');if(!reset.hidden){assert.ok(reset.x>=reset.brandRight&&reset.textRight<=reset.x&&reset.right<=width,label+' brand and reset do not overlap');assert.equal(reset.label,locale==='en'?'Restore default width':'恢复默认宽度');}
     assert.equal(s.width,width,label);assert.deepEqual(s.otFontSizes,Array(2).fill(width<=227||(width>=296&&width<=303)?11.5:12.5),label+' number size preserves fit at constrained widths');assert.deepEqual(s.overflow,[],label);assert.equal(s.pageOverflow,false,label);
     assert.equal(s.mainToggleParent,'sidebar-foot',label);assert.deepEqual(s.footer.map(x=>x.id),['help','historyButton','themeToggle','languageToggle']);
     for(const r of s.footer){assert.ok(r.x>=0&&r.right<=width,label);assert.ok(Math.abs(r.y+r.h/2-(s.footer[0].y+s.footer[0].h/2))<1,label);}
     for(let i=1;i<s.footer.length;i++)assert.ok(s.footer[i-1].right<=s.footer[i].x+0.5,label+' footer overlap');
     assert.equal(s.compact,width<296,label);assert.ok(Math.abs(s.ot[0].y-s.ot[1].y)<1,label+' overtime must stay on one row');assert.ok(s.ot[0].right<=s.ot[1].x,label);
     for(let i=0;i<2;i++){const ot=s.ot[i],p=s.punches[i];assert.ok(Math.abs(ot.x-p.x)<1&&Math.abs(ot.w-p.w)<1,label+' shared equal-width columns');assert.ok(Math.abs(ot.content.center-p.content.center)<1,label+' overtime and full icon-plus-text group share a center');assert.ok(Math.abs(p.content.center-(p.x+p.w/2))<1,label+' punch icon belongs to the centered content group');assert.ok(ot.content.x>=ot.x-0.5&&ot.content.right<=ot.right+0.5,label+' overtime text remains inside its column');}
     for(const p of s.punches){assert.deepEqual(p.clipped,[],label+' punch text clipped');assert.equal(p.h,40,label);}
     assert.ok(Math.abs(s.punches[0].y-s.punches[1].y)<1,label);assert.ok(Math.abs(s.punches[0].w-s.punches[1].w)<1,label);
     if(kind==='overnight'){assert.ok(s.punches[1].text.includes(locale==='en'?'+1d':'次日'),label);assert.ok(s.punches[1].title.includes('2026-11-14'));assert.equal(s.punches[1].aria,s.punches[1].title);}
     if(kind==='ended'&&locale==='en')assert.equal(s.punches[1].text,'Out 13:09');
     assert.ok(s.card.h>=198&&s.card.h<=200,label+' original spacing with the retained 40px punch buttons');
     if(height!==undefined)assert.ok(Math.abs(s.card.h-height)<1,label+' locale must not change card height');height=s.card.h;
     assert.equal(await page.evaluate(()=>sidebarTest.state()),initial,label+' language/layout must not change data or write');checks.push({viewport,width,kind,locale});
    }
   }
  }
 }
 // The restored spacing and retained buttons must keep the footer reachable in shorter desktop viewports.
 for(const height of [640,720]){await page.setViewportSize({width:1024,height});await page.evaluate(()=>sidebarTest.width(296));const s=await measure();for(const item of s.footer)assert.ok(item.bottom<=height+1,'footer stays reachable at height '+height);assert.ok(s.card.bottom<=s.footer[0].y,'card and footer do not overlap');assert.equal(await page.locator('#sideToday').evaluate(e=>e.getBoundingClientRect().height),46,'navigation height remains unchanged');}
 // Mobile exposes the same sidebar/footer/button, without adding tools or moving it into the heading.
 for(const width of [760,390,320]){await page.setViewportSize({width,height:900});await assertLanguageEntry(page);const before=await page.evaluate(()=>sidebarTest.state()),language=await page.evaluate(()=>sidebarTest.locale());await page.locator('#languageToggle').click();assert.equal(await page.evaluate(()=>sidebarTest.locale()),language==='en'?'zh-CN':'en');assert.equal(await page.evaluate(()=>sidebarTest.state()),before);await assertLanguageEntry(page);mobileChecks.push(await checkMobileOverlaysAndContent(page,width,out));}
 await page.setViewportSize({width:1440,height:1000});await assertLanguageEntry(page);await page.evaluate(()=>sidebarTest.width(296));await page.reload();await page.waitForFunction(()=>!!window.sidebarTest);assert.equal((await measure()).width,296,'saved width survives reload');assert.equal(await resetButton.isVisible(),true,'restored non-default preference shows reset');
 await page.evaluate(()=>{sidebarTest.width(248);sidebarTest.scenario('ended');});for(const locale of ['zh-CN','en']){if(await page.evaluate(()=>sidebarTest.locale())!==locale)await page.locator('#languageToggle').click();await measure();await page.evaluate(()=>{for(const [id,text]of Object.entries({hoursToday:'2.1',hoursWeek:'26.9',hoursMonth:'18.8',otWeek:'0.9',otMonth:'0.8'}))document.getElementById(id).textContent=text;});await page.mouse.move(600,300);await page.locator('.sidebar').screenshot({path:path.join(out,'sidebar-'+locale+'.png')});}
 await page.evaluate(()=>sidebarTest.width(220));await resetButton.hover();await page.locator('.sidebar').screenshot({path:path.join(out,'reset-button-en.png')});await page.evaluate(()=>sidebarTest.scenario('overnight'));await page.locator('#themeToggle').click();await measure();await page.mouse.move(600,300);await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(r));await Promise.all(document.getAnimations().filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{})));});await page.locator('.sidebar').screenshot({path:path.join(out,'sidebar-narrow-overnight-dark.png')});
 // Effective CSS viewport + pixel density model zoom; not native Ctrl+ browser zoom.
 const scaleChecks=[];
 for(const scale of [1.25,1.5,2]){const c=await browser.newContext({viewport:{width:Math.floor(1440/scale),height:Math.floor(1000/scale)},deviceScaleFactor:scale,timezoneId:'Asia/Shanghai'});try{const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await c.route('https://sidebar-layout.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await p.clock.setFixedTime(new Date('2026-11-13T18:30:00+08:00'));await p.goto('https://sidebar-layout.test/');await p.waitForFunction(()=>!!window.sidebarTest);await rememberLanguageEntry(p);for(const locale of ['zh-CN','en']){if(await p.evaluate(()=>sidebarTest.locale())!==locale)await p.locator('#languageToggle').click();assert.ok(await p.locator('#languageToggle').isVisible());const s=await p.evaluate(()=>sidebarTest.measure());assert.equal(s.pageOverflow,false);if(1440/scale>760){assert.equal(s.width,248);assert.deepEqual(s.overflow,[]);for(const punch of s.punches)assert.deepEqual(punch.clipped,[]);}else assert.equal(s.mainToggleParent,'sidebar-foot');await assertLanguageEntry(p);scaleChecks.push({scale,locale});}}finally{await c.close();}}
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks:checks.length,scenarios:checks,mobileWidths:[760,390,320],mobileChecks,scaleChecks,scaleScope:'Effective CSS viewport plus deviceScaleFactor; not native browser zoom',errors,scope:'Actual UI with synthetic memory handles; no formal business data'},null,2));console.log('PASS: '+checks.length+' desktop combinations, same-node mobile footer reachability, persisted width, no business writes');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
