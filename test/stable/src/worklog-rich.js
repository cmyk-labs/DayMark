(function(root){
'use strict';
// A constrained document model. The existing text fields remain usable by old
// readers; formatting is accepted only when its plain text matches that field.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS={yellow:'#fff0b3',blue:'#dcecff',green:'#d9f2e5'};
let preferredHighlight='yellow';
// UI-only bindings deliberately exclude editable content and input values.
// Resolve the optional locale at use time so model APIs also work standalone.
const UI_ZH={
 "color.yellow": "浅黄",
 "color.blue": "浅蓝",
 "color.green": "浅绿",
 "color.yellowLabel": "浅黄高亮",
 "color.blueLabel": "浅蓝高亮",
 "color.greenLabel": "浅绿高亮",
 "taskComplete": "标记任务完成",
 "editContent": "编辑内容",
 "formatting": "文字格式",
 "paragraphStyle": "段落样式",
 "paragraph": "正文",
 "heading": "小标题",
 "bold": "加粗（Ctrl+B）",
 "highlight": "高亮",
 "highlightTitle": "高亮（{color}）· 再次点击取消",
 "chooseColor": "选择高亮颜色",
 "ordered": "编号列表",
 "bullet": "圆点列表",
 "task": "任务勾选框",
 "outdent": "减少缩进",
 "indent": "子列表",
 "link": "超链接（Ctrl+K）",
 "insert": "插入",
 "table": "表格",
 "templates": "常用模板",
 "undo": "撤销（Ctrl+Z）",
 "redo": "重做（Ctrl+Y）",
 "more": "更多",
 "code": "行内代码",
 "strike": "删除线",
 "clear": "清除格式",
 "copyPlain": "复制纯文本",
 "expand": "展开编辑",
 "collapse": "收起编辑",
 "done": "完成",
 "shortcuts": "快捷键",
 "shortcutMarkup": "快捷列表/标题",
 "shortcutSpace": "空格",
 "shortcutContinue": "继续分项",
 "shortcutBreak": "项内换行",
 "shortcutBold": "加粗",
 "shortcutLink": "超链接",
 "shortcutCell": "切换表格单元格",
 "shortcutUndo": "撤销 / 重做",
 "shortcutDone": "完成编辑",
 "shortcutCancel": "取消 / 收起",
 "autoSave": "自动保存",
 "saveOnConfirm": "确认后保存",
 "tableLimits": "表格最多 50 行、10 列，暂不支持嵌套表格。",
 "contentLimit": "内容最多 {limit} 个字符，超出部分未保存。",
 "closePanel": "关闭面板",
 "taskOutsideTable": "请在表格外插入任务；表格内可以填写状态文字。",
 "insertOutsideTable": "请将光标移到表格外再插入。",
 "template.work": "工作汇报",
 "template.meeting": "会议纪要",
 "template.version": "版本说明",
 "template.workSummary": "任务 · 进展 · 结果 · 待解决",
 "template.meetingSummary": "会议主题 · 讨论要点 · 结论 · 行动项",
 "template.versionSummary": "新增 · 优化 · 修复 · 验证",
 "linkTitle": "超链接",
 "linkLabel": "显示文字",
 "linkLabelPlaceholder": "留空使用链接地址",
 "linkUrl": "链接地址",
 "linkUrlPlaceholder": "https://… 或 mailto:…",
 "applyLink": "应用链接",
 "unlink": "移除链接",
 "cancel": "取消",
 "editTable": "编辑表格",
 "rowAfter": "下方插入行",
 "colAfter": "右侧插入列",
 "removeRow": "删除当前行",
 "removeCol": "删除当前列",
 "removeTable": "删除表格",
 "tableHelp": "Tab 切换单元格，末格按 Tab 新增一行；Enter 在格内换行。",
 "insertTable": "插入表格",
 "rows": "行数",
 "cols": "列数",
 "header": "首行作为表头",
 "maxRows": "表格最多 50 行。",
 "maxCols": "表格最多 10 列。",
 "invalidLink": "请输入有效的 http、https 或 mailto 链接。",
 "invalidDimensions": "请输入 1–50 行、1–10 列。",
 "templateHelp": "插入到当前段落之后，保留已有内容。占位文字可直接修改。",
 "copied": "已复制纯文本",
 "copyFailed": "复制失败，请选中文字后复制",
 "pasteTooLong": "粘贴内容过长，请分段粘贴。",
 "pasteInstead": "请使用粘贴插入文字。",
 "template.workBody": "任务\n填写任务目标\n进展\n填写本次完成的工作\n结果\n填写结果或数据\n待解决\n[ ] 填写后续事项",
 "template.workHeadings": "任务\n进展\n结果\n待解决",
 "template.meetingBody": "会议主题\n填写主题与参与人\n讨论要点\n1. 填写讨论内容\n结论\n填写达成的结论\n行动项\n[ ] 负责人 · 事项 · 截止日期",
 "template.meetingHeadings": "会议主题\n讨论要点\n结论\n行动项",
 "template.versionBody": "新增\n1. 填写新增功能\n优化\n1. 填写优化内容\n修复\n1. 填写修复问题\n验证\n[ ] 填写验证结果",
 "template.versionHeadings": "新增\n优化\n修复\n验证"
};
function ui(key,params={}){
 const locale=root.WorklogLocale;
 if(locale)return locale.t('rich.'+key,params);
 return UI_ZH[key].replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(_,name)=>String(params[name]));
}
function uiAttr(key,target){return ' data-rt-i18n-'+target+'="'+key+'" '+target+'="'+esc(ui(key))+'"';}
function uiText(key){return '<span data-rt-i18n-text="'+key+'">'+esc(ui(key))+'</span>';}
function setUI(el,key,target='text'){
 el.setAttribute('data-rt-i18n-'+target,key);
 const value=ui(key);
 if(target==='text'){if(el.textContent!==value)el.textContent=value;}
 else if(el.getAttribute(target)!==value)el.setAttribute(target,value);
}
function translateUI(scope){
 for(const target of ['text','title','aria-label','placeholder']){
  const attr='data-rt-i18n-'+target,selector='['+attr+']';
  for(const el of [...(scope.hasAttribute(attr)?[scope]:[]),...scope.querySelectorAll(selector)])setUI(el,el.getAttribute(attr),target);
 }
}
function uiError(key){const error=Error(ui(key));error.richUIKey=key;return error;}

const COLOR_INKS={yellow:'#dfae32',blue:'#5794df',green:'#51a77e'};
const kinds=['paragraph','heading','ordered','bullet','task','table'];
const copy=x=>JSON.parse(JSON.stringify(x));
function safeLink(value){try{const url=new URL(String(value));return ['https:','http:','mailto:'].includes(url.protocol)?url.href:null;}catch{return null;}}
function plain(doc){return doc.blocks.map(b=>b.kind==='table'?b.rows.map(row=>row.map(cell=>cell.runs.map(r=>r.text).join('')).join('\t')).join('\n'):(b.prefix||'')+b.runs.map(r=>r.text).join('')).join('\n');}
function fromText(text,emphasize=false){
 return {version:1,blocks:String(text).split('\n').map(line=>{
  const task=line.match(/^(\s*(?:-\s*)?\[([ xX])\]\s+)(.*)$/);if(task)return {kind:'task',depth:0,prefix:task[1],checked:task[2].toLowerCase()==='x',runs:[{text:task[3]}]};
  const m=line.match(/^(\s*\d+[.、．]\s*)(.*)$/),u=!m&&line.match(/^(\s*[-•]\s+)(.*)$/);
  const prefix=m?m[1]:u?u[1]:'',body=m?m[2]:u?u[2]:line;
  const cut=emphasize&&m?body.indexOf('：'):-1;
  const runs=cut>0&&cut<40?[{text:body.slice(0,cut),bold:true},{text:body.slice(cut)}]:[{text:body}];
  return {kind:m?'ordered':u?'bullet':'paragraph',depth:0,prefix,runs};
 })};
}
function valid(doc,text){
 if(!doc||doc.version!==1||!Array.isArray(doc.blocks)||doc.blocks.length>100000)return false;
 let size=0;
 function validRuns(runs){if(!Array.isArray(runs))return false;for(const r of runs){if(!r||typeof r.text!=='string'||['bold','strike','code'].some(k=>r[k]!==undefined&&typeof r[k]!=='boolean')||(r.href!==undefined&&(typeof r.href!=='string'||r.href.length>4000||!safeLink(r.href)))||(r.highlight!==undefined&&!Object.hasOwn(COLORS,r.highlight)))return false;size+=r.text.length;}return true;}
 for(const b of doc.blocks){
  if(!b||!kinds.includes(b.kind)||![0,1].includes(b.depth)||typeof b.prefix!=='string'||b.prefix.length>100||!Array.isArray(b.runs))return false;
  if(['paragraph','heading','table'].includes(b.kind)&&b.prefix)return false;
  if(b.kind==='task'&&(typeof b.checked!=='boolean'||!/^\s*(?:-\s*)?\[[ xX]\]\s+$/.test(b.prefix)||/\[[xX]\]/.test(b.prefix)!==b.checked))return false;
  if(b.kind==='table'){if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>50||b.runs.length||typeof b.header!=='boolean')return false;const width=b.rows[0]?.length;if(!width||width>10)return false;for(const row of b.rows)if(!Array.isArray(row)||row.length!==width||row.some(cell=>!cell||!validRuns(cell.runs)))return false;}
  if(b.kind==='ordered'&&!/^\s*\d+[.、．]\s*$/.test(b.prefix))return false;
  if(b.kind==='bullet'&&!/^\s*[-•]\s+$/.test(b.prefix))return false;
  if(!validRuns(b.runs))return false;
 }
 return size<=200000&&plain(doc)===text;
}
function sameMarks(a,b){return !!a.bold===!!b.bold&&!!a.strike===!!b.strike&&!!a.code===!!b.code&&(a.highlight||'')===(b.highlight||'')&&(a.href||'')===(b.href||'');}
function mergeRuns(runs){
 const out=[];
 for(const r of runs){
  if(!r||typeof r.text!=='string')continue;
  const clean={text:r.text};
  if(r.bold)clean.bold=true;if(r.strike)clean.strike=true;if(r.code)clean.code=true;if(r.highlight)clean.highlight=r.highlight;if(r.href)clean.href=r.href;
  if(out.length&&sameMarks(out[out.length-1],clean))out[out.length-1].text+=clean.text;
  else out.push(clean);
 }
 const nonEmpty=out.filter(r=>r.text.length>0);
 return nonEmpty.length?nonEmpty:[{text:''}];
}
function compact(doc){
 const d=copy(doc);
 for(const b of d.blocks){
  if(b.kind==='table')for(const row of b.rows)for(const cell of row)cell.runs=mergeRuns(cell.runs);
  else b.runs=mergeRuns(b.runs);
 }
 return d;
}
function resolve(text,doc){return valid(doc,text)?compact(doc):fromText(text);}
function queryRegex(query){
 const terms=(Array.isArray(query)?query:String(query||'').trim().split(/\s+/)).map(s=>String(s).trim()).filter(Boolean);
 if(!terms.length)return null;
 const unique=[...new Set(terms)].sort((a,b)=>b.length-a.length);
 return new RegExp(unique.map(q=>q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'gi');
}
function inline(b,query=''){
 const re=query?queryRegex(query):null;
 return b.runs.map(r=>{
  let t=esc(r.text).replace(/\n/g,'<br>');
  if(re){re.lastIndex=0;let at=0,m;t='';while((m=re.exec(r.text))){t+=esc(r.text.slice(at,m.index))+'<mark class="rt-search">'+esc(m[0])+'</mark>';at=m.index+m[0].length;if(!m[0].length)re.lastIndex++;}t+=esc(r.text.slice(at));t=t.replace(/\n/g,'<br>');}
  if(r.bold)t='<strong>'+t+'</strong>';
  if(r.strike)t='<s>'+t+'</s>';
  if(r.code)t='<code>'+t+'</code>';
  if(r.highlight)t='<span data-highlight="'+r.highlight+'" class="rt-highlight rt-'+r.highlight+'" style="background-color:'+COLORS[r.highlight]+'">'+t+'</span>';
  if(r.href&&safeLink(r.href))t='<a href="'+esc(safeLink(r.href))+'" target="_blank" rel="noopener noreferrer">'+t+'</a>';
  return t;
 }).join('')||'<br>';
}
function html(text,doc,{query='',editor=false}={}){
 const d=resolve(text,doc);let out='',stack=[],lastNumber=[];
 const close=()=>{while(stack.length)out+='</li></'+stack.pop()+'>';lastNumber=[];};
 for(const [blockIndex,b] of d.blocks.entries()){
  if(b.kind==='table'){close();out+='<div class="rt-table-wrap"><table class="rt-table" style="--rt-table-min:'+Math.max(260,b.rows[0].length*90)+'px" data-header="'+b.header+'"><tbody>'+b.rows.map((row,i)=>'<tr>'+row.map(cell=>'<'+(i===0&&b.header?'th':'td')+'>'+inline(cell,query)+'</'+(i===0&&b.header?'th':'td')+'>').join('')+'</tr>').join('')+'</tbody></table></div>';continue;}
  if(b.kind==='task'){close();out+='<div class="rt-task" data-task="true" data-checked="'+b.checked+'" data-prefix="'+esc(b.prefix)+'" data-task-index="'+blockIndex+'"><span class="rt-check" contenteditable="false" role="checkbox" tabindex="0" aria-label="'+esc(ui('taskComplete'))+'" aria-checked="'+b.checked+'"></span><span class="rt-task-text">'+inline(b,query)+'</span></div>';continue;}
  const list=b.kind==='ordered'?'ol':b.kind==='bullet'?'ul':'';
  if(!list){close();out+='<'+(b.kind==='heading'?'h4':'p')+'>'+inline(b,query)+'</'+(b.kind==='heading'?'h4':'p')+'>';continue;}
  const depth=b.depth&&stack.length?1:0;
  while(stack.length>depth+1){out+='</li></'+stack.pop()+'>';lastNumber.length=stack.length;}
  if(stack.length===depth+1&&(stack[depth]!==list||(list==='ol'&&parseInt(b.prefix,10)!==lastNumber[depth]+1))){out+='</li></'+stack.pop()+'>';lastNumber.length=stack.length;}
  if(stack.length===depth+1)out+='</li>';
  else{out+='<'+list+(list==='ol'?' start="'+(parseInt(b.prefix,10)||1)+'"':'')+'>';stack.push(list);}
  const number=list==='ol'?parseInt(b.prefix,10):null;
  lastNumber[depth]=number;
  out+='<li'+(number&&!editor?' value="'+number+'"':'')+' data-prefix="'+esc(b.prefix)+'">'+inline(b,query);
 }
 close();return out;
}
// Only the generated task control's ARIA is UI, even inside a user-protected scope.
// Do not traverse or rewrite task text, links, stored prefixes or checked state.
function translateRendered(scope){
 const selector='.rt-check[role="checkbox"][contenteditable="false"]';
 for(const check of [...(scope.matches?.(selector)?[scope]:[]),...scope.querySelectorAll(selector)]){
  if(check.parentElement?.matches('.rt-task[data-task="true"]'))check.setAttribute('aria-label',ui('taskComplete'));
 }
}
function xml(text,doc,escape){
 const d=resolve(text,doc),parts=[];
 const addRuns=(runs,heading=false)=>runs.forEach(r=>{parts.push({...r,bold:r.bold||heading});if(r.href&&r.href!==r.text)parts.push({text:' ('+r.href+')'});});
 d.blocks.forEach((b,i)=>{
  if(i)parts.push({text:'\n'});
  if(b.prefix)parts.push({text:b.prefix});
  if(b.kind==='table')b.rows.forEach((row,ri)=>{if(ri)parts.push({text:'\n'});row.forEach((cell,ci)=>{if(ci)parts.push({text:' | '});addRuns(cell.runs,b.header&&ri===0);});});
  else addRuns(b.runs,b.kind==='heading');
 });
 return parts.map(r=>'<r>'+((r.bold||r.strike||r.code)?'<rPr>'+(r.bold?'<b/>':'')+(r.strike?'<strike/>':'')+(r.code?'<rFont val="Consolas"/>':'')+'</rPr>':'')+'<t xml:space="preserve">'+escape(r.text)+'</t></r>').join('');
}
function mdRuns(runs,{table=false}={}){
 return mergeRuns(runs).map(r=>{
  const raw=table?r.text.replace(/\|/g,'\\|').replace(/\n/g,'<br>'):r.text;
  if(!raw)return '';
  const m=raw.match(/^(\s*)([\s\S]*?)(\s*)$/),lead=m[1],core=m[2],trail=m[3];
  if(!core)return raw;
  let out=core;
  if(r.code)out='`'+out.replace(/`/g,'``')+'`';
  if(r.bold)out='**'+out+'**';
  if(r.strike)out='~~'+out+'~~';
  if(r.href&&safeLink(r.href))out='['+out+']('+safeLink(r.href)+')';
  return lead+out+trail;
 }).join('');
}
function markdown(text,doc){
 const d=resolve(text,doc);
 return d.blocks.map(b=>{
  if(b.kind==='table'){
   const width=b.rows[0]?.length||1,fmtRow=row=>'| '+row.map(c=>mdRuns(c.runs,{table:true})||' ').join(' | ')+' |';
   return [fmtRow(b.rows[0]),'| '+Array.from({length:width},()=>'---').join(' | ')+' |',...b.rows.slice(1).map(fmtRow)].join('\n');
  }
  const body=mdRuns(b.runs);
  if(b.kind==='heading')return '#### '+body;
  if(b.kind==='task')return '- ['+(b.checked?'x':' ')+'] '+body.replace(/\n/g,'\n  ');
  if(b.kind==='ordered'){const indent=b.depth?'   ':'',num=(parseInt(b.prefix,10)||1)+'. ';return indent+num+body.replace(/\n/g,'\n'+indent+'   ');}
  if(b.kind==='bullet'){const indent=b.depth?'  ':'';return indent+'- '+body.replace(/\n/g,'\n'+indent+'  ');}
  return body;
 }).join('\n');
}
function toggleTask(doc,index){const result=copy(doc),block=result.blocks[index];if(block?.kind==='task'){block.checked=!block.checked;block.prefix=block.prefix.replace(/\[[ xX]\]/,block.checked?'[x]':'[ ]');}return result;}
function combine(items){return {version:1,blocks:items.flatMap(x=>resolve(x.text,x.rich).blocks)};}
function readDOM(el){
 const blocks=[];
 function runs(node,marks={},out=[]){
  if(node.nodeType===3){const text=node.nodeValue.replace(/\u200b/g,'');if(text)out.push({text,...marks});return out;}
  if(node.nodeType!==1)return out;
  if(['SCRIPT','STYLE','IFRAME','OBJECT','IMG','SVG','VIDEO','AUDIO','INPUT'].includes(node.tagName))return out;
  if(node.classList.contains('rt-check'))return out;
  if(node.tagName==='BR'){out.push({text:'\n',...marks});return out;}
  if(node.tagName==='UL'||node.tagName==='OL')return out;
  const next={...marks};if(['B','STRONG'].includes(node.tagName)||Number(node.style.fontWeight)>=600||node.style.fontWeight==='bold')next.bold=true;
  if(node.style.fontWeight==='normal')delete next.bold;
  if(['S','STRIKE','DEL'].includes(node.tagName)||node.style.textDecorationLine.includes('line-through'))next.strike=true;
  if(node.style.textDecorationLine==='none')delete next.strike;
  if(node.tagName==='CODE'||node.dataset.inlineCode==='true')next.code=true;
  const family=node.style.fontFamily||node.getAttribute('face');if(family)next.code=/Consolas|monospace/i.test(family);
  if(node.tagName==='A'&&safeLink(node.getAttribute('href')))next.href=safeLink(node.getAttribute('href'));
  const color=node.style.backgroundColor.replace(/\s/g,'').toLowerCase();
  const known={yellow:['#fff0b3','rgb(255,240,179)'],blue:['#dcecff','rgb(220,236,255)'],green:['#d9f2e5','rgb(217,242,229)']};
  const key=Object.keys(known).find(k=>known[k].includes(color));
  if(key)next.highlight=key;
  else if(color==='transparent'||color==='rgba(0,0,0,0)')delete next.highlight;
  for(const child of node.childNodes)runs(child,next,out);
  return out;
 }
 function content(node){
  let r=runs(node);
  // A lone BR is a browser caret placeholder, not an extra blank paragraph.
  if(r.length===1&&r[0].text==='\n')r=[{text:''}];
  return mergeRuns(r);
 }
 function walk(container,depth=0){
  let loose=[];
  const flush=()=>{if(loose.length){const p=document.createElement('p');loose.forEach(n=>p.append(n.cloneNode(true)));blocks.push({kind:'paragraph',depth:0,prefix:'',runs:content(p)});loose=[];}};
  for(const n of container.childNodes){
   if(n.nodeType===1&&n.tagName==='TABLE'){
    flush();const rows=[...n.rows].map(row=>[...row.cells].map(cell=>({runs:content(cell)})));if(rows.length){const width=Math.max(...rows.map(row=>row.length));for(const row of rows)while(row.length<width)row.push({runs:[{text:''}]});blocks.push({kind:'table',depth:0,prefix:'',runs:[],header:!!n.rows[0]?.querySelector('th'),rows});}
   }else if(n.nodeType===1&&n.dataset.task==='true'){
    flush();const checked=n.dataset.checked==='true',prefix=n.dataset.prefix||'[ ] ';blocks.push({kind:'task',depth:0,prefix:prefix.replace(/\[[ xX]\]/,checked?'[x]':'[ ]'),checked,runs:content(n)});
   }else if(n.nodeType===1&&(n.tagName==='UL'||n.tagName==='OL')){
    flush();let index=Number(n.getAttribute('start'))||1;
    for(const li of n.children){if(li.tagName!=='LI')continue;
     const ordered=n.tagName==='OL',old=li.dataset.prefix||'',suffix=ordered?(old.match(/^\s*\d+([.、．]\s*)$/)?.[1]||'. '):'';
     const prefix=ordered?index+++suffix:(/^\s*[-•]\s+$/.test(old)?old:'• ');
     blocks.push({kind:ordered?'ordered':'bullet',depth:Math.min(depth,1),prefix,runs:content(li)});
     for(const child of li.children)if(child.tagName==='OL'||child.tagName==='UL'){const holder=document.createElement('div');holder.append(child.cloneNode(true));walk(holder,depth+1);}
    }
   }else if(n.nodeType===1&&/^(P|DIV|H[1-6]|BLOCKQUOTE)$/.test(n.tagName)){
    flush();if([...n.children].some(c=>/^(P|DIV|UL|OL|TABLE|H[1-6])$/.test(c.tagName)))walk(n,depth);
    else blocks.push({kind:/^H/.test(n.tagName)?'heading':'paragraph',depth:0,prefix:'',runs:content(n)});
   }else loose.push(n);
  }flush();
 }
 walk(el);return {version:1,blocks:blocks.length?blocks:[{kind:'paragraph',depth:0,prefix:'',runs:[{text:''}]}]};
}
const icons={
 link:'<path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M13 8l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>',task:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m7 12 3 3 7-7"/>',
 chevron:'<path d="m7 10 5 5 5-5"/>',bold:'<path d="M7 4h6a4 4 0 0 1 0 8H7zm0 8h7a4 4 0 0 1 0 8H7z"/>',
 highlight:'<path d="m9 15-3-3L15 3l6 6-9 9-3-3ZM6 12l-3 5 4 4 5-3"/><path d="M3 23h18" style="stroke:var(--rt-highlight-ink,#dfae32)" stroke-width="3"/>',
 ordered:'<path d="M10 6h11M10 12h11M10 18h11M3 3h1v5M3 8h3M3 12c3-2 4 1 1 3l-1 1h3M3 19h2l-1 1c3 0 2 3-1 2"/>',
 bullet:'<path d="M10 6h11M10 12h11M10 18h11"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
 indent:'<path d="M11 5h10M11 12h10M11 19h10M3 8l4 4-4 4"/>',outdent:'<path d="M11 5h10M11 12h10M11 19h10M7 8l-4 4 4 4"/>',
 undo:'<path d="m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12"/>',redo:'<path d="m16 4 5 5-5 5M21 9H10a6 6 0 0 0 0 12"/>',
 expand:'<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',collapse:'<path d="M3 8h5V3M21 8h-5V3M8 21v-5H3M16 21v-5h5"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',check:'<path d="m5 12 4 4L19 6"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
const tool=(name,key)=>'<button type="button" class="rt-icon-button" data-rt="'+name+'"'+uiAttr(key,'title')+uiAttr(key,'aria-label')+(['bold','ordered','bullet','task'].includes(name)?' aria-pressed="false"':'')+'>'+icon(name)+'</button>';
function create(host,{text='',recordTemplates=null,rich=null,label=undefined,limit=200000,onChange=()=>{},onFinish=()=>{},onCancel=()=>{},notify=()=>{},focus=true,autoSave=false}={}){
 const shell=document.createElement('div');shell.className='rt-shell';
 shell.innerHTML='<div class="rt-toolbar" role="toolbar"'+uiAttr('formatting','aria-label')+'>'+
 '<div class="rt-group"><details class="rt-style-menu"><summary'+uiAttr('paragraphStyle','title')+uiAttr('paragraphStyle','aria-label')+'><span class="rt-style-label" data-rt-i18n-text="paragraph">'+esc(ui('paragraph'))+'</span>'+icon('chevron')+'</summary><div class="rt-menu"><button type="button" data-rt="paragraph">'+uiText('paragraph')+'</button><button type="button" data-rt="heading">'+uiText('heading')+'</button></div></details></div><span class="rt-divider"></span>'+
 '<div class="rt-group">'+tool('bold','bold')+
 '<div class="rt-highlight-control"><button type="button" class="rt-icon-button" data-rt="highlight"'+uiAttr('highlight','aria-label')+' aria-pressed="false">'+icon('highlight')+'</button><details class="rt-palette"><summary'+uiAttr('chooseColor','title')+uiAttr('chooseColor','aria-label')+'>'+icon('chevron')+'</summary><div class="rt-menu rt-colors">'+Object.entries(COLORS).map(([k,c])=>'<button type="button" data-rt="highlightColor" data-color="'+k+'"'+uiAttr('color.'+k+'Label','aria-label')+' aria-pressed="false" style="--swatch:'+c+'">'+uiText('color.'+k)+'</button>').join('')+'</div></details></div></div>'+
 '<span class="rt-divider"></span><div class="rt-group">'+tool('ordered','ordered')+tool('bullet','bullet')+tool('task','task')+tool('outdent','outdent')+tool('indent','indent')+'</div>'+
 '<span class="rt-divider"></span><div class="rt-group">'+tool('link','link')+'<details class="rt-insert"><summary'+uiAttr('insert','aria-label')+'>'+uiText('insert')+icon('chevron')+'</summary><div class="rt-menu"><button type="button" data-rt="table">'+uiText('table')+'</button><button type="button" data-rt="templates">'+uiText('templates')+'</button></div></details></div>'+
 '<span class="rt-divider"></span><div class="rt-group">'+tool('undo','undo')+tool('redo','redo')+
 '<details class="rt-more"><summary'+uiAttr('more','title')+uiAttr('more','aria-label')+'>'+icon('more')+'</summary><div class="rt-menu"><button type="button" data-rt="code" aria-pressed="false">'+uiText('code')+'</button><button type="button" data-rt="strike" aria-pressed="false">'+uiText('strike')+'</button><button type="button" data-rt="clear">'+uiText('clear')+'</button><button type="button" data-rt="copyPlain">'+uiText('copyPlain')+'</button></div></details></div>'+
 '<div class="rt-actions">'+tool('expand','expand')+'<button type="button" class="rt-done" data-rt="done">'+icon('check')+uiText('done')+'</button></div></div>'+
 '<div class="rt-panel" hidden role="group"></div><div class="rt-editor rt-content" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="false"></div><div class="rt-hint"><span class="rt-status"'+(autoSave?' data-auto-save="true"':'')+'></span><details class="rt-shortcuts"><summary>'+uiText('shortcuts')+'</summary><div class="rt-shortcut-panel">'+[
 ['shortcutMarkup',null],['shortcutContinue','Enter'],['shortcutBreak','Shift + Enter'],['shortcutBold','Ctrl + B'],['shortcutLink','Ctrl + K'],['shortcutCell','Tab / Shift + Tab'],['shortcutUndo','Ctrl + Z / Y'],['shortcutDone','Ctrl + Enter'],['shortcutCancel','Esc']
 ].map(([key,keys])=>'<span>'+uiText(key)+'<kbd>'+(key==='shortcutMarkup'?'1. / - / [ ] / ### + '+uiText('shortcutSpace'):keys)+'</kbd></span>').join('')+'</div></details></div>';
 host.append(shell);const editor=shell.querySelector('.rt-editor'),toolbar=shell.querySelector('.rt-toolbar');editor.setAttribute('aria-label',label===undefined?ui('editContent'):String(label));
 editor.innerHTML=html(text,rich,{editor:true});let savedRange=null,composing=false,destroyed=false,current=resolve(text,rich),history=[copy(current)],cursor=0,portal=null;
 const abort=new AbortController();
 try{const stored=localStorage.getItem('worklog.rich.highlightColor');if(Object.hasOwn(COLORS,stored))preferredHighlight=stored;}catch{}
 function syncHighlight(){const button=toolbar.querySelector('[data-rt="highlight"]');button.style.setProperty('--rt-highlight-ink',COLOR_INKS[preferredHighlight]);button.title=ui('highlightTitle',{color:ui('color.'+preferredHighlight)});for(const choice of toolbar.querySelectorAll('[data-rt="highlightColor"]'))choice.setAttribute('aria-pressed',String(choice.dataset.color===preferredHighlight));}
 syncHighlight();
 function hasHighlight(node){
  for(let el=node.nodeType===1?node:node.parentElement;el&&el!==editor;el=el.parentElement){
   const color=el.style.backgroundColor.replace(/\s/g,'').toLowerCase();
   if(color)return ['#fff0b3','rgb(255,240,179)','#dcecff','rgb(220,236,255)','#d9f2e5','rgb(217,242,229)'].includes(color);
  }return false;
 }
 function selectionHighlighted(){return selectionMarked(hasHighlight);}
 function selectionMarked(check){
  const selection=getSelection();if(!selection?.rangeCount||!editor.contains(selection.anchorNode)||!editor.contains(selection.focusNode))return false;
  const range=selection.getRangeAt(0);if(range.collapsed)return check(selection.anchorNode);
  const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node,found=false;
  while((node=walker.nextNode())){if(!range.intersectsNode(node))continue;const part=document.createRange();part.selectNodeContents(node);if(part.compareBoundaryPoints(Range.START_TO_START,range)<0)part.setStart(range.startContainer,range.startOffset);if(part.compareBoundaryPoints(Range.END_TO_END,range)>0)part.setEnd(range.endContainer,range.endOffset);if(!part.toString().length)continue;found=true;if(!check(node))return false;}
  return found;
 }
 function syncHighlightMarks(){
  // Native formatting changes inline colors but can leave old render attributes.
  // Keep theme overrides aligned so cleared/changed colors also display correctly.
  for(const el of editor.querySelectorAll('[data-highlight],span[style]')){
   const color=el.style.backgroundColor.replace(/\s/g,'').toLowerCase();
   const key=Object.keys(COLORS).find(k=>color===COLORS[k]||color===({yellow:'rgb(255,240,179)',blue:'rgb(220,236,255)',green:'rgb(217,242,229)'}[k]));
   el.classList.remove('rt-yellow','rt-blue','rt-green');
   if(key){el.dataset.highlight=key;el.classList.add('rt-highlight','rt-'+key);}
   else{delete el.dataset.highlight;el.classList.remove('rt-highlight');}
  }
 }
 const status=shell.querySelector('.rt-status'),saveSource=document.getElementById('saveText');
 function syncStatus(){status.textContent=autoSave?(saveSource?.textContent||ui('autoSave')):ui('saveOnConfirm');status.dataset.state=autoSave?(saveSource?.parentElement.classList.contains('error')?'error':saveSource?.parentElement.classList.contains('warning')?'warning':saveSource?.parentElement.classList.contains('pending')?'pending':'saved'):'draft';}
 const statusObserver=new MutationObserver(syncStatus);if(autoSave&&saveSource)statusObserver.observe(saveSource.parentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});syncStatus();
 function remember(){const s=getSelection();if(s?.rangeCount&&editor.contains(s.anchorNode)&&editor.contains(s.focusNode)){savedRange=s.getRangeAt(0).cloneRange();for(const [action,cmd] of [['bold','bold'],['strike','strikeThrough'],['ordered','insertOrderedList'],['bullet','insertUnorderedList']])toolbar.querySelector('[data-rt="'+action+'"]').setAttribute('aria-pressed',String(document.queryCommandState(cmd)));toolbar.querySelector('[data-rt="highlight"]').setAttribute('aria-pressed',String(selectionHighlighted()));const anchor=s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement;setUI(toolbar.querySelector('.rt-style-label'),anchor.closest('h4')?'heading':'paragraph');toolbar.querySelector('[data-rt="code"]').setAttribute('aria-pressed',String(!!anchor.closest('code')));toolbar.querySelector('[data-rt="task"]').setAttribute('aria-pressed',String(!!anchor.closest('[data-task]')));}}
 document.addEventListener('selectionchange',remember,{signal:abort.signal});
 function restore(){editor.focus({preventScroll:true});if(savedRange&&editor.contains(savedRange.startContainer)&&editor.contains(savedRange.endContainer)){const s=getSelection();s.removeAllRanges();s.addRange(savedRange);}}
 function endCaret(){const r=document.createRange();r.selectNodeContents(editor);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);remember();}
 function publish(doc){current=copy(doc);onChange(plain(doc),copy(doc));}
 function commit(){
  if(composing||destroyed)return;
  repairTasks();
  const next=readDOM(editor),value=plain(next);
  if(!valid(next,value)){editor.innerHTML=html(plain(current),current,{editor:true});endCaret();notify(ui('tableLimits'));return;}
  if(value.length>limit){editor.innerHTML=html(plain(current),current,{editor:true});endCaret();notify(ui('contentLimit',{limit}));return;}
  if(JSON.stringify(next)===JSON.stringify(current))return;
  history=history.slice(0,cursor+1);history.push(copy(next));if(history.length>100)history.shift();cursor=history.length-1;publish(next);remember();
 }
 function undo(redo=false){const next=cursor+(redo?1:-1);if(next<0||next>=history.length)return;cursor=next;publish(history[cursor]);editor.innerHTML=html(plain(current),current,{editor:true});endCaret();}
 const panel=shell.querySelector('.rt-panel');let panelCell=null;
 function repairTasks(){
  for(const task of editor.querySelectorAll('[data-task]')){const body=task.querySelector('.rt-task-text');if(!body)continue;const extras=[...task.childNodes].filter(n=>n!==body&&!(n.nodeType===1&&n.classList.contains('rt-check')));if(!extras.length)continue;
   const selection=getSelection(),r=selection?.rangeCount?selection.getRangeAt(0):null,bookmark=r?[r.startContainer,r.startOffset,r.endContainer,r.endOffset]:null;
   const children=[...task.childNodes],before=children.indexOf(body),prefix=document.createDocumentFragment();for(const n of extras){if(children.indexOf(n)<before)prefix.append(n);else body.append(n);}body.prepend(prefix);
   if(bookmark&&bookmark[0].isConnected&&bookmark[2].isConnected){try{const restored=document.createRange();restored.setStart(bookmark[0],bookmark[1]);restored.setEnd(bookmark[2],bookmark[3]);selection.removeAllRanges();selection.addRange(restored);}catch{}}
  }
 }
 function anchorElement(){const n=getSelection()?.anchorNode;return n?.nodeType===1?n:n?.parentElement;}
 function contentTableCell(){const cell=anchorElement()?.closest('td,th');return cell&&editor.contains(cell)?cell:null;}
 function caret(node,end=false){editor.focus({preventScroll:true});const r=document.createRange();r.selectNodeContents(node);r.collapse(!end);const s=getSelection();s.removeAllRanges();s.addRange(r);remember();}
 function closePanel(){panel.hidden=true;panel.innerHTML='';restore();}
 function openPanel(key,body){setUI(panel,key,'aria-label');panel.innerHTML='<div class="rt-panel-head"><strong>'+uiText(key)+'</strong><button type="button" data-panel="cancel"'+uiAttr('closePanel','aria-label')+'>×</button></div>'+body+'<div class="rt-panel-error" role="alert"></div>';panel.hidden=false;panel.querySelector('input,button[data-panel]:not([data-panel="cancel"])')?.focus();}
 function normalize(){
  const s=getSelection();let offsets=null;
  if(s?.rangeCount&&editor.contains(s.anchorNode)){const selected=s.getRangeAt(0),r=document.createRange();r.selectNodeContents(editor);r.setEnd(selected.startContainer,selected.startOffset);const start=r.toString().length;r.setEnd(selected.endContainer,selected.endOffset);offsets=[start,r.toString().length];}
  const d=readDOM(editor);editor.innerHTML=html(plain(d),d,{editor:true});
  if(offsets){const w=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT),nodes=[];let n,total=0;while((n=w.nextNode())){nodes.push({n,start:total,end:total+n.length});total+=n.length;}const r=document.createRange();const point=offset=>{const item=nodes.find(x=>x.end>=offset)||nodes.at(-1);return item?[item.n,Math.min(item.n.length,Math.max(0,offset-item.start))]:[editor,0];};r.setStart(...point(offsets[0]));r.setEnd(...point(offsets[1]));s.removeAllRanges();s.addRange(r);remember();}
 }
 function inlineCode(){
  const s=getSelection(),range=s?.rangeCount?s.getRangeAt(0):null;if(!range)return;
  if(range.collapsed){const code=anchorElement()?.closest('code');if(code){const text=document.createTextNode('\u200b');code.after(text);caret(text,true);}else{const code=document.createElement('code');code.textContent='\u200b';range.insertNode(code);caret(code,true);}return;}
  const allCode=selectionMarked(node=>!!(node.nodeType===1?node:node.parentElement)?.closest('code'));
  document.execCommand('styleWithCSS',false,true);document.execCommand('fontName',false,allCode?'inherit':'Consolas');document.execCommand('styleWithCSS',false,false);normalize();
 }
 function replaceBlock(node,replacement){
  if(node.tagName==='LI'){
   const list=node.parentElement,before=list.cloneNode(false),after=list.cloneNode(false),items=[...list.children],index=items.indexOf(node);
   for(const item of items.slice(0,index))before.append(item);for(const item of items.slice(index+1))after.append(item);
   if(list.tagName==='OL')after.setAttribute('start',String((Number(list.getAttribute('start'))||1)+index+1));
   list.replaceWith(...(before.children.length?[before]:[]),replacement,...(after.children.length?[after]:[]));
  }else node.replaceWith(replacement);
 }
 function taskElement(runs=[{text:''}]){const box=document.createElement('div');const doc={version:1,blocks:[{kind:'task',depth:0,prefix:'[ ] ',checked:false,runs}]};box.innerHTML=html(plain(doc),doc,{editor:true});return box.firstElementChild;}
 function toggleTaskBlock(){
  if(contentTableCell()){notify(ui('taskOutsideTable'));return;}
  for(let i=0;i<2&&anchorElement()?.closest('li')?.parentElement.parentElement.closest('li');i++)document.execCommand('outdent');
  let block=anchorElement()?.closest('.rt-task,p,h4,li');
  if(!block||!editor.contains(block)){document.execCommand('formatBlock',false,'p');block=anchorElement()?.closest('p');}
  if(!block){const task=taskElement();editor.append(task);caret(task.querySelector('.rt-task-text'));return;}
  const replacement=document.createElement('p');
  if(block.dataset.task==='true'){replacement.innerHTML=block.querySelector('.rt-task-text').innerHTML;replaceBlock(block,replacement);caret(replacement,true);}
  else{const box=document.createElement('div');box.innerHTML='<p>'+block.innerHTML+'</p>';const runs=readDOM(box).blocks.flatMap(b=>b.runs);const task=taskElement(runs);replaceBlock(block,task);caret(task.querySelector('.rt-task-text'),true);}
 }
 function insertBlocks(doc){
  if(contentTableCell()){notify(ui('insertOutsideTable'));return false;}
  const box=document.createElement('div');box.innerHTML=html(plain(doc),doc,{editor:true});
  let block=anchorElement();while(block&&block.parentElement!==editor&&block!==editor)block=block.parentElement;
  const tail=document.createElement('p');tail.innerHTML='<br>';
  if(block&&block!==editor){block.after(...box.childNodes,tail);if(!block.textContent.trim()&&!block.querySelector('table,[data-task]'))block.remove();}else editor.append(...box.childNodes,tail);
  caret(tail);commit();return true;
 }
 // Capture defaults at insertion time; inserted template content is never rebound.
 const templates=['work','meeting','version'];
 function editLink(){
  const anchor=anchorElement()?.closest('a');if(anchor&&editor.contains(anchor)){const r=document.createRange();r.selectNodeContents(anchor);const s=getSelection();s.removeAllRanges();s.addRange(r);remember();}
  const selected=getSelection()?.toString()||'';
  openPanel('linkTitle','<div class="rt-fields"><label>'+uiText('linkLabel')+'<input data-field="label" value="'+esc(selected)+'"'+uiAttr('linkLabelPlaceholder','placeholder')+'></label><label>'+uiText('linkUrl')+'<input data-field="url" type="url" value="'+esc(anchor?.getAttribute('href')||'')+'"'+uiAttr('linkUrlPlaceholder','placeholder')+'></label></div><div class="rt-panel-actions"><button type="button" data-panel="applyLink">'+uiText('applyLink')+'</button>'+(anchor?'<button type="button" data-panel="unlink">'+uiText('unlink')+'</button>':'')+'<button type="button" data-panel="cancel">'+uiText('cancel')+'</button></div>');
  panel.querySelector('[data-field="url"]').focus();
 }
 function showTablePanel(){
  panelCell=contentTableCell();
  if(panelCell){openPanel('editTable','<div class="rt-panel-actions">'+['rowAfter','colAfter','removeRow','removeCol','removeTable'].map(action=>'<button type="button" data-panel="'+action+'">'+uiText(action)+'</button>').join('')+'</div><p class="rt-panel-note">'+uiText('tableHelp')+'</p>');return;}
  openPanel('insertTable','<div class="rt-fields rt-table-fields"><label>'+uiText('rows')+'<input type="number" data-field="rows" min="1" max="50" value="3"></label><label>'+uiText('cols')+'<input type="number" data-field="cols" min="1" max="10" value="3"></label><label class="rt-check-label"><input type="checkbox" data-field="header" checked>'+uiText('header')+'</label></div><div class="rt-panel-actions"><button type="button" data-panel="insertTable">'+uiText('insertTable')+'</button><button type="button" data-panel="cancel">'+uiText('cancel')+'</button></div>');
 }
 function tableOperation(action){
  if(!panelCell?.isConnected)return;const table=panelCell.closest('table'),row=panelCell.parentElement,ri=row.rowIndex,ci=panelCell.cellIndex;let next=panelCell;
  if(action==='rowAfter'){if(table.rows.length>=50)throw uiError('maxRows');const added=table.insertRow(ri+1);for(let i=0;i<row.cells.length;i++)added.insertCell().innerHTML='<br>';next=added.cells[ci];}
  if(action==='colAfter'){if(row.cells.length>=10)throw uiError('maxCols');for(const tr of table.rows){const cell=document.createElement(tr.rowIndex===0&&table.dataset.header==='true'?'th':'td');cell.innerHTML='<br>';tr.cells[ci].after(cell);}next=row.cells[ci+1];}
  if(action==='removeRow'){if(table.rows.length===1)action='removeTable';else{row.remove();next=table.rows[Math.min(ri,table.rows.length-1)].cells[ci];}}
  if(action==='removeCol'){if(row.cells.length===1)action='removeTable';else{for(const tr of table.rows)tr.cells[ci].remove();next=row.cells[Math.min(ci,row.cells.length-1)];}}
  if(action==='removeTable'){const p=document.createElement('p');p.innerHTML='<br>';table.closest('.rt-table-wrap').replaceWith(p);next=p;}
  else if(table.dataset.header==='true')for(const cell of [...table.rows[0].cells])if(cell.tagName!=='TH'){const th=document.createElement('th');th.innerHTML=cell.innerHTML;cell.replaceWith(th);if(next===cell)next=th;}
  if(table.isConnected)table.style.setProperty('--rt-table-min',Math.max(260,table.rows[0].cells.length*90)+'px');
  panel.hidden=true;caret(next);commit();
 }
 panel.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();closePanel();}else if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();panel.querySelector('[data-panel="applyLink"],[data-panel="insertTable"]')?.click();}});
 panel.addEventListener('click',e=>{
  const button=e.target.closest('[data-panel]');if(!button)return;const action=button.dataset.panel;
  try{
   if(action==='cancel'){closePanel();return;}
   if(action==='applyLink'){
    const url=safeLink(panel.querySelector('[data-field="url"]').value.trim());if(!url)throw uiError('invalidLink');
    const label=panel.querySelector('[data-field="label"]').value;restore();
    if(getSelection().toString()&&(!label||label===getSelection().toString()))document.execCommand('createLink',false,url);else document.execCommand('insertHTML',false,'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label||url)+'</a>');
    normalize();panel.hidden=true;commit();return;
   }
   if(action==='unlink'){restore();document.execCommand('unlink');panel.hidden=true;commit();return;}
   if(action==='insertTable'){
    const rows=Number(panel.querySelector('[data-field="rows"]').value),cols=Number(panel.querySelector('[data-field="cols"]').value),header=panel.querySelector('[data-field="header"]').checked;
    if(!Number.isInteger(rows)||rows<1||rows>50||!Number.isInteger(cols)||cols<1||cols>10)throw uiError('invalidDimensions');
    restore();if(insertBlocks({version:1,blocks:[{kind:'table',depth:0,prefix:'',runs:[],header,rows:Array.from({length:rows},()=>Array.from({length:cols},()=>({runs:[{text:''}]})))}]})){panel.hidden=true;const previous=anchorElement()?.previousElementSibling;const first=previous?.querySelector('th,td');if(first)caret(first);}return;
   }
   if(action.startsWith('template:')){const key=action.slice(9);if(!templates.includes(key))return;const doc=fromText(ui('template.'+key+'Body')),headings=ui('template.'+key+'Headings').split('\n');for(const b of doc.blocks)if(headings.includes(b.runs.map(r=>r.text).join('')))b.kind='heading';restore();if(insertBlocks(doc))panel.hidden=true;return;}
   tableOperation(action);
  }catch(error){const message=panel.querySelector('.rt-panel-error');if(error.richUIKey)setUI(message,error.richUIKey);else{message.removeAttribute('data-rt-i18n-text');message.textContent=error.message;}}
 });
 function command(action,color){
  restore();
  if(action==='link'){editLink();return;}
  if(action==='table'){showTablePanel();return;}
  if(action==='templates'){
   const quick=templates.map(key=>'<button type="button" data-panel="template:'+key+'"><strong>'+uiText('template.'+key)+'</strong><span>'+uiText('template.'+key+'Summary')+'</span></button>').join('');
   openPanel('templates','<p class="rt-panel-note">'+uiText('templateHelp')+'</p><div class="rt-template-options">'+quick+'</div>'+(recordTemplates?'<div class="rt-record-templates assist"></div>':''));
   if(recordTemplates)recordTemplates(panel.querySelector('.rt-record-templates'),doc=>{
    restore();
    if(insertBlocks(doc))panel.hidden=true;
   });
   return;
  }
  if(action==='expand'){
   if(portal){portal.replaceWith(shell);portal=null;shell.classList.remove('rt-expanded');}
   else{portal=document.createComment('rich-editor-position');shell.before(portal);const target=shell.closest('dialog')||document.body;target.append(shell);shell.classList.add('rt-expanded');}
   const button=toolbar.querySelector('[data-rt="expand"]');button.innerHTML=icon(portal?'collapse':'expand');setUI(button,portal?'collapse':'expand','title');setUI(button,portal?'collapse':'expand','aria-label');restore();return;
  }
  if(action==='done'){commit();onFinish();return;}
  if(action==='undo'||action==='redo'){undo(action==='redo');return;}
  if(action==='copyPlain'){navigator.clipboard.writeText(plain(current)).then(()=>notify(ui('copied')),()=>notify(ui('copyFailed')));return;}
  if(action==='bold')document.execCommand('bold');
  if(action==='strike')document.execCommand('strikeThrough');
  if(action==='code')inlineCode();
  if(action==='task')toggleTaskBlock();
  if(action==='highlight'||action==='highlightColor'){
   if(action==='highlightColor'&&Object.hasOwn(COLORS,color)){preferredHighlight=color;try{localStorage.setItem('worklog.rich.highlightColor',color);}catch{}syncHighlight();}
   const remove=action==='highlight'&&selectionHighlighted();
   document.execCommand('styleWithCSS',false,true);document.execCommand('hiliteColor',false,remove?'transparent':COLORS[preferredHighlight]);document.execCommand('styleWithCSS',false,false);
  }
  if(action==='clear'){document.execCommand('removeFormat');document.execCommand('hiliteColor',false,'transparent');document.execCommand('fontName',false,'inherit');normalize();}
  if(['highlight','highlightColor','clear'].includes(action))syncHighlightMarks();
  if(action==='paragraph'||action==='heading')document.execCommand('formatBlock',false,action==='heading'?'h4':'p');
  if(action==='ordered'||action==='bullet')document.execCommand(action==='ordered'?'insertOrderedList':'insertUnorderedList');
  if(action==='indent'||action==='outdent'){
   const li=getSelection()?.anchorNode?.parentElement?.closest('li');
   if(li&&(action==='outdent'||!li.parentElement.parentElement.closest('li')))document.execCommand(action);
  }
  commit();remember();
 }
 function tryAutoMarkdown(){
  const s=getSelection();if(!s?.rangeCount||!s.isCollapsed||contentTableCell())return false;
  const range=s.getRangeAt(0),node=range.startContainer,offset=range.startOffset;
  if(node.nodeType!==3)return false;
  let block=node.parentElement;
  while(block&&block.parentElement!==editor&&block!==editor)block=block.parentElement;
  if(!block||block===editor||!/^(P|DIV)$/.test(block.tagName)||block.dataset.task==='true')return false;
  const pre=document.createRange();pre.selectNodeContents(block);pre.setEnd(node,offset);
  const raw=pre.toString().replace(/\u00a0/g,' ');
  if(raw.length>12)return false;
  const ord=raw.match(/^(\d+)([.、．])\s$/);
  const bul=!ord&&raw.match(/^([-*•])\s$/);
  const tsk=!ord&&!bul&&raw.match(/^(?:-\s*)?\[([ xX])\]\s$/);
  const hdg=!ord&&!bul&&!tsk&&raw.match(/^#{2,4}\s$/);
  if(!ord&&!bul&&!tsk&&!hdg)return false;
  pre.deleteContents();
  const rest=document.createDocumentFragment();
  while(block.firstChild)rest.append(block.firstChild);
  const hasContent=!!rest.textContent.replace(/\u200b/g,'')||!!rest.querySelector?.('br');
  if(hdg){
   const h=document.createElement('h4');
   if(hasContent)h.append(rest);else h.innerHTML='<br>';
   block.replaceWith(h);caret(h,false);return true;
  }
  if(tsk){
   const checked=tsk[1].toLowerCase()==='x',task=taskElement(),body=task.querySelector('.rt-task-text'),box=task.querySelector('.rt-check');
   task.dataset.checked=String(checked);task.dataset.prefix=checked?'[x] ':'[ ] ';box.setAttribute('aria-checked',String(checked));
   body.innerHTML='';if(hasContent)body.append(rest);else body.innerHTML='<br>';
   block.replaceWith(task);caret(body,false);return true;
  }
  const list=document.createElement(ord?'ol':'ul'),li=document.createElement('li');
  if(ord){const num=Math.max(1,parseInt(ord[1],10));if(num!==1)list.setAttribute('start',String(num));li.dataset.prefix=num+ord[2]+' ';}
  else li.dataset.prefix=bul[1]==='-'?'- ':'• ';
  if(hasContent)li.append(rest);else li.innerHTML='<br>';
  list.append(li);block.replaceWith(list);caret(li,false);return true;
 }
 toolbar.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
 shell.addEventListener('click',e=>{const summary=e.target.closest('summary');if(summary)for(const menu of shell.querySelectorAll('details[open]'))if(menu!==summary.parentElement)menu.open=false;});
 toolbar.addEventListener('click',e=>{const b=e.target.closest('[data-rt]');if(b){for(const menu of shell.querySelectorAll('details[open]'))menu.open=false;command(b.dataset.rt,b.dataset.color);}});
 document.addEventListener('pointerdown',e=>{for(const menu of shell.querySelectorAll('details[open]'))if(!menu.contains(e.target))menu.open=false;},{signal:abort.signal});
 editor.addEventListener('input',e=>{if(!e.isComposing){if(e.inputType==='insertText'&&(e.data===' '||e.data==='\u00a0'))tryAutoMarkdown();commit();}});
 editor.addEventListener('compositionstart',()=>{composing=true;});
 editor.addEventListener('compositionend',()=>{composing=false;commit();});
 editor.addEventListener('click',e=>{
  const check=e.target.closest('.rt-check');if(check){e.preventDefault();e.stopPropagation();const task=check.closest('[data-task]'),checked=task.dataset.checked!=='true';task.dataset.checked=String(checked);task.dataset.prefix=(task.dataset.prefix||'[ ] ').replace(/\[[ xX]\]/,checked?'[x]':'[ ]');check.setAttribute('aria-checked',String(checked));commit();return;}
  const link=e.target.closest('a');if(link){e.preventDefault();if(e.ctrlKey||e.metaKey)window.open(safeLink(link.href),'_blank','noopener,noreferrer');}
 });
 editor.addEventListener('keydown',e=>{
  e.stopPropagation();if(e.isComposing||e.keyCode===229)return;
  const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
  if(e.target.closest('.rt-check')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.closest('.rt-check').click();return;}
  if(mod&&key==='k'){e.preventDefault();command('link');return;}
  if(mod&&['b','z','y'].includes(key)){e.preventDefault();if(key==='b')command('bold');else undo(key==='y'||e.shiftKey);return;}
  if(mod&&e.key==='Enter'){e.preventDefault();commit();onFinish();return;}
  if(e.key==='Escape'){e.preventDefault();if(!panel.hidden)closePanel();else if(shell.classList.contains('rt-expanded'))command('expand');else onCancel();return;}
  const cell=contentTableCell();
  if(cell&&e.key==='Enter'){e.preventDefault();document.execCommand('insertLineBreak');commit();return;}
  if(cell&&e.key==='Tab'){
   e.preventDefault();const table=cell.closest('table'),cells=[...table.querySelectorAll('td,th')],index=cells.indexOf(cell),next=cells[index+(e.shiftKey?-1:1)];
   if(next)caret(next);else if(!e.shiftKey){if(table.rows.length<50){const row=table.insertRow();for(let i=0;i<table.rows[0].cells.length;i++)row.insertCell().innerHTML='<br>';caret(row.cells[0]);commit();}else notify(ui('maxRows'));}return;
  }
  const task=anchorElement()?.closest('[data-task]');
  if(task&&e.key==='Enter'&&!e.shiftKey){
   e.preventDefault();const body=task.querySelector('.rt-task-text');if(!body.textContent.trim()){const p=document.createElement('p');p.innerHTML='<br>';task.replaceWith(p);caret(p);}
   else{const selection=getSelection();selection.deleteFromDocument();const range=selection.getRangeAt(0),tail=range.cloneRange();tail.setEnd(body,body.childNodes.length);const rest=tail.extractContents(),next=taskElement(),nextBody=next.querySelector('.rt-task-text');nextBody.replaceChildren(rest);if(!nextBody.textContent)nextBody.innerHTML='<br>';task.after(next);caret(nextBody);}commit();return;
  }
  if(e.key==='Tab'){e.preventDefault();command(e.shiftKey?'outdent':'indent');}
 });
 // Only supported text/layout/marks survive clipboard import, never raw HTML.
 editor.addEventListener('paste',e=>{
  e.preventDefault();const source=e.clipboardData.getData('text/html'),raw=e.clipboardData.getData('text/plain');let d;
  if(source){const parsed=new DOMParser().parseFromString(source,'text/html');d=readDOM(parsed.body);}
  else d=fromText(raw.replace(/\r\n?/g,'\n'));
  if(plain(d).length+plain(current).length>limit){notify(ui('pasteTooLong'));return;}
  document.execCommand('insertHTML',false,html(plain(d),d,{editor:true}));commit();
 });
 editor.addEventListener('drop',e=>{e.preventDefault();notify(ui('pasteInstead'));});
 editor.addEventListener('copy',e=>{
  const s=getSelection();if(!s?.rangeCount||s.isCollapsed)return;
  const box=document.createElement('div');box.append(s.getRangeAt(0).cloneContents());const d=readDOM(box);
  e.clipboardData.setData('text/plain',plain(d));e.clipboardData.setData('text/html',html(plain(d),d));e.preventDefault();e.stopPropagation();
 });
 function refreshLanguage(){
  if(destroyed)return;
  for(const scope of [toolbar,panel,shell.querySelector('.rt-hint')])translateUI(scope);
  editor.setAttribute('aria-label',label===undefined?ui('editContent'):String(label));
  translateRendered(editor);
  syncHighlight();syncStatus();
 }
 const unsubscribeLocale=root.WorklogLocale?.subscribe(refreshLanguage);
 if(focus){editor.focus({preventScroll:true});endCaret();}
 return {shell,editor,get:()=>copy(current),focus(){editor.focus({preventScroll:true});endCaret();},flush:commit,destroy(){destroyed=true;unsubscribeLocale?.();abort.abort();statusObserver.disconnect();portal?.remove();shell.remove();},command};
}
const api={plain,fromText,valid,resolve,html,xml,markdown,mergeRuns,combine,readDOM,create,toggleTask,safeLink,translateRendered};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WorklogRich=api;
})(globalThis);
