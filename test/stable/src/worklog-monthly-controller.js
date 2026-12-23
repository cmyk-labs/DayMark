/* Embedded inside the main controller, after event wiring and before bootFiles. */
const M=WorklogMonthly,storageT=M.t,storageH=M.h;
function storageMessage(key,fallback,params={}){return globalThis.WorklogLocale?.message(key,params)||storageT(key,fallback,params);}
function storageLabel(el,key,fallback,params={}){const locale=globalThis.WorklogLocale;if(locale)locale.bind(el,key,params);else el.textContent=storageT(key,fallback,params);}
let monthly=null,monthlyLoaded=new Set(),monthlyBusy=false,monthlyEpoch=0,monthlyDeriving=false,monthlyReadError='',monthlyDraftTimer=null,monthlyDraftQueue=Promise.resolve(),monthlyDraftSequence=0,monthlyDraftSavedSequence=0,monthlySearch=null,monthlySearchAbort=null;
const MONTHLY_UNDO_BUDGET=32*1024*1024;
// Fast lookup indexes are invalidated by array replacement/length changes. Row values
// remain live references; structural mutators already replace arrays or change length.
const originalRowsBetween=C.rowsBetween,originalGetRow=C.getRow,originalGroup=C.group;
let rowIndexSource=null,rowIndexLength=-1,rowByDate=new Map(),rowById=new Map(),mergeSource=null,mergeLength=-1,mergeById=new Map();
function releaseReportIndexes(d){
 if(!d||rowIndexSource===d.records){rowIndexSource=null;rowByDate.clear();rowById.clear();}
 if(!d||mergeSource===d.merges){mergeSource=null;mergeById.clear();}
}
function ensureRowIndex(d){if(rowIndexSource!==d.records||rowIndexLength!==d.records.length){rowIndexSource=d.records;rowIndexLength=d.records.length;rowByDate=new Map();rowById=new Map();for(const r of d.records){rowById.set(r.id,r);if(!rowByDate.has(r.date))rowByDate.set(r.date,[]);rowByDate.get(r.date).push(r);}}}
C.rowsBetween=(d,start,end)=>{if(!C.validDate(start)||!C.validDate(end)||start>end)return [];ensureRowIndex(d);const out=[];for(let date=start;date<=end;date=C.addDays(date,1)){const rs=[...(rowByDate.get(date)||[])];if(!rs.some(r=>r.order===0))rs.push(C.dayRow(date));out.push(...rs.sort(C.compare));if(date==='9999-12-31')break;}return out;};
C.getRow=(d,id)=>{ensureRowIndex(d);return rowById.get(id)||(id?.startsWith('d:')&&C.validDate(id.slice(2))?C.dayRow(id.slice(2)):null);};
C.group=(d,id,col)=>{if(mergeSource!==d.merges||mergeLength!==d.merges.length){mergeSource=d.merges;mergeLength=d.merges.length;mergeById=new Map();for(const g of d.merges)for(const id of g.rowIds)mergeById.set(colKey(id,g.col),g);}return mergeById.get(colKey(id,col));};
function colKey(id,col){return JSON.stringify([id,col]);}
const baseHourEntry=hourEntry,baseActualStats=actualWorkStats,baseMonthStats=monthStats,baseOvertimeDays=overtimeDays,baseAllProjects=allProjects,baseProjectFacts=projectFacts;
function monthlyHooks(){return {parseHours,validateConfig(c){parseHours(JSON.stringify({version:1,settings:c.settings,records:{}}));parseCalendar(JSON.stringify(c.calendar));parseCatalog(JSON.stringify(c.catalog));},summarize(bundle,month){
 const saved={data,hours,calendar,catalog,now,holidayDays,monthlyDeriving};try{monthlyDeriving=true;data=bundle.data;hours=bundle.hours;calendar=bundle.calendar;catalog=bundle.catalog;now='9999-99-99';rebuildHolidays();const entries=Object.keys(hours.records).filter(d=>d.startsWith(month+'-')).map(d=>{const e=baseHourEntry(d);return {...e,live:false,workedSeconds:e.worked==null?null:Math.round(e.worked*3600),overtimeSeconds:Math.round(e.ot*3600)};});const actual=baseActualStats(month),stats=baseMonthStats(month);return {calcVersion:M.CALC,entries,actualDates:actual.dates,calendarFacts:yearCalendarFacts(month),days:stats.days,projects:stats.projects,records:data.records.filter(r=>r.date.startsWith(month+'-')&&(r.work.trim()||r.project.trim())).length,overtimeDays:baseOvertimeDays(month)};}finally{({data,hours,calendar,catalog,now,holidayDays,monthlyDeriving}=saved);}
 }};}
