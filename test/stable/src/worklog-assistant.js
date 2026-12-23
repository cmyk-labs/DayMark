// Isolated read-only projection. Never replace the active editor state across an await.
function withReportBundle(bundle,fn){
 if(!bundle)return fn();
 const saved={data,hours,calendar,catalog,holidayDays,monthlyDeriving};
 try{
  monthlyDeriving=true;({data,hours,calendar,catalog}=bundle);rebuildHolidays();
  return fn();
 }finally{releaseReportIndexes(bundle.data);({data,hours,calendar,catalog,holidayDays,monthlyDeriving}=saved);}
}
function reportReader(anchor,load=(source,months,options)=>source.load(months,options)){
 let request=0,controller;
 return (first,last,ready,failed,progress)=>{
  controller?.abort();
  const id=++request,source=monthly,serial=dialogGeneration;
  if(!source){try{ready(null);}catch(e){failed(e);}return;}
  const controllerForRequest=controller=new AbortController();
  const signal=controller.signal,active=()=>!signal.aborted&&id===request&&anchor.isConnected&&(anchor.id==='statsContent'||serial===dialogGeneration);
  const run=async()=>{
   await monthlyBeforeSwitch();
   if(!active())return;
   const token=source.text,changed=()=>source!==monthly||token!==source.text||anyDirty();
   if(changed())throw Error(L.t('assist.changed'));
   if(!C.validDate(first)||!C.validDate(last)||first>last)throw Error(L.t('exports.invalidDates'));
   const wanted=source.months().filter(m=>m>=first.slice(0,7)&&m<=last.slice(0,7));
   await source.assertHead();
   if(!active())return;
   const result=await load(source,wanted,{signal,progress:(n,total)=>{if(active())progress(n,total);else controllerForRequest.abort();}},changed);
   if(!active())return;
   await source.assertHead();
   if(!active())return;
   if(changed())throw Error(L.t('assist.changed'));
   ready(result,changed);
  };

  run().catch(e=>{if(active())failed(e);});
  return controllerForRequest;
 };
}
function filterSnapshot(){
 if(!isFiltering())return null;
 if(!monthly)return filteredRows();
 const state=monthlySearch,key=JSON.stringify([$('search').value,$('projectFilter').value,monthlyEpoch,changeNumber]);
 if(!state?.done||state.error||key!==state.key)return null;
 return state.rows;
}
function openWorkExportScoped(){
 if(!monthly)return showWorkExport();
 const rows=filterSnapshot();
 if(isFiltering()&&!rows){notify(L.message('assist.searchWait'));renderView();return;}
 showWorkExport(rows?.map(r=>r.id));
}
function bindScopedExport(ids){
 const preview=$('workExportPreview'),read=reportReader(preview),btn=$('dialogFooter').lastElementChild;
 let exportReady=null;
 const update=()=>{
  exportReady=null;btn.disabled=true;
  const mode=$('dialogBody').querySelector('input[name="workExportScope"]:checked').value;
  const year=viewMode!=='month',prefix=year?viewYear:viewMonth;
  L.bind($('workExportPeriod'),'exports.'+(year?'currentYear':'currentMonth'),{month:L.monthLabel(viewMonth),year:viewYear});
  $('workExportDates').hidden=mode!=='custom';
  let start='1900-01-01',end='9999-12-31';
  if(mode==='period'){start=prefix+(year?'-01-01':'-01');end=year?prefix+'-12-31':C.monthEnd(prefix);}
  if(mode==='custom'){start=$('workExportStart').value;end=$('workExportEnd').value;}
  if(mode==='filtered'&&!ids?.length){start=end=now;}
  if(mode==='filtered'&&ids?.length){
   const dates=filterSnapshot()?.map(r=>r.date).sort();
   if(dates?.length){start=dates[0];end=dates.at(-1);}
  }
  const label=(key,p={})=>L.bind(preview,key,p);
  label('assist.loading');
  read(start,end,(bundle,changed)=>{
   if(mode==='filtered'&&!ids?.length){label('exports.workEmpty');return;}
   const sel=withReportBundle(bundle,()=>{
    if(mode!=='filtered')return workExportSelection(mode,start,end);
    const set=new Set(ids),rows=data.records.filter(r=>set.has(r.id)).sort(C.compare);
    if(rows.length!==set.size)throw Error(L.t('assist.changed'));
    const dates=[...new Set(rows.map(r=>r.date))];
    return {rows,dates,first:dates[0],last:dates.at(-1),label:L.t('assist.filtered')+'-'+now};
   });
   if(!sel.rows.length){label('exports.workEmpty');return;}
   label('exports.workPreview',{rows:sel.rows.length,days:sel.dates.length,first:formatDate(sel.first),last:formatDate(sel.last)});
   exportReady=async()=>{
    const locale=L.getLanguage();
    await monthly.assertHead();
    if(changed()||!$('dialog').open||!preview.isConnected||exportReady!==submit)throw Error(L.t('assist.changed'));
    const bytes=withReportBundle(bundle,()=>buildWorkbook(C.validate(data),{rows:sel.rows,locale}));
    download(bytes,L.forLanguage(locale).exportName('work',{label:sel.label}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    closeDialog();notify(L.message('exports.workRowsDone',{count:sel.rows.length}));
   };
   const submit=exportReady;
   btn.disabled=false;
  },e=>L.bindText(preview,e.message),(done,total)=>label('storage.loadingDoneTotalMonths',{done,total}));
 };
 $('dialogBody').addEventListener('input',update);
 bindExportDialogLanguage(preview,update);
 update();
 return ()=>exportReady?.();
}

const at=(key,params={})=>L.t('assist.'+key,params);
const ah=(key,params={})=>L.h('assist.'+key,params);
const filterFields=['start','end','project','term','exclude','type','status'];
function validateAssistant(x){
 const text=(v,n)=>typeof v==='string'&&v.length<=n;
 if(!x||!Array.isArray(x.templates)||!Array.isArray(x.filters)||!Array.isArray(x.ignored)||
  !x.templates.every(v=>v&&text(v.name,100)&&text(v.body,20000))||
  !x.filters.every(v=>v&&text(v.name,100)&&filterFields.every(k=>text(v[k],200000))&&C.validDate(v.start)&&C.validDate(v.end)&&v.start<=v.end)||
  !x.ignored.every(v=>text(v,1000)))throw Error(at('invalid'));
 return x;
}
function prefs(){return catalog.assistant||{templates:[],filters:[],ignored:[]};}
function updatePrefs(fn){
 const next=C.clone(prefs());fn(next);
 return mutate(()=>{catalog.assistant=validateAssistant(next);},{render:false});
}
function taskBlocks(row){
 const tasks=[];
 R.resolve(row.work,row.workRich).blocks.forEach((block,index)=>{
  if(block.kind==='task')tasks.push({index,block,done:block.checked,text:block.runs.map(r=>r.text).join('')});
 });
 return tasks;
}
function summaryTaskList(entries){
 const tasks=entries.flatMap(row=>taskBlocks(row).map(t=>({...t,date:row.dateStart,project:row.project})));
 return [false,true].map(done=>{
  const list=tasks.filter(t=>t.done===done);
  return list.length?'\n### '+at(done?'done':'open')+'\n'+list.map(t=>'- ['+(done?'x':' ')+'] '+[t.date,t.project,t.text].filter(Boolean).join(' · ')).join('\n')+'\n':'';
 }).join('');
}
function assistButton(action,key,index='',primary=false){
 return `<button type="button" class="button${primary?' primary':''}" data-assist="${action}" data-index="${index}">${ah(key)}</button>`;
}
function assistSelect(id,label,options,value){
 return `<label>${ah(label)}<select id="as-${id}">${options.map(([v,name])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
}
const assistInput=(id,key,value='',type='text')=>`<label>${ah(key)}<input id="as-${id}" type="${type}" value="${esc(value)}" ${type==='date'?'min="1900-01-01" max="9999-12-31"':''}></label>`;
const assistOptions=keys=>keys.map(k=>[k,at(k==='open'?'taskFilter':k)]);
const assistValue=id=>$('as-'+id).value;
const assistProject=(value='')=>assistSelect('project','project',[['',at('any')],...allProjects().map(p=>[p,p])],value);
function filterDialog(tab,main,action){
 openDialog(L.message('assist.'+tab),'',`<section class="assist">${main}<p id="assistStatus" role="status"></p><div id="assistResults"></div></section>`,[{text:L.message('shell.close'),action:closeDialog}],'assistant');
 const body=$('dialogBody');
 body.onclick=async e=>{
  const b=e.target.closest('[data-assist]');if(!b||b.disabled)return;
  b.disabled=true;
  try{await action(b.dataset.assist,Number(b.dataset.index),b);}
  catch(err){if(body.isConnected&&err.name!=='AbortError')$('assistStatus').textContent=err.message;}
  finally{b.disabled=false;}
 };
}
function openRecordFilters(review=false){
 if(!dir){showFileSetup();return;}
 if(inlineEdit)stopEdit();
 assistantRecords(review?'review':'search',review);
}
$('advancedSearch').onclick=()=>openRecordFilters();
$('reviewHint').onclick=()=>openRecordFilters(true);
function updateReviewHint(){
 const hint=$('reviewHint');
 hint.hidden=true;
 if(!dir||viewMode!=='month'||isFiltering()||monthly&&!monthlyLoaded.has(viewMonth))return;
 // Already visible month only. The notice must never start a read, save or permission prompt.
 const issues=collectAssistantRows('review',{start:viewMonth+'-01',end:C.monthEnd(viewMonth)});
 const ignored=new Set(prefs().ignored),dates=new Set(issues.filter(i=>!ignored.has(i.key)&&i.date<now).map(i=>i.date));
 if(!dates.size)return;
 L.bind(hint,'assist.notice',{n:dates.size});hint.hidden=false;
}
function insertAssistantRecord(date,project,rich){
 if(!guard()||!C.validDate(date)||date<data.startDate)throw Error(at('invalid'));
 if(monthly&&monthlyNeed([date.slice(0,7)],()=>insertAssistantRecord(date,project,rich)))return;
 let row;
 const work=R.plain(rich);
 if(!work.trim()||!R.valid(rich,work))throw Error(at('invalid'));
 if(mutate(()=>{
  const base=C.getRow(data,'d:'+date);
  row=base.work||base.project||C.COLS.some(c=>C.group(data,base.id,c))?C.addRow(data,date):C.ensure(data,base.id);
  Object.assign(row,{work,workRich:C.clone(rich),project});
 })){closeDialog();navigate(date,row.id);}
}
function templatePanel(context){
 return (host,insert)=>{
  const names=['daily','dev','meeting','fix','release','weekly'];
  const built=names.map(k=>({name:at(k),body:at(k+'Body')}));
  const node=id=>host.querySelector('#as-'+id),value=id=>node(id).value;
  const fields=()=>[...new Set([...value('body').matchAll(/\[\[([^\]\n]{1,40})\]\]/g)].map(m=>m[1]))].filter(k=>!['date','project'].includes(k));
  const draw=()=>{
   const values=new Map([...node('fields').querySelectorAll('input')].map(el=>[el.dataset.field,el.value]));
   node('fields').innerHTML=fields().map((k,i)=>`<label>${esc(k)}<input id="as-var${i}" data-field="${esc(k)}" value="${esc(values.get(k)||'')}"></label>`).join('');
  };
  const render=(selected=0)=>{
   const list=built.concat(prefs().templates);
   host.innerHTML=`<div class="assist-controls">${assistSelect('template','templates',list.map((v,i)=>[String(i),v.name]),String(selected))}${assistInput('name','name')}</div>
   <p class="rt-panel-note">${ah('variables')}</p><textarea id="as-body" maxlength="20000" aria-label="${esc(at('body'))}"></textarea>
   <div class="assist-controls" id="as-fields"></div><div class="assist-line">${assistButton('insert','insert','',true)}${assistButton('save','saveTemplate')}${assistButton('delete','remove')}</div><small role="status"></small>`;
   const select=()=>{
    const v=list[Number(value('template'))];node('body').value=v.body;node('name').value=v.name;
    host.querySelector('[data-assist="delete"]').hidden=Number(value('template'))<built.length;
    node('fields').replaceChildren();draw();
   };
   node('template').onchange=select;node('body').oninput=draw;select();
  };
  host.onclick=e=>{
   const b=e.target.closest('[data-assist]');if(!b)return;
   e.stopPropagation();
   try{
    const action=b.dataset.assist,name=value('name').trim(),body=value('body');
    if(action==='insert'){
     const row=context(),values=new Map(fields().map((k,i)=>[k,value('var'+i)]));
     values.set('date',row?.date||now);values.set('project',row?.project||'');
     const text=body.replace(/\[\[([^\]\n]{1,40})\]\]/g,(m,k)=>values.get(k)||'');
     if(!text.trim())throw Error(at('invalid'));
     insert(R.fromText(text,true));return;
    }
    if(action==='delete'){
     const i=Number(value('template'))-built.length;
     if(i>=0&&confirm(at('removeConfirm'))&&updatePrefs(p=>p.templates.splice(i,1)))render();
     return;
    }
    if(!name||!body.trim())throw Error(at('invalid'));
    const index=prefs().templates.findIndex(t=>t.name===name);
    if(index>=0&&!confirm(at('overwrite')))return;
    const target=index<0?prefs().templates.length:index;
    if(updatePrefs(p=>{p.templates[target]={name,body};})){
     render(built.length+target);host.querySelector('small').textContent=at('added');
    }
   }catch(error){host.querySelector('small').textContent=error.message;}
  };
  render();
 };
}
function collectAssistantRows(tab,f,scan){
 const {list,seen}=scan||{list:[],seen:new Set()},terms=searchTerms(f.term),excluded=searchTerms(f.exclude);
 for(const date of calendarDates(f.start,f.end)){
  const rows=C.rowsBetween(data,date,date),type=dayType(date,rows),clock=hours.records[date]||{};
  const work=rows.filter(r=>r.work.trim()&&!isMarker(r.work,date));
  const add=(kind,row,task=null)=>{
   const {id,project,work}=row;
   list.push({kind,date,row:task?row:{id,project,work},task,key:JSON.stringify([kind,date,id,task?.index])});
  };
  if(tab==='review'){
   if(date>now||calendar.marks[date]?.type==='rest'||rows.some(r=>isRestWord(r.work)))continue;
   if(type==='工作日'||type.startsWith('加班')||hasClock(date)){
    if(!work.length&&hasClock(date))add('noText',rows[0]);
    if(work.length&&!hasClock(date))add('noClock',rows[0]);
    if(clock.start&&!clock.end&&date<now)add('noEnd',rows[0]);
    if(!clock.start&&clock.end)add('noStart',rows[0]);
    for(const r of work)if(!r.project.trim())add('noProject',r);
   }
   continue;
  }
  for(const row of rows){
   if(f.project&&row.project.trim()!==f.project)continue;
   if(f.type!=='any'&&!type.startsWith({weekday:'工作日',overtime:'加班',leave:'请假',holiday:'节假日',vacation:'休假',rest:'休息日'}[f.type]))continue;
   if(f.status==='noProject'&&(!row.work.trim()||row.project.trim()))continue;
   if(f.status==='noText'&&row.work.trim())continue;
   const hay=(row.work+'\n'+row.project).toLocaleLowerCase();
   if(!terms.every(t=>hay.includes(t))||excluded.some(t=>hay.includes(t)))continue;
   if(['open','done'].includes(f.status)){
    const id=C.group(data,row.id,'work')?.rowIds[0];
    if(id){if(seen.has(id))continue;seen.add(id);}
    for(const task of taskBlocks(row))if(task.done===(f.status==='done'))add(f.status,row,task);
   }else if(f.status==='noText'||row.work.trim()||row.project.trim()||hasClock(date))add('result',row);
  }
 }
 if(!scan)return list.reverse();
}
async function streamAssistantRows(tab,f,source,wanted,{signal,progress},changed){
 const scan={list:[],seen:new Set()},available=new Set(wanted);
 // Only "no text" can match calendar placeholders in months without a file.
 const months=f.status==='noText'?[]:wanted;
 if(f.status==='noText'){
  for(let m=f.start.slice(0,7);;m=C.addDays(C.monthEnd(m),1).slice(0,7)){
   months.push(m);if(m===f.end.slice(0,7))break;
  }
 }
 let done=0,empty;
 for(const month of months){
  if(signal.aborted)return;
  const present=available.has(month);
  const bundle=present?await source.load([month],{signal,cache:false}):(empty??=await source.load([],{signal}));
  if(signal.aborted)return;
  if(changed())throw Error(at('changed'));
  const first=month+'-01',last=C.monthEnd(month);
  // Scan forward so the first matching member owns a merged task, then reverse once.
  withReportBundle(bundle,()=>collectAssistantRows(tab,{...f,start:f.start>first?f.start:first,end:f.end<last?f.end:last},scan));
  if(present)progress(++done,available.size);
 }
 return scan.list.reverse();
}
function assistantRecords(tab,fromNotice=false){
 const review=tab==='review',search=tab==='search',saved=prefs().filters;
 const first=review?viewMonth+'-01':data.startDate;
 const end=fromNotice&&viewMonth===now.slice(0,7)?C.addDays(now,-1):review?C.monthEnd(viewMonth):now;
 const dates=assistInput('start','start',first,'date')+assistInput('end','end',end,'date');
 const controls=review?assistButton('week','week')+assistButton('month','month'):
  assistProject($('projectFilter').value)+assistSelect('status','status',assistOptions(search?['any','open','done','noProject','noText']:['any','open','done']),search?'any':'open');
 const extra=search?assistInput('term','term',$('search').value)+assistInput('exclude','exclude')+assistSelect('type','type',assistOptions(['any','weekday','overtime','leave','vacation','rest','holiday']),'any'):'';
 const favorites=search?`<div class="assist-line">${assistSelect('saved','saved',[['',at('choose')],...saved.map((s,i)=>[String(i),s.name])],'')}${assistButton('save','saveFilter')}${assistButton('remove','remove')}</div>`:'';
 const actions=review?assistButton('ignored','ignored'):assistButton('review','review');
 let list=[],visible=[],limit=60,ignored=false,category='',controller,stale=()=>false;
 const draw=()=>{
  const items=list.filter(item=>!review||prefs().ignored.includes(item.key)===ignored);
  const cats=[...new Set(items.map(item=>item.kind))];
  if(!cats.includes(category))category='';
  visible=items.filter(item=>!category||item.kind===category);
  $('assistStatus').textContent=at('count',{n:visible.length});
  const chips=review?`<div class="assist-line">${['',...cats].map((k,i)=>`<button type="button" data-assist="cat" data-tab="${k}" aria-pressed="${category===k}">${ah(k||'any')} · ${i?items.filter(x=>x.kind===k).length:items.length}</button>`).join('')}</div>`:'';
  $('assistResults').innerHTML=chips+visible.slice(0,limit).map(({date,row,task,kind},i)=>`<article>
  <button type="button" class="assist-go" data-assist="go" data-index="${i}"><small>${date} · ${ah(kind)}${row.project?' · '+esc(row.project):''}</small><span>${esc((task?.text||row.work||at('locate')).slice(0,220))}</span></button>
  <div class="assist-line">${task?assistButton('toggle',task.done?'reopen':'finish',i)+(!task.done&&date!==now?assistButton('carry','carry',i):''):''}
  ${['noClock','noStart','noEnd'].includes(kind)?assistButton('clock','clock',i):''}
  ${review?assistButton('ignore',ignored?'undoIgnore':'ignore',i):''}</div></article>`).join('')+
  (visible.length>limit?assistButton('more','more'):'');
 };
 const criteria=()=>Object.fromEntries(filterFields.map(k=>[k,$('as-'+k)?.value??(k==='status'?'open':'')]));
 const run=()=>{
  controller?.abort();
  const f=criteria(),read=reportReader($('assistResults'),streamAssistantRows.bind(null,tab,f));
  limit=60;category='';list=[];visible=[];
  $('assistResults').replaceChildren();$('assistStatus').textContent=at('loading');
  controller=read(f.start,f.end,(items,changed)=>{
   if(!C.validDate(f.start)||!C.validDate(f.end)||f.start>f.end)throw Error(L.t('exports.invalidDates'));
   list=items??collectAssistantRows(tab,f);stale=changed||(()=>false);draw();
  },err=>$('assistStatus').textContent=err.message,(done,total)=>$('assistStatus').textContent=L.t('storage.loadingDoneTotalMonths',{done,total}));
 };
 filterDialog(tab,`<div class="assist-controls">${dates}${controls}${extra}${assistButton('run','run','',true)}</div>${favorites}<div class="assist-line">${actions}</div>`,async(action,i,b)=>{
  if(action==='review'){assistantRecords('review');return;}
  if(action==='run'){run();return;}
  if(['week','month'].includes(action)){$('as-start').value=action==='week'?mondayOf(now):now.slice(0,7)+'-01';$('as-end').value=now;run();return;}
  if(action==='cat'){category=b.dataset.tab;draw();return;}
  if(action==='more'){limit+=60;draw();return;}
  if(action==='ignored'){ignored=!ignored;b.textContent=at(ignored?'review':'ignored');draw();return;}
  if(action==='save'){
   const name=prompt(at('name'))?.trim();if(!name)return;
   const item={...criteria(),name},n=saved.findIndex(s=>s.name===name);
   if(n>=0&&!confirm(at('overwrite')))return;
   if(updatePrefs(p=>p.filters[n<0?saved.length:n]=item)){
    assistantRecords(tab);$('as-saved').value=String(n<0?saved.length:n);$('as-saved').dispatchEvent(new Event('change'));
   }
   return;
  }
  if(action==='remove'){
   const n=assistValue('saved');if(n!==''&&confirm(at('removeConfirm'))&&updatePrefs(p=>p.filters.splice(Number(n),1)))assistantRecords(tab);return;
  }
  const {date,row,task,key}=visible[i];
  if(action==='go'){closeDialog();navigate(date,row.id,{peek:true});return;}
  if(stale()){run();return;}
  if(action==='ignore'){
   if(updatePrefs(p=>{if(ignored)p.ignored=p.ignored.filter(k=>k!==key);else p.ignored.push(key);})){updateViewbar();run();}return;
  }
  if(action==='carry'){
   if(confirm(at('carryConfirm')))insertAssistantRecord(now,row.project,{version:1,blocks:[C.clone(task.block)]});return;
  }
  const execute=()=>{
   if(action==='clock'){editHours(date);return;}
   const current=C.getRow(data,row.id);
   if(!current||current.work!==row.work||JSON.stringify(row.workRich)!==JSON.stringify(current.workRich)){run();return;}
   if(mutate(()=>{
    const rich=R.toggleTask(R.resolve(current.work,current.workRich),task.index);
    C.setValue(data,row.id,'work',R.plain(rich));
    for(const id of C.affected(data,row.id,'work'))C.ensure(data,id).workRich=C.clone(rich);
   }))run();
  };
  if(guard()&&(!monthly||!monthlyNeed([date.slice(0,7)],execute)))execute();
 });
 if(search)$('as-saved').onchange=()=>{
  const n=assistValue('saved');if(n==='')return;
  const item=saved[Number(n)];
  for(const k of filterFields)$('as-'+k).value=item[k];
  if(assistValue('project')!==item.project){$('assistResults').replaceChildren();$('assistStatus').textContent=at('changed');return;}
  run();
 };
 $('dialogBody').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input'))run();});
 if(search)$('as-status').onchange=run;
 if(review||$('as-term')?.value||$('as-project')?.value)run();
}
let statsYear='',statsDataset='',statsModel=null,statsController=null,statsResize=null;
function disposeStats(){
 statsController?.abort();statsController=null;
 statsResize?.disconnect();statsResize=null;
 statsModel=null;
 if(projectToolTipTarget?.hasAttribute('data-stats-tip'))hideProjectToolTip();
}
function showStats(){
 if(!dir){showFileSetup();return;}
 if(deferMonthlyNavigation(showStats))return;
 if(inlineEdit)stopEdit({render:false});projectRichEditor?.flush();
 $('search').value='';$('projectFilter').value='';
 monthlySearchAbort?.abort();monthlySearch=null;clearSelection();
 viewMode='stats';renderAll();$('recordsView').scrollTop=0;
}
$('sideStats').onclick=showStats;
function statsPeriod(year,end){
 const values=Array.from({length:12},(_,i)=>({month:year+'-'+C.pad(i+1),total:0,ot:0}));
 return {year,start:year+'-01-01',end,active:0,restDays:0,hours:0,extra:0,projects:new Map(),values,cells:[]};
}
// Keep only the reason while this month's rows are available. Localize it at draw time.
function statsDayReason(date,rows){
 const type=dayType(date,rows);
 if(type==='休假')return rows.find(r=>['年假','调休'].includes(r.work.trim()))?.work.trim()||type;
 if(type==='工作日'||type.startsWith('加班'))return calendarDay(date).type==='makeup'?'补班':'';
 if(type==='休息日'&&calendarDay(date).type==='holiday'&&!rows.some(r=>r.work.trim()==='休息日'))return '节假日';
 return type;
}
function addStatsMonth(period,value){
 const {end,projects,cells}=period,{month}=value,last=C.monthEnd(month);
 // Other months in the merge closure supply context only.
 const days=new Set(actualWorkStats(month).dates.filter(d=>d<=end));
 period.active+=days.size;
 for(const row of data.records)if(days.has(row.date)&&row.work.trim()&&!isMarker(row.work,row.date)&&row.project.trim()){
  const key=row.project.trim();if(!projects.has(key))projects.set(key,new Set());projects.get(key).add(row.date);
 }
 for(let date=month+'-01';date<=last;date=C.addDays(date,1)){
  const actual=days.has(date),worked=workedHours(date,{live:true})||0,ot=worked?overtimeHours(date,worked):0;
  const included=date<=end&&(date>=data.startDate||actual);
  const reason=included&&!actual?statsDayReason(date,C.rowsBetween(data,date,date)):'';
  const off=isRestWord(reason)||reason.startsWith('节假日');
  if(off)period.restDays++;
  // As in sumRange, punches count once per date, independently of activity and project rows.
  if(date<=end){value.total=addH(value.total,worked);value.ot=addH(value.ot,ot);}
  const kind=!included?(date>end?'futureDay':'beforeStart'):actual?'active':off?'restDays':'noActivity';
  cells.push({date,worked,ot,reason,included,kind});
  if(date===last)break;
 }
 period.hours=addH(period.hours,value.total);period.extra=addH(period.extra,value.ot);
}
async function streamStats(periods,source,wanted,{signal,progress},changed){
 const available=new Set(wanted);
 let done=0,empty;
 for(const period of periods)for(const value of period.values){
  if(signal.aborted)return;
  const present=available.has(value.month);
  // Store.load expands [month] to its cross-month closure. Gaps need only the calendar.
  const bundle=present?await source.load([value.month],{signal}):(empty??=await source.load([],{signal}));
  if(signal.aborted)return;
  if(changed())throw Error(at('changed'));
  withReportBundle(bundle,()=>addStatsMonth(period,value));
  if(present)progress(++done,available.size);
 }
}
function renderStats(){
 disposeStats();
 const dates=monthly?monthly.months():[...data.records.map(r=>r.date),...Object.keys(hours.records)];
 const years=[...new Set([now,data.startDate,...dates].map(m=>m.slice(0,4)))].filter(y=>y<=now.slice(0,4)).sort().reverse();
 if(statsDataset!==data.datasetId||!years.includes(statsYear))statsYear=years[0];
 statsDataset=data.datasetId;
 $('recordsView').innerHTML=`<div class="stats-page">
 <div class="stats-actions"><select id="statsYear" aria-label="${esc(at('year'))}" data-i18n-label="assist.year">${years.map(y=>`<option value="${y}" ${y===statsYear?'selected':''}>${y}</option>`).join('')}</select><span id="statsPeriod"></span>
 <button type="button" id="statsSummary" class="button primary">${icon('summary')}${ah('annual')}</button></div>
 <div id="statsContent" aria-busy="true">${ah('loading')}</div></div>`;
 const year=statsYear,prior=String(+year-1),start=year+'-01-01',end=year===now.slice(0,4)?now:year+'-12-31';
 const previousEnd=prior+(end.endsWith('-02-29')?'-02-28':end.slice(4));
 const compare=+year>1900&&data.startDate<=prior+'-01-01';
 const host=$('statsContent');
 $('statsYear').onchange=e=>{statsYear=e.target.value;renderStats();};
 $('statsSummary').onclick=()=>{showSummaryDialog();$('summaryStart').value=start;$('summaryEnd').value=end;$('summaryEnd').dispatchEvent(new Event('change'));};
 host.onclick=e=>{
  const day=e.target.closest('[data-stats-date]'),month=e.target.closest('[data-stats-month]'),rank=e.target.closest('[data-stats-project]');
  if(day)navigate(day.dataset.statsDate,undefined,{peek:true});
  if(month)pickPeriod('month',month.dataset.statsMonth);
  if(rank)showProjects({project:rank.dataset.statsProject});
 };
 const current=statsPeriod(year,end),previous=compare?statsPeriod(prior,previousEnd):null;
 const periods=previous?[previous,current]:[current];
 const read=reportReader(host,streamStats.bind(null,periods));
 statsController=read(previous?.start||start,end,()=>{
  if(!monthly)for(const period of periods)for(const value of period.values)addStatsMonth(period,value);
  statsModel={current,previous};
  drawStats();host.setAttribute('aria-busy','false');
 },err=>{L.bindText(host,err.message);host.setAttribute('aria-busy','false');},(done,total)=>L.bind(host,'storage.loadingDoneTotalMonths',{done,total}));
}
function statsRestLabel(reason){
 if(reason==='年假')return L.t('records.annualLeave');
 if(reason==='调休')return L.t('records.timeOff');
 if(reason.startsWith('节假日-')){
  const name=reason.slice('节假日-'.length);
  if(!name.trim())return at('holiday');
  if(L.getLanguage()==='zh-CN')return name;
 }
 return L.displayDayType(reason);
}
// Both the aria-label and the single live bubble use the same escaped text.
function statsTipMarkup({date,month,kind,reason,worked,total,ot},rich=false){
 const part=(style,text)=>rich?`<span class="stats-tip-${style}">${esc(text)}</span>`:esc(text);
 const sep=' '+part('sep','·')+' ';
 let tip=part('date',month||date+' '+L.weekday(date,{short:true}))+sep;
 if(month||(kind==='active'&&worked>0)){
  if(month)tip+=esc(at('tipTotal'))+' ';
  tip+=part('hours',fmtH(month?total:worked)+' h');
  const overtime=fmtH(ot);
  if(Number(overtime)>0)tip+=sep+esc(at('overtime'))+' '+part('ot',overtime+' h');
 }else{
  if(reason==='补班')tip+=part('status',L.displayDayType(reason))+sep;
  tip+=part('status',kind==='restDays'?statsRestLabel(reason):at(kind==='active'?'workLogged':kind));
 }
 return tip;
}
function statsTipHTML(target){
 const {cells,values}=statsModel.current;
 const items=target.hasAttribute('data-stats-date')?cells:values;
 return statsTipMarkup(items[target.dataset.statsTip],true);
}
function drawStats(){
 statsResize?.disconnect();statsResize=null;
 const host=$('statsContent');if(!host||!statsModel)return;
 const {current:s,previous:p}=statsModel;
 const focus=document.activeElement?.dataset,left=host.querySelector('.stats-scroll')?.scrollLeft;
 host.removeAttribute('data-i18n');host.removeAttribute('data-i18n-params');
 $('statsPeriod').textContent=at('through',{date:s.end})+(p?'':' · '+at('noPrior'));
 const number=(k,v)=>['hours','extra'].includes(k)?fmtH(v):String(v);
 const cards=['active','restDays','hours','extra'].map(key=>{
  const delta=p?+(s[key]-p[key]).toFixed(1):0;
  const change=p?at('vs',{diff:(delta>0?'+':'')+number(key,delta)}) : '';
  return `<article><span>${ah(key)}</span><strong>${number(key,s[key])}</strong><small>${change?`<span aria-hidden="true">${delta>0?"↑":delta<0?"↓":"="}</span> ${esc(change)}`:""}</small></article>`;
 });
 const offset=new Date(s.start+'T12:00:00').getDay();
 const cols=Math.ceil((s.cells.length+offset)/7);
 const months=s.cells.map(({date},i)=>date.endsWith('-01')?`<span style="grid-column:${Math.floor((i+offset)/7)+1}/span 3">${ah('monthShort',{n:+date.slice(5,7)})}</span>`:'').join('');
 const weekdays=[0,1,2,3,4,5,6].map(n=>L.h('records.weekHeader'+n)).join('');
 const tipAttrs=(item,i,enabled)=>`aria-label="${statsTipMarkup(item)}" ${enabled?`data-stats-tip="${i}"`:'disabled'}`;
 const cells=s.cells.map((cell,i)=>{
  const {date,worked,kind,included}=cell;
  return `<button type="button" data-stats-date="${date}" data-kind="${kind}" data-level="${kind==='active'?worked>=8?3:worked>0?2:1:0}" ${tipAttrs(cell,i,included)}></button>`;
 });
 const max=Math.max(1,...s.values.map(v=>v.total));
 const trend=s.values.map((v,i)=>{
  return `<button type="button" class="stats-month" data-stats-month="${v.month}" ${tipAttrs(v,i,v.month<=s.end.slice(0,7))}><span>${v.total?fmtH(v.total):''}</span><i style="height:${v.total/max*100}%"><b style="height:${v.total?Math.min(100,v.ot/v.total*100):0}%"></b></i><small>${v.month.slice(5)}</small></button>`;
 }).join('');
 const ranks=[...s.projects].sort((a,b)=>b[1].size-a[1].size).map(([name,set])=>`<button type="button" class="assist-rank" data-stats-project="${esc(name)}"><span>${esc(name)}</span><strong>${set.size}</strong><span class="rank-track"><i style="width:${set.size*100/s.active}%"></i></span></button>`).join('');
 host.innerHTML=`<div class="stats-cards">${cards.join('')}</div>
 <section class="stats-box"><div class="stats-head"><h2>${ah('heat')}</h2><span class="stats-key">${ah('less')} <i></i><i></i><i></i><i></i> ${ah('moreWork')}</span></div>
 <div class="heat-layout"><div class="heat-weekdays" aria-hidden="true">${weekdays}</div><div class="stats-scroll"><div class="stats-grid" style="--weeks:${cols};--offset:${offset+1}"><div class="stats-months">${months}</div><div class="assist-heat">${cells.join('')}</div></div></div></div>
  <div class="heat-caption"><span id="heatReadout">${ah(s.active?'heatHelp':'noStats')}</span><span class="heat-status"><span><i></i>${ah('restDays')}</span><span><i></i>${ah('noActivity')}</span><span><i></i>${ah('untracked')}</span></span></div><small>${ah('legend')}</small></section>
 <div class="stats-split"><section class="stats-box"><div class="stats-head"><h2>${ah('trend')}</h2><span class="stats-key"><i></i>${ah('total')} <i></i>${ah('overtime')}</span></div><div class="stats-chart">${trend}</div></section>
 <section class="stats-box"><h2>${ah('ranking')}</h2><small>${ah('rankHint')}</small><div class="stats-rank">${ranks||ah('emptyRank')}</div></section></div>`;
 const scroll=host.querySelector('.stats-scroll');
 const latest=Array.from(scroll.querySelectorAll('[data-kind="active"]')).pop()||scroll.querySelector('[data-stats-date="'+s.end+'"]');
 function centerLatest(){
  if(!latest||scroll.scrollWidth<=scroll.clientWidth)return;
  const box=scroll.getBoundingClientRect(),day=latest.getBoundingClientRect();
  scroll.scrollLeft+=day.left-box.left+day.width/2-box.width*.65;
 }
 if(left!=null)scroll.scrollLeft=left;else centerLatest();
 let overflow=scroll.scrollWidth>scroll.clientWidth;
 statsResize=new ResizeObserver(()=>{
  const narrow=scroll.scrollWidth>scroll.clientWidth;
  if(narrow&&!overflow)centerLatest();
  overflow=narrow;
 });
 statsResize.observe(scroll);
 // Tab enters the year once. Arrow keys move by day or week inside the grid.
 let tabStop=latest;
 for(const day of scroll.querySelectorAll('[data-stats-date]'))day.tabIndex=day===tabStop?0:-1;
 scroll.addEventListener('focusin',e=>{
  if(!e.target.dataset.statsDate)return;
  if(tabStop)tabStop.tabIndex=-1;
  tabStop=e.target;tabStop.tabIndex=0;
 });
 scroll.onkeydown=e=>{
  const date=e.target.dataset.statsDate;
  const step={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1}[e.key];
  if(!date||!step)return;
  e.preventDefault();
  scroll.querySelector('[data-stats-date="'+C.addDays(date,step)+'"]:enabled')?.focus();
 };
 if(focus?.statsDate||focus?.statsMonth){
  const selector=focus.statsDate?`[data-stats-date="${focus.statsDate}"]`:`[data-stats-month="${focus.statsMonth}"]`;
  host.querySelector(selector)?.focus({preventScroll:true});
  hideProjectToolTip();
 }
 if(focus?.statsProject)host.querySelector(`[data-stats-project="${CSS.escape(focus.statsProject)}"]`)?.focus({preventScroll:true});
}
L.subscribe(()=>{if(viewMode==='stats')drawStats();});
async function inspectFolder(store){
 // This read-only inventory verifies both passes and every snapshot reference.
 const inv=await store.prepareLayoutMigration({target:store.layout.id});
 const used=new Set(),receipts=new Map(),requests=[];
 let history=0,bytes=0,unused=0,pending=0;
 function remember(s){
  for(const ref of [s.index,s.config,...Object.values(s.months)])used.add(ref.path);
 }
 remember(store.manifest);
 for(const file of inv.files){
  const [dir,name]=file.path.split('/');bytes+=new TextEncoder().encode(file.text).byteLength;
  if(dir===store.layout.history){history++;remember(JSON.parse(file.text).manifest);}
  if(dir===store.layout.receipts||dir===store.layout.inbox){
   const q=JSON.parse(file.text);
   if(q.datasetId!==inv.datasetId||name!==q.id+'.json')throw Error(at('invalid'));
   if(dir===store.layout.receipts){
    if(!['applied','skipped'].includes(q.status)||!/^[a-f0-9]{64}$/.test(q.digest))throw Error(at('invalid'));
    receipts.set(q.id,q);
   }else{WS.validateRequest(q,inv.datasetId);requests.push({q,digest:file.sha256});}
  }
 }
 const ledger=store.manifest.metadata.externalUpdates||{};
 for(const [id,receipt] of receipts){
  const entry=ledger[id];
  if(entry&&(entry.status!==receipt.status||entry.digest!==receipt.digest))throw Error(at('invalid'));
 }
 for(const {q,digest} of requests){
  const item=receipts.get(q.id)||ledger[q.id];
  if(!item)pending++;else if(item.digest!==digest)throw Error(at('invalid'));
 }
 for(const f of inv.files)if([store.layout.months,store.layout.objects].includes(f.path.split('/')[0])&&!used.has(f.path))unused+=new TextEncoder().encode(f.text).byteLength;
 return {inv,history,bytes,unused,pending,receipts:receipts.size};
}
function inventoryKey(inv){
 return JSON.stringify([inv.directories.map(d=>d.path).sort(),inv.files.map(f=>[f.path,f.sha256]).sort((a,b)=>a[0]<b[0]?-1:1)]);
}
async function saveVerifiedBackup(store,parent,report,active){
 if(!parent.resolve||!store.dir.resolve||await store.dir.resolve(parent)!==null)throw Error(at('outside'));
 const root=await parent.getDirectoryHandle('DayMark-'+now+'-'+C.uid(),{create:true});
 for await(const entry of root.entries())throw Error(at('outside'));
 const dest=await root.getDirectoryHandle(store.dir.name,{create:true});
 const dirs=new Map([['',dest]]);
 for(const {path} of report.inv.directories){
  const parts=path.split('/'),name=parts.pop();
  dirs.set(path,await dirs.get(parts.join('/')).getDirectoryHandle(name,{create:true}));
 }
 // Publish the backup pointer last. Only the new copy receives writes.
 const sorted=report.inv.files.slice().sort((a,b)=>Number(a.path===store.layout.manifest)-Number(b.path===store.layout.manifest));
 for(const f of sorted){
  if(!active())throw Error(at('changed'));
  if(f.path===store.layout.manifest)await store.assertHead();
  const parts=f.path.split('/'),name=parts.pop(),dir=dirs.get(parts.join('/'));
  const h=await dir.getFileHandle(name,{create:true});
  const stream=await h.createWritable({mode:'exclusive'});
  try{
   if((await h.getFile()).size)throw Error(at('outside'));
   await stream.write(f.text);await stream.close();
  }catch(e){await stream.abort().catch(()=>{});throw e;}
  if(await M.digest(await (await h.getFile()).text())!==f.sha256)throw Error(at('badCopy'));
 }
 const copy=await M.Store.open(dest,monthlyHooks());
 const key=inventoryKey(report.inv);
 if(key!==inventoryKey((await inspectFolder(copy)).inv)||key!==inventoryKey((await inspectFolder(store)).inv)||!active())throw Error(at('badCopy'));
 return root.name;
}
function backupKey(){return 'DayMark.backup.'+data.datasetId;}
function backupDue(){
 try{return Date.now()-Number(localStorage.getItem(backupKey())||0)>30*86400000;}catch{return true;}
}
function canBackUp(){return typeof window.showDirectoryPicker==='function'&&typeof monthly?.dir?.resolve==='function';}
function backupControls(){
 return `${canBackUp()?`<div class="storage-row"><span>${ah('backupLabel')}</span><button type="button" class="text-button" data-assist="backup" title="${esc(at('backupInfo'))}">${ah('backup')}</button></div><p id="as-reminder" class="field-note" ${backupDue()?'':'hidden'}>${ah('reminder')}</p>`:''}<p id="assistStatus" role="status" class="field-note"></p>`;
}
function maintenanceControls(){
 return `<div class="storage-row"><span>${ah('health')}</span><button type="button" class="text-button" data-assist="audit">${ah('audit')}</button></div>
 ${canBackUp()?`<div class="storage-row"><span>${ah('verifyHint')}</span><button type="button" class="text-button" data-assist="verify">${ah('verify')}</button></div>`:''}
 <div class="assist" id="assistResults"></div>`;
}
let activeBackupJobs=0;
function attachBackupActions(){
 let busy=false;
 const body=$('dialogBody');
 body.addEventListener('click',async e=>{
  const b=e.target.closest('[data-assist]');if(!b||busy)return;
  const action=b.dataset.assist;
  if(!['backup','verify','audit'].includes(action))return;
  b.disabled=true;
  busy=true;activeBackupJobs++;
  const status=$('assistStatus'),result=$('assistResults'),store=monthly;
  const token=store.text,active=()=>status.isConnected&&$('dialog').open&&monthly===store&&store.text===token&&!anyDirty();
  try{
   const target=action==='backup'||action==='verify'?await window.showDirectoryPicker({mode:action==='backup'?'readwrite':'read'}):null;
   if(action==='verify'&&await store.dir.isSameEntry(target))throw Error(at('outside'));
   if(!active()||saving||storageError()||monthlyBusy)throw Error(at('saveFirst'));
   status.textContent=at('loading');result.replaceChildren();
   const report=await inspectFolder(store);
   if(!active())throw Error(at('changed'));
   if(action==='backup'){
    const name=await saveVerifiedBackup(store,target,report,active);
    status.textContent=at('backed')+' '+name;
    try{localStorage.setItem(backupKey(),String(Date.now()));$('as-reminder').hidden=true;}catch{}
   }else if(action==='verify'){
    const other=await inspectFolder(await M.Store.open(target,monthlyHooks()));
    await store.assertHead();
    if(!active()||inventoryKey(other.inv)!==inventoryKey(report.inv))throw Error(at('different'));
    status.textContent=at('verified');
   }else status.textContent=at('healthy');
   const items=[['size',(report.bytes/1048576).toFixed(2)+' MB'],['unused',(report.unused/1048576).toFixed(2)+' MB'],['history',report.history],['files',report.inv.files.length],['pending',report.pending],['receipts',report.receipts]];
   result.innerHTML=`<div class="assist-metrics">${items.map(([k,v])=>`<div>${ah(k)}<strong>${v}</strong></div>`).join('')}</div>`;
  }catch(error){if(body.isConnected&&error.name!=='AbortError')status.textContent=error.message;}
  finally{activeBackupJobs--;busy=false;b.disabled=false;}
 });
}
const sameSnapshotValue=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function snapshotMonth(bundle,month){
 const belongs=date=>date.startsWith(month+'-');
 const rows=new Map(bundle.data.records.filter(r=>belongs(r.date)).map(r=>[r.id,r]));
 const local=[],merged=new Set(),work=new Set(),locked=new Set();
 for(const group of bundle.data.merges){
  if(group.rowIds.every(id=>rows.has(id)))local.push(group);
  for(const id of group.rowIds)if(rows.has(id)){
   merged.add(id);locked.add(rows.get(id).date);
   if(group.col==='work')work.add(id);
  }
 }
 const clocks=Object.fromEntries(Object.entries(bundle.hours.records).filter(([date])=>belongs(date)));
 const total=withReportBundle(bundle,()=>Object.keys(clocks).reduce((sum,date)=>addH(sum,workedHours(date)||0),0));
 return {rows,local,merged,work,locked,clocks,total};
}
async function snapshotReaders(store,version,check){
 const past=await store.openSnapshot(version);check();
 const live=await store.openSnapshot({manifest:store.manifest},{current:true});check();
 return [past,live];
}
async function streamSnapshotDiff(store,version,check){
 const [past,live]=await snapshotReaders(store,version,check);
 const equal=sameSnapshotValue,configs=['calendar','catalog'].filter(k=>!equal(past.config[k],live.config[k]));
 // Compare the normalized settings used by Store.load, including defaults for old files.
 const settings=s=>s.hooks.parseHours(JSON.stringify({version:1,settings:s.config.settings,records:{}})).settings;
 if(!equal(settings(past),settings(live)))configs.push('rules');
 const recalculate=configs.includes('calendar')||!equal(past.config.settings,live.config.settings);
 const oldProjects=past.config.catalog.projects,projects=live.config.catalog.projects;
 const counts={a:0,b:0,c:0,d:0,p:0};
 for(const key of new Set([...Object.keys(oldProjects),...Object.keys(projects)]))if(!equal(oldProjects[key],projects[key]))counts.p++;
 const sameCross=equal(past.index.cross,live.index.cross),cross=s=>s.index.cross.map(({months,...group})=>group);
 let merges=!sameCross&&!equal(cross(past),cross(live)),before=0,after=0;
 const changes=new Map(),days=new Map();
 const day=date=>{
  if(!days.has(date))days.set(date,{date,rows:[]});
  return days.get(date);
 };
 const display=r=>[r.project,r.work].filter(Boolean).join('\n')||'—';
 const clock=c=>c?[c.start,c.endDate,c.end].filter(Boolean).join(' '):'—';
 const read=async(reader,month)=>{
  const bundle=await reader.load([month],{cache:false,progress:check});
  check();return snapshotMonth(bundle,month);
 };
 for(const month of [...new Set([...past.months(),...live.months()])].sort()){
  const a=past.index.months[month]?.file,b=live.index.months[month]?.file;
  const involved=s=>s.index.cross.filter(g=>g.months.includes(month));
  if(!recalculate&&a&&b&&a.path===b.path&&a.sha256===b.sha256&&(sameCross||equal(involved(past),involved(live))))continue;
  const old=await read(past,month),current=await read(live,month);
  before=addH(before,old.total);after=addH(after,current.total);
  if(!equal(old.local,current.local))merges=true;
  const changedDay=date=>{
   const item=day(date);item.locked=old.locked.has(date)||current.locked.has(date);return item;
  };
  for(const id of new Set([...old.rows.keys(),...current.rows.keys()])){
   const a=old.rows.get(id),b=current.rows.get(id);
   if(equal(a,b))continue;
   // An extra row can move across months. Join both sides by ID and count it once.
   const item=changes.get(id)||{id};
   if(a){item.oldDate=a.date;item.before=display(a);}
   if(b){item.newDate=b.date;item.after=display(b);}
   item.single=a&&b&&a.date===b.date&&a.order===b.order&&
    ((!old.merged.has(id)&&!current.merged.has(id))||
     (a.project===b.project&&!old.work.has(id)&&!current.work.has(id)));
   changes.set(id,item);changedDay((a||b).date);
  }
  for(const date of new Set([...Object.keys(old.clocks),...Object.keys(current.clocks)])){
   const a=old.clocks[date],b=current.clocks[date];
   if(!equal(a,b)){counts.d++;changedDay(date).clock=[clock(a),clock(b)];}
  }
 }
 await store.assertHead();check();
 if(merges)configs.push('merges');
 counts.h=(after-before).toFixed(2);
 for(const item of changes.values()){
  if(!item.oldDate)counts.a++;else if(!item.newDate)counts.c++;else counts.b++;
  const d=day(item.oldDate||item.newDate);
  if(item.oldDate&&item.newDate&&item.oldDate!==item.newDate)d.moved=true;
  d.rows.push(item);
 }
 const sorted=[...days.values()].filter(d=>d.clock||d.rows.length).sort((a,b)=>b.date.localeCompare(a.date));
 return {counts,configs,sorted};
}
async function showSnapshotDiff(version){
 const store=monthly;
 openDialog(L.message('assist.compare'),fmtStamp(version.createdAt),`<section class="assist"><p id="as-diff" role="status">${ah('loading')}</p><div id="as-days"></div></section>`,[{text:L.message('assist.history'),action:showMonthlyHistory},{text:L.message('shell.close'),action:closeDialog}],'assistant');
 const status=$('as-diff'),host=$('as-days'),serial=dialogGeneration;
 const open=()=>serial===dialogGeneration&&host.isConnected&&$('dialog').open;
 try{
  await monthlyBeforeSwitch();
  const token=store.text,active=()=>open()&&monthly===store&&store.text===token&&!anyDirty();
  const check=()=>{if(!active())throw Error(at('changed'));};
  check();
  const {counts,configs,sorted}=await streamSnapshotDiff(store,version,check);
  check();
  status.textContent=at('counts',counts)+' '+configs.map(k=>at(k)).join(' · ');
  const pair=(a='—',b='—')=>`<div class="assist-cols"><section><small>${ah('before')}</small><pre>${esc(a)}</pre></section><section><small>${ah('current')}</small><pre>${esc(b)}</pre></section></div>`;
  const singles=[],dates=[];
  host.innerHTML=`<p class="field-note">${ah('restoreHint')}</p>`+sorted.map(({date,rows,clock,locked,moved},n)=>{
   dates.push({date,locked,moved});
   const items=rows.map(r=>{
    const content=pair(r.before,r.after);
    if(!r.single)return content;
    singles.push({date,id:r.id});
    return content+assistButton('row','restoreRow',singles.length-1);
   }).join('');
   return `<details><summary>${date}</summary>${items}${clock?pair(...clock):''}${locked?ah('locked'):assistButton('date','restoreDate',n)}</details>`;
  }).join('');
  host.onclick=async event=>{
   const b=event.target.closest('[data-assist]');if(!b||!guard())return;
   const i=+b.dataset.index,single=b.dataset.assist==='row',item=single?singles[i]:dates[i];
   if(!item||item.locked)return;
   const {date,id}=item,month=date.slice(0,7);
   if(!confirm(at(single?'rowConfirm':'dayConfirm',{date})))return;
   const restore=async()=>{
    b.disabled=true;
    try{
     check();if(saving||monthlyBusy||item.moved)throw Error(at('changed'));
     await monthlyBeforeSwitch();check();
     // Reverify the selected month at restore time. The dialog retains only display text and IDs.
     const [past,live]=await snapshotReaders(store,version,check);
     const old=await past.load([month],{cache:false,progress:check});check();
     const current=await live.load([month],{cache:false,progress:check});check();
     await store.assertHead();check();
     await store.snapshot('restore');await store.assertHead();check();
     if(mutate(()=>{
      if(single){
       const source=C.getRow(old.data,id),row=C.getRow(data,id);
       if(!source||!row||!sameSnapshotValue(row,C.getRow(current.data,id)))throw Error(at('changed'));
       row.work=source.work;row.project=source.project;
       if(source.workRich)row.workRich=C.clone(source.workRich);else delete row.workRich;
      }else{
       const restored=old.data.records.filter(r=>r.date===date);
       data.records=data.records.filter(r=>r.date!==date).concat(C.clone(restored)).sort(C.compare);
       if(old.hours.records[date])hours.records[date]=C.clone(old.hours.records[date]);else delete hours.records[date];
      }
     },{autoGroup:false})){closeDialog();navigate(date,id||'d:'+date,{peek:true});}
    }catch(e){if(open())status.textContent=e.message;}finally{b.disabled=false;}
   };
   if(!active()||saving||monthlyBusy){status.textContent=at('changed');return;}
   if(!monthlyNeed([month],restore))await restore();
  };
 }catch(e){if(open())status.textContent=e.message;}
}
