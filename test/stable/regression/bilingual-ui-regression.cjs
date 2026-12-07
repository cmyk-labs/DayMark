'use strict';
// Integrated UI acceptance. Synthetic data only; connect to the managed Chrome, never launch it.
// Run after merging/building all UI packs. WORKLOG_TEST_SOURCE may select that integrated HTML.
// Synthetic composition events exercise deferral, not a real OS/IME candidate window.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { connectTestBrowser } = require('../tools/test-browser.cjs');

const sourcePath = require('../tools/paths.cjs').applicationPath();
const source = fs.readFileSync(sourcePath, 'utf8');
const bootAnchor = 'await bootFiles();';
assert.equal(source.split(bootAnchor).length - 1, 1, 'Fixture requires exactly one bootFiles entry point');
const names = ['工作', '项目', '保存', 'Work', 'Projects', '<b data-synthetic="literal">& "项目" \'Work\'</b>'];
const prose = names.join(' | ');
const fixture = String.raw`
// Replace disk boot, not the locale/controller implementation. Never install real handles.
const uiCounts={scheduleSave:0,cache:0,saveHours:0,saveCalendar:0,saveProjects:0,flush:0,flushMonthly:0,monthlyPersistDraft:0,renderAll:0,openDialog:0,stopEdit:0,showModal:0,closeModal:0,io:0};
scheduleSave=()=>{uiCounts.scheduleSave++;};cache=()=>{uiCounts.cache++;};
saveHours=()=>{uiCounts.saveHours++;};saveCalendar=()=>{uiCounts.saveCalendar++;};saveProjects=()=>{uiCounts.saveProjects++;};
flush=async()=>{uiCounts.flush++;};flushMonthly=async()=>{uiCounts.flushMonthly++;};monthlyPersistDraft=async()=>{uiCounts.monthlyPersistDraft++;};
ensureYear=async()=>{};maybeAutoStart=()=>{};maybeAutoEnd=()=>{};clockNow=()=> '18:00:00';
const uiNames=FIXTURE_NAMES,uiProse=FIXTURE_PROSE;
const denyIO=()=>{uiCounts.io++;throw Error('Synthetic bilingual fixture must not access file handles');};
const fakeDirectory=name=>({name,kind:'directory',getDirectoryHandle:denyIO,getFileHandle:denyIO,entries:denyIO,values:denyIO,queryPermission:denyIO,requestPermission:denyIO});
data=C.make('2030-01-01');data.datasetId='bilingual-ui-synthetic';
data.records=Array.from({length:31},(_,index)=>{
 const date='2030-01-'+String(index+1).padStart(2,'0');
 const work=index<uiNames.length?uiNames[index]:uiProse+'\nSynthetic line A\nSynthetic line B\nSynthetic line C';
 return {...C.dayRow(date),project:uiNames[index%uiNames.length],work,workRich:R.fromText(work)};
});
const uiTask={version:1,blocks:[{kind:'task',depth:0,prefix:'[ ] ',checked:false,runs:[{text:uiProse}]}]};
if(!R.valid(uiTask,R.plain(uiTask)))throw Error('Invalid synthetic task document');
Object.assign(data.records[15],{work:R.plain(uiTask),workRich:uiTask});
hours=emptyHours();hours.settings.autoStart=false;hours.settings.autoEnd=false;
hours.records={'2030-01-15':{start:'09:00:00',end:'18:00:00',endSource:'manual',rule:{standardHours:8,lunchStart:'12:00',lunchEnd:'14:00'}}};
calendar=emptyAux('calendar');calendar.marks['2030-01-15']={type:'work'};rebuildHolidays();
catalog=emptyCatalog();for(const name of uiNames)catalog.projects[name]={...blankProject(),description:uiProse,descriptionRich:R.fromText(uiProse),versions:[{id:'synthetic-version',title:'保存',date:'2030-01-15',note:uiProse,noteRich:R.fromText(uiProse)}]};
now='2030-01-31';viewMonth='2030-01';viewYear='2030';viewMode='month';dir=fakeDirectory(MAIN);folder=fakeDirectory(PROJECT);
renderAll();
const uiRenderAll=renderAll;renderAll=function(...args){uiCounts.renderAll++;return uiRenderAll.apply(this,args);};
const uiOpenDialog=openDialog;openDialog=function(...args){uiCounts.openDialog++;return uiOpenDialog.apply(this,args);};
const uiStopEdit=stopEdit;stopEdit=function(...args){uiCounts.stopEdit++;return uiStopEdit.apply(this,args);};
const uiDialog=$('dialog'),uiShowModal=uiDialog.showModal,uiCloseModal=uiDialog.close;
uiDialog.showModal=function(...args){uiCounts.showModal++;return uiShowModal.apply(this,args);};
uiDialog.close=function(...args){uiCounts.closeModal++;return uiCloseModal.apply(this,args);};
window.bilingualUI={
 locale:()=>L.getLanguage(),sameLocale:()=>globalThis.WorklogLocale===L,
 counters:()=>({...uiCounts}),
 business:()=>JSON.stringify({data,hours,calendar,catalog,auxState,dirty,changeNumber,undoStack,redoStack}),
 state:()=>({data:C.clone(data),catalog:C.clone(catalog),changeNumber,editing:inlineEdit?{id:inlineEdit.id,col:inlineEdit.col}:null}),
 view:()=>({viewMode,viewMonth,viewYear,search:$('search').value,project:$('projectFilter').value,selectedProject,projectStatusFilter,selection:C.clone(selection)}),
 scroll:()=>{const el=contentScroller();return el===window?{top:scrollY,left:scrollX}:{top:el.scrollTop,left:el.scrollLeft};},
 scrollDown:()=>{contentScroller().scrollTo({top:240,left:0,behavior:'instant'});},
 edit:col=>startEdit('d:2030-01-15',col),stop:()=>stopEdit(),
 doc:()=>inlineEdit?.rich?.get()||projectRichEditor?.get()||dialogRichEditor?.get(),
 projects:()=>{selectedProject=uiNames[5];showProjects();},
 version:()=>editVersion(uiNames[5],'synthetic-version'),close:closeDialog
};
`.replace('FIXTURE_NAMES', () => JSON.stringify(names)).replace('FIXTURE_PROSE', () => JSON.stringify(prose));
const html = source.replace(bootAnchor, () => fixture);
// Compile fixture-injected scripts before connecting: fail explicitly on stale seams/syntax.
for (const [index, match] of [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].entries()) {
  new vm.Script(match[1], { filename: `bilingual-ui-inline-${index}.js` });
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function snapshot(page) {
  return page.evaluate(() => ({business:bilingualUI.business(),counters:bilingualUI.counters(),view:bilingualUI.view(),scroll:bilingualUI.scroll()}));
}
function unchanged(before, after, label) {
  assert.equal(after.business, before.business, `${label}: business data, versions, dirty state and undo stacks unchanged`);
  assert.deepEqual(after.counters, before.counters, `${label}: no save/cache, renderAll, stopEdit or modal reopening`);
  assert.deepEqual(after.view, before.view, `${label}: filters, selected rows and view unchanged`);
  assert.ok(Math.abs(after.scroll.top-before.scroll.top)<=2 && Math.abs(after.scroll.left-before.scroll.left)<=2,
    `${label}: scroll preserved (${JSON.stringify(before.scroll)} -> ${JSON.stringify(after.scroll)})`);
}
async function assertLanguage(page, locale, modal = false) {
  assert.equal(await page.evaluate(() => bilingualUI.locale()), locale);
  assert.equal(await page.evaluate(() => bilingualUI.sameLocale()), true, 'Main controller must expose its one locale instance');
  for (const selector of ['#languageToggle']) {
    const toggle = page.locator(selector);
    assert.equal(await toggle.count(), 1, `${selector}: one toggle`);
    assert.equal(await toggle.isVisible(), true, `${selector}: visible`);
    assert.equal((await toggle.innerText()).trim(), locale === 'zh-CN' ? 'EN' : '中');
    for (const attribute of ['aria-label', 'title']) {
      assert.match(await toggle.getAttribute(attribute) || '', locale === 'zh-CN' ? /English|英文|英语/i : /中文|Chinese/i,
        `${selector} ${attribute} names the target language`);
    }
  }
  assert.equal(await page.locator('[data-language-toggle],.language-toggle').count(), 1, 'Exactly one language entry in the document');
  assert.equal(await page.locator('#dialogLanguageToggle,.heading-actions [data-language-toggle]').count(), 0);
  assert.equal(await page.locator('#languageToggle').evaluate(el => el === window.bilingualLanguageButton && el.parentElement === window.bilingualLanguageFooter && el.parentElement === document.querySelector('.sidebar-foot')), true,
    'The original language button stays in the original sidebar footer at every width');
  if (modal) assert.equal(await page.locator('#dialog').evaluate(el => el.matches(':modal')), true,
    'API language checks retain the native modal; the sidebar is intentionally inert');
}
async function toggle(page, locale, {modal = false} = {}) {
  const before = await snapshot(page);
  // Modal coverage validates the existing controller API, not a click through its inert backdrop.
  if (modal) await page.evaluate(next => globalThis.DayMarkLanguageUI.setLanguage(next), locale);
  else await page.locator('#languageToggle').click();
  await page.waitForFunction(expected => bilingualUI.locale() === expected, locale);
  await settle(page);
  await assertLanguage(page, locale, modal);
  unchanged(before, await snapshot(page), `switch to ${locale}`);
}
// Retain actual references, not just HTML strings: replacing an editor with a lookalike fails.
async function remember(page, selectors, {focus = true, selection = true} = {}) {
  await page.evaluate(({selectors,focus,selection}) => {
    const nodes=selectors.flatMap(selector=>{
      const found=[...document.querySelectorAll(selector)];
      if(!found.length)throw Error('Missing identity target: '+selector);
      return found;
    });
    const s=getSelection();
    window.bilingualIdentity={focus:focus?document.activeElement:null,selection:selection&&s?{anchor:s.anchorNode,anchorOffset:s.anchorOffset,focus:s.focusNode,focusOffset:s.focusOffset}:null,
      nodes:nodes.map(node=>({node,text:node.textContent,value:'value' in node?node.value:undefined,start:node.selectionStart,end:node.selectionEnd,
        descendants:node.isContentEditable?[...node.querySelectorAll('*')]:[]}))};
  }, {selectors,focus,selection});
}
async function assertRemembered(page) {
  const problems = await page.evaluate(() => {
    const held=window.bilingualIdentity,problems=[];
    if(held.focus&&document.activeElement!==held.focus)problems.push('focus moved');
    if(held.selection){const s=getSelection(),old=held.selection;
      if(!s||s.anchorNode!==old.anchor||s.anchorOffset!==old.anchorOffset||s.focusNode!==old.focus||s.focusOffset!==old.focusOffset)problems.push('selection moved/replaced');}
    for(const item of held.nodes){const n=item.node;
      if(!n.isConnected)problems.push('node replaced: '+n.id+'/'+n.className);
      if(n.textContent!==item.text)problems.push('user text changed: '+n.id+'/'+n.className);
      if(item.value!==undefined&&n.value!==item.value)problems.push('input value changed: '+n.id);
      if(item.start!==undefined&&(n.selectionStart!==item.start||n.selectionEnd!==item.end))problems.push('input selection changed: '+n.id);
      if(item.descendants.some(child=>!child.isConnected||!n.contains(child)))problems.push('editor descendants replaced');
    }
    return problems;
  });
  assert.deepEqual(problems, [], 'Toggle preserves original user DOM, content, selection and focus');
}
async function selectText(page, selector, text) {
  await page.locator(selector).evaluate((el,text) => {
    el.focus({preventScroll:true});
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;
    while((node=walker.nextNode())){const at=node.textContent.indexOf(text);if(at<0)continue;
      const range=document.createRange();range.setStart(node,at);range.setEnd(node,at+text.length);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);return;}
    throw Error('Synthetic selection text absent: '+text);
  }, text);
}
async function literalRows(page) {
  for (let index=0;index<names.length;index++) {
    const row=`[data-row="d:2030-01-${String(index+1).padStart(2,'0')}"]`;
    assert.equal((await page.locator(`${row}[data-col="work"] .rt-content`).innerText()).trim(), names[index], 'Exact user work label stays literal');
    assert.equal(await page.locator(`${row}[data-col="project"] [data-project-name]`).textContent(), names[index], 'Exact user project label stays literal');
  }
  assert.equal(await page.locator('[data-synthetic="literal"]').count(), 0, 'Special characters must not become injected markup');
}
async function systemLabels(page) {
  return {
    work:await page.locator('#sideToday > span').innerText(),
    projects:await page.locator('#sideProjects > span').innerText(),
    placeholder:await page.locator('#search').getAttribute('placeholder'),
    filter:await page.locator('#projectFilter option[value=""]').innerText(),
    undoTitle:await page.locator('#undo').getAttribute('title'),
    undoAria:await page.locator('#undo').getAttribute('aria-label'),
    export:await page.locator('#exportExcel').getAttribute('title')
  };
}
function translated(zh, en, label) {
  for (const key of Object.keys(zh)) {
    assert.ok(zh[key] && en[key], `${label}.${key}: nonempty system copy in both languages`);
    assert.notEqual(en[key], zh[key], `${label}.${key}: system copy must translate`);
    assert.match(zh[key], /[\u3400-\u9fff]/u, `${label}.${key}: Chinese copy`);
    assert.match(en[key], /[A-Za-z]/, `${label}.${key}: English copy`);
    assert.doesNotMatch(en[key], /[\u3400-\u9fff]/u, `${label}.${key}: no untranslated Chinese system copy`);
  }
}

