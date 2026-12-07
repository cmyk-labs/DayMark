// Pure Node checks of the export-content slice against the documented locale facade.
// Browser binding/rendering and monthly async wrappers are integration-test responsibilities.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),source=require('../tools/paths.cjs').readApplication();
const code=source.slice(source.indexOf('function download('),source.indexOf('function diffHTML('));
const pack=JSON.parse(fs.readFileSync(path.join(root,'test/stable/src/i18n/exports.json'),'utf8'));
const R=require('../src/worklog-rich.js'),I=require('../src/worklog-i18n.js');
for(const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
assert.deepEqual(Object.keys(pack.en).sort(),Object.keys(pack['zh-CN']).sort());
for(const key of Object.keys(pack.en)){
 const tokens=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
 assert.deepEqual(tokens(pack.en[key]),tokens(pack['zh-CN'][key]),key);
}
let language='zh-CN';const listeners=new Set(),richText='1. 中文标题：保留正文与项目。\n- [x] 已完成用户任务';
const records=[
 {id:'a',date:'2030-01-15',order:0,project:'项目 & <工作>',work:richText,workRich:R.fromText(richText,true)},
 {id:'b',date:'2030-01-16',order:0,project:'其他工作',work:'用户项目恰好同名'},
 {id:'c',date:'2030-01-17',order:0,project:'',work:'未分类正文'}
];
const xml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const t=(key,params={},locale=language)=>{
 assert.ok(Object.hasOwn(pack[locale],key),'Missing translation '+key);
 return pack[locale][key].replace(/\{(\w+)\}/g,(_,k)=>String(params[k]??'{'+k+'}'));
};
function facade(locale){
 const core=I.create({initialLanguage:locale});
 return Object.freeze({getLanguage:()=>locale,t:(key,params)=>t(key,params,locale),
  exportName:(kind,options)=>core.exportName(kind,{...options,locale}),weekday:(date,options)=>core.weekday(date,{...options,locale}),monthLabel:month=>core.monthLabel(month,locale),
  displayDayType:type=>locale==='zh-CN'?type:type.replace(/^工作日$/,'Workday').replace(/^节假日-/,'Holiday - ').replace(/^加班-/,'Overtime - '),
  projectStatus:status=>locale==='zh-CN'?({active:'进行中',done:'已完成',paused:'暂停'}[status]):({active:'In progress',done:'Completed',paused:'Paused'}[status])});
}
const L={getLanguage:()=>language,forLanguage:facade,t,message:(key,params)=>({key,params}),h:(key,params)=>'<span>'+xml(t(key,params))+'</span>',
 bind:(el,key,params,target='text')=>{el[target==='text'?'textContent':target]=t(key,params);},bindText:(el,text)=>{el.textContent=text;},
 subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
const setLanguage=value=>{language=value;for(const fn of [...listeners])fn(value);};
const C={compare:(a,b)=>a.date.localeCompare(b.date)||a.order-b.order,rowsBetween:(d,start,end)=>d.records.filter(r=>r.date>=start&&r.date<=end),
 segments:(d,rows)=>new Map(rows.map(r=>[r.id,{span:1}])),group:()=>null,getRow:(d,id)=>d.records.find(r=>r.id===id),
 validDate:value=>/^\d{4}-\d{2}-\d{2}$/.test(value),validate:d=>d,monthEnd:()=> '2030-01-31',addDays:(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10)};
const hours={records:{'2030-01-15':{start:'21:00:00',end:'02:00:00',offset:1}}};
const projectNames=['项目 & <工作>','其他工作'];
const catalog={projects:Object.fromEntries(projectNames.map((name,i)=>[name,{status:i?'done':'active',description:richText,descriptionRich:R.fromText(richText,true),versions:[{title:'版本中文',date:'2030-01-15',note:'说明原文'}]}]))};
let lastDownload=null;
const sandbox={L,C,R,IO:{xml,zip:files=>files},data:{records},hours,catalog,calendar:{marks:{}},dir:{},now:'2030-01-20',viewMode:'month',viewMonth:'2030-01',viewYear:'2030',
 calendarDates:()=>records.map(r=>r.date),dayType:date=>date==='2030-01-15'?'加班-自定义节日':date==='2030-01-16'?'节假日-用户纪念日':'工作日',
 endDayOffset:(_date,rec)=>rec.offset||0,timeShort:time=>time?.slice(0,5)||'',workedHours:()=>5,fmtH:String,
 projectList:()=>projectNames.map(name=>({name,count:1,first:'2030-01-15',last:'2030-01-16',rows:records.filter(r=>r.project===name)})),blankProject:()=>({status:'active'}),projectRelatedRows:rows=>rows,
 formatDate:date=>date.replaceAll('-','.'),weekLabel:()=> '2030.01.14 — 01.20',sumRange:()=>({total:5,ot:2}),isMarker:()=>false,isRestWord:()=>false,clockSecs:()=>0,clockNow:()=>'',calendarRest:()=>false,ownWork:()=>true,
 notify:()=>{},showFileSetup:()=>{},esc:xml,allProjects:()=>projectNames,mondayOf:()=> '2030-01-14',closeDialog:()=>{},MutationObserver:class{observe(){}disconnect(){}}};
vm.createContext(sandbox);vm.runInContext(code,sandbox);
sandbox.download=(bytes,name,type)=>{lastDownload={bytes,name,type};};
const original=JSON.stringify({records,hours,catalog});
for(const locale of ['zh-CN','en']){
 setLanguage(locale);const en=locale==='en';
 sandbox.exportAllWorkExcel(null);
 assert.equal(lastDownload.name,en?'Work-Records-2030-01-20.xlsx':'工作记录-2030-01-20.xlsx');
 sandbox.exportProjects(null);
 assert.equal(lastDownload.name,en?'Projects-2030-01-20.xlsx':'项目-2030-01-20.xlsx');
 const work=sandbox.buildWorkbook(sandbox.data,{locale});
 assert.ok(work['xl/workbook.xml'].includes(en?'name="Work Records"':'name="工作记录"'));
 const ws=work['xl/worksheets/sheet1.xml'];
 for(const value of [en?'Work description':'工作内容',en?'Overtime - 自定义节日':'加班-自定义节日',en?'Holiday - 用户纪念日':'节假日-用户纪念日',en?'Next day 02:00':'次日 02:00','项目 &amp; &lt;工作&gt;','中文标题','<b/>'])assert.ok(ws.includes(value),value);
 const projects=sandbox.buildProjectWorkbook(locale);
 for(const value of [en?'name="Projects"':'name="项目"',en?'name="Versions"':'name="版本记录"',en?'name="Related Work"':'name="相关工作记录"'])assert.ok(projects['xl/workbook.xml'].includes(value),value);
 for(const value of [en?'In progress':'进行中',en?'Completed':'已完成','中文标题','<b/>'])assert.ok(projects['xl/worksheets/sheet1.xml'].includes(value),value);
 assert.ok(projects['xl/worksheets/sheet2.xml'].includes('版本中文'));
 const summary=sandbox.buildSummaryData({start:'2030-01-14',end:'2030-01-20',locale});
 assert.ok(summary.markdown.includes(en?'## Work summary':'## 工作汇总'));
 assert.ok(summary.markdown.includes(en?'(Tue)':'（周二）'));
 assert.ok(summary.markdown.includes(R.markdown(records[0].work,records[0].workRich)));
 assert.ok(summary.markdown.includes('### 其他工作'),'User project name is never translated');
 assert.ok(summary.markdown.includes(en?'### Other work':'### 其他工作'));
 if(en)assert.ok(summary.markdown.includes('overtime: **2** h'));
 const rows=[{date:'2030-01-15',week:'周二',start:'21:00',end:'次日 02:00',worked:5,ot:2,type:'加班-自定义节日'}];
 const weeks=[{start:'2030-01-14',end:'2030-01-20',days:1,total:5,avg:5,ot:2,missing:0}];
 const months=[{month:'2030-01',days:1,total:5,avg:5,ot:2,missing:0}];
 for(const reportType of ['daily','weekly','monthly','workbook']){
  assert.equal(sandbox.exportHours({rows,weeks,months,label:'全部',reportType},locale),true);
  const book=lastDownload.bytes;assert.ok(book['xl/workbook.xml'].includes(en?'name="'+({daily:'Hours',weekly:'Weekly Hours Summary',monthly:'Monthly Hours Summary',workbook:'Clock Entries'}[reportType]):'name="'+({daily:'工时',weekly:'按周工时汇总',monthly:'按月工时汇总',workbook:'打卡明细'}[reportType])));
  if(reportType==='daily'||reportType==='workbook')for(const value of [en?'Tue':'周二',en?'Next day 02:00':'次日 02:00',en?'Overtime - 自定义节日':'加班-自定义节日'])assert.ok(book['xl/worksheets/sheet1.xml'].includes(value),value);
  if(reportType==='monthly')assert.ok(book['xl/worksheets/sheet1.xml'].includes(en?'January 2030':'2030年1月'));
 }
 assert.equal(JSON.stringify({records,hours,catalog}),original,'Exports do not mutate user/business content');
 console.log('PASS export content: '+locale);
}
// Capture locale before a dependency changes live language midway through a workbook build.
setLanguage('en');const oldRows=C.rowsBetween;C.rowsBetween=(...args)=>{setLanguage('zh-CN');return oldRows(...args);};
const frozen=sandbox.buildWorkbook(sandbox.data,{locale:'en'});C.rowsBetween=oldRows;
assert.ok(frozen['xl/worksheets/sheet1.xml'].includes('Work description'));
assert.ok(frozen['xl/worksheets/sheet1.xml'].includes('Overtime - 自定义节日'));
assert.ok(frozen['xl/workbook.xml'].includes('name="Work Records"'));
console.log('PASS frozen export locale despite live-language change');
// Minimal owned-dialog DOM adapter exercises the real summary refresh closure, not a duplicate dirty-check implementation.
const node=(value='')=>({value,isConnected:true,checked:true,events:{},addEventListener(type,fn){this.events[type]=fn;},setAttribute(){}});
let nodes,buttons,dialogActions;
sandbox.$=id=>nodes[id];
sandbox.document={body:{}};
sandbox.openDialog=(_title,_subtitle,_html,actions)=>{
 dialogActions=actions;buttons=actions.map(()=>node());
 nodes={projectFilter:node(),summaryStart:node('2030-01-14'),summaryEnd:node('2030-01-20'),summaryGroup:node('project'),summaryProject:node(),summaryHours:node(),summaryMarkdown:node(),summaryStats:node()};
 const presets=node();nodes.dialogBody={addEventListener(){},querySelector:()=>presets,querySelectorAll:selector=>selector==='[data-preset]'?[]:[nodes.summaryStart,nodes.summaryEnd,nodes.summaryGroup,nodes.summaryProject,nodes.summaryHours]};
 nodes.dialogFooter={querySelectorAll:()=>buttons};
};
nodes={projectFilter:node()};setLanguage('en');sandbox.showSummaryDialog();
assert.ok(nodes.summaryMarkdown.value.includes('Work summary'));
setLanguage('zh-CN');assert.ok(nodes.summaryMarkdown.value.includes('工作汇总'),'Unedited generated Markdown follows locale');
nodes.summaryMarkdown.value='USER EDIT: 保留原文 **bold**';nodes.summaryMarkdown.events.input();
setLanguage('en');assert.equal(nodes.summaryMarkdown.value,'USER EDIT: 保留原文 **bold**');
setLanguage('zh-CN');assert.equal(nodes.summaryMarkdown.value,'USER EDIT: 保留原文 **bold**');
dialogActions[1].action();assert.equal(lastDownload.bytes,'USER EDIT: 保留原文 **bold**\n');
nodes.summaryMarkdown.value='';nodes.summaryMarkdown.events.input();setLanguage('en');assert.equal(nodes.summaryMarkdown.value,'','Intentional deletion remains an edit');
assert.equal(buttons[1].disabled,true);
nodes.summaryMarkdown.isConnected=false;setLanguage('zh-CN');assert.equal(listeners.size,0,'Removed dialog unsubscribes');
console.log('PASS summary locale refresh preserves edits and intentional deletion; download preserves edited Markdown');
console.log('PASS inline script syntax, dictionary key/interpolation parity, and all export-content checks');
