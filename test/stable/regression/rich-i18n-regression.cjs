'use strict';
// Synthetic Node/VM coverage only. This is not a native browser/IME acceptance test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/worklog-rich.js'),'utf8');
const pack=JSON.parse(fs.readFileSync(path.join(__dirname,'../src/i18n/rich.json'),'utf8'));
const clone=value=>JSON.parse(JSON.stringify(value));
assert.deepEqual(Object.keys(pack.en).sort(),Object.keys(pack['zh-CN']).sort());
const fallback=JSON.parse(source.match(/const UI_ZH=(\{[\s\S]*?\});/)[1]);
assert.deepEqual(Object.fromEntries(Object.entries(fallback).map(([key,value])=>['rich.'+key,value])),pack['zh-CN']);
for(const key of Object.keys(pack.en)){
 assert.ok(key.startsWith('rich.'));
 assert.deepEqual(pack.en[key].match(/\{\w+\}/g)||[],pack['zh-CN'][key].match(/\{\w+\}/g)||[],key+' parameters');
}

// Small DOM fixture supporting only the APIs exercised here; no installed DOM or browser dependency.
const decode=s=>s.replace(/&(amp|lt|gt|quot|#39);/g,(_,key)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[key]));
let document,focusCalls=0,selectionReads=0,selectionWrites=0,observations=0;
class TestNode{
 constructor(tag=null,text=''){
  this.nodeType=tag?1:3;this.tagName=tag?.toUpperCase();this.nodeValue=text;this.childNodes=[];this.attributes={};this.events={};this.htmlWrites=0;this.textWrites=0;
  this.style={backgroundColor:'',fontWeight:'',textDecorationLine:'',fontFamily:'',setProperty(name,value){this[name]=value;}};
  this.dataset=new Proxy({}, {get:(_,key)=>this.getAttribute('data-'+String(key).replace(/[A-Z]/g,c=>'-'+c.toLowerCase())),set:(_,key,value)=>{this.setAttribute('data-'+String(key).replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),value);return true;}});
  this.classList={contains:name=>this.className.split(/\s+/).includes(name),add:name=>{this.className+=' '+name;},remove:(...names)=>{this.className=this.className.split(/\s+/).filter(n=>!names.includes(n)).join(' ');}};
 }
 get children(){return this.childNodes.filter(n=>n.nodeType===1);}
 get parentElement(){return this.parentNode?.nodeType===1?this.parentNode:null;}
 get className(){return this.getAttribute('class')||'';}
 set className(value){this.setAttribute('class',value);}
 get title(){return this.getAttribute('title');}
 set title(value){this.setAttribute('title',value);}
 get textContent(){return this.nodeType===3?this.nodeValue:this.childNodes.map(n=>n.textContent).join('');}
 set textContent(value){this.textWrites++;this.childNodes=[];if(value)this.append(new TestNode(null,String(value)));}
 get innerHTML(){return this.childNodes.map(n=>n.nodeType===3?n.nodeValue:'<'+n.tagName+JSON.stringify(n.attributes)+'>'+n.innerHTML+'</'+n.tagName+'>').join('');}
 set innerHTML(value){
  this.htmlWrites++;this.childNodes=[];const stack=[this];
  for(const token of value.match(/<[^>]+>|[^<]+/g)||[]){
   if(token.startsWith('</')){stack.pop();continue;}
   if(token.startsWith('<')){
    const tag=token.match(/^<([\w-]+)/)?.[1];if(!tag)continue;const node=new TestNode(tag);
    for(const m of token.slice(tag.length+1,-1).matchAll(/([\w:-]+)(?:="([^"]*)")?/g))node.setAttribute(m[1],decode(m[2]||''));
    node.value=node.getAttribute('value')||'';node.checked=node.hasAttribute('checked');node.hidden=node.hasAttribute('hidden');stack.at(-1).append(node);
    if(!['input','br','hr','img','path','circle'].includes(tag)&&!token.endsWith('/>'))stack.push(node);
   }else stack.at(-1).append(new TestNode(null,decode(token)));
  }
 }
 setAttribute(name,value){this.attributes[name]=String(value);}
 getAttribute(name){return this.attributes[name]??null;}
 hasAttribute(name){return Object.hasOwn(this.attributes,name);}
 removeAttribute(name){delete this.attributes[name];}
 append(...nodes){for(const node of nodes){node.remove();node.parentNode=this;this.childNodes.push(node);}}
 remove(){if(this.parentNode)this.parentNode.childNodes=this.parentNode.childNodes.filter(n=>n!==this);this.parentNode=null;}
 contains(node){return this===node||this.childNodes.some(n=>n.contains(node));}
 matches(selector){return selector.split(',').some(part=>{
  part=part.trim();const not=part.match(/:not\(([^)]+)\)/);if(not){if(this.matches(not[1]))return false;part=part.replace(not[0],'');}
  const tag=part.match(/^[\w-]+/)?.[0];if(tag&&this.tagName!==tag.toUpperCase())return false;
  for(const m of part.matchAll(/\.([\w-]+)/g))if(!this.classList.contains(m[1]))return false;
  for(const m of part.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g))if(!this.hasAttribute(m[1])||(m[2]!==undefined&&this.getAttribute(m[1])!==m[2]))return false;
  return this.nodeType===1;
 });}
 querySelectorAll(selector){return this.children.flatMap(n=>[...(n.matches(selector)?[n]:[]),...n.querySelectorAll(selector)]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)||null;}
 addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
 emit(type,extra={}){for(const fn of this.events[type]||[])fn({target:this,preventDefault(){},stopPropagation(){},...extra});}
 focus(){focusCalls++;document.activeElement=this;}
}
const selection={rangeCount:0,anchorNode:null,focusNode:null,toString:()=>'',getRangeAt(){return this.range;},removeAllRanges(){selectionWrites++;this.rangeCount=0;},addRange(range){selectionWrites++;this.range=range;this.rangeCount=1;this.anchorNode=this.focusNode=range.startContainer;}};
document={createElement:tag=>new TestNode(tag),getElementById:()=>null,addEventListener(){},queryCommandState:()=>false,createRange:()=>({collapsed:true,startContainer:null,selectNodeContents(node){this.startContainer=node;},collapse(){},cloneRange(){return {...this};}})};
const sandbox={URL,AbortController,document,getSelection:()=>{selectionReads++;return selection;},localStorage:{getItem:()=>null},MutationObserver:class{observe(){observations++;}disconnect(){observations--;}}};
vm.createContext(sandbox);new vm.Script(source,{filename:'worklog-rich.js'}).runInContext(sandbox);
const R=sandbox.WorklogRich;
const text='1. 项目：正文保持中文\n[ ] 任务\n- user text';
const doc=R.fromText(text,true),original=JSON.stringify(doc);
assert.equal(R.plain(doc),text);assert.ok(R.valid(doc,text));assert.equal(doc.blocks[0].runs[0].bold,true);
assert.equal(R.plain(R.resolve(text,{version:99})),text);
assert.equal(R.plain(R.toggleTask(doc,1)),text.replace('[ ]','[x]'));
assert.equal(JSON.stringify(doc),original);
assert.deepEqual(clone(R.mergeRuns([{text:'a',bold:true},{text:'b',bold:true}])),[{text:'ab',bold:true}]);
assert.equal(R.plain(R.combine([{text,rich:doc},{text:'尾行'}])),text+'\n尾行');
assert.equal(R.safeLink('javascript:alert(1)'),null);assert.equal(R.safeLink('https://example.test/用户'),'https://example.test/%E7%94%A8%E6%88%B7');
const plainHtml=R.html(text,doc),markdown=R.markdown(text,doc),xml=R.xml(text,doc,s=>s);
assert.match(plainHtml,/aria-label="标记任务完成"/);assert.match(markdown,/项目/);assert.match(xml,/<b\/>/);
let changes=0;
const fallbackEditor=R.create(new TestNode('div'),{text,rich:doc,focus:false,onChange:()=>changes++});
assert.equal(fallbackEditor.shell.querySelector('[data-rt="bold"]').title,'加粗（Ctrl+B）');
assert.equal(fallbackEditor.editor.getAttribute('aria-label'),'编辑内容');
fallbackEditor.destroy();

