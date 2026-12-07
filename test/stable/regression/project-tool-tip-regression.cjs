// Isolated UI fixtures. No access to formal business files.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs'),read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const source=require('../tools/paths.cjs').readApplication();
const fixture=read('persistence-regression.cjs').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const bridge=read('monthly-regression.cjs').match(/const bridge=String.raw`([\s\S]*?)`;\r?\n\(async/)[1];
const extra=n=>read(n).match(/^const extra=String.raw`([\s\S]*?)`;\r?\n\(async/m)[1];
(async()=>{
 const out=process.env.WORKLOG_TEST_OUTPUT?path.resolve(process.env.WORKLOG_TEST_OUTPUT):require('../tools/paths.cjs').outputDir(__filename);fs.mkdirSync(out,{recursive:true});
 const browser=await connectTestBrowser();let checks=0;const pass=s=>{checks++;console.log('PASS:',s);};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://project-tool-tip.test/**',r=>r.fulfill({contentType:'text/html',body:source.replace('await bootFiles();',()=>fixture+bridge+extra('year-project-regression.cjs')+extra('project-list-style-regression.cjs')+extra('project-navigation-regression.cjs'))}));
  await page.goto('https://project-tool-tip.test/');await page.waitForFunction(()=>!!window.pnav);await page.evaluate(()=>pnav.init());await page.waitForFunction(()=>!yp.state().busy);
  const select=page.locator('#projectListStatus'),caption=page.locator('.project-filter-caption'),tip=page.locator('#projectToolTip'),manage=page.locator('[data-action="manageProjectGroups"]'),create=page.locator('[data-action="newProject"]'),fold=page.locator('[data-action="toggleAllProjectGroups"]');
  const original=await page.evaluate(()=>pui.snapshot());
  assert.equal(await select.evaluate(e=>e.tagName),'SELECT');assert.equal(await caption.innerText(),'全部状态');assert.equal(await select.locator('option[value=""]').innerText(),'全部状态');assert.equal(await caption.getAttribute('aria-hidden'),'true');assert.equal(await select.getAttribute('aria-label'),'筛选项目状态');
  for(const [value,text] of [['active','进行中'],['done','已完成'],['paused','暂停'],['','全部状态']]){await select.selectOption(value);assert.equal(await caption.innerText(),text);assert.equal(await select.inputValue(),value);const geometry=await caption.evaluate(e=>{const label=e.querySelector('span').getBoundingClientRect(),arrow=e.querySelector('svg').getBoundingClientRect(),control=e.parentElement.querySelector('select').getBoundingClientRect();return {gap:arrow.left-label.right,width:control.width,labelWidth:label.width,height:control.height};});assert.equal(geometry.gap,6);assert.equal(geometry.width,geometry.labelWidth+34);assert.equal(geometry.height,32);assert.equal(await select.getAttribute('data-project-tip'),'筛选项目状态 · 当前：'+(value?text:'全部'));}
  await select.focus();await select.press('Home');await select.press('ArrowDown');assert.equal(await caption.innerText(),'进行中');await select.press('Home');assert.equal(await caption.innerText(),'全部状态');
  pass('native select keeps All in its menu and accessible value; width fits the current caption exactly with a constant 6px arrow gap');
  await page.keyboard.press('Escape');await select.click();await page.screenshot({path:path.join(out,'native-status-menu.png'),animations:'disabled'});await page.keyboard.press('Escape');
  const show=async (control,text)=>{await page.mouse.move(0,0);await control.hover();await tip.waitFor({state:'visible'});assert.equal(await tip.innerText(),text);assert.equal(await control.getAttribute('aria-describedby'),'projectToolTip');assert.equal(await control.getAttribute('title'),null);};
  await page.mouse.move(0,0);await manage.hover();await page.waitForTimeout(70);assert.equal(await tip.isVisible(),false);await page.mouse.move(0,0);await page.waitForTimeout(420);assert.equal(await tip.isVisible(),false);
  await manage.dispatchEvent('pointerover',{pointerType:'mouse',bubbles:true});await page.waitForTimeout(280);await manage.dispatchEvent('pointerout',{pointerType:'mouse',bubbles:true});await page.waitForTimeout(90);assert.equal(await tip.isVisible(),false);
  await show(manage,'管理分组');await tip.hover();await page.waitForTimeout(200);assert.equal(await tip.isVisible(),true);await page.mouse.move(0,0);await tip.waitFor({state:'hidden'});assert.equal(await manage.getAttribute('aria-describedby'),null);
  await show(create,'新建项目');await page.keyboard.press('Escape');assert.equal(await tip.isVisible(),false);await page.waitForTimeout(420);assert.equal(await tip.isVisible(),false);
  pass('delayed custom tooltip cancels on quick leave, stays hoverable, cleans ARIA on leave, and dismisses with Escape without native duplicate');
  await select.focus();await page.keyboard.press('Tab');assert.ok(await create.evaluate(e=>e===document.activeElement));await tip.waitFor({state:'visible'});assert.equal(await tip.innerText(),'新建项目');await page.keyboard.press('Tab');await tip.waitFor({state:'visible'});assert.equal(await tip.innerText(),'管理分组');await page.keyboard.press('Tab');await tip.waitFor({state:'visible'});assert.equal(await tip.innerText(),'全部收起（当前筛选分组）');
  await page.keyboard.press('Enter');assert.equal(await tip.isVisible(),false);assert.equal(await fold.locator('use').getAttribute('href'),'#i-unfold-vertical');await show(fold,'全部展开（当前筛选分组）');await fold.click();assert.equal(await tip.isVisible(),false);assert.equal(await fold.locator('use').getAttribute('href'),'#i-fold-vertical');
  pass('Tab follows State/New/Manage/Fold; keyboard hints and inward/outward arrows track the actual bulk action without replacing controls');
  await show(create,'新建项目');await create.click();assert.equal(await tip.isVisible(),false);assert.ok(await page.locator('#newProjectName').isVisible());await page.getByRole('button',{name:'取消',exact:true}).click();
  await show(manage,'管理分组');await manage.click();assert.equal(await tip.isVisible(),false);assert.ok(await page.locator('.project-group-manager').isVisible());await page.getByRole('button',{name:'完成',exact:true}).click();
  await show(select,'筛选项目状态 · 当前：全部');await select.selectOption('paused');await page.mouse.move(0,0);await page.keyboard.press('Escape');await show(select,'筛选项目状态 · 当前：暂停');await select.selectOption('');await page.keyboard.press('Escape');
  await show(manage,'管理分组');await page.evaluate(()=>pui.projects());assert.equal(await tip.isVisible(),false);assert.equal(await manage.getAttribute('aria-describedby'),null);
  await page.mouse.move(0,0);await manage.dispatchEvent('pointerover',{pointerType:'mouse',bubbles:true});await page.evaluate(()=>pui.projects());await page.waitForTimeout(450);assert.equal(await tip.isVisible(),false);
  await show(manage,'管理分组');await page.locator('.project-rail').dispatchEvent('scroll');assert.equal(await tip.isVisible(),false);
  await show(manage,'管理分组');await page.setViewportSize({width:1400,height:900});await tip.waitFor({state:'hidden'});
  pass('click, filter rerender, pending-tooltip rerender, scroll and resize remove stale hints; dialogs still work normally');
  await page.mouse.move(0,0);await page.keyboard.press('Escape');await manage.dispatchEvent('pointerover',{pointerType:'touch',bubbles:true});await page.waitForTimeout(400);assert.equal(await tip.isVisible(),false);assert.deepEqual(await page.evaluate(()=>pui.snapshot()),original);
  pass('touch does not create a stuck hover hint; all tested toolbar interactions preserve business data');
  // Force a test-only toolbar near viewport corners to check clipping/above fallback.
  for(const position of ['right:0;bottom:0','left:0;top:0']){
   const style=await page.addStyleTag({content:'.project-rail-controls{position:fixed;'+position+';width:210px;margin:0;z-index:500;background:var(--surface)}'});
   await show(fold,'全部收起（当前筛选分组）');const b=await tip.boundingBox(),v=page.viewportSize();assert.ok(b.x>=8&&b.y>=8&&b.x+b.width<=v.width-7&&b.y+b.height<=v.height-7);if(position.includes('bottom')){const f=await fold.boundingBox();assert.ok(b.y+b.height<f.y);}
   await page.screenshot({path:path.join(out,position.includes('bottom')?'tooltip-bottom-edge.png':'tooltip-top-edge.png'),animations:'disabled'});await style.evaluate(e=>e.remove());await page.keyboard.press('Escape');
  }
  pass('fixed tooltip escapes rail clipping, stays within viewport margins and flips above at the bottom edge');
  await page.evaluate(()=>pnav.preview());await page.waitForFunction(()=>!yp.state().busy);
  for(const width of [1440,390,320]){await page.setViewportSize({width,height:960});for(const theme of ['light','dark']){await page.evaluate(t=>pui.theme(t),theme);await page.waitForTimeout(250);await page.evaluate(()=>pui.clear());await show(manage,'管理分组');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(out,`tooltip-${width}-${theme}.png`),animations:'disabled'});await page.keyboard.press('Escape');}}
  assert.deepEqual(errors,[]);pass('custom tooltip and tool icons render in light/dark desktop/mobile; no browser errors');console.log('PASS:',checks,'tooltip/filter scenarios');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