function monthlyBundle(){return {data:C.clone(data),hours:C.clone(hours),calendar:C.clone(calendar),catalog:C.clone(catalog),loaded:[...monthlyLoaded]};}
function monthlyAdopt(bundle,base=bundle){
 releaseReportIndexes();
 monthlyBaseBundle=base?C.clone(base):null;data=bundle.data;hours=bundle.hours;calendar=bundle.calendar;catalog=bundle.catalog;
 monthlyLoaded=new Set(bundle.loaded);rebuildHolidays();monthlyEpoch++;baseToken=String(data.revision);lastSavedAt=monthly.manifest.updatedAt;
}
function monthlyMonths(){return [...new Set([...monthly.months(),...(data.archiveMonths||[]),...monthlyLoaded])].sort();}
function monthlySelectionScope(visible){const selected=[...new Set(selection.ids.map(id=>C.getRow(data,id)?.date?.slice(0,7)).filter(Boolean))],set=new Set([...visible,...selected]);if(selected.length){const anchor=selected.sort()[0],a=+anchor.slice(0,4)*12+(+anchor.slice(5)-1);for(const month of visible){const b=+month.slice(0,4)*12+(+month.slice(5)-1);for(let n=Math.min(a,b);n<=Math.max(a,b);n++)set.add(String(Math.floor(n/12)).padStart(4,'0')+'-'+C.pad(n%12+1));}}return [...set];}
function monthlyScopeForView(){if(viewMode==='month')return monthlySelectionScope([viewMonth]);if(viewMode==='year')return monthlySelectionScope([]);if(viewMode==='projects')return monthlyProjectMonths(selectedProject);return [now.slice(0,7)];}
// Old indexes are enriched only for the visible year, one checked month/merge closure
// at a time. Never adopt these bodies into the editor or write files just to browse.
let yearCalendarContext=null;
function yearCalendarContextFor(){
 if(!monthly)return null;const text=monthly.text,cal=JSON.stringify(calendar);
 if(!yearCalendarContext||yearCalendarContext.store!==monthly||yearCalendarContext.text!==text||yearCalendarContext.cal!==cal)yearCalendarContext={store:monthly,text,cal,cache:new Map(),errors:new Map(),running:false};
 return yearCalendarContext;
}
function monthlyYearFacts(month){
 const item=monthly?.index.months[month];if(!item)return {version:1,days:{}};
 const ctx=yearCalendarContextFor(),saved=item.stats.calendarFacts;
 if(ctx.cal===JSON.stringify(monthly.config.calendar)&&validYearCalendarFacts(saved,month))return saved;
 return ctx.cache.get(month)||null;
}
function monthlyYearFactsError(month){return yearCalendarContextFor()?.errors.get(month)||'';}
function retryYearCalendarFacts(month){const ctx=yearCalendarContextFor();ctx?.errors.delete(month);refreshYearCalendarMonth(month);scheduleYearCalendarFacts();}
function scheduleYearCalendarFacts(){
 if(!monthly||viewMode!=='year'||isFiltering())return;const ctx=yearCalendarContextFor();if(ctx.running)return;ctx.running=true;
 void (async()=>{try{
  while(ctx===yearCalendarContextFor()&&viewMode==='year'&&!isFiltering()){
   const month=ctx.store.months().find(m=>m.startsWith(viewYear+'-')&&!monthlyLoaded.has(m)&&!monthlyYearFacts(m)&&!ctx.errors.has(m));if(!month)break;
   try{
    const bundle=await ctx.store.load([month]);if(ctx!==yearCalendarContextFor())break;if(monthlyLoaded.has(month))continue;
    bundle.calendar=JSON.parse(ctx.cal);const facts=ctx.store.hooks.summarize(bundle,month).calendarFacts;if(!validYearCalendarFacts(facts,month))throw Error(storageT('storage.invalidDateStatusIndex',"日期状态索引无效"));
    ctx.cache.set(month,facts);
    // Derived metadata only: normal Store.save still performs all commit checks.
    if(ctx.cal===JSON.stringify(ctx.store.config.calendar))ctx.store.index.months[month].stats.calendarFacts=C.clone(facts);
   }catch(e){if(ctx!==yearCalendarContextFor())break;ctx.errors.set(month,e.message);}
   refreshYearCalendarMonth(month);await new Promise(resolve=>setTimeout(resolve,0));
  }
 }finally{ctx.running=false;}})();
}
function monthlyProjectMonths(name){return monthly.months().filter(m=>Object.hasOwn(monthly.index.months[m].projects,name));}
// Each operation releases only its own hold. Completion order can differ from start order.
let monthlyHolds=0,monthlyIdle,monthlyUnlock,monthlyNavigation=0;
function monthlyHold(){
 if(monthlyHolds++===0)monthlyIdle=new Promise(resolve=>{monthlyUnlock=resolve;});
 monthlyBusy=true;
 let held=true;
 return ()=>{
  if(!held)return;
  held=false;
  if(--monthlyHolds===0){monthlyBusy=false;monthlyUnlock();if(monthlyTrimPending)monthlyScheduleTrim();}
 };
}
function deferMonthlyNavigation(go){
 if(!monthlyBusy)return false;
 const ticket=++monthlyNavigation,origin=folder,dataset=data.datasetId;
 void monthlyIdle.then(()=>{
  if(ticket!==monthlyNavigation||folder!==origin||dataset!==data.datasetId||$('dialog').open||storageLoading||storageError()||monthlyReadError)return;
  go();
 });
 return true;
}
function monthlyProgress(done,total){storageLabel($('saveText'),'storage.loadingDoneTotalMonths',"正在读取 {done}/{total} 个月…",{done,total});}
async function monthlyBeforeSwitch({nested=false}={}){if(inlineEdit)stopEdit({render:false});projectRichEditor?.flush();await waitSaving();if(anyDirty())await (nested?flushMonthly():flush());if(anyDirty()||storageError())throw Error(storageT('storage.resolveTheUnfinishedSaveFirstYourCurrentDraft',"请先处理未完成的保存；不会丢弃当前草稿。"));await monthlyPersistDraft();}
async function monthlySwitch(request,{all=false,preserveSelection=false,trim=false}={}){
 const savedSelection=preserveSelection?C.clone(selection):null,release=monthlyHold();
 try{
  await monthlyBeforeSwitch({nested:true});
  const source=monthly,reader=readOnly?await M.Store.open(folder,monthlyHooks()):source;
  const wanted=[...new Set([...request,now.slice(0,7)])],bundle=await reader.load(wanted,{progress:monthlyProgress});
  if(trim&&(source!==monthly||!monthlyCanTrim())){monthlyTrimPending=true;return;}
  monthly=reader;monthlyAdopt(bundle);monthlyReadError='';selection=savedSelection||{col:null,ids:[],anchor:null};monthlySearch=null;monthlyEpoch++;
 }finally{release();}
}
async function monthlyTask(task,after=()=>renderAll()){
 if(monthlyBusy){notify(storageMessage('storage.loadingOrSavingPleaseWait',"正在读取或保存，请稍候"));return;}
 const release=monthlyHold();try{await task();release();after();}catch(e){monthlyReadError=e.message;notice(e.message,'error','storage',storageMessage('storage.resolveSaveIssues',"处理保存问题"));notify(e.message);updateStatus();}finally{release();updateStatus();}
}
function monthlyNeed(request,after){if(!monthly||monthlyDeriving)return false;const wanted=monthly.closure([...new Set([...monthlySelectionScope(request),now.slice(0,7)])]);if(wanted.every(m=>monthlyLoaded.has(m)))return false;void monthlyTask(()=>monthlySwitch(wanted,{preserveSelection:true}),after);return true;}
function monthlyNeedAll(after){return monthlyNeed(monthly.months(),after);}
async function activateMonthly(project,parentName){
 await waitSaving();clearTimeout(saveTimer);clearTimeout(retryTimer);const store=await M.Store.open(project,monthlyHooks());await claimOwner('work-journal:'+store.manifest.datasetId);
 const previous=monthly;monthly=store;try{
  const bundle=await store.load([C.today().slice(0,7)]);folder=project;pendingFolder=project;folderPath=parentName||'';dir=await project.getFileHandle(store.layout.manifest);needsPermission=false;saveError='';conflictPending=false;draftError='';monthlyReadError='';monthlyRejectedDraft=null;monthlyMergeConflict=null;monthlyUpdateProblem=null;monthlyUpdateNotified='';dirty=false;auxState=newAuxState();monthlyAdopt(bundle);
  cacheKey='work-journal:monthly:'+data.datasetId;undoStack=[];redoStack=[];selection={col:null,ids:[],anchor:null};now=C.today();viewMode='month';viewMonth=now.slice(0,7);viewYear=now.slice(0,4);yearsOpen=new Set([viewYear]);expanded=new Set([viewMonth]);
  let draft;try{draft=await idbGet(cacheKey);}catch{}
  try{const emergency=JSON.parse(localStorage.getItem(cacheKey+':emergency')||'null');if(emergency?.pending&&(!draft||emergency.modifiedAt>(draft.modifiedAt||0)))draft=emergency;}catch{}
  if(draft?.pending&&!readOnly){
   try{await monthlyRestoreDraft(draft,bundle);}catch(e){monthlyRejectedDraft=draft;saveError=storageT('storage.theDraftOrItsBaselineIsInvalidItDetail',"草稿结构或基准异常，已原样保留，禁止自动覆盖。请导出恢复草稿后核对：{detail}",{detail:e.message});monthlyReadError=saveError;conflictPending=true;}
   if(!monthlyLoaded.has(viewMonth)){viewMonth=[...monthlyLoaded][0]||viewMonth;viewYear=viewMonth.slice(0,4);}
  }
  // The folder is loaded: retire the previous connection's banner before issuing any new warnings below.
  $('notice').hidden=true;
  if(pickedFolder){pickerStart=pickedFolder;pickedFolder=null;}
  try{await saveBinding({handle:project,start:pickerStart,parentName:folderPath,datasetId:data.datasetId});}catch{notice(storageMessage('storage.theBrowserDidNotRememberThisFolderSelect',"浏览器未记住目录，下次需要重新选择。"));}
  closeDialog();renderAll();if(readOnly)notice(storageMessage('storage.anotherWindowIsEditingThisWindowIsRead',"另一窗口正在编辑，当前只读；切换月份时读取正式文件。"),'normal',null);
  else if(saveError)showMonthlyIssues();else{if(anyDirty())scheduleSave();maybeAutoStart();}
  if(!readOnly&&!storageError())await monthlyCheckUpdates();
  if(store.index.calcVersion!==M.CALC&&!readOnly){notice(storageMessage('storage.theStatisticsVersionHasChangedChooseRebuildStatistics',"统计计算版本已更新，请在数据文件中选择“重建统计”。"),'warning','storage',storageMessage('storage.rebuildStatistics',"重建统计"));}
 }catch(e){monthly=previous;throw e;}
}
async function autoMigrateMonthly({invalidDraft=false}={}){
 if(monthly||!dir||readOnly||monthlyBusy||needsPermission)return;
 if(invalidDraft||storageError())return; // Leave recovery/conflict handling to the user.
 try{await migrateMonthly();}
 catch(e){
  if(await M.Store.exists(folder).catch(()=>false)){saveError=storageT('storage.theNewDataWasCreatedReconnectToFinishDetail',"新版数据已生成，请重新连接完成读取：{detail}",{detail:e.message});needsPermission=true;}
  notice(storageMessage('storage.legacyConversionIncompleteDetail','旧数据自动整理未完成：{detail}。原文件保留；处理问题后重新连接即可。',{detail:e.message}),'error','connect',storageMessage('storage.reconnect',"重新连接"));updateStatus();
 }
}
async function migrateMonthly(){
 if(monthly||!guard())return;
 const release=monthlyHold();
 try{
  await waitSaving();if(anyDirty())await flush();if(anyDirty()||storageError())throw Error(storageT('storage.finishSavingTheLegacyDataFirst',"请先完成旧格式保存"));
  storageLabel($('saveText'),'storage.convertingLegacyData',"正在整理旧数据…");
  const sourceTexts={};for(const name of [MAIN,...Object.values(AUX_FILES)])sourceTexts[name]=await transactionText(folder,name);
  const disk=C.validate(JSON.parse(sourceTexts[MAIN]));if(C.token(disk)!==baseToken||C.content(disk)!==C.content(data))throw Error(storageT('storage.theLegacyRecordsChangedReloadThemFirst',"旧记录文件已变化，请先重新读取"));
  for(const key of Object.keys(AUX_FILES)){const value=sourceTexts[AUX_FILES[key]]===null?emptyAux(key):parseAux(key,sourceTexts[AUX_FILES[key]]);if(JSON.stringify(value)!==JSON.stringify(auxValue(key)))throw Error(AUX_FILES[key]+storageT('storage.changedReloadItFirst'," 已变化，请先重新读取"));}
  const original={data:C.clone(data),hours:parseHours(JSON.stringify(hours)),calendar:C.clone(calendar),catalog:C.clone(catalog)},fingerprint=JSON.stringify(original);
  const beforeCommit=async()=>{
   for(const [name,text]of Object.entries(sourceTexts))if(await transactionText(folder,name)!==text)throw Error(storageT('storage.duringConversion',"整理期间 ")+name+storageT('storage.changedCloseOtherEditingPagesAndRetry'," 被修改，请关闭其他编辑页面后重试"));
   if(anyDirty()||fingerprint!==JSON.stringify({data,hours:parseHours(JSON.stringify(hours)),calendar,catalog}))throw Error(storageT('storage.theDraftChangedDuringConversionEditsWerePreserved',"整理期间草稿发生变化，已保留修改，请重新连接"));
  };
  await saveRestorePoint(await (await dir.getFile()).text());
  await M.Store.migrate(folder,original,monthlyHooks(),{layout:folder.name==='daymark-data'?'en':'legacy',progress:monthlyProgress,beforeCommit});
  release();await activateMonthly(folder,folderPath);notify(storageMessage('storage.legacyDataWasConvertedOriginalFilesAndRestore',"旧数据已自动整理完成，原文件与恢复点已保留"));
 }finally{release();}
}
async function monthlyPersistDraft(){
 clearTimeout(monthlyDraftTimer);monthlyDraftTimer=null;if(!monthly||readOnly||!dir||monthlyRejectedDraft)return;const key=cacheKey,sequence=++monthlyDraftSequence;
 const payload={version:2,sequence,revision:data.revision,pending:anyDirty(),modifiedAt:Date.now(),bundle:anyDirty()?monthlyBundle():null,base:anyDirty()?monthlyBaseBundle:null};
 const job=monthlyDraftQueue.catch(()=>{}).then(()=>idbSet(key,payload));monthlyDraftQueue=job;
 try{await job;if(sequence===monthlyDraftSequence){monthlyDraftSavedSequence=sequence;draftError='';if(!payload.pending&&!anyDirty())try{localStorage.removeItem(key+':emergency');}catch{}updateStatus();}}catch(e){draftError=storageT('storage.monthlyDraftWasNotSavedDetail',"月度草稿未保存：{detail}",{detail:e.message});updateStatus();}
}
function monthlyEmergencyCache(){if(!monthly||readOnly||monthlyRejectedDraft||!anyDirty())return;try{const text=JSON.stringify({version:2,revision:data.revision,pending:true,modifiedAt:Date.now(),bundle:monthlyBundle(),base:monthlyBaseBundle});if(text.length<=1024*1024)localStorage.setItem(cacheKey+':emergency',text);}catch{}void monthlyPersistDraft();}
function monthlyCache(){if(readOnly||monthlyRejectedDraft)return;monthlyDraftSequence++;clearTimeout(monthlyDraftTimer);monthlyDraftTimer=setTimeout(()=>void monthlyPersistDraft(),180);updateStatus();}
async function flushMonthly(){
 clearTimeout(saveTimer);clearTimeout(autoEndTimer);if(!anyDirty()||saving||storageLoading||readOnly||needsPermission||monthlyRejectedDraft||storageError())return;
 const release=monthlyHold();saving=true;savingVisible=true;
 try{
  updateStatus();
  for(let attempt=0;attempt<3;attempt++){
   await monthlyRefreshDisk();if(!anyDirty()){await monthlyPersistDraft();break;}
   const snapshot=monthlyBundle(),version=changeNumber,versions=Object.fromEntries(Object.entries(auxState).map(([k,s])=>[k,s.version]));
   if(snapshot.data.revision!==monthly.manifest.revision)throw Object.assign(Error(storageT('storage.thisDraftIsBasedOnAnOlderFile',"当前草稿基于旧文件版本，禁止覆盖新文件。请先导出草稿，再重新读取文件版本。")),{code:'CONFLICT'});
   try{await monthly.save(snapshot);}catch(e){if(e.code==='CONFLICT'&&attempt<2)continue;throw e;}
   const meta=monthly.manifest.metadata;if(meta.externalUpdates)data.externalUpdates=C.clone(meta.externalUpdates);data.revision=meta.revision;data.commitId=meta.commitId;data.updatedAt=meta.updatedAt;monthlyBaseBundle=C.clone(snapshot);if(meta.externalUpdates)monthlyBaseBundle.data.externalUpdates=C.clone(meta.externalUpdates);Object.assign(monthlyBaseBundle.data,{revision:meta.revision,commitId:meta.commitId,updatedAt:meta.updatedAt});baseToken=String(monthly.manifest.revision);dirty=changeNumber!==version;for(const [k,s]of Object.entries(auxState)){s.dirty=s.version!==versions[k];s.error='';}lastSavedAt=monthly.manifest.updatedAt;monthlyEpoch++;retryCount=0;await monthlyPersistDraft();try{syncChannel?.postMessage({monthlyCommit:true,datasetId:data.datasetId,revision:monthly.manifest.revision});}catch{}break;
  }
 }catch(e){const err=S.friendly(e);saveError=err.message;conflictPending=err.code==='CONFLICT';needsPermission=err.code==='PERMISSION';await monthlyPersistDraft();notice(storageMessage('storage.monthlySaveDidNotFinishDetail',"按月保存未完成：{detail}",{detail:err.message}),'error','storage',storageMessage('storage.resolveSaveIssues',"处理保存问题"));}
 finally{saving=false;savingVisible=false;release();updateStatus();if(anyDirty()&&!storageError())scheduleSave();}
}
function showMonthlyIssues(){
 if(monthlyMergeConflict)return showMonthlyMergeConflict();
 const buttons=[{text:storageMessage('storage.close',"关闭"),action:closeDialog},{text:storageMessage('storage.exportFullRecoveryDraft',"导出完整恢复草稿"),action:exportRecovery},{text:storageMessage('storage.retryAutomaticMerge',"重新尝试自动合并"),action:async()=>{if(monthlyRejectedDraft||!monthlyBaseBundle)throw Error(storageT('storage.theDraftHasNoReliableBaselineOrHas',"草稿没有可靠基准或结构异常，请导出后核对"));saveError='';conflictPending=false;closeDialog();await monthlyCheckUpdates();if(storageError())showMonthlyIssues();}},{text:storageMessage('storage.retrySave',"重试保存"),primary:true,action:async()=>{await S.requirePermission(folder,true);needsPermission=false;monthlyReadError='';if(conflictPending)throw Error(storageT('storage.forAVersionConflictExportTheDraftBefore',"版本冲突时请先导出草稿，再选择重新读取文件版本。"));saveError='';await flush();if(!storageError())closeDialog();}},{text:storageMessage('storage.reloadSavedVersion',"重新读取文件版本"),action:()=>confirmation(storageMessage('storage.reloadSavedVersion',"重新读取文件版本"),storageMessage('storage.thisDiscardsTheCurrentInMemoryDraftExport',"将放弃当前内存草稿。请先导出恢复草稿。"),async()=>{if(readOnly){await activateMonthly(folder,folderPath);return;}clearTimeout(monthlyDraftTimer);await monthlyDraftQueue.catch(()=>{});await idbSet(cacheKey,{version:2,pending:false,modifiedAt:Date.now()});try{localStorage.removeItem(cacheKey+':emergency');}catch{}saveError='';dirty=false;auxState=newAuxState();await activateMonthly(folder,folderPath);})},{text:storageMessage('storage.history',"历史版本"),action:showMonthlyHistory}];
 openDialog(storageMessage('storage.monthlyDataSaveAndRecovery',"月度数据保存与恢复"),'',`<div class="warning-box">${storageError()||monthlyReadError?esc(storageError()||monthlyReadError):storageH('storage.retrySavingExportTheDraftOrReloadThe','可重试保存、导出草稿，或重新读取正式文件。')}</div><p class="field-note">${storageH('storage.committedManifestsReferenceOnlyCompleteVerifiedVersionsDo',"已提交的系统清单只引用完整、校验通过的版本。不要手动混合新旧 JSON。旧格式数据仅作为迁移前保留副本。")}</p>`,buttons);
}
function showMonthlyStatus(){
 openDialog(storageMessage('storage.dataAndSaving',"数据与保存"),'',`<div class="file-current"><div class="storage-row"><span>${storageH('storage.saveLocation',"保存位置")}</span><button type="button" class="text-button" data-storage="folder">${storageH('storage.change',"更换…")}</button></div><strong>${esc(folderLabel())}</strong></div><div class="storage-row"><span>${storageH('storage.saveStatus',"保存状态")}</span><strong>${esc($('saveText').textContent)}</strong></div><div class="storage-row"><span>${storageH('storage.history',"历史版本")}</span><button type="button" class="text-button" data-storage="history">${storageH('storage.viewHistory',"查看历史版本")}</button></div>${backupControls()}<div class="storage-row" id="storagePending" hidden><span id="storagePendingText">${storageH('storage.pendingUpdates',"待处理更新")}</span><button type="button" class="text-button" data-storage="updates">${storageH('storage.view',"查看")}</button></div><details class="storage-details"><summary>${storageH('storage.moreSettingsAndMaintenance',"更多设置与维护")}</summary><div class="storage-row"><span>${storageH('storage.recordStartDate',"记录起始日")}</span><button type="button" class="text-button" data-storage="start">${esc(data.startDate)} · ${storageH('storage.edit',"修改")}</button></div><div class="storage-row"><span>${storageH('storage.cleanUnreferencedVersionsWithoutDeletingHistoricalSnapshots',"清理未引用版本，不删除历史快照")}</span><button type="button" class="text-button" data-storage="clean">${storageH('storage.cleanIntermediateFiles',"整理中间文件")}</button></div><div class="storage-row"><span>${storageH('storage.forIncorrectStatisticsOriginalRecordsAreNotChanged',"统计异常时使用，不改原始记录")}</span><button type="button" class="text-button" data-storage="reindex">${storageH('storage.rebuildStatistics',"重建统计")}</button></div>${maintenanceControls()}<details class="storage-details"><summary>${storageH('storage.storageInformation',"存储说明")}</summary><p class="field-note">${storageH('storage.dataIsSavedByMonthPastMonthsLoad',"按月保存，历史月份按需加载。{manifest} 引用月份、配置和统计索引；浏览器 IndexedDB 仅用于恢复草稿。旧格式文件为迁移前副本，不再更新。每 10 次提交自动整理未引用中间版本，历史快照不自动删除。",{manifest:monthly.layout.manifest})}</p></details></details><p class="field-note">${storageH('storage.whenBackingUpOrMovingIncludeTheEntire',"备份或移动时，请携带整个数据目录。")}</p>`,[{text:storageMessage('storage.done',"完成"),primary:true,action:closeDialog}],'connection');
 attachBackupActions();
 const pending=$('storagePending');
 const actions={folder:showFileSetup,history:showMonthlyHistory,start:editRecordStart,updates:()=>{closeDialog();showMonthlyUpdates();},clean:async()=>{if(!guard())return;await monthlyBeforeSwitch();const preview=await monthly.collectGarbage();confirmation(storageMessage('storage.cleanIntermediateVersions',"整理中间版本"),storageMessage('storage.cleanApproximatelyFilesFilesSizeMbNotReferenced',"预计清理 {files} 个未被当前版本及任何历史快照引用的文件，约 {size} MB。不会删除历史快照或旧格式备份。",{files:preview.files,size:(preview.bytes/1024/1024).toFixed(2)}),()=>monthlyTask(async()=>{await monthlyBeforeSwitch({nested:true});await monthly.collectGarbage({dryRun:false});},()=>{closeDialog();notify(storageMessage('storage.unreferencedIntermediateVersionsWereCleanedUp',"已整理未引用的中间版本"));}));},reindex:()=>{if(!guard())return;confirmation(storageMessage('storage.rebuildStatistics',"重建统计"),storageMessage('storage.rebuildStatisticsFromOriginalClockEntriesAndSaved',"将依据原始打卡和已保存规则重建统计索引，不修改原始记录。正常使用无需执行。"),()=>monthlyTask(async()=>{await monthlyBeforeSwitch({nested:true});await monthly.save(monthlyBundle(),{forceReindex:true,progress:monthlyProgress});monthlyAdopt(await monthly.load([...monthlyLoaded]));monthlyEpoch++;},()=>{closeDialog();renderAll();notify(storageMessage('storage.allMonthsWereVerifiedAndStatisticsRebuilt',"已校验各月份并重建统计"));}));}};
 $('dialogBody').onclick=e=>{const action=e.target.closest('[data-storage]')?.dataset.storage;if(actions[action])Promise.resolve().then(actions[action]).catch(e=>notify(storageMessage('storage.theOperationDidNotFinishDetail',"操作未完成：{detail}",{detail:e.message})));};
 void (async()=>{try{let count=0;const d=await monthlyOptionalDir(monthlyUpdateDir());if(d)for await(const [name,h]of d.entries()){if(h.kind==='file'&&/^[-a-zA-Z0-9]{8,80}\.json$/.test(name)&&!await monthlyHasReceipt(name.slice(0,-5)))count++;}if(!pending.isConnected)return;pending.hidden=!count&&!monthlyUpdateProblem;if(!pending.hidden){if(monthlyUpdateProblem)storageLabel($('storagePendingText'),'storage.reportUpdatesNeedReview','日报更新需要核对');else storageLabel($('storagePendingText'),'storage.pendingUpdatesCount','待处理更新 {count} 项',{count});}}catch(e){if(pending.isConnected){pending.hidden=false;storageLabel($('storagePendingText'),'storage.updateChecksAreUnavailableCheckFilePermissions',"更新检查暂不可用，请检查文件权限");}}})();
}
async function showMonthlyHistory(){
 const list=await monthly.history();openDialog(storageMessage('storage.historyMonthlyStorage',"历史版本 · 按月存储"),storageMessage('storage.completeLogicalSnapshots',"完整逻辑快照"),`<p class="field-note">${storageH('storage.eachManifestReferencesAllMonthsAndConfigurationAt',"每份清单引用当时的全部月份和配置；未修改月份复用原版本。迁移前旧历史仍保留在原目录，可用旧版 HTML 和完整备份回滚。")}</p><div class="history-list" style="max-height:50vh">${list.map((v,i)=>`<div class="assist-history"><button class="history-item" data-monthly-restore="${i}"><span>${esc(fmtStamp(v.createdAt))}</span><span>${v.kind==='migration'?storageH('storage.initialMigrationSnapshot',"迁移初始版本"):v.kind==='restore'?storageH('storage.beforeRestore',"恢复前"):storageH('storage.beforeTheFirstDailySave',"每日首次保存前")}</span></button><button class="button" data-compare="${i}">${ah('compare')}</button></div>`).join('')||`<p>${storageH('storage.noHistoricalVersionsYet',"暂无历史版本")}</p>`}</div>`,[{text:storageMessage('storage.close',"关闭"),action:closeDialog}]);
 $('dialogBody').onclick=e=>{const compare=e.target.closest('[data-compare]');if(compare){void showSnapshotDiff(list[+compare.dataset.compare]);return;}const b=e.target.closest('[data-monthly-restore]');if(!b)return;if(!guard())return;const v=list[+b.dataset.monthlyRestore];confirmation(storageMessage('storage.restoreCompleteHistoricalVersion',"恢复整套历史版本"),storageMessage('storage.theCurrentStateIsSavedFirstThenEvery',"会先保存当前状态，再校验历史版本引用的所有文件；任一文件缺失则停止恢复。"),()=>monthlyTask(async()=>{await monthlyBeforeSwitch({nested:true});await monthly.restore(v);await activateMonthly(folder,folderPath);}), storageMessage('storage.restore',"恢复"));};
}
let monthlyHourMemo=null;
function monthlyEntries(){
 const key=[monthlyEpoch,changeNumber,auxState.hours.version,auxState.calendar.version,Math.floor(Date.now()/30000)].join(':');if(monthlyHourMemo?.key===key)return monthlyHourMemo.entries;
 const recalculate=dirty||auxState.hours.dirty||auxState.calendar.dirty;
 const map=new Map();for(const [month,item]of Object.entries(monthly.index.months))if(!recalculate||!monthlyLoaded.has(month))for(const e of item.stats.entries)map.set(e.date,e);
 if(recalculate){for(const d of Object.keys(hours.records))if(hours.records[d]?.start||hours.records[d]?.end)map.set(d,baseHourEntry(d));}
 else if(hours.records[now]?.start||hours.records[now]?.end)map.set(now,baseHourEntry(now));
 const entries=[...map.values()];monthlyHourMemo={key,entries};return entries;
}
const originalAllHourEntries=allHourEntries;allHourEntries=()=>monthly&&!monthlyDeriving?monthlyEntries():originalAllHourEntries();
hourEntry=date=>monthly&&!monthlyDeriving&&!monthlyLoaded.has(date.slice(0,7))?(monthly.index.months[date.slice(0,7)]?.stats.entries.find(e=>e.date===date)||baseHourEntry(date)):baseHourEntry(date);
const originalSumRange=sumRange;sumRange=(start,end,options={})=>{if(!monthly||monthlyDeriving)return originalSumRange(start,end,options);let total=0,ot=0;for(const e of monthlyEntries())if(e.date>=start&&e.date<=end&&e.worked!=null&&(!e.live||options.live)){total=addH(total,e.worked);ot=addH(ot,e.ot);}return {total,ot};};
actualWorkStats=month=>{if(!monthly||monthlyDeriving||monthlyLoaded.has(month))return baseActualStats(month);const dates=(monthly.index.months[month]?.stats.actualDates||[]).filter(d=>d<=now);return {dates,days:dates.length,live:false};};
monthStats=month=>{if(!monthly||monthlyDeriving||monthlyLoaded.has(month))return baseMonthStats(month);const s=monthly.index.months[month]?.stats;return {days:s?.days||0,projects:s?.projects||0};};
overtimeDays=prefix=>{if(!monthly||monthlyDeriving)return baseOvertimeDays(prefix);let n=0;for(const m of monthlyMonths())if(m.startsWith(prefix.replace(/-$/,'')))n+=monthlyLoaded.has(m)?baseOvertimeDays(m):monthly.index.months[m]?.stats.overtimeDays||0;return n;};
allProjects=()=>monthly&&!monthlyDeriving?[...new Set([...baseAllProjects(),...Object.entries(monthly.index.months).filter(([m])=>!monthlyLoaded.has(m)).flatMap(([,v])=>Object.keys(v.projects))])].sort((a,b)=>a.localeCompare(b,'zh-CN')):baseAllProjects();
projectFacts=name=>{if(!monthly||monthlyDeriving)return baseProjectFacts(name);const live=baseProjectFacts(name),dates=new Set(live.dates);for(const [m,v]of Object.entries(monthly.index.months))if(!monthlyLoaded.has(m))for(const date of Object.hasOwn(v.projects,name)?v.projects[name]:[])dates.add(date);const sorted=[...dates].sort();return {...live,dates:sorted,count:sorted.length,first:sorted[0]||'',last:sorted.at(-1)||''};};
const originalMonths=months;months=year=>monthly&&!monthlyDeriving?[...new Set([...originalMonths(year),...monthly.months().filter(m=>m.startsWith(year+'-'))])].sort():originalMonths(year);
const originalArchiveYears=C.archiveYears;C.archiveYears=(d,today)=>{const years=originalArchiveYears(d,today);return monthly&&!monthlyDeriving&&d===data?[...new Set([...years,...monthly.months().map(m=>m.slice(0,4))])].sort().reverse():years;};
function monthlyUndoBudget(){
 let bytes=0;
 for(const stack of [undoStack,redoStack])for(const entry of stack){
  entry._bytes??=JSON.stringify(entry).length*2; // Older in-memory steps only.
  bytes+=entry._bytes;
 }
 // Each stack grows at its newest end. Never remove a step from the middle.
 while(bytes>MONTHLY_UNDO_BUDGET&&undoStack.length+redoStack.length>1){
  const undoAge=undoStack[0]?undoStack[0]._sequence||0:Infinity;
  const redoAge=redoStack[0]?redoStack[0]._sequence||0:Infinity;
  const oldest=undoAge<=redoAge?undoStack:redoStack;
  bytes-=oldest.shift()._bytes;
 }
 if(bytes>MONTHLY_UNDO_BUDGET&&undoStack.length){
  notify(storageMessage('storage.thisOperationIsLargeOnlyTheLatestUndo',"本次操作较大，仅保留最近一步撤销"));
  return true;
 }
}
async function monthlySearchStart(){
 const query=$('search').value,project=$('projectFilter').value,key=JSON.stringify([query,project,monthlyEpoch,changeNumber]);if(monthlySearch?.key===key)return;
 monthlySearchAbort?.abort();const controller=new AbortController();monthlySearchAbort=controller;const state={key,rows:[],done:false,error:'',progress:0,total:monthly.months().length};monthlySearch=state;
 const cancelled=()=>controller.signal.aborted||monthlySearch!==state||!isFiltering()||viewMode==='hours';
 try{await monthlyBeforeSwitch();const terms=searchTerms(query);for(const month of monthly.months()){
   if(cancelled())return;const rows=monthlyLoaded.has(month)?data.records.filter(r=>r.date.startsWith(month+'-')):(await monthly.month(month)).records;if(cancelled())return;
   for(const r of rows){if(!r.work.trim()&&!r.project.trim())continue;if(project&&r.project.trim()!==project)continue;const hay=(r.work+'\n'+r.project).toLocaleLowerCase();if(terms.every(t=>hay.includes(t)))state.rows.push(r);}
   state.progress++;renderView();await new Promise(r=>setTimeout(r,0));
  }if(cancelled())return;state.rows.sort((a,b)=>C.compare(b,a));state.done=true;renderView();
 }catch(e){if(cancelled())return;state.error=e.message;state.done=true;renderView();}
}
const originalFilteredRows=filteredRows;filteredRows=()=>monthly&&!monthlyDeriving&&monthlySearch?monthlySearch.rows:originalFilteredRows();
// Capture result navigation before the old synchronous dispatcher tries an unloaded ID.
$('recordsView').addEventListener('click',e=>{if(!monthly)return;const result=e.target.closest('[data-action="result"]');if(result&&monthlySearch){const row=monthlySearch.rows.find(r=>r.id===result.dataset.row);if(row){e.stopImmediatePropagation();monthlySearchAbort?.abort();$('search').value='';$('projectFilter').value='';navigate(row.date,row.id);}}},true);
const originalRenderRecords=renderRecords;
renderRecords=()=>{
 if(!monthly||monthlyDeriving)return originalRenderRecords();
 if(isFiltering()&&viewMode!=='hours'){
  const key=JSON.stringify([$('search').value,$('projectFilter').value,monthlyEpoch,changeNumber]);if(monthlySearch?.key!==key){void monthlySearchStart();}
  originalRenderRecords();const s=monthlySearch;if(s){if(s.error)storageLabel($('viewDescription'),'storage.searchFailedDetail','搜索未完成：{detail}',{detail:s.error});else if(s.done)storageLabel($('viewDescription'),'storage.allMonthsSearchedFoundCountRecords','已搜索全部月份，找到 {count} 条',{count:s.rows.length});else storageLabel($('viewDescription'),'storage.searchingDoneTotalMonthsFoundCountRecordsSwitch','搜索中 {done}/{total} 个月，已找到 {count} 条（切换视图可取消）',{done:s.progress,total:s.total,count:s.rows.length});}return;
 }
 if(monthlySearch){monthlySearchAbort?.abort();monthlySearch=null;}
 if(monthlyTrimPending)monthlyScheduleTrim();
 const scope=monthlyScopeForView();if(monthlyNeed(scope,()=>renderAll())){$('recordsView').innerHTML=`<div class="empty">${storageH('storage.loadingMonthsOnDemandPleaseWait',"正在按需读取月份，请稍候…")}</div>`;return;}
 originalRenderRecords();
};
const originalRenderMonth=renderMonth;renderMonth=m=>monthly&&!monthlyLoaded.has(m)?`<div class="empty">${storageH('storage.thisMonthIsNotLoadedYetExpandIt',"该月尚未加载，展开后按需读取。")}</div>`:originalRenderMonth(m);
// Operations whose synchronous implementation requires complete records explicitly
// load their scope first. Release temporary months after the operation settles.
// Freeze only the downloaded artifact's explicit locale argument. Deferred dialogs,
// notifications and rename/remove UI must continue using the user's current language.
function wrapAll(name,fn){
 return function(...args){
  if((name==='exportAll'||name==='projectsExport')&&args[0]==null)args[0]=globalThis.WorklogLocale?.getLanguage();
  if(!monthly)return fn(...args);
  const invoke=()=>{try{return fn(...args);}finally{monthlyScheduleTrim();}};
  if(!monthlyNeedAll(invoke))return invoke();
 };
}
exportAllWorkExcel=wrapAll('exportAll',exportAllWorkExcel);exportProjects=wrapAll('projectsExport',exportProjects);renameProject=wrapAll('rename',renameProject);removeProject=wrapAll('removeProject',removeProject);
const originalPasteText=pasteText;
const pasteAll=wrapAll('paste',(text,saved)=>{selection=saved;return originalPasteText(text);});
pasteText=text=>monthly?pasteAll(text,C.clone(selection)):originalPasteText(text);
const originalRenderAll=renderAll;renderAll=()=>{originalRenderAll();if(monthly&&viewMode==='year'&&!isFiltering()){const items=months(viewYear).map(m=>monthlyLoaded.has(m)?{records:C.useful(data).filter(r=>r.date.startsWith(m)).length}:monthly.index.months[m]?.stats||{records:0});const count=items.reduce((n,s)=>n+s.records,0);storageLabel($('headingSub'),'storage.countRecords12MonthsClickADateTo',"{count} 条记录 · 12 个月份 · 点击日期定位记录",{count});}};

