// Isolated read-only projection. Never replace the active editor state across an await.
function withReportBundle(bundle,fn){
 if(!bundle)return fn();
 const saved={data,hours,calendar,catalog,holidayDays,monthlyDeriving};
 try{
  monthlyDeriving=true;({data,hours,calendar,catalog}=bundle);rebuildHolidays();
  return fn();
 }finally{({data,hours,calendar,catalog,holidayDays,monthlyDeriving}=saved);}
}
function reportReader(anchor){
 let request=0,controller;
 return (first,last,ready,failed,progress)=>{
  controller?.abort();
  const id=++request,source=monthly,serial=dialogGeneration;
  if(!source){try{ready(null);}catch(e){failed(e);}return;}
  const controllerForRequest=controller=new AbortController();
  const signal=controller.signal,active=()=>id===request&&anchor.isConnected&&serial===dialogGeneration;
  const run=async()=>{
   await monthlyBeforeSwitch();
   if(!active())return;
   const token=source.text,changed=()=>source!==monthly||token!==source.text||anyDirty();
   if(changed())throw Error(L.t('assist.changed'));
   if(!C.validDate(first)||!C.validDate(last)||first>last)throw Error(L.t('exports.invalidDates'));
   const wanted=source.months().filter(m=>m>=first.slice(0,7)&&m<=last.slice(0,7));
   await source.assertHead();
   const bundle=await source.load(wanted,{signal,progress:(n,total)=>{if(active())progress(n,total);else controllerForRequest.abort();}});
   await source.assertHead();
   if(!active())return;
   if(changed())throw Error(L.t('assist.changed'));
   ready(bundle,changed);
  };

  run().catch(e=>{if(active())failed(e);});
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
const assistantTabs=['review','tasks','search','stats','templates','health'];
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
const assistOptions=keys=>keys.map(k=>[k,at(k)]);
const assistValue=id=>$('as-'+id).value;
const assistProject=(value='')=>assistSelect('project','project',[['',at('any')],...allProjects().map(p=>[p,p])],value);
function assistantView(tab,main,action){
 const tabs=assistantTabs.map(t=>`<button type="button" data-assist="tab" data-tab="${t}" aria-pressed="${t===tab}">${ah(t)}</button>`).join('');
 openDialog(L.message('assist.title'),'',`<section class="assist"><nav aria-label="${esc(at('title'))}">${tabs}</nav>${main}<p id="assistStatus" role="status"></p><div id="assistResults"></div></section>`,[{text:L.message('shell.close'),action:closeDialog}],'assistant');
 const body=$('dialogBody');
 body.scrollTop=0;
 body.onclick=async e=>{
  const b=e.target.closest('[data-assist]');if(!b||b.disabled)return;
  if(b.dataset.assist==='tab'){showAssistant(b.dataset.tab);return;}
  b.disabled=true;
  try{await action(b.dataset.assist,Number(b.dataset.index),b);}
  catch(err){if(body.isConnected&&err.name!=='AbortError')$('assistStatus').textContent=err.message;}
  finally{b.disabled=false;}
 };
}
function showAssistant(tab='review'){
 if(!dir){showFileSetup();return;}
 if(inlineEdit)stopEdit({render:false});
 if(tab==='templates')return assistantTemplates();
 if(tab==='stats')return assistantStats();
 if(tab==='health')return assistantHealth();
 assistantRecords(tab);
}
$('assistantOpen').onclick=()=>showAssistant();
$('dialog').addEventListener('click',e=>{if(e.target.closest('#mobileAssistant'))showAssistant();});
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
function assistantTemplates(){
 const names=['daily','dev','meeting','fix','release','weekly'];
 const built=names.map(k=>({name:at(k),body:at(k+'Body')}));
 const list=built.concat(prefs().templates);
 const form=`<div class="assist-controls">${assistSelect('template','templates',list.map((v,i)=>[String(i),v.name]),'0')}${assistInput('date','date',now,'date')}${assistInput('target','project')}</div>
 <div class="assist-line">${assistInput('name','name')}${assistButton('save','saveTemplate')}${assistButton('delete','remove')}</div>
 <p class="field-note">${ah('variables')}</p><textarea class="edit-input" id="as-body" maxlength="20000" aria-label="${esc(at('body'))}"></textarea>
 <div class="assist-controls" id="as-fields"></div><div class="assist-line">${assistButton('insert','insert','',true)}</div>`;
 const fields=()=>[...new Set([...assistValue('body').matchAll(/\[\[([^\]\n]{1,40})\]\]/g)].map(m=>m[1]))].filter(k=>!['date','project'].includes(k));
 const draw=()=>{$('as-fields').innerHTML=fields().map((k,i)=>`<label>${esc(k)}<input id="as-var${i}"></label>`).join('');};
 const select=()=>{
  const v=list[Number(assistValue('template'))];$('as-body').value=v.body;$('as-name').value=v.name;
  $('dialogBody').querySelector('[data-assist="delete"]').hidden=Number(assistValue('template'))<built.length;draw();
 };
 assistantView('templates',form,action=>{
  const name=assistValue('name').trim(),body=assistValue('body'),date=assistValue('date'),project=assistValue('target').trim();
  if(action==='insert'){
   const values=new Map(fields().map((k,i)=>[k,assistValue('var'+i)]));values.set('date',date);values.set('project',project);
   const text=body.replace(/\[\[([^\]\n]{1,40})\]\]/g,(m,k)=>values.get(k)||'');
   insertAssistantRecord(date,project,R.fromText(text,true));return;
  }
  if(action==='delete'){
   const i=Number(assistValue('template'))-built.length;
   if(i>=0&&confirm(at('removeConfirm'))&&updatePrefs(p=>p.templates.splice(i,1)))assistantTemplates();
   return;
  }
  if(!name||!body.trim())throw Error(at('invalid'));
  const index=prefs().templates.findIndex(t=>t.name===name);
  if(index>=0&&!confirm(at('overwrite')))return;
  if(updatePrefs(p=>{p.templates[index<0?p.templates.length:index]={name,body};})){
   assistantTemplates();$('as-template').value=String(built.length+(index<0?prefs().templates.length-1:index));$('as-template').dispatchEvent(new Event('change'));$('assistStatus').textContent=at('added');
  }
 });
 $('as-template').onchange=select;$('as-body').oninput=draw;select();
}


