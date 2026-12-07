const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const root=path.join(__dirname,'../../..'),out=process.env.WORKLOG_TEST_OUTPUT||require('../tools/paths.cjs').outputDir(__filename);fs.mkdirSync(out,{recursive:true});
const R=require('../src/worklog-rich.js');
const source=require('../tools/paths.cjs').readApplication();
for(const [i,m]of [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].entries())new vm.Script(m[1],{filename:'inline-'+i});
const sample=require('../fixtures/ui-records.cjs')();
sample.records.forEach(r=>{r.workRich=R.fromText(r.work,true);assert.equal(R.plain(r.workRich),r.work);});
const bridge=String.raw`
scheduleSave=()=>{};cache=()=>{};saveHours=()=>{};saveCalendar=()=>{};saveProjects=()=>{};ensureYear=async()=>{};maybeAutoStart=()=>{};maybeAutoEnd=()=>{};
data=C.validate(SAMPLE);now='2026-11-19';viewMonth='2026-11';viewYear='2026';dir={name:MAIN};folder=null;calendar=emptyAux('calendar');hours=emptyHours();hours.settings.autoStart=false;hours.settings.autoEnd=false;
const project='合成测试项目';catalog={version:1,projects:{[project]:{description:'项目背景\n1. 检测异常\n2. 降低误报',status:'active',versions:[{id:'v10',title:'v10',date:now,note:'1. 完善规则\n2. 补充评测'}]}}};
renderAll();
window.rtTest={
 state:()=>C.clone(data),catalog:()=>C.clone(catalog),edit:(day)=>startEdit('d:'+day,'work'),stop:(commit=true)=>stopEdit({commit}),
 work:()=>{viewMode='month';renderAll();},projects:()=>showProjects(),version:()=>editVersion(project,'v10'),
 doc:()=>inlineEdit?.rich?.get(),undo:()=>undoRedo(false),redo:()=>undoRedo(true),
 installDoc(doc,id='d:2026-11-19'){stopEdit({render:false});for(const target of C.affected(data,id,'work')){const row=C.ensure(data,target);row.work=R.plain(doc);row.workRich=C.clone(doc);}viewMode='month';renderAll();},
 bytes:()=>Array.from(buildWorkbook(data)),projectBytes:()=>Array.from(buildProjectWorkbook()),
 reload:()=>{data=C.validate(JSON.parse(JSON.stringify(data)));catalog=parseCatalog(JSON.stringify(catalog));renderAll();},
 fixture(text){stopEdit({render:false});data.records.push({id:'d:2026-11-20',date:'2026-11-20',order:0,work:text,workRich:R.fromText(text),project});renderAll();startEdit('d:2026-11-20','work');},
 merge(){stopEdit({render:false});const a=C.getRow(data,'d:2026-11-17'),b=C.getRow(data,'d:2026-11-18');const value=a.work+'\n'+b.work;C.merge(data,[a.id,b.id],'work',value);return {value,rich:C.getRow(data,a.id).workRich};},
  theme:t=>applyTheme(t,false),add:()=>addDate('2026-11-21'),
  mergeDialog(){stopEdit({render:false});selection={col:'work',ids:['d:2026-11-17','d:2026-11-18'],anchor:'d:2026-11-17'};mergeSelected();},
 async persist(){let disk=JSON.stringify(data);const handle={queryPermission:async()=> 'granted',getFile:async()=>({size:disk.length,text:async()=>disk}),createWritable:async()=>{let next='';return{write:async s=>{next=s},close:async()=>{disk=next},abort:async()=>{}}}};const result=await S.save(handle,data,C.token(data));return {before:data,after:result.data,catalog:parseCatalog(JSON.stringify(catalog))};}
};
`.replace('SAMPLE',JSON.stringify(sample));
const html=source.replace('await bootFiles();',bridge);
function unzip(buf){const files={};let offset=0;while(buf.readUInt32LE(offset)===0x04034b50){const size=buf.readUInt32LE(offset+18),nameSize=buf.readUInt16LE(offset+26),extra=buf.readUInt16LE(offset+28),name=buf.subarray(offset+30,offset+30+nameSize).toString();const start=offset+30+nameSize+extra;files[name]=buf.subarray(start,start+size).toString();offset=start+size;}return files;}
(async()=>{
 const browser=await connectTestBrowser();
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-11-19T18:30:00+08:00'));
  await page.route('https://rich.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await page.goto('https://rich.test/');await page.waitForFunction(()=>!!window.rtTest);
  for(const r of sample.records){await page.evaluate(day=>{rtTest.edit(day);rtTest.stop();},r.date);assert.equal((await page.evaluate(()=>rtTest.state())).records.find(x=>x.id===r.id).work,r.work,'no-op edit '+r.date);}
  assert.equal(await page.locator('[data-row="d:2026-11-19"][data-col="work"] .rt-content li').count(),4);
  assert.equal(await page.locator('[data-row="d:2026-11-19"][data-col="work"] strong').first().innerText(),'模块边界补充验证');
  assert.equal(await page.locator('[data-row="d:2026-11-16"][data-col="project"]').getAttribute('rowspan'),'4');
  await page.locator('[data-row="d:2026-11-19"][data-col="work"]').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(out,'work-light.png')});
  // Opening and closing an old record must not change even one character.
  const before=await page.evaluate(()=>rtTest.state());await page.evaluate(()=>rtTest.edit('2026-11-19'));await page.evaluate(()=>rtTest.stop());
  assert.deepEqual((await page.evaluate(()=>rtTest.state())).records,before.records);
  await page.evaluate(()=>rtTest.edit('2026-11-19'));
  async function selectText(text){await page.locator('.rt-editor').evaluate((el,text)=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const i=n.textContent.indexOf(text);if(i>=0){const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+text.length);const s=getSelection();s.removeAllRanges();s.addRange(r);el.focus();return;}}throw Error('text not found '+text);},text);await page.waitForTimeout(30);}
  await selectText('10 项断言通过');await page.locator('[data-rt="highlight"]').click();
  assert.ok((await page.evaluate(()=>rtTest.doc())).blocks.some(b=>b.runs.some(r=>r.highlight==='yellow')));
  await page.screenshot({path:path.join(out,'work-editor.png')});
  assert.equal(await page.locator('.rt-status').innerText(),await page.locator('#saveText').innerText());
  await page.locator('.rt-shell').screenshot({path:path.join(out,'editor-refined.png')});
  await page.locator('.rt-shortcuts summary').click();assert.ok(await page.locator('.rt-shortcut-panel').isVisible());await page.locator('.rt-shortcuts summary').click();
  const beforeMenuClicks=await page.evaluate(()=>rtTest.doc());
  for(const menu of ['.rt-shortcuts','.rt-more','.rt-palette','.rt-style-menu','.rt-insert']){
   await page.locator(menu+' summary').click();assert.equal(await page.locator(menu).getAttribute('open'),'');
   await page.locator('.rt-editor li').last().click({position:{x:10,y:10}});
   assert.equal(await page.locator(menu).getAttribute('open'),null,'editor click closes '+menu);
   assert.ok(await page.locator('.rt-editor').evaluate(el=>document.activeElement===el&&el.contains(getSelection().anchorNode)),'click still places caret in editor');
  }
  assert.deepEqual(await page.evaluate(()=>rtTest.doc()),beforeMenuClicks,'closing menus must not alter content');
  await page.locator('[data-rt="undo"]').click();assert.ok(!(await page.evaluate(()=>rtTest.doc())).blocks.some(b=>b.runs.some(r=>r.highlight)));
  await page.locator('[data-rt="redo"]').click();await page.locator('[data-rt="done"]').click();
  await page.evaluate(()=>rtTest.reload());assert.equal(await page.locator('[data-row="d:2026-11-19"] .rt-yellow').count(),1);
  const bytes=Buffer.from(await page.evaluate(()=>rtTest.bytes()));fs.writeFileSync(path.join(out,'work.xlsx'),bytes);const exported=unzip(bytes)['xl/worksheets/sheet1.xml'];assert.match(exported,/<rPr><b\/><\/rPr>/);assert.ok(exported.includes('整理阶段归档'));assert.ok(!exported.includes('workRich'));
  // Escape restores both text and formatting; app undo restores formatting.
  const saved=await page.evaluate(()=>rtTest.state());await page.evaluate(()=>rtTest.edit('2026-11-19'));await selectText('10 项断言通过');await page.locator('.rt-more summary').click();await page.locator('[data-rt="clear"]').click();await page.locator('.rt-editor').press('Escape');assert.deepEqual((await page.evaluate(()=>rtTest.state())).records,saved.records);
  await page.evaluate(()=>rtTest.undo());assert.ok(!((await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-19').workRich.blocks.some(b=>b.runs.some(r=>r.highlight))));await page.evaluate(()=>rtTest.redo());
  // Native numbered-list editing, item breaks, and heading/bold are serialized.
  await page.evaluate(()=>rtTest.fixture('1. 一项\n2. 二项'));const editor=page.locator('.rt-editor');await editor.press('End');await editor.press('Enter');await editor.pressSequentially('三项');assert.match(R.plain(await page.evaluate(()=>rtTest.doc())),/3\. 三项/);
  await editor.press('Shift+Enter');await editor.pressSequentially('补充');assert.match(R.plain(await page.evaluate(()=>rtTest.doc())),/三项\n补充/);
  await editor.press('Enter');await editor.press('Enter');await editor.pressSequentially('结束');assert.equal((await page.evaluate(()=>rtTest.doc())).blocks.at(-1).kind,'paragraph');
  await page.locator('[data-rt="expand"]').click();assert.ok(await page.locator('.rt-expanded').count());await editor.press('Escape');assert.equal(await page.locator('.rt-expanded').count(),0);
  // Sanitized paste retains supported formatting, ignores scripts and images.
  await editor.evaluate(el=>{const dt=new DataTransfer();dt.setData('text/html','<p><b>粘贴重点</b><img src=x onerror="window.hacked=true"><script>window.hacked=true</script></p>');dt.setData('text/plain','粘贴重点');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
  assert.equal(await page.evaluate(()=>window.hacked),undefined);assert.equal(await editor.locator('img,script').count(),0);assert.ok((await page.evaluate(()=>rtTest.doc())).blocks.some(b=>b.runs.some(r=>r.bold&&r.text.includes('粘贴重点'))));
  // Chinese IME composition commits once the composed text is finalized.
  await editor.evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));const p=document.createElement('p');p.textContent='中文输入';el.append(p);el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'中文输入'}));});assert.ok(R.plain(await page.evaluate(()=>rtTest.doc())).endsWith('中文输入'));
  await page.locator('[data-rt="done"]').click();
  await page.evaluate(()=>rtTest.add());await page.locator('.rt-editor').fill('新增任务');await selectText('新增任务');await page.locator('[data-rt="bold"]').click();await page.locator('#dialogFooter').getByRole('button',{name:'添加',exact:true}).click();
  const added=(await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-21');assert.equal(added.work,'新增任务');assert.equal(added.workRich.blocks[0].runs[0].bold,true);
  // Project and version use the same editor, and survive parseCatalog/save.
  await page.evaluate(()=>rtTest.projects());await page.locator('[data-action="editDescription"]').click();await selectText('项目背景');await page.locator('.rt-style-menu summary').click();await page.locator('[data-rt="heading"]').click();await page.locator('[data-rt="done"]').click();assert.equal(await page.locator('#projectDesc h4').innerText(),'项目背景');
  await page.evaluate(()=>rtTest.version());await selectText('完善规则');await page.locator('[data-rt="bold"]').click();await page.locator('#dialogFooter').getByRole('button',{name:'保存',exact:true}).click();
  await page.evaluate(()=>rtTest.reload());await page.locator('[data-action="toggleProjectVersions"]').click();assert.equal(await page.locator('.version-row strong').innerText(),'完善规则');
  await page.screenshot({path:path.join(out,'project-light.png')});await page.evaluate(()=>rtTest.theme('dark'));await page.screenshot({path:path.join(out,'project-dark.png')});
  const pb=Buffer.from(await page.evaluate(()=>rtTest.projectBytes()));fs.writeFileSync(path.join(out,'projects.xlsx'),pb);assert.match(unzip(pb)['xl/worksheets/sheet2.xml'],/<rPr><b\/><\/rPr>/);
  const persisted=await page.evaluate(()=>rtTest.persist());assert.deepEqual(persisted.before.records,persisted.after.records);assert.ok(Object.values(persisted.catalog.projects)[0].descriptionRich);assert.ok(Object.values(persisted.catalog.projects)[0].versions[0].noteRich);
  // Merging carries both documents' formatting, splitting can retain it.
  await page.evaluate(()=>{rtTest.work();rtTest.mergeDialog();});assert.ok(await page.locator('#mergeValue .rt-editor strong').count());await page.locator('#dialogFooter').getByRole('button',{name:'确认合并',exact:true}).click();
  const merged=await page.evaluate(()=>{const r=rtTest.state().records.find(r=>r.date==='2026-11-17');return {rich:r.workRich,value:r.work}});assert.equal(R.plain(merged.rich),merged.value);assert.ok(merged.rich.blocks.some(b=>b.runs.some(r=>r.bold)));
  await page.evaluate(()=>{rtTest.work();rtTest.edit('2026-11-17');});assert.match(await page.locator('.rt-context').innerText(),/合并的 2 条会一起修改/);assert.match(await page.locator('#editBar').textContent(),/自动保存.*点击外部结束编辑/);await page.locator('#headingSub').click();assert.equal(await page.locator('.cell.editing').count(),0);assert.equal((await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-17').work,merged.value);console.log('PASS: migrated merged-record edit notice and outside-click finish preserve merged text');
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{rtTest.theme('light');rtTest.work();rtTest.edit('2026-11-19')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('.rt-shell').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'mobile-editor.png')});
  await page.locator('[data-rt="expand"]').click();assert.ok(await page.locator('.rt-expanded').evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight}));assert.ok(await page.locator('[data-rt="bold"]').evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}));await page.screenshot({path:path.join(out,'mobile-expanded.png')});
  await page.locator('.rt-more summary').click();assert.ok(await page.locator('.rt-more .rt-menu').evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth}));await page.locator('.rt-more summary').click();
  await page.evaluate(()=>rtTest.theme('dark'));await page.locator('.rt-shell').screenshot({path:path.join(out,'editor-dark.png')});
  // Split highlight: one-click toggle, mixed selections, retained bold, remembered color.
  await page.evaluate(()=>{rtTest.stop();const host=document.createElement('div');host.id='colorTest';host.style='position:fixed;inset:20px;z-index:2000';document.body.append(host);window.colorEditor=WorklogRich.create(host,{text:'重点内容',rich:{version:1,blocks:[{kind:'paragraph',depth:0,prefix:'',runs:[{text:'重点',bold:true},{text:'内容'}]}]}});});
  await selectText('重点');await page.locator('[data-rt="highlight"]').click();assert.equal((await page.evaluate(()=>colorEditor.get())).blocks[0].runs[0].highlight,'yellow');
  await page.locator('[data-rt="highlight"]').click();assert.ok(!(await page.evaluate(()=>colorEditor.get())).blocks[0].runs.some(r=>r.highlight));assert.ok((await page.evaluate(()=>colorEditor.get())).blocks[0].runs.some(r=>r.bold));
  await selectText('重点');await page.locator('.rt-palette summary').click();await page.getByRole('button',{name:'浅蓝高亮',exact:true}).click();assert.equal((await page.evaluate(()=>colorEditor.get())).blocks[0].runs[0].highlight,'blue');
  await page.locator('.rt-editor').evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);el.focus();});
  await page.locator('[data-rt="highlight"]').click();assert.ok((await page.evaluate(()=>colorEditor.get())).blocks[0].runs.every(r=>r.highlight==='blue'));
  await page.locator('[data-rt="highlight"]').click();assert.ok((await page.evaluate(()=>colorEditor.get())).blocks[0].runs.every(r=>!r.highlight));assert.equal(await page.locator('[data-rt="highlight"]').getAttribute('aria-pressed'),'false');
  await page.locator('.rt-palette summary').click();await page.getByRole('button',{name:'浅绿高亮',exact:true}).click();
  await page.evaluate(()=>{colorEditor.destroy();window.colorEditor=WorklogRich.create(document.getElementById('colorTest'),{text:'新的内容'});});
  assert.match(await page.locator('[data-rt="highlight"]').getAttribute('title'),/浅绿/);assert.equal(await page.evaluate(()=>localStorage.getItem('worklog.rich.highlightColor')),'green');
  await selectText('新的内容');await page.locator('[data-rt="highlight"]').click();assert.equal((await page.evaluate(()=>colorEditor.get())).blocks[0].runs[0].highlight,'green');assert.equal(await page.getByRole('button',{name:'取消高亮',exact:true}).count(),0);
  await page.evaluate(()=>{const rich=colorEditor.get();colorEditor.destroy();window.colorEditor=WorklogRich.create(document.getElementById('colorTest'),{text:WorklogRich.plain(rich),rich});});
  await selectText('新的内容');await page.locator('[data-rt="highlight"]').click();assert.ok((await page.evaluate(()=>colorEditor.get())).blocks[0].runs.every(r=>!r.highlight));
  assert.ok(await page.locator('.rt-editor').evaluate(el=>[...el.querySelectorAll('*')].every(n=>['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(n).backgroundColor))),'reopened highlight visibly clears in dark theme');
  await page.evaluate(()=>{colorEditor.destroy();document.getElementById('colorTest').remove();});
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>{rtTest.theme('light');const host=document.createElement('div');host.id='featureTest';host.style='position:fixed;inset:30px;z-index:900;overflow:auto;background:var(--surface)';document.body.append(host);window.featureEditor=WorklogRich.create(host,{text:'任务一'});});
  async function more(action){await page.locator('.rt-more summary').click();await page.locator('[data-rt="'+action+'"]').click();}
  async function insert(action){await page.locator('.rt-insert summary').click();await page.locator('[data-rt="'+action+'"]').click();}
  const featureDoc=()=>page.evaluate(()=>featureEditor.get());
  await selectText('任务一');await more('code');assert.ok((await featureDoc()).blocks[0].runs[0].code);await more('code');assert.ok(!(await featureDoc()).blocks[0].runs[0].code);
  await more('strike');assert.ok((await featureDoc()).blocks[0].runs[0].strike);await more('strike');assert.ok(!(await featureDoc()).blocks[0].runs[0].strike);
  await more('code');await more('strike');await page.locator('[data-rt="bold"]').click();
  await page.locator('[data-rt="link"]').click();await page.locator('[data-field="url"]').fill('javascript:alert(1)');await page.locator('[data-panel="applyLink"]').click();assert.match(await page.locator('.rt-panel-error').innerText(),/有效/);assert.equal(await page.locator('.rt-editor a').count(),0);
  await page.locator('[data-field="url"]').fill('https://example.com/report');await page.locator('[data-panel="applyLink"]').click();assert.equal((await featureDoc()).blocks[0].runs[0].href,'https://example.com/report');assert.ok((await featureDoc()).blocks[0].runs[0].code);assert.ok((await featureDoc()).blocks[0].runs[0].strike);
  await page.locator('[data-rt="link"]').click();await page.locator('[data-panel="unlink"]').click();assert.ok(!(await featureDoc()).blocks[0].runs[0].href);
  await page.locator('[data-rt="link"]').click();await page.locator('[data-field="url"]').fill('https://example.com/report');await page.locator('[data-panel="applyLink"]').click();
  await page.locator('[data-rt="task"]').click();assert.equal((await featureDoc()).blocks[0].kind,'task');
  await page.locator('.rt-editor .rt-check').click();assert.equal((await featureDoc()).blocks[0].checked,true);assert.match(R.plain(await featureDoc()),/^\[x\]/);
  await page.locator('.rt-task-text').click();await page.locator('.rt-editor').press('End');await page.locator('.rt-editor').press('Enter');await page.locator('.rt-editor').pressSequentially('后续任务');assert.equal((await featureDoc()).blocks[1].kind,'task');assert.equal((await featureDoc()).blocks[1].checked,false);assert.ok(R.plain(await featureDoc()).includes('后续任务'),await page.locator('.rt-editor').innerHTML());
  await page.locator('.rt-editor').press('Shift+Enter');await page.keyboard.insertText('补充说明');assert.ok(R.plain(await featureDoc()).includes('后续任务\n补充说明'));
  await page.locator('.rt-editor').press('Enter');await page.locator('.rt-editor').press('Enter');assert.equal((await featureDoc()).blocks.at(-1).kind,'paragraph');
  await insert('table');await page.locator('[data-field="rows"]').fill('2');await page.locator('[data-field="cols"]').fill('2');await page.locator('[data-panel="insertTable"]').click();assert.equal(await page.locator('.rt-editor table tr').count(),2);
  const tableCells=page.locator('.rt-editor table th,.rt-editor table td');await tableCells.nth(0).click();await page.keyboard.insertText('字段');await page.keyboard.press('Tab');await page.keyboard.insertText('结果');await page.keyboard.press('Tab');await page.keyboard.insertText('耗时');await page.keyboard.press('Tab');await page.keyboard.insertText('10 ms');await page.keyboard.press('Tab');assert.equal(await page.locator('.rt-editor table tr').count(),3);
  await insert('table');await page.locator('[data-panel="colAfter"]').click();assert.equal(await page.locator('.rt-editor table tr').first().locator('th,td').count(),3);
  await insert('table');await page.locator('[data-panel="removeCol"]').click();assert.equal(await page.locator('.rt-editor table tr').first().locator('th,td').count(),2);
  await insert('table');await page.locator('[data-panel="removeRow"]').click();assert.equal(await page.locator('.rt-editor table tr').count(),2);
  await insert('table');await page.locator('[data-panel="rowAfter"]').click();assert.equal(await page.locator('.rt-editor table tr').count(),3);
  await page.locator('.rt-editor').evaluate(el=>{const p=el.lastElementChild,r=document.createRange();r.selectNodeContents(p);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);el.focus();});
  await insert('templates');await page.locator('[data-panel="template:work"]').click();assert.ok(R.plain(await featureDoc()).includes('填写本次完成的工作'));assert.ok(R.plain(await featureDoc()).includes('任务一'));
  let extended=await featureDoc();assert.ok(R.plain(extended).includes('后续任务'),JSON.stringify(extended));assert.ok(R.valid(extended,R.plain(extended)));assert.ok(extended.blocks.some(b=>b.kind==='table'));assert.ok(extended.blocks.some(b=>b.kind==='task'&&b.checked));
  await page.locator('[data-rt="undo"]').click();assert.ok(!R.plain(await featureDoc()).includes('填写本次完成的工作'));await page.locator('[data-rt="redo"]').click();
  await page.evaluate(()=>{const rich=featureEditor.get();featureEditor.destroy();window.featureEditor=WorklogRich.create(document.getElementById('featureTest'),{text:WorklogRich.plain(rich),rich});});
  assert.deepEqual(await featureDoc(),extended);assert.equal(await page.locator('.rt-editor table').count(),1);assert.equal(await page.locator('.rt-editor a code s').count()+await page.locator('.rt-editor a s code').count()>0,true);
  await page.locator('.rt-shell').screenshot({path:path.join(out,'extended-editor.png')});await page.setViewportSize({width:390,height:844});await page.locator('[data-rt="expand"]').click();assert.ok(await page.locator('.rt-expanded').evaluate(el=>el.scrollWidth<=el.clientWidth));await page.screenshot({path:path.join(out,'extended-mobile.png')});
  await page.evaluate(()=>{const rich=featureEditor.get();featureEditor.destroy();document.getElementById('featureTest').remove();rtTest.installDoc(rich);});
  await page.setViewportSize({width:1440,height:1000});const taskRead=page.locator('[data-row="d:2026-11-19"][data-col="work"] .rt-check').first();await taskRead.click();assert.equal((await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-19').workRich.blocks[0].checked,false);
  const savedExtended=(await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-19').workRich;await page.evaluate(()=>{rtTest.edit('2026-11-19');rtTest.stop();rtTest.reload();});assert.deepEqual((await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-19').workRich,savedExtended);
  const fullPersist=await page.evaluate(()=>rtTest.persist());assert.deepEqual(fullPersist.before.records,fullPersist.after.records);const extendedXml=unzip(Buffer.from(await page.evaluate(()=>rtTest.bytes())))['xl/worksheets/sheet1.xml'];assert.match(extendedXml,/<strike\/>/);assert.match(extendedXml,/Consolas/);assert.match(extendedXml,/https:\/\/example.com\/report/);assert.match(extendedXml.replace(/<[^>]+>/g,''),/字段 \| 结果/);
  // The same features and read-view task interaction work in project and version fields.
  await page.evaluate(()=>rtTest.projects());await page.locator('[data-action="editDescription"]').click();await insert('templates');await page.locator('[data-panel="template:meeting"]').click();await page.locator('[data-rt="done"]').click();
  assert.equal(await page.locator('#projectDesc .rt-check').count(),1);await page.locator('#projectDesc .rt-check').click();assert.equal(await page.locator('#projectDesc .rt-check').getAttribute('aria-checked'),'true');assert.equal(await page.locator('.rt-editor').count(),0);
  await page.evaluate(()=>rtTest.version());await insert('templates');await page.locator('[data-panel="template:version"]').click();await page.locator('#dialogFooter').getByRole('button',{name:'保存',exact:true}).click();
  await page.locator('.version-row .rt-check').click();assert.equal(await page.locator('.version-row .rt-check').getAttribute('aria-checked'),'true');
  const featureCatalog=await page.evaluate(()=>rtTest.catalog());await page.evaluate(()=>rtTest.reload());assert.deepEqual(await page.evaluate(()=>rtTest.catalog()),featureCatalog);
  const catalogPersist=await page.evaluate(()=>rtTest.persist());assert.deepEqual(catalogPersist.catalog,featureCatalog);
  // Table removal is undoable, and typing into inline code can return to normal text.
  await page.evaluate(()=>rtTest.work());await page.evaluate(()=>rtTest.edit('2026-11-19'));await page.locator('.rt-editor table td').first().click();await insert('table');await page.locator('[data-panel="removeTable"]').click();assert.equal(await page.locator('.rt-editor table').count(),0);await page.locator('[data-rt="undo"]').click();assert.equal(await page.locator('.rt-editor table').count(),1);
  await page.locator('.rt-editor').press('Control+End');await more('code');await page.keyboard.insertText('--flag');assert.ok((await page.evaluate(()=>rtTest.doc())).blocks.at(-1).runs.some(r=>r.code&&r.text.includes('--flag')));await more('code');await page.keyboard.insertText('普通文字');assert.ok((await page.evaluate(()=>rtTest.doc())).blocks.at(-1).runs.some(r=>!r.code&&r.text.includes('普通文字')));await page.locator('.rt-editor').press('Escape');
  // The work editor itself sits inside the outer log table; that is not a content table.
  await page.evaluate(()=>{rtTest.installDoc(WorklogRich.fromText('1. 原有任务\n\n'));rtTest.edit('2026-11-19');});
  await page.locator('.rt-editor').press('Control+End');await page.locator('[data-rt="task"]').click();
  assert.equal((await page.evaluate(()=>rtTest.doc())).blocks.at(-1).kind,'task','outer log-table cell must allow task insertion');
  await page.keyboard.insertText('新任务');assert.ok(R.plain(await page.evaluate(()=>rtTest.doc())).includes('新任务'));
  await page.locator('.rt-editor').press('Enter');await page.locator('.rt-editor').press('Enter');
  await insert('table');await page.locator('[data-field="rows"]').fill('2');await page.locator('[data-field="cols"]').fill('2');await page.locator('[data-panel="insertTable"]').click();assert.equal(await page.locator('.rt-editor table').count(),1,'outer log-table cell must allow table insertion');
  await page.locator('.rt-editor table td').first().click();const beforeBlockedTask=await page.evaluate(()=>rtTest.doc());await page.locator('[data-rt="task"]').click();assert.deepEqual(await page.evaluate(()=>rtTest.doc()),beforeBlockedTask,'actual content-table cells remain protected');
  await page.locator('.rt-editor').press('Control+End');await insert('templates');await page.locator('[data-panel="template:work"]').click();assert.ok(R.plain(await page.evaluate(()=>rtTest.doc())).includes('填写本次完成的工作'),'outer log-table cell must allow templates');assert.ok(R.plain(await page.evaluate(()=>rtTest.doc())).includes('原有任务'));
  await page.locator('[data-rt="done"]').click();await page.evaluate(()=>rtTest.reload());assert.ok((await page.evaluate(()=>rtTest.state())).records.find(r=>r.date==='2026-11-19').work.includes('新任务'));
  assert.deepEqual(errors,[]);console.log('PASS: rich text rendering/editing/undo/cancel/lists/project/version/export/round-trip/merge/mobile/outer-table insertion');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
