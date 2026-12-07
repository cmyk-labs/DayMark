'use strict';
// Complement bilingual-ui-regression: rendered English copy and responsive layout, not disk/IME acceptance.
// --check-fixture compiles every injected inline script without loading Playwright or connecting Chrome.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const paths = require('../tools/paths.cjs');
const source = paths.readApplication();
const anchor = 'await bootFiles();';
assert.equal(source.split(anchor).length - 1, 1, 'Expected one disk-boot replacement seam');
const names = ['Synthetic Atlas', 'Synthetic Beacon', 'Synthetic Cedar'];
const prose = 'Synthetic progress: reviewed the sample, checked the result, and documented the next step.';
assert.ok([...names, prose, 'Synthetic release 1'].every(text => /^[\x20-\x7e]+$/.test(text)));
const fixture = String.raw`
// No file boot, real handles, persistence or auto clock entries. UI/controllers remain real.
const layoutCounts={save:0,cache:0,flush:0,io:0};
scheduleSave=()=>{layoutCounts.save++;};cache=()=>{layoutCounts.cache++;};
saveHours=saveCalendar=saveProjects=()=>{layoutCounts.save++;};
flush=flushMonthly=monthlyPersistDraft=async()=>{layoutCounts.flush++;};
ensureYear=async()=>{};maybeAutoStart=maybeAutoEnd=()=>{};clockNow=()=> '18:00:00';
const denyLayoutIO=()=>{layoutCounts.io++;throw Error('File IO forbidden in synthetic layout fixture');};
const layoutDirectory=name=>({name,kind:'directory',getDirectoryHandle:denyLayoutIO,getFileHandle:denyLayoutIO,
 entries:denyLayoutIO,values:denyLayoutIO,queryPermission:denyLayoutIO,requestPermission:denyLayoutIO});
const layoutNames=FIXTURE_NAMES,layoutProse=FIXTURE_PROSE;
data=C.make('2030-01-01');data.datasetId='bilingual-layout-synthetic';
data.records=Array.from({length:31},(_,i)=>{
 const date='2030-01-'+String(i+1).padStart(2,'0'),work=layoutProse+'\nSynthetic detail '+(i+1);
 return {...C.dayRow(date),project:layoutNames[i%layoutNames.length],work,workRich:R.fromText(work)};
});
hours=emptyHours();hours.settings.autoStart=false;hours.settings.autoEnd=false;
hours.records={'2030-01-15':{start:'09:00:00',end:'18:00:00',endSource:'manual',rule:{standardHours:8,lunchStart:'12:00',lunchEnd:'14:00'}}};
calendar=emptyAux('calendar');calendar.marks['2030-01-15']={type:'work'};rebuildHolidays();
catalog=emptyCatalog();catalog.version=2;catalog.groups=[{id:'synthetic-group',name:'Synthetic group'}];
for(const name of layoutNames)catalog.projects[name]={...blankProject(),groupId:'synthetic-group',description:layoutProse,
 descriptionRich:R.fromText(layoutProse),versions:[{id:'synthetic-version',title:'Synthetic release 1',date:'2030-01-15',note:layoutProse,noteRich:R.fromText(layoutProse)}]};
now='2030-01-31';viewMonth='2030-01';viewYear='2030';viewMode='month';
dir=layoutDirectory(MAIN);folder=layoutDirectory(PROJECT);renderAll();
window.bilingualLayout={
 locale:()=>L.getLanguage(),counts:()=>({...layoutCounts}),
 business:()=>JSON.stringify({data,hours,calendar,catalog,auxState,dirty,changeNumber,undoStack,redoStack}),
 view:()=>JSON.stringify({viewMode,viewMonth,viewYear,selectedProject,projectStatusFilter,selection,
  hoursTab,hoursDetailScope,hoursMonth,hoursWeek,hoursSummaryYear,hoursSummarySort,hoursMissingOnly,
  search:$('search').value,project:$('projectFilter').value}),
 work:mode=>{viewMode=mode;viewMonth='2030-01';viewYear='2030';renderAll();},
 showHours,showProjects:()=>{selectedProject=layoutNames[0];showProjects();},
 editHours:()=>editHours('2030-01-15'),editHourSettings,showHoursGuide,
 editProjectAppearance:()=>editProjectAppearance(layoutNames[0]),
 editProjectGroup:()=>editProjectGroup('synthetic-group'),editDescription,
 editVersion:()=>editVersion(layoutNames[0],'synthetic-version'),
 showWorkExport,showSummaryDialog,showHelp,editRecordStart,
 editWork:()=>startEdit('d:2030-01-01','work'),
 mergeWork:()=>{selectCell('d:2030-01-01','work');selectCell('d:2030-01-02','work',true);mergeSelected();},
 addWork:()=>addDate('2030-02-01')
};
`.replace('FIXTURE_NAMES', () => JSON.stringify(names)).replace('FIXTURE_PROSE', () => JSON.stringify(prose));
const html = source.replace(anchor, () => fixture);
const inlineScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
assert.ok(inlineScripts.length, 'Application inline scripts must be present');
for (const [index, match] of inlineScripts.entries()) {
  new vm.Script(match[1], {filename: `bilingual-layout-inline-${index}.js`});
}