$('search').addEventListener('keydown',e=>{if(e.key==='Escape'&&monthlySearchAbort){monthlySearchAbort.abort();$('search').value='';monthlySearch=null;renderAll();}});
let monthlyTrimTimer=null,monthlyTrimPending=false;
function monthlyCanTrim(){
 return monthly&&!monthlyReadError&&!storageLoading&&!storageError()&&!saving&&!anyDirty()&&!$('dialog').open&&!inlineEdit&&!projectRichEditor&&!isFiltering();
}
function monthlyScheduleTrim(){
 clearTimeout(monthlyTrimTimer);
 monthlyTrimTimer=setTimeout(()=>{
  // Retry on the last hold release (including autosave), dialog close or next render.
  monthlyTrimPending=!!monthly;
  if(monthlyBusy||!monthlyCanTrim())return;
  monthlyTrimPending=false;
  const scope=monthly.closure([...monthlyScopeForView(),now.slice(0,7)]);
  if([...monthlyLoaded].some(m=>!scope.includes(m)))void monthlyTask(()=>monthlySwitch(scope,{preserveSelection:true,trim:true}),()=>{if(monthlyCanTrim())renderAll();});
 },0);
}
const originalCloseDialog=closeDialog;closeDialog=()=>{originalCloseDialog();monthlyScheduleTrim();};