(async () => {
  const browser = await connectTestBrowser();
  const errors = [], blockedRequests = [];
  try {
    const context = await browser.newContext({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',locale:'en-US'});
    // Fresh context provides isolated localStorage/IndexedDB, regardless of any operator preferences.
    await context.addInitScript(() => {
      for(const name of ['showDirectoryPicker','showOpenFilePicker','showSaveFilePicker'])
        Object.defineProperty(window,name,{configurable:true,value:()=>{throw Error('File picker forbidden in synthetic bilingual acceptance');}});
    });
    await context.route('**/*', route => {
      const url=new URL(route.request().url());
      if(url.origin==='https://bilingual-ui.test'&&url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
      blockedRequests.push(route.request().url());return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror', error=>errors.push(error.message));
    page.on('console', message=>{if(message.type()==='error')errors.push('console: '+message.text());});
    await page.clock.setFixedTime(new Date('2030-01-31T18:00:00+08:00'));
    const ready=async()=>{await page.waitForFunction(()=>!!window.bilingualUI);await settle(page);await page.evaluate(()=>{window.bilingualLanguageButton=document.getElementById('languageToggle');window.bilingualLanguageFooter=document.querySelector('.sidebar-foot');});};
    await page.goto('https://bilingual-ui.test/');await ready();
    await assertLanguage(page,'zh-CN');
    const initialBusiness=await page.evaluate(()=>bilingualUI.business());
    const zh=await systemLabels(page);
    assert.equal(zh.work,'工作');assert.equal(zh.projects,'项目');
    await literalRows(page);
    const task=page.locator('[data-row="d:2030-01-16"][data-col="work"] .rt-check');
    const taskZh=await task.getAttribute('aria-label');
    await remember(page,['[data-row="d:2030-01-16"][data-col="work"] .rt-content','[data-row="d:2030-01-16"][data-col="work"] .rt-check'],{focus:false,selection:false});
    await toggle(page,'en');await assertRemembered(page);await literalRows(page);
    const en=await systemLabels(page);translated(zh,en,'main');
    assert.equal(en.work,'Work');assert.equal(en.projects,'Projects');
    translated({task:taskZh},{task:await task.getAttribute('aria-label')},'rendered task ARIA');
    assert.equal(await task.getAttribute('aria-checked'),'false');
    assert.equal(await page.evaluate(()=>bilingualUI.business()),initialBusiness);
    await toggle(page,'zh-CN');assert.deepEqual(await systemLabels(page),zh);await literalRows(page);
    await toggle(page,'en');await page.reload();await ready();await assertLanguage(page,'en');
    assert.deepEqual(await systemLabels(page),en,'Persisted English is applied on initial render');
    await literalRows(page);await toggle(page,'zh-CN');await page.reload();await ready();await assertLanguage(page,'zh-CN');
    assert.deepEqual(await systemLabels(page),zh,'Persisted Chinese is applied on initial render');
    console.log('PASS: Chinese default despite en-US browser, two-way persisted preference, literal user labels, task ARIA and system text/tooltips');

    // Work rich editor: a real format command creates undo history before switching.
    await page.evaluate(()=>bilingualUI.edit('work'));
    const editor='.cell.editing .rt-editor';
    await selectText(page,editor,'工作');await page.locator('.cell.editing [data-rt="bold"]').click();
    const formatted=await page.evaluate(()=>bilingualUI.doc());
    assert.ok(formatted.blocks.some(block=>block.runs?.some(run=>run.bold&&run.text.includes('工作'))));
    await selectText(page,editor,'项目');
    const richZh=await page.locator('.cell.editing [data-rt="bold"]').getAttribute('title');
    await remember(page,[editor]);
    // Observe the actual pointer event: a synthetic click() alone cannot prove blur prevention.
    await page.evaluate(()=>{
      window.bilingualPointer=[];
      // Read the retained event after dispatch; a microtask at window capture can run before document capture.
      window.addEventListener('pointerdown',event=>{if(event.target.closest?.('#languageToggle'))bilingualPointer.push(event);},{capture:true});
    });
    await toggle(page,'en');await assertRemembered(page);
    assert.deepEqual(await page.evaluate(()=>bilingualPointer.map(event=>event.defaultPrevented)),[true],'Main pointerdown is prevented before focus/blur');
    translated({bold:richZh},{bold:await page.locator('.cell.editing [data-rt="bold"]').getAttribute('title')},'rich toolbar');
    assert.deepEqual(await page.evaluate(()=>bilingualUI.doc()),formatted);
    await toggle(page,'zh-CN');await assertRemembered(page);
    await page.locator('.cell.editing [data-rt="undo"]').click();
    assert.ok(!(await page.evaluate(()=>bilingualUI.doc())).blocks.some(block=>block.runs?.some(run=>run.bold)),'Existing editor undo remains functional');
    await page.locator('.cell.editing [data-rt="redo"]').click();
    assert.deepEqual(await page.evaluate(()=>bilingualUI.doc()),formatted,'Existing editor redo remains functional');

    // Synthetic IME: uncommitted DOM text must not be serialized by a language click.
    await selectText(page,editor,'项目');
    const preComposition=await snapshot(page), preChange=await page.evaluate(()=>bilingualUI.state().changeNumber);
    await page.locator(editor).evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      const p=document.createElement('p');p.textContent='合成输入未提交';el.append(p);
      el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertCompositionText',data:'合成输入未提交',isComposing:true}));
    });
    await remember(page,[editor]);
    await page.locator('#languageToggle').click();await settle(page);
    await assertLanguage(page,'zh-CN');await assertRemembered(page);
    unchanged(preComposition,await snapshot(page),'synthetic IME before compositionend');
    await page.locator(editor).dispatchEvent('compositionend',{data:'合成输入未提交',bubbles:true});
    await page.waitForFunction(()=>bilingualUI.locale()==='en');await settle(page);
    await assertLanguage(page,'en');await assertRemembered(page);
    const committed=await page.evaluate(()=>bilingualUI.state());
    assert.equal(committed.changeNumber,preChange+1,'Only compositionend commits the composed edit once');
    assert.equal(committed.data.records.find(row=>row.id==='d:2030-01-15').work.split('合成输入未提交').length-1,1);
    assert.equal(committed.editing.col,'work');
    await toggle(page,'zh-CN');await page.evaluate(()=>bilingualUI.stop());
    console.log('PASS: inline rich identity/content/selection/focus/undo; synthetic IME defers switch without forced commit (not real-IME proof)');

    // The plain project cell editor must not blur/commit/merge merely to change language.
    await page.evaluate(()=>bilingualUI.edit('project'));
    await page.locator('.cell-editor.active').fill(prose);
    await page.locator('.cell-editor.active').evaluate(el=>el.setSelectionRange(1,7));
    await remember(page,['.cell-editor.active'],{selection:false});
    await toggle(page,'en');await assertRemembered(page);await toggle(page,'zh-CN');await assertRemembered(page);
    await page.evaluate(()=>bilingualUI.stop());

    await page.evaluate(()=>bilingualUI.projects());await settle(page);
    assert.equal(await page.locator('.project-title').textContent(),names[5]);
    assert.equal((await page.locator('#projectDesc').innerText()).trim(),prose);
    const statusZh=await page.locator('#projectStatus option').allTextContents();
    const statusValues=await page.locator('#projectStatus option').evaluateAll(options=>options.map(option=>option.value));
    await page.locator('[data-action="editDescription"]').click();
    await selectText(page,'#projectDesc .rt-editor','Work');
    await remember(page,['#projectDesc .rt-editor','.project-title']);
    const description=await page.evaluate(()=>bilingualUI.doc());
    await toggle(page,'en');await assertRemembered(page);
    const statusEn=await page.locator('#projectStatus option').allTextContents();
    assert.equal(statusZh.length,3);assert.equal(statusEn.length,3);
    translated(Object.fromEntries(statusZh.map((value,index)=>[index,value])),Object.fromEntries(statusEn.map((value,index)=>[index,value])),'project status options');
    assert.deepEqual(await page.locator('#projectStatus option').evaluateAll(options=>options.map(option=>option.value)),statusValues,'Canonical status values never translate');
    assert.deepEqual(await page.evaluate(()=>bilingualUI.doc()),description);
    await toggle(page,'zh-CN');await assertRemembered(page);
    await page.locator('#projectDesc [data-rt="done"]').click();
    console.log('PASS: project cell and description editors preserved; status display translates without changing canonical values');

    // Actual version modal, not a fabricated dialog; its pending form and link panel stay open.
    await page.evaluate(()=>bilingualUI.version());await settle(page);await assertLanguage(page,'zh-CN',true);
    const title=page.locator('#versionTitle'),date=page.locator('#versionDate');
    await title.fill(prose.slice(0,75));await date.fill('2030-01-20');
    await selectText(page,'#versionNote .rt-editor','Work');
    await page.locator('#versionNote [data-rt="link"]').click();
    const url='https://example.invalid/工作?label=Work&literal=%3CProjects%3E#保存';
    await page.locator('#versionNote [data-field="url"]').fill(url);
    await page.locator('#versionNote [data-field="url"]').evaluate(el=>el.setSelectionRange(8,25));
    const modalZh={title:await page.locator('#dialogTitle').innerText(),save:await page.locator('#dialogFooter .primary').innerText(),close:await page.locator('#dialogClose').getAttribute('aria-label')};
    assert.equal(modalZh.save.trim(),'保存');
    await remember(page,['#versionTitle','#versionDate','#versionNote .rt-editor','#versionNote [data-field="url"]'],{selection:false});
    const pendingDoc=await page.evaluate(()=>bilingualUI.doc());
    await toggle(page,'en',{modal:true});await assertRemembered(page);
    const modalEn={title:await page.locator('#dialogTitle').innerText(),save:await page.locator('#dialogFooter .primary').innerText(),close:await page.locator('#dialogClose').getAttribute('aria-label')};
    translated(modalZh,modalEn,'version modal');assert.equal(modalEn.save.trim(),'Save');
    assert.equal(await page.locator('#dialogEyebrow').textContent(),names[5],'Business project title that resembles UI copy remains literal');
    assert.equal(await page.locator('#versionNote [data-field="url"]').isVisible(),true);
    assert.equal(await page.locator('#versionNote [data-field="url"]').inputValue(),url);
    assert.deepEqual(await page.evaluate(()=>bilingualUI.doc()),pendingDoc);
    await toggle(page,'zh-CN',{modal:true});await assertRemembered(page);
    assert.deepEqual({title:await page.locator('#dialogTitle').innerText(),save:await page.locator('#dialogFooter .primary').innerText(),close:await page.locator('#dialogClose').getAttribute('aria-label')},modalZh);
    // Form-input composition is also deferred, independently of the rich editor's own handler.
    await title.focus();await title.dispatchEvent('compositionstart',{bubbles:true});
    await remember(page,['#versionTitle','#versionDate','#versionNote .rt-editor','#versionNote [data-field="url"]'],{selection:false});
    const modalComposition=await snapshot(page);
    // Synthetic composition + API toggle: no user-accessible control exists inside the modal.
    await page.evaluate(()=>globalThis.DayMarkLanguageUI.toggle());await settle(page);
    await assertLanguage(page,'zh-CN',true);unchanged(modalComposition,await snapshot(page),'modal synthetic IME pending');
    await title.dispatchEvent('compositionend',{bubbles:true,data:'保存'});
    await page.waitForFunction(()=>bilingualUI.locale()==='en');await settle(page);
    await assertLanguage(page,'en',true);unchanged(modalComposition,await snapshot(page),'modal composition ends without form save');
    await assertRemembered(page);await page.evaluate(()=>bilingualUI.close());
    console.log('PASS: API switches native modal in place (sidebar remains inert); pending title/date/rich note/link URL, focus and selections preserved; translated dialog controls');

    // Fresh synthetic boot discards deliberate edits, not real data. Scroll and filter assertions
    // run separately so a restrictive filter cannot make a meaningless zero-scroll test pass.
    await page.reload();await ready();await assertLanguage(page,'en');
    await page.evaluate(()=>bilingualUI.scrollDown());await settle(page);
    assert.ok((await snapshot(page)).scroll.top>0,'Fixture must actually scroll');
    await toggle(page,'zh-CN');await toggle(page,'en');
    await page.locator('#search').fill('Work');
    await page.locator('#projectFilter').selectOption({value:'Work'});
    await page.waitForTimeout(400);await settle(page); // Existing search debounce; not a language timing assertion.
    const filteredWork=page.locator('#recordsView .result-row .result-content .rt-content');
    assert.equal(await filteredWork.count(),5,'Synthetic Work project/search matches days 4, 10, 16, 22 and 28');
    const filtered=await filteredWork.allTextContents();
    await toggle(page,'zh-CN');assert.deepEqual(await filteredWork.allTextContents(),filtered);
    await toggle(page,'en');assert.deepEqual(await filteredWork.allTextContents(),filtered);
    assert.equal(await page.locator('#search').inputValue(),'Work');assert.equal(await page.locator('#projectFilter').inputValue(),'Work');
    assert.equal((await page.evaluate(()=>bilingualUI.counters())).io,0);
    assert.deepEqual(blockedRequests,[],'Single HTML must not request any external dependencies');
    assert.deepEqual(errors,[],'No runtime or console errors across language switches');
    console.log('PASS: nonzero scroll and active filters preserved; no switch-triggered business version/save or runtime errors');
    console.log('ALL SYNTHETIC BILINGUAL UI CHECKS PASSED; real OS IME and formal-directory persistence are not covered');
  } finally {
    await browser.close(); // Disconnect this lease; never stop the shared Chrome process.
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