const cases = [
  {name:'work-month',view:'month'},
  {name:'work-cell',view:'month',open:'editWork',editor:'.cell.editing .rt-editor'},
  {name:'work-merge',view:'month',open:'mergeWork',modal:true,editor:'#mergeValue .rt-editor'},
  {name:'work-new-date',view:'month',open:'addWork',modal:true,editor:'#scheduleWork .rt-editor'},
  {name:'work-year',view:'year'},
  {name:'projects',view:'projects'},
  {name:'hours-daily',view:'hours'},
  {name:'hours-week',view:'hours',week:true},
  {name:'hours-weekly',view:'hours',tab:'weekly'},
  {name:'hours-monthly',view:'hours',tab:'monthly'},
  {name:'hours-edit',view:'hours',open:'editHours',modal:true,fill:['#hourStart','08:45']},
  {name:'hours-settings',view:'hours',open:'editHourSettings',modal:true,fill:['#standardHours','7.5']},
  {name:'hours-guide',view:'hours',open:'showHoursGuide',modal:true},
  {name:'project-appearance',view:'projects',open:'editProjectAppearance',modal:true},
  {name:'project-group',view:'projects',open:'editProjectGroup',modal:true,fill:['#projectGroupName','Pending synthetic group']},
  // editDescription is an inline rich editor in the current HTML, NOT a native modal.
  {name:'project-description',view:'projects',open:'editDescription',editor:'#projectDesc .rt-editor'},
  {name:'project-version',view:'projects',open:'editVersion',modal:true,fill:['#versionTitle','Pending synthetic release'],editor:'#versionNote .rt-editor'},
  {name:'work-export',view:'month',open:'showWorkExport',modal:true,customExport:true},
  {name:'markdown-summary',view:'month',open:'showSummaryDialog',modal:true,fill:['#summaryMarkdown','## Pending synthetic summary\n\nKeep this unsaved ASCII draft.']},
  {name:'help',view:'month',open:'showHelp',modal:true},
  {name:'record-start',view:'month',open:'editRecordStart',modal:true,fill:['#recordStartDate','2029-12-31']}
];
async function settle(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // Geometry/visibility is measured after the real finite dialog entrance animation,
    // not during its initial opacity:0 / scale(.985) frame. Do not disable animations.
    const animations=document.getAnimations().filter(a=>a.effect?.target?.closest?.('dialog,.edit-bar')&&a.effect.getTiming().iterations!==Infinity);
    await Promise.all(animations.map(a=>a.finished.catch(()=>{})));
    await new Promise(resolve=>requestAnimationFrame(resolve));
  });
}
async function prepare(page, test) {
  await page.evaluate(view => {
    if(view==='projects')bilingualLayout.showProjects();
    else if(view==='hours')bilingualLayout.showHours();
    else bilingualLayout.work(view);
  }, test.view);
  if(test.tab)await page.locator(`[data-action="setHoursTab"][data-tab="${test.tab}"]`).click();
  if(test.week) {
    // Use the actual UI's range selector, not replacement rendering or fabricated markup.
    await page.locator('[data-action="setHoursDetailScope"][data-scope="week"]').click();
  }
  if(test.open)await page.evaluate(name => bilingualLayout[name](), test.open);
  if(test.modal)assert.equal(await page.locator('#dialog').evaluate(el => el.matches(':modal')), true, test.name+': native modal');
  if(test.editor) {
    assert.equal(await page.locator(test.editor).isVisible(), true, test.name+': real rich editor');
    await page.locator(test.editor).fill(prose+' Pending synthetic rich draft.');
  }
  if(test.customExport) {
    await page.locator('input[name="workExportScope"][value="custom"]').check();
    await page.locator('#workExportStart').fill('2030-01-10');
    await page.locator('#workExportEnd').fill('2030-01-25');
  }
  if(test.fill)await page.locator(test.fill[0]).fill(test.fill[1]);
  if(test.name==='project-appearance') {
    await page.locator('input[name="projectColor"][value="blue"]').check();
    await page.locator('#projectGroupChoice').selectOption('');
  }
  // Exercise real collapsed help copy too; closed details are otherwise correctly invisible to the scanner.
  if(test.modal)await page.locator('#dialog details').evaluateAll(nodes => nodes.forEach(node => {node.open=true;}));
  await settle(page);
}
async function remember(page) {
  return page.evaluate(() => {
    window.layoutHeld=[...document.querySelectorAll('input,select,textarea,[contenteditable="true"]')].map(node => ({
      node,value:'value' in node?node.value:null,checked:'checked' in node?node.checked:null,
      rich:node.isContentEditable?node.innerHTML:null
    }));
    return {business:bilingualLayout.business(),view:bilingualLayout.view(),counts:bilingualLayout.counts()};
  });
}
async function preserved(page, before) {
  const after=await page.evaluate(() => ({business:bilingualLayout.business(),view:bilingualLayout.view(),counts:bilingualLayout.counts(),
    inputs:layoutHeld.flatMap(({node,value,checked,rich}) => {
      const name=node.id||node.getAttribute('name')||node.className;
      return [!node.isConnected&&`${name}: input/editor replaced`,value!==null&&node.value!==value&&`${name}: value changed`,
        checked!==null&&node.checked!==checked&&`${name}: checked state changed`,rich!==null&&node.innerHTML!==rich&&`${name}: user rich content changed`].filter(Boolean);
    })}));
  assert.deepEqual(after.inputs, [], 'Pending input values, canonical select values and rich DOM stay intact');
  assert.equal(after.business,before.business,'Language switch must not mutate business/dirty/undo state');
  assert.equal(after.view,before.view,'Language switch must preserve view, filters and selection');
  assert.deepEqual(after.counts,before.counts,'Language switch must not save, cache, flush or access files');
}