function collectAssistantRows(tab,f){
 const list=[],seen=new Set(),terms=searchTerms(f.term),excluded=searchTerms(f.exclude);
 for(const date of calendarDates(f.start,f.end)){
  const rows=C.rowsBetween(data,date,date),type=dayType(date,rows),clock=hours.records[date]||{};
  const work=rows.filter(r=>r.work.trim()&&!isMarker(r.work,date));
  const add=(kind,row,task=null)=>list.push({kind,date,row,task,key:JSON.stringify([kind,date,row?.id,task?.index])});
  if(tab==='review'){
   if(date>now||calendar.marks[date]?.type==='rest'||rows.some(r=>isRestWord(r.work)))continue;
   if(type==='工作日'||type.startsWith('加班')||hasClock(date)){
    if(!work.length&&hasClock(date))add('noText',rows[0]);
    if(work.length&&!hasClock(date))add('noClock',rows[0]);
    if(clock.start&&!clock.end&&date<now)add('noEnd',rows[0]);
    if(!clock.start&&clock.end)add('noStart',rows[0]);
    for(const r of work)if(!r.project.trim())add('noProject',r);
   }
  }
  for(const row of rows){
   if(f.project&&row.project.trim()!==f.project)continue;
   const tasks=taskBlocks(row);
   if(tab!=='search'){
    const id=C.group(data,row.id,'work')?.rowIds[0]||row.id;
    if(seen.has(id))continue;seen.add(id);
    for(const task of tasks)if(f.status==='any'||task.done===(f.status==='done'))add(task.done?'done':'open',row,task);
    continue;
   }
   if(f.type!=='any'&&!type.startsWith({weekday:'工作日',overtime:'加班',leave:'请假',holiday:'节假日',vacation:'休假',rest:'休息日'}[f.type]))continue;
   if(f.status==='noProject'&&(!row.work.trim()||row.project.trim()))continue;
   if(f.status==='noText'&&row.work.trim())continue;
   if(['open','done'].includes(f.status)&&!tasks.some(t=>t.done===(f.status==='done')))continue;
   const hay=(row.work+'\n'+row.project).toLocaleLowerCase();
   if(terms.every(t=>hay.includes(t))&&!excluded.some(t=>hay.includes(t)))add('result',row);
  }
 }
 return list.reverse();
}
function assistantRecords(tab){
 const review=tab==='review',search=tab==='search',saved=prefs().filters;
 const first=review?now.slice(0,7)+'-01':data.startDate;
 const dates=assistInput('start','start',first,'date')+assistInput('end','end',now,'date');
 const controls=review?assistButton('week','week')+assistButton('month','month'):
  assistProject()+assistSelect('status','status',assistOptions(search?['any','open','done','noProject','noText']:['any','open','done']),search?'any':'open');
 const extra=search?assistInput('term','term')+assistInput('exclude','exclude')+assistSelect('type','type',assistOptions(['any','weekday','overtime','leave','vacation','rest','holiday']),'any'):'';
 const favorites=search?`<div class="assist-line">${assistSelect('saved','saved',[['',at('choose')],...saved.map((s,i)=>[String(i),s.name])],'')}${assistButton('save','saveFilter')}${assistButton('remove','remove')}</div>`:'';
 const actions=review?assistButton('ignored','ignored')+(monthly?assistButton('updates','updates'):''):'';
 let list=[],visible=[],limit=60,ignored=false,category='',read,stale=()=>false;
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
  const f=criteria();limit=60;category='';
  $('assistResults').replaceChildren();$('assistStatus').textContent=at('loading');
  read(f.start,f.end,(bundle,changed)=>{
   if(!C.validDate(f.start)||!C.validDate(f.end)||f.start>f.end)throw Error(L.t('exports.invalidDates'));
   list=withReportBundle(bundle,()=>collectAssistantRows(tab,f));stale=changed||(()=>false);draw();
  },err=>$('assistStatus').textContent=err.message,(done,total)=>$('assistStatus').textContent=L.t('storage.loadingDoneTotalMonths',{done,total}));
 };
 assistantView(tab,`<div class="assist-controls">${dates}${controls}${extra}${assistButton('run','run','',true)}</div>${favorites}<div class="assist-line">${actions}${review&&monthly?'<small id="as-pending"></small>':''}${review&&monthly&&backupDue()?assistButton('remind','due'):''}</div>`,async(action,i,b)=>{
  if(action==='run'){run();return;}
  if(['week','month'].includes(action)){$('as-start').value=action==='week'?mondayOf(now):now.slice(0,7)+'-01';$('as-end').value=now;run();return;}
  if(action==='cat'){category=b.dataset.tab;draw();return;}
  if(action==='more'){limit+=60;draw();return;}
  if(action==='updates'){closeDialog();if(monthlyUpdateProblem)showMonthlyUpdates();else await monthlyCheckUpdates();return;}
  if(action==='remind'){assistantHealth();return;}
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
   if(updatePrefs(p=>{if(ignored)p.ignored=p.ignored.filter(k=>k!==key);else p.ignored.push(key);}))run();return;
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
 read=reportReader($('assistResults'));
 if(search)$('as-saved').onchange=()=>{
  const n=assistValue('saved');if(n==='')return;
  const item=saved[Number(n)];
  for(const k of filterFields)$('as-'+k).value=item[k];
  if(assistValue('project')!==item.project){$('assistResults').replaceChildren();$('assistStatus').textContent=at('changed');return;}
  run();
 };
 $('dialogBody').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input'))run();});
 if(!search)run();
 if(review&&monthly){
  const label=$('as-pending'),ledger=data.externalUpdates||{};
  (async()=>{
   const d=await monthlyOptionalDir(monthlyUpdateDir());let count=0;
   if(d)for await(const [name,h] of d.entries()){
    if(!label.isConnected)return;
    const id=name.slice(0,-5);
    if(h.kind==='file'&&/^[-a-zA-Z0-9]{8,80}.json$/.test(name)&&!Object.hasOwn(ledger,id)&&!await monthlyHasReceipt(id))count++;
   }
   label.textContent=L.t('storage.pendingUpdatesCount',{count});
  })().catch(()=>{label.textContent=L.t('storage.updateChecksAreUnavailableCheckFilePermissions');});
 }
}


function assistantStats(){
 const years=[...new Set([now.slice(0,4),...(monthly?monthly.months():[...data.records.map(r=>r.date),...Object.keys(hours.records)]).map(m=>m.slice(0,4))])].sort().reverse();
 assistantView('stats',`<div class="assist-line">${assistSelect('year','year',years.map(y=>[y,y]),now.slice(0,4))}${assistButton('annual','annual')}</div>`,(action,i,b)=>{
  if(action==='day'){closeDialog();navigate(b.dataset.date,undefined,{peek:true});return;}
  if(action==='annual'){
   const year=assistValue('year');showSummaryDialog();
   $('summaryStart').value=year+'-01-01';$('summaryEnd').value=year+'-12-31';$('summaryEnd').dispatchEvent(new Event('change'));
  }
 });
 const read=reportReader($('assistResults'));
 const render=()=>{
  const year=assistValue('year'),start=year+'-01-01',end=year+'-12-31';
  $('assistStatus').textContent=at('loading');$('assistResults').replaceChildren();
  read(start,end,bundle=>withReportBundle(bundle,()=>{
   const days=new Set(),projects=new Map(),values=[],cells=[];
   for(let i=1;i<=12;i++){
    const month=year+'-'+C.pad(i),actual=actualWorkStats(month);
    actual.dates.forEach(d=>days.add(d));
    const sum=sumRange(month+'-01',C.monthEnd(month),{live:true});
    values.push({...sum,month,days:actual.days});
   }
   for(const r of data.records)if(days.has(r.date)&&r.work.trim()&&!isMarker(r.work,r.date)&&r.project.trim()){
    const key=r.project.trim();if(!projects.has(key))projects.set(key,new Set());projects.get(key).add(r.date);
   }
   let rest=0;
   for(let date=start;date<=end;date=C.addDays(date,1)){
    const actual=days.has(date),worked=workedHours(date,{live:true})||0;
    const included=date<=now&&(date>=data.startDate||actual);
    if(included&&!actual&&/^(休息日|节假日|请假|休假)/.test(dayType(date,C.rowsBetween(data,date,date))))rest++;
    const label=date+' · '+(actual?at('active')+' '+fmtH(worked)+' h':at('inactive'));
    cells.push(`<button type="button" data-assist="day" data-date="${date}" data-level="${actual?worked>=8?3:worked>0?2:1:0}" title="${esc(label)}" aria-label="${esc(label)}" ${included?'':'disabled'}></button>`);
    if(date===end)break;
   }
   const sum=sumRange(start,end,{live:true}),max=Math.max(1,...values.map(v=>v.total));
   const cards=[['active',days.size],['restDays',rest],['hours',fmtH(sum.total)],['extra',fmtH(sum.ot)]];
   const meter=(n,d)=>`<i style="width:${Math.min(100,n*100/d)}%"></i>`;
   $('assistStatus').textContent='';
   $('assistResults').innerHTML=`<div class="assist-metrics">${cards.map(([key,value])=>`<div>${ah(key)}<strong>${value}</strong></div>`).join('')}</div>
   <h3>${ah('heat')}</h3><div class="assist-scroll"><div class="assist-heat" style="--offset:${(new Date(start+'T12:00:00').getDay()+6)%7+1}">${cells.join('')}</div></div><small>${ah('legend')}</small>
   <div class="assist-cols"><section><h3>${ah('trend')}</h3>${values.map(v=>`<div class="assist-bar"><span>${v.month.slice(5)}</span><div>${meter(v.total,max)}${meter(v.ot,max)}</div><span>${fmtH(v.total)} / ${fmtH(v.ot)}</span></div>`).join('')}</section>
   <section><h3>${ah('ranking')}</h3><p class="field-note">${ah('rankHint')}</p>${[...projects].sort((a,b)=>b[1].size-a[1].size).map(([name,set])=>`<div class="assist-rank"><span>${esc(name)}</span><strong>${set.size}</strong><div>${meter(set.size,days.size)}</div></div>`).join('')||ah('empty')}</section></div>`;
  }),err=>$('assistStatus').textContent=err.message,()=>{});
 };
 $('as-year').onchange=render;render();
}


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
function assistantHealth(){
 const ready=!!monthly,canCopy=typeof window.showDirectoryPicker==='function'&&typeof monthly?.dir?.resolve==='function';
 const body=ready?`<p class="field-note">${ah('backupInfo')}</p><div class="assist-line">${assistButton('audit','audit','',true)}${canCopy?assistButton('backup','backup')+assistButton('verify','verify'):''}${assistButton('history','history')}</div><p id="as-reminder" class="field-note">${ah(backupDue()?'reminder':'recent')}</p>`:ah('monthlyOnly');
 let busy=false;
 assistantView('health',body,async(action)=>{
  if(busy)return;
  if(action==='history'){await showMonthlyHistory();return;}
  busy=true;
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
    try{localStorage.setItem(backupKey(),String(Date.now()));$('as-reminder').textContent=at('recent');}catch{}
   }else if(action==='verify'){
    const other=await inspectFolder(await M.Store.open(target,monthlyHooks()));
    await store.assertHead();
    if(!active()||inventoryKey(other.inv)!==inventoryKey(report.inv))throw Error(at('different'));
    status.textContent=at('verified');
   }else status.textContent=at('healthy');
   const items=[['size',(report.bytes/1048576).toFixed(2)+' MB'],['unused',(report.unused/1048576).toFixed(2)+' MB'],['history',report.history],['files',report.inv.files.length],['pending',report.pending],['receipts',report.receipts]];
   result.innerHTML=`<div class="assist-metrics">${items.map(([k,v])=>`<div>${ah(k)}<strong>${v}</strong></div>`).join('')}</div>`;
  }finally{busy=false;}
 });
}