// Locale is installed after loading the module: resolution must be lazy.
let language='en';const listeners=new Set(),requested=new Set();
sandbox.WorklogLocale={
 t(key,params={}){requested.add(key);assert.ok(Object.hasOwn(pack[language],key),'known key '+key);return pack[language][key].replace(/\{(\w+)\}/g,(_,name)=>{assert.ok(Object.hasOwn(params,name));return params[name];});},
 subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
 message(key,params={}){return Object.freeze({toString:()=>sandbox.WorklogLocale.t(key,params)});}
};
function switchLanguage(next){language=next;for(const fn of listeners)fn();}
const notices=[];
const instance=R.create(new TestNode('div'),{text,rich:doc,focus:false,onChange:()=>changes++,notify:message=>notices.push(message)});
const {shell,editor}=instance,button=shell.querySelector('[data-rt="bold"]'),icon=button.querySelector('svg');
assert.equal(button.title,'Bold (Ctrl+B)');assert.equal(editor.getAttribute('aria-label'),'Edit content');
assert.equal(listeners.size,1);assert.equal(R.markdown(text,doc),markdown);assert.equal(R.xml(text,doc,s=>s),xml);
assert.equal(R.html(text,doc).replace('Mark task complete','标记任务完成'),plainHtml);
assert.equal(JSON.stringify(doc),original);
assert.equal(R.plain(R.readDOM(editor)),text);