async function audit(page, english, modal) {
  return page.evaluate(({english,modal}) => {
    const findings=[],allowed=[];
    const han=/[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]/u;
    const locate=el => {
      if(el.id)return '#'+el.id;
      const parts=[];
      for(let n=el;n&&n!==document.body;n=n.parentElement) {
        if(n.id){parts.unshift('#'+n.id);break;}
        const siblings=n.parentElement?[...n.parentElement.children].filter(x=>x.tagName===n.tagName):[];
        parts.unshift(n.tagName.toLowerCase()+(siblings.length>1?`:nth-of-type(${siblings.indexOf(n)+1})`:''));
      }
      return parts.join(' > ');
    };
    const visible=el => {
      if(!el||el.closest('[hidden],script,style,template,noscript'))return false;
      for(let node=el;node;node=node.parentElement) {
        const css=getComputedStyle(node);
        if(css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||Number(css.opacity)===0)return false;
        if(node.tagName==='DETAILS'&&!node.open&&el!==node&&!node.querySelector(':scope > summary')?.contains(el))return false;
      }
      return [...el.getClientRects()].some(rect=>rect.width>0&&rect.height>0);
    };
    const scan=(el,kind,text) => {
      if(!text||!han.test(text))return;
      // Intentional target-language glyph, independently asserted below; NOT translated prose.
      if(el.id==='languageToggle'&&((kind==='text'&&text.trim()==='中')||(['title','aria-label'].includes(kind)&&text==='切换到中文'))) {
        allowed.push({node:locate(el),kind,text,reason:'Exact target-language label required by the bilingual control contract'});return;
      }
      findings.push({kind:'untranslated-'+kind,node:locate(el),text});
    };
    const width=document.documentElement.clientWidth;
    const scrollWidth=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth);
    if(scrollWidth>width+1) {
      const offenders=[...document.body.querySelectorAll('*')].filter(visible).flatMap(el=>{
        const r=el.getBoundingClientRect();return r.left < -1||r.right > width+1?[{node:locate(el),left:r.left,right:r.right,width:r.width}]:[];
      });
      findings.push({kind:'document-horizontal-overflow',width,scrollWidth,offenders});
    }
    if(document.querySelectorAll('[data-language-toggle],.language-toggle').length!==1)findings.push({kind:'language-toggle-not-unique'});
    if(document.querySelector('#dialogLanguageToggle,.heading-actions [data-language-toggle]'))findings.push({kind:'extra-language-entry'});
    if(modal&&!document.getElementById('dialog')?.matches(':modal'))findings.push({kind:'native-modal-lost'});
    for(const id of ['languageToggle']) {
      const el=document.getElementById(id),r=el?.getBoundingClientRect();
      if(!visible(el)||!r||r.width<=0||r.height<=0||r.left < -1||r.top < -1||r.right>innerWidth+1||r.bottom>innerHeight+1)
        findings.push({kind:'language-toggle-outside-viewport',node:'#'+id,rect:r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom}:null});
      if(el?.textContent.trim()!==(english?'中':'EN'))findings.push({kind:'language-toggle-label',node:'#'+id,text:el?.textContent});
      for(const attr of ['aria-label','title'])if(el?.getAttribute(attr)!==(english?'切换到中文':'Switch to English'))findings.push({kind:'language-toggle-target-'+attr,node:'#'+id,text:el?.getAttribute(attr)});
      if(el!==window.layoutLanguageButton||el?.parentElement!==window.layoutLanguageFooter||el?.parentElement!==document.querySelector('.sidebar-foot'))findings.push({kind:'language-toggle-moved-or-replaced'});
      // Native modals make the sidebar inert; only non-modal phases assert pointer reachability.
      if(!modal&&r&&!el?.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))findings.push({kind:'language-toggle-obscured'});
    }
    if(english) {
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;
      while((node=walker.nextNode())) {
        const el=node.parentElement;
        // User rich text and input values are data, not system labels. Their ARIA/tooltip attributes ARE scanned.
        if(!visible(el)||el.closest('textarea,input,select,option,.rt-content,.rt-editor,[contenteditable="true"]'))continue;
        const range=document.createRange();range.selectNodeContents(node);
        if([...range.getClientRects()].some(r=>r.width>0&&r.height>0))scan(el,'text',node.textContent);
      }
      for(const el of document.body.querySelectorAll('*')) {
        if(!visible(el))continue;
        for(const attr of ['title','aria-label','aria-description','aria-valuetext','placeholder','alt','data-project-tip','data-tooltip','data-label'])
          scan(el,attr,el.getAttribute(attr));
        if(el.tagName==='SELECT')for(const option of el.options) {
          const css=getComputedStyle(option);
          if(!option.closest('[hidden]')&&css.display!=='none'&&css.visibility!=='hidden')scan(option,'option-label',option.label);
        }
        for(const pseudo of ['::before','::after']) {
          const css=getComputedStyle(el,pseudo),text=css.content;
          if(css.display!=='none'&&css.visibility!=='hidden'&&Number(css.opacity)!==0&&text&&text!=='none'&&text!=='normal')scan(el,pseudo,text);
        }
      }
    }
    return {findings,allowed,viewport:{width:innerWidth,height:innerHeight},document:{width,scrollWidth}};
  },{english,modal});
}