async function showSnapshotDiff(version){
 const store=monthly;
 openDialog(L.message('assist.compare'),fmtStamp(version.createdAt),`<section class="assist"><p id="as-diff" role="status">${ah('loading')}</p><div id="as-days"></div></section>`,[{text:L.message('assist.history'),action:showMonthlyHistory},{text:L.message('shell.close'),action:closeDialog}],'assistant');
 const status=$('as-diff'),host=$('as-days');
 try{
  await monthlyBeforeSwitch();
  const token=store.text;
  const active=()=>host.isConnected&&$('dialog').open&&monthly===store&&store.text===token&&!anyDirty();
  const past=await store.readSnapshot(version);
  const current=await store.readSnapshot({manifest:store.manifest},{current:true});
  await store.assertHead();
  if(!active())throw Error(at('changed'));
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const byId=bundle=>new Map(bundle.data.records.map(r=>[r.id,r]));
  const old=byId(past),live=byId(current),changes=[],dates=new Set();
  let added=0,removed=0,modified=0;
  for(const id of new Set([...old.keys(),...live.keys()])){
   const a=old.get(id),b=live.get(id);
   if(equal(a,b))continue;
   if(!a)added++;else if(!b)removed++;else modified++;
   dates.add((a||b).date);changes.push({a,b});
  }
  const clocks=new Set([...Object.keys(past.hours.records),...Object.keys(current.hours.records)].filter(d=>!equal(past.hours.records[d],current.hours.records[d])));
  for(const d of clocks)dates.add(d);
  const projectCount=[...new Set([...Object.keys(past.catalog.projects),...Object.keys(current.catalog.projects)])].filter(k=>!equal(past.catalog.projects[k],current.catalog.projects[k])).length;
  const delta=[current,past].map(bundle=>withReportBundle(bundle,()=>Object.keys(bundle.hours.records).reduce((total,d)=>addH(total,workedHours(d)||0),0)));
  const configs=['calendar','catalog'].filter(k=>!equal(past[k],current[k]));
  if(!equal(past.hours.settings,current.hours.settings))configs.push('rules');
  if(!equal(past.data.merges,current.data.merges))configs.push('merges');
  status.textContent=at('counts',{a:added,b:modified,c:removed,d:clocks.size,p:projectCount,h:(delta[0]-delta[1]).toFixed(2)})+' '+configs.map(k=>at(k)).join(' · ');
  const display=row=>row?esc([row.project,row.work].filter(Boolean).join('\n')||'—'):'—';
  const pair=(a,b)=>`<div class="assist-cols"><section><small>${ah('before')}</small><pre>${a}</pre></section><section><small>${ah('current')}</small><pre>${b}</pre></section></div>`;
  const clock=c=>c?esc([c.start,c.endDate,c.end].filter(Boolean).join(' ')):'—';
  const merged=(d,one)=>[past,current].some(({data})=>data.merges.some(g=>g.rowIds.some(id=>one?id===one:C.getRow(data,id)?.date===d)));
  const sorted=[...dates].sort().reverse();
  host.innerHTML=`<p class="field-note">${ah('restoreHint')}</p>`+sorted.map((d,n)=>{
   const items=changes.map(({a,b},i)=>{
    if((a||b).date!==d)return '';
    const single=a&&b&&a.date===b.date&&a.order===b.order&&(!merged(d,a.id)||(a.project===b.project&&[past,current].every(s=>!C.group(s.data,a.id,'work'))));
    return pair(display(a),display(b))+(single?assistButton('row','restoreRow',i):'');
   }).join('');
   return `<details><summary>${d}</summary>${items}${clocks.has(d)?pair(clock(past.hours.records[d]),clock(current.hours.records[d])):''}${merged(d)?ah('locked'):assistButton('date','restoreDate',n)}</details>`;
  }).join('');
  host.onclick=async event=>{
   const b=event.target.closest('[data-assist]');if(!b||!guard())return;
   const i=+b.dataset.index,single=b.dataset.assist==='row',source=single?changes[i].a:null,date=single?source.date:sorted[i];
   if(!confirm(at(single?'rowConfirm':'dayConfirm',{date})))return;
   b.disabled=true;
   try{
    if(!active()||saving||monthlyBusy)throw Error(at('changed'));
    await monthlyBeforeSwitch();await store.assertHead();
    if(!active())throw Error(at('changed'));
    await store.snapshot('restore');await store.assertHead();
    if(!active())throw Error(at('changed'));
    const apply=()=>{
     if(!active())throw Error(at('changed'));
     if(mutate(()=>{
      if(single){
       const row=C.getRow(data,source.id);if(!equal(row,changes[i].b))throw Error(at('changed'));
       row.work=source.work;row.project=source.project;
       if(source.workRich)row.workRich=C.clone(source.workRich);else delete row.workRich;
      }else{
       const restored=past.data.records.filter(r=>r.date===date);
       if(restored.some(r=>live.has(r.id)&&live.get(r.id).date!==date))throw Error(at('changed'));
       data.records=data.records.filter(r=>r.date!==date).concat(C.clone(restored)).sort(C.compare);
       if(past.hours.records[date])hours.records[date]=C.clone(past.hours.records[date]);else delete hours.records[date];
      }
     },{autoGroup:false})){closeDialog();navigate(date,source?.id||'d:'+date,{peek:true});}
    };
    if(!monthlyNeed([date.slice(0,7)],apply))apply();
   }catch(e){status.textContent=e.message;}finally{b.disabled=false;}
  };
 }catch(e){status.textContent=e.message;}
}