// Open link inputs, validation error and help stay live without changing pending values.
instance.command('link');const panel=shell.querySelector('.rt-panel'),url=panel.querySelector('[data-field="url"]'),label=panel.querySelector('[data-field="label"]');
url.value='invalid 用户 URL';label.value='正文';url.selectionStart=3;url.selectionEnd=9;
// Even explicit-looking attributes inside editable user DOM must not become UI bindings.
const userNode=editor.childNodes[0];userNode.setAttribute('data-rt-i18n-text','paragraph');
panel.emit('click',{target:panel.querySelector('[data-panel="applyLink"]')});
const error=panel.querySelector('.rt-panel-error');assert.equal(error.textContent,pack.en['rich.invalidLink']);
const before={html:editor.innerHTML,nodes:[...editor.childNodes],writes:editor.htmlWrites,focus:focusCalls,reads:selectionReads,selection:selectionWrites,panelWrites:panel.htmlWrites,model:JSON.stringify(instance.get())};
editor.emit('compositionstart');
switchLanguage('zh-CN');
assert.equal(button.title,'加粗（Ctrl+B）');assert.equal(button.querySelector('svg'),icon);
assert.equal(url.value,'invalid 用户 URL');assert.equal(label.value,'正文');assert.equal(url.selectionStart,3);assert.equal(url.selectionEnd,9);
assert.equal(url.getAttribute('placeholder'),'https://… 或 mailto:…');assert.equal(panel.getAttribute('aria-label'),'超链接');assert.equal(error.textContent,pack['zh-CN']['rich.invalidLink']);
assert.equal(shell.querySelector('[data-rt-i18n-text="shortcutCell"]').textContent,'切换表格单元格');
assert.equal(editor.querySelector('.rt-check').getAttribute('aria-label'),'标记任务完成');
assert.equal(editor.innerHTML.replace('标记任务完成','Mark task complete'),before.html);
assert.deepEqual(editor.childNodes,before.nodes);assert.equal(editor.htmlWrites,before.writes);assert.equal(panel.htmlWrites,before.panelWrites);
assert.equal(focusCalls,before.focus);assert.equal(selectionReads,before.reads);assert.equal(selectionWrites,before.selection);
assert.equal(JSON.stringify(instance.get()),before.model);assert.equal(changes,0);