async function main() {
  const output=paths.outputDir(__filename);
  const report={fixture:'ASCII-only synthetic user content; 2030-01-31 18:00 Asia/Shanghai',
    widths:[320,390,760,1440],height:960,cases:cases.map(test=>test.name),checks:[],failures:[],screenshots:[],
    boundaries:['No real file IO, history/recovery, downloads, clipboard writes or real OS IME.',
      'Description is the real inline editor, not an invented modal.',
      'Modal language switching uses DayMarkLanguageUI API; the sole sidebar button remains inert until close.',
      'Generated Markdown value is user-editable data; an ASCII pending draft is preserved during toggles.',
      'Offscreen scrollable rendered copy is scanned; hidden DOM and canonical value/data attributes are not.']};
  const {connectTestBrowser}=require('../tools/test-browser.cjs');
  let browser;
  const fail=(test,width,phase,error)=>report.failures.push({case:test.name,width,phase,message:String(error?.stack||error)});
  try {
    browser=await connectTestBrowser();
    for(const width of report.widths)for(const test of cases) {
      let context,page;
      const capture=async suffix => {
        const file=`${width}-${test.name}-${suffix}.png`;
        try {await page.screenshot({path:path.join(output,file),fullPage:true,timeout:15000});report.screenshots.push(file);}
        catch(error){fail(test,width,'screenshot-'+suffix,error);}
      };
      try {
        context=await browser.newContext({viewport:{width,height:report.height},timezoneId:'Asia/Shanghai',locale:'en-US'});
        await context.addInitScript(() => {
          for(const name of ['showDirectoryPicker','showOpenFilePicker','showSaveFilePicker'])
            Object.defineProperty(window,name,{configurable:true,value:()=>{throw Error('Picker forbidden in synthetic layout regression');}});
        });
        await context.route('**/*',route => {
          if(route.request().url()==='https://bilingual-layout.test/')return route.fulfill({contentType:'text/html',body:html});
          fail(test,width,'external-request',route.request().url());return route.abort();
        });
        page=await context.newPage();page.setDefaultTimeout(4000);
        page.on('pageerror',error=>fail(test,width,'pageerror',error));
        page.on('console',message=>{if(message.type()==='error')fail(test,width,'console',message.text());});
        page.on('download',()=>fail(test,width,'unexpected-download','No export action should run'));
        await page.clock.setFixedTime(new Date('2030-01-31T18:00:00+08:00'));
        await page.goto('https://bilingual-layout.test/');
        await page.waitForFunction(()=>!!window.bilingualLayout);await settle(page);
        await page.evaluate(()=>{window.layoutLanguageButton=document.getElementById('languageToggle');window.layoutLanguageFooter=document.querySelector('.sidebar-foot');});
        assert.equal(await page.evaluate(()=>bilingualLayout.locale()),'zh-CN','Fresh isolated context starts in Chinese');
        await prepare(page,test);
        const inspect=async(locale,phase)=>{
          const result=await audit(page,locale==='en',!!test.modal);
          report.checks.push({case:test.name,width,phase,locale,...result});
          for(const finding of result.findings)report.failures.push({case:test.name,width,phase,...finding});
          if(result.findings.length&&locale!=='en')await capture(phase);
        };
        await inspect('zh-CN','initial');
        // Independent phases collect all findings, including reverse-toggle failures, before the next case.
        for(const [locale,phase] of [['en','english'],['zh-CN','return-chinese']]) {
          try {
            const before=await remember(page);
            // Mechanism coverage only while modal: never force-click the inert sidebar.
            if(test.modal)await page.evaluate(next=>globalThis.DayMarkLanguageUI.setLanguage(next),locale);
            else await page.locator('#languageToggle').click();
            await settle(page);
            const actual=await page.evaluate(()=>bilingualLayout.locale());
            if(actual!==locale)fail(test,width,phase,`Expected ${locale}, got ${actual}; English scan cannot stand in for a successful switch`);
            // Even if preservation fails, still audit every rendered node in this phase.
            try {await preserved(page,before);}catch(error){fail(test,width,phase+'-preservation',error);}
            await inspect(actual,phase);
          } catch(error) {fail(test,width,phase,error);await capture(phase+'-error');}
          if(locale==='en'&&(report.failures.some(f=>f.case===test.name&&f.width===width)||([320,1440].includes(width)&&['work-month','projects','hours-daily'].includes(test.name))))await capture('english');
        }
        assert.equal(await page.evaluate(()=>bilingualLayout.counts().io),0,'No attempted handle access');
      } catch(error) {
        fail(test,width,'setup-or-final-check',error);
        if(page)await capture('error');
      } finally {
        if(context)try {await context.close();}catch(error){fail(test,width,'context-close',error);}
      }
    }
  } catch(error) {report.failures.push({phase:'connection-or-run',message:String(error.stack||error)});}
  finally {
    if(browser)try {await browser.close();}catch(error){report.failures.push({phase:'disconnect',message:String(error.stack||error)});}
    // All cases and all node-level findings survive failure; never overwrite another run's artifacts.
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
  console.log(`Layout/copy report: ${path.join(output,'report.json')}`);
  console.log(`${report.checks.length} phase audits; ${report.failures.length} failures; ${report.screenshots.length} screenshots`);
  for(const failure of report.failures)console.error(JSON.stringify(failure));
  if(report.failures.length)process.exitCode=1;
}
if(process.argv.includes('--check-fixture')) {
  console.log(`PASS: ${inlineScripts.length} fixture-injected scripts compile; ${cases.length} scenarios declared; no browser connected`);
} else {
  main().catch(error=>{console.error(error);process.exitCode=1;});
}