// A pending composition must remain pending across the language change.
const pending=document.createElement('p');pending.textContent='合成输入';editor.append(pending);instance.flush();assert.equal(changes,0);
switchLanguage('en');assert.equal(editor.childNodes.at(-1),pending);assert.equal(changes,0);
editor.emit('compositionend');assert.equal(changes,1);assert.equal(R.plain(instance.get()),text+'\n合成输入');
instance.command('undo');assert.equal(R.plain(instance.get()),text);
switchLanguage('zh-CN');instance.command('redo');assert.equal(R.plain(instance.get()),text+'\n合成输入');

// Table pending numbers/checkboxes are not language-bound values.
selection.rangeCount=0;selection.anchorNode=selection.focusNode=null;
instance.command('table');const rows=panel.querySelector('[data-field="rows"]'),cols=panel.querySelector('[data-field="cols"]'),header=panel.querySelector('[data-field="header"]');
rows.value='12';cols.value='7';header.checked=false;switchLanguage('en');
assert.equal(rows.value,'12');assert.equal(cols.value,'7');assert.equal(header.checked,false);assert.equal(panel.getAttribute('aria-label'),'Insert table');
rows.value='51';panel.emit('click',{target:panel.querySelector('[data-panel="insertTable"]')});assert.equal(panel.querySelector('.rt-panel-error').textContent,pack.en['rich.invalidDimensions']);
editor.emit('drop');assert.equal(notices.at(-1),pack.en['rich.pasteInstead']);
editor.emit('paste',{clipboardData:{getData:type=>type==='text/plain'?'x'.repeat(200001):''}});assert.equal(notices.at(-1),pack.en['rich.pasteTooLong']);
instance.command('templates');assert.equal(panel.querySelector('[data-panel="template:work"]').textContent,'Work reportTasks · Progress · Results · Follow-up');
switchLanguage('zh-CN');assert.equal(panel.querySelector('[data-panel="template:work"]').textContent,'工作汇报任务 · 进展 · 结果 · 待解决');
assert.equal(pack['zh-CN']['rich.template.workBody'],'任务\n填写任务目标\n进展\n填写本次完成的工作\n结果\n填写结果或数据\n待解决\n[ ] 填写后续事项');
assert.equal(pack['zh-CN']['rich.template.meetingBody'],'会议主题\n填写主题与参与人\n讨论要点\n1. 填写讨论内容\n结论\n填写达成的结论\n行动项\n[ ] 负责人 · 事项 · 截止日期');
assert.equal(pack['zh-CN']['rich.template.versionBody'],'新增\n1. 填写新增功能\n优化\n1. 填写优化内容\n修复\n1. 填写修复问题\n验证\n[ ] 填写验证结果');
const custom=R.create(new TestNode('div'),{text:'用户内容',label:'正文',focus:false});
const rawWork=R.create(new TestNode('div'),{text:'用户内容',label:'工作',focus:false});
const described=R.create(new TestNode('div'),{text:'用户内容',label:sandbox.WorklogLocale.message('rich.editContent'),focus:false});
assert.equal(described.editor.getAttribute('aria-label'),'编辑内容');
switchLanguage('en');assert.equal(custom.editor.getAttribute('aria-label'),'正文');assert.equal(rawWork.editor.getAttribute('aria-label'),'工作');assert.equal(described.editor.getAttribute('aria-label'),'Edit content');
switchLanguage('zh-CN');assert.equal(described.editor.getAttribute('aria-label'),'编辑内容');
custom.destroy();rawWork.destroy();described.destroy();instance.destroy();assert.equal(listeners.size,0);
const detachedTitle=button.title;switchLanguage('zh-CN');assert.equal(button.title,detachedTitle);
// Templates use the language at insertion, not at editor/picker creation. After
// insertion they are user content, including when they still equal a default.
for(const locale of ['zh-CN','en'])for(const key of ['work','meeting','version']){
 switchLanguage('zh-CN');selection.rangeCount=0;selection.anchorNode=selection.focusNode=null;
 const previousLocale=sandbox.WorklogLocale;
 if(locale==='zh-CN')delete sandbox.WorklogLocale; // Exact standalone Chinese fallback.
 let templateChanges=0;
 const existing='用户原文 工作\nhttps://example.test/工作';
 const insertion=R.create(new TestNode('div'),{text:existing,focus:false,onChange:()=>templateChanges++});
 insertion.command('templates');
 if(locale==='en')switchLanguage('en');
 const picker=insertion.shell.querySelector('.rt-panel');
 picker.emit('click',{target:picker.querySelector('[data-panel="template:'+key+'"]')});
 assert.equal(picker.querySelector('.rt-panel-error').textContent,'');
 const inserted=insertion.get(),body=pack[locale]['rich.template.'+key+'Body'];
 assert.equal(R.plain(inserted),existing+'\n'+body+'\n');
 const headings=inserted.blocks.filter(b=>b.kind==='heading').map(b=>b.runs.map(r=>r.text).join(''));
 assert.deepEqual(clone(headings),pack[locale]['rich.template.'+key+'Headings'].split('\n'));
 if(locale==='en'){
  assert.equal(headings[0],{work:'Tasks',meeting:'Meeting topic',version:'New'}[key]);
  assert.doesNotMatch(body,/[\u4e00-\u9fff]/);
 }
 assert.equal(templateChanges,1);
 const stable=JSON.stringify(inserted),contentNodes=[...insertion.editor.childNodes];
 sandbox.WorklogLocale=previousLocale;switchLanguage(locale==='en'?'zh-CN':'en');
 assert.equal(JSON.stringify(insertion.get()),stable);
 assert.deepEqual(insertion.editor.childNodes,contentNodes);
 insertion.flush();assert.equal(templateChanges,1);assert.equal(JSON.stringify(insertion.get()),stable);
 insertion.destroy();
}
assert.equal(listeners.size,0);

// Parent-controlled refresh of read-only task controls works in a protected user
// scope, changing only generated checkbox ARIA, never user text or state.
switchLanguage('zh-CN');
const rendered=new TestNode('div');rendered.setAttribute('data-i18n-user','');rendered.innerHTML=R.html(text,doc);
const control=rendered.querySelector('.rt-check'),task=control.parentElement,taskBody=task.querySelector('.rt-task-text');
const decoy=new TestNode('span');decoy.className='rt-check';decoy.setAttribute('aria-label','用户标签');decoy.textContent='工作';rendered.append(decoy);
const renderedNodes=[...rendered.childNodes],renderedText=rendered.textContent,checked=control.getAttribute('aria-checked'),prefix=task.getAttribute('data-prefix'),renderedWrites=rendered.htmlWrites;
switchLanguage('en');assert.equal(control.getAttribute('aria-label'),'标记任务完成');
R.translateRendered(rendered);assert.equal(control.getAttribute('aria-label'),'Mark task complete');
assert.equal(control.getAttribute('aria-checked'),checked);assert.equal(task.getAttribute('data-prefix'),prefix);
assert.equal(rendered.textContent,renderedText);assert.equal(task.querySelector('.rt-task-text'),taskBody);assert.deepEqual(rendered.childNodes,renderedNodes);assert.equal(rendered.htmlWrites,renderedWrites);assert.equal(decoy.getAttribute('aria-label'),'用户标签');
switchLanguage('zh-CN');R.translateRendered(control);assert.equal(control.getAttribute('aria-label'),'标记任务完成');
const installedLocale=sandbox.WorklogLocale;delete sandbox.WorklogLocale;R.translateRendered(rendered);assert.equal(control.getAttribute('aria-label'),'标记任务完成');sandbox.WorklogLocale=installedLocale;
assert.equal(JSON.stringify(doc),original);
console.log('PASS rich-i18n: standalone APIs, pack parity, lazy locale, in-place UI, pending inputs/errors, simulated composition/history, cleanup, insertion-time templates, descriptor/raw labels and rendered task ARIA; '+requested.size+' translation keys exercised.');
console.log('NOT RUN: native browser selection, IME, undo and bilingual layout acceptance.');
