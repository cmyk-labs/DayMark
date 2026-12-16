/* Same lexical scope as the main controller. External writers only publish requests. */
const WS=WorklogSync;
function monthlyUpdateDir(){return monthly.layout.inbox;}
function monthlyReceiptDir(){return monthly.layout.receipts;}
let monthlyBaseBundle=null,monthlyRejectedDraft=null,monthlyMergeConflict=null,monthlyUpdateBusy=false,monthlyUpdateProblem=null,monthlyUpdateNotified='';
function monthlyValidateBundle(b){
 if(!b||b.data?.datasetId!==monthly.manifest.datasetId||!Array.isArray(b.loaded)||b.loaded.some(m=>!C.validMonth(m)))throw Error(storageT('storage.invalidDraftBaselineIdentityOrScope',"草稿基准身份或范围无效"));
 C.validate(b.data);if(b.data.records.some(r=>!b.loaded.includes(r.date.slice(0,7))||(r.workRich&&!R.valid(r.workRich,r.work))))throw Error(storageT('storage.draftRecordsAreOutsideTheLoadedScopeOr',"草稿记录超出已加载范围或富文本无效"));
 if(Object.keys(b.hours?.records||{}).some(d=>!b.loaded.includes(d.slice(0,7))))throw Error(storageT('storage.draftHoursAreOutsideTheLoadedScope',"草稿工时超出已加载范围"));
 parseHours(JSON.stringify(b.hours));monthlyHooks().validateConfig({settings:b.hours.settings,calendar:b.calendar,catalog:b.catalog});
}
function monthlySetDirtyFromBase(){
 dirty=!WS.equal(WS.content(monthlyBundle()),WS.content(monthlyBaseBundle));changeNumber++;
 for(const s of Object.values(auxState)){s.dirty=dirty;s.version++;s.error='';}monthlyEpoch++;
}
function monthlyRebaseUndo(base,remote){
 let removed=0;const rebase=stack=>stack.flatMap(e=>{
  if(!WS.equal([...(e.loaded||[])].sort(),[...base.loaded].sort())){removed++;return [];}
  try{const local={data:e.data,hours:JSON.parse(e.hours),calendar:JSON.parse(e.calendar),catalog:JSON.parse(e.catalog),loaded:e.loaded},r=WS.merge(base,local,remote);
   if(r.conflicts.length){removed++;return [];}if(remote.data.externalUpdates)r.bundle.data.externalUpdates=C.clone(remote.data.externalUpdates);else delete r.bundle.data.externalUpdates;monthlyValidateBundle(r.bundle);return [{...e,data:r.bundle.data,hours:JSON.stringify(r.bundle.hours),calendar:JSON.stringify(r.bundle.calendar),marks:JSON.stringify(r.bundle.calendar.marks),catalog:JSON.stringify(r.bundle.catalog),loaded:r.bundle.loaded}];
  }catch{removed++;return [];}
 });undoStack=rebase(undoStack);redoStack=rebase(redoStack);
 if(removed)notify(storageMessage('storage.externalChangesWereSyncedOverlappingOrOutOf',"已同步外部修改；重叠或跨范围的旧撤销步骤已失效，其他撤销保留。"));
}
async function monthlyRestoreDraft(draft,disk){
 const b=draft.bundle;monthlyValidateBundle(b);
 let base=draft.base;
 if(draft.revision!==b.data.revision)base=null;
 else if(!base&&draft.revision===monthly.manifest.revision)base=await monthly.load(b.loaded);
 else if(!base){
  // Older clients did not include a base. A retained historical manifest can prove it.
  const history=(await monthly.history()).find(h=>h.manifest.revision===draft.revision);
  if(history){const m=history.manifest;
   // Use Store.open on a read-only manifest overlay so all original hashes are checked.
   const overlay={getFileHandle:async(name,opts)=>name===monthly.layout.manifest?{getFile:async()=>new Blob([JSON.stringify(m)])}:folder.getFileHandle(name,opts),getDirectoryHandle:(...args)=>folder.getDirectoryHandle(...args)};
   base=await (await M.Store.open(overlay,monthlyHooks())).load(b.loaded);
  }
 }
 if(!base){monthlyAdopt(b,null);saveError=storageT('storage.thisOlderDraftHasNoVerifiableBaselineAnd',"旧草稿缺少可验证的原始基准，不能自动合并。请导出草稿后重新读取文件版本。");conflictPending=true;dirty=true;for(const s of Object.values(auxState)){s.dirty=true;s.version++;}return;}
 monthlyValidateBundle(base);if(base.data.revision!==draft.revision||!WS.equal([...base.loaded].sort(),[...b.loaded].sort()))throw Error(storageT('storage.draftBaselineVersionOrScopeDiffers',"草稿基准版本或范围不一致"));
 const remote=await monthly.load(b.loaded),r=WS.merge(base,b,remote);
 if(r.conflicts.length){monthlyAdopt(b,base);dirty=true;for(const s of Object.values(auxState)){s.dirty=true;s.version++;}monthlyMergeConflict={base,local:b,remote,store:monthly,conflicts:r.conflicts};saveError=storageT('storage.theDraftAndSavedFilesChangedTheSame',"草稿与文件修改了相同内容，请核对具体冲突；其他修改可自动保留。");conflictPending=true;return;}
 monthlyValidateBundle(r.bundle);monthlyAdopt(r.bundle,remote);monthlySetDirtyFromBase();await monthlyPersistDraft();
}
async function monthlyRefreshDisk(){
 await M.detectLayout(folder);const text=await M.readText(folder,monthly.layout.manifest);if(text===monthly.text)return false;
 if(inlineEdit||projectRichEditor)throw Object.assign(Error(storageT('storage.filesWereUpdatedFinishTheCurrentEditBefore',"文件已更新，请先结束当前编辑，再自动合并。")),{code:'CONFLICT'});
 if(!monthlyBaseBundle)throw Object.assign(Error(storageT('storage.thisOlderDraftHasNoBaselineExportIt',"旧草稿缺少原始基准，请先导出并核对。")),{code:'CONFLICT'});
 const latest=await M.Store.open(folder,monthlyHooks());if(latest.manifest.datasetId!==data.datasetId)throw Error(storageT('storage.theDatasetIdentityInThisFolderChanged',"目录中的数据身份已改变"));
 const local=monthlyBundle(),base=monthlyBaseBundle,remote=await latest.load([...monthlyLoaded]),r=WS.merge(base,local,remote);
 if(r.conflicts.length){monthlyMergeConflict={base,local,remote,store:latest,conflicts:r.conflicts};throw Object.assign(Error(storageT('storage.filesAndTheCurrentDraftChangedTheSame',"文件与当前草稿修改了相同内容，请核对具体冲突。")),{code:'CONFLICT'});}
 monthlyValidateBundle(r.bundle);monthlyRebaseUndo(base,remote);monthly=latest;monthlyAdopt(r.bundle,remote);monthlySetDirtyFromBase();return true;
}
function monthlyConflictHTML(conflicts){return `<p>${storageH('storage.resolveOnlyTheConflictsBelowUnrelatedChangesAre',"只处理下列冲突；其他互不重叠的修改会保留。正文及其富文本作为整体比较。")}</p><div style="max-height:45vh;overflow:auto">${conflicts.slice(0,100).map(c=>`<h4>${c.presentation?storageH(c.presentation.key,c.presentation.fallback,c.presentation.params):esc(c.path)}</h4><p>${storageH('storage.currentEdits',"当前编辑：")}</p><pre style="white-space:pre-wrap">${esc(JSON.stringify(c.local??null,null,2))}</pre><p>${storageH('storage.fileUpdateContent',"文件／更新内容：")}</p><pre style="white-space:pre-wrap">${esc(JSON.stringify(c.remote??null,null,2))}</pre>`).join('')}</div>`;}
function showMonthlyMergeConflict(){
 const c=monthlyMergeConflict;if(!c)return;
 openDialog(storageMessage('storage.reviewConflicts',"核对具体冲突"),storageMessage('storage.neitherVersionWasOverwritten',"未覆盖任何一方"),monthlyConflictHTML(c.conflicts),[{text:storageMessage('storage.reviewLater',"稍后处理"),action:closeDialog},{text:storageMessage('storage.exportFullRecoveryDraft',"导出完整恢复草稿"),action:exportRecovery},{text:storageMessage('storage.keepCurrentEditsAtConflicts',"冲突处保留当前编辑"),action:()=>monthlyResolveMerge('local')},{text:storageMessage('storage.useFileContentAtConflicts',"冲突处采用文件内容"),primary:true,action:()=>monthlyResolveMerge('remote')}]);
}
async function monthlyResolveMerge(choice){
 const c=monthlyMergeConflict;if(!c)return;if(readOnly||saving||monthlyBusy)throw Error(storageT('storage.savingOrReadOnlyPleaseWait',"正在保存或当前只读，请稍后"));
 const release=monthlyHold();try{
  await c.store.assertHead();if(await M.readText(folder,c.store.layout.manifest)!==c.store.text||!WS.equal(WS.content(monthlyBundle()),WS.content(c.local)))throw Error(storageT('storage.contentChangedAgainDuringReviewReopenTheFiles',"核对期间内容又发生变化，请重新打开文件核对，未覆盖任何内容。"));
  const r=WS.merge(c.base,c.local,c.remote,choice);monthlyValidateBundle(r.bundle);monthlyRebaseUndo(c.base,c.remote);monthly=c.store;monthlyAdopt(r.bundle,c.remote);monthlySetDirtyFromBase();monthlyMergeConflict=null;saveError='';conflictPending=false;closeDialog();await monthlyPersistDraft();await flushMonthly();renderAll();
 }finally{release();}
}
async function monthlyOptionalDir(name){try{return await folder.getDirectoryHandle(name);}catch(e){if(e.name==='NotFoundError')return null;throw e;}}
async function monthlyReceipt(q,receipt){
 const d=await folder.getDirectoryHandle(monthlyReceiptDir(),{create:true}),h=await d.getFileHandle(q.id+'.json',{create:true}),old=await (await h.getFile()).text();
 const text=JSON.stringify({version:1,datasetId:data.datasetId,id:q.id,committedRevision:monthly.manifest.revision,...receipt},null,2)+'\n';if(old){const x=JSON.parse(old);if(x.datasetId!==data.datasetId||x.digest!==receipt.digest)throw Error(storageT('storage.updateReceiptIdentityOrDigestDiffers',"更新回执身份或摘要不一致"));return;}
 let w;try{w=await h.createWritable({mode:'exclusive'});await w.write(text);await w.close();w=null;}finally{if(w)await w.abort();}
}
async function monthlyHasReceipt(id){const d=await monthlyOptionalDir(monthlyReceiptDir());if(!d)return false;try{const h=await d.getFileHandle(id+'.json'),x=JSON.parse(await (await h.getFile()).text());return x.datasetId===data.datasetId&&x.id===id&&['applied','skipped'].includes(x.status);}catch(e){if(e.name==='NotFoundError')return false;throw e;}}
async function monthlyApplyOne(q,text,decision){
 WS.validateRequest(q,data.datasetId);const digest=await M.digest(text),recorded=data.externalUpdates?.[q.id];
 if(recorded){if(recorded.digest!==digest)throw Error(storageT('storage.theUpdateIdIsReusedWithDifferentContent',"更新编号重复但内容不同"));await monthlyReceipt(q,recorded);return true;}
 if(await monthlyHasReceipt(q.id))return true; // Explicit history restoration must not replay old inbox entries.
 // Creation IDs are global, even when historical bodies are evicted. Scan without
 // adopting historical records into the editor; Store's small cache remains bounded.
 if(q.version===2&&decision!=='skip'){
  const created=new Set(q.changes.filter(c=>c.operation==='create').map(c=>c.rowId));
  if(created.size)for(const month of monthly.months())if(!monthlyLoaded.has(month)){
   if((await monthly.month(month)).records.some(r=>created.has(r.id)))throw Error(storageT('storage.theNewRecordIdIsAlreadyUsedIn',"新增记录标识已被其他月份使用，请核对后重新发布"));
  }
 }
 if(q.version===3&&decision!=='skip'){
  const names=new Set(allProjects());if(q.memberships.some(m=>!names.has(m.project)))throw Error(storageT('storage.aSpecifiedProjectWasDeletedOrRenamedReview',"指定项目已删除或重命名，请核对后重新发布分组更新"));
 }
 const before=monthlyBundle(),r=decision==='skip'?{bundle:before,conflicts:[]}:WS.applyRequest(before,q,decision==='incoming');
 if(r.conflicts.length){monthlyUpdateProblem={q,text,conflicts:r.conflicts};if(monthlyUpdateNotified!==q.id){monthlyUpdateNotified=q.id;notice(storageMessage('storage.aConfirmedUpdateConflictsWithCurrentContentOther',"有已确认更新与当前内容冲突，其他记录仍可正常使用。"),'warning','updates',storageMessage('storage.reviewUpdate',"核对更新"));}return false;}
 monthlyValidateBundle(r.bundle);const receipt={digest,status:decision==='skip'?'skipped':'applied',at:new Date().toISOString()};
 r.bundle.data.externalUpdates={...(r.bundle.data.externalUpdates||{}),[q.id]:receipt};
 // The receipt marker and content share the SAME manifest transaction. A crash before
 // the optional receipt file is written cannot replay the update after a later edit.
 const oldBase=monthlyBaseBundle;monthlyAdopt(r.bundle,oldBase);dirty=true;changeNumber++;await monthlyPersistDraft();await flushMonthly();
 if(storageError()||anyDirty())throw Error(storageError()||storageT('storage.theUpdateWasNotCommittedARecoveryDraft',"更新尚未提交，已保留恢复草稿"));
 monthlyRebaseUndo(before,monthlyBundle());await monthlyReceipt(q,receipt);monthlyUpdateProblem=null;monthlyUpdateNotified='';return true;
}
function showMonthlyUpdates(){
 const p=monthlyUpdateProblem;if(!p){void monthlyCheckUpdates();return;}
 openDialog(p.q.kind==='project-groups'?storageMessage('storage.reviewProjectGroupingUpdate',"核对项目分组更新"):storageMessage('storage.reviewReportUpdate',"核对日报更新"),storageMessage('storage.savingOtherRecordsIsNotAffected',"不影响其他记录保存"),monthlyConflictHTML(p.conflicts),[{text:storageMessage('storage.reviewLater',"稍后处理"),action:closeDialog},{text:storageMessage('storage.exportCurrentDraft',"导出当前草稿"),action:exportRecovery},{text:storageMessage('storage.keepCurrentContentAndSkipThisUpdate',"保留当前内容，跳过此更新"),action:()=>monthlyResolveUpdate('skip')},{text:storageMessage('storage.useConfirmedContentOverwriteConflicts',"采用确认稿（覆盖冲突处）"),primary:true,action:()=>monthlyResolveUpdate('incoming')}]);
}
async function monthlyResolveUpdate(decision){
 const p=monthlyUpdateProblem;if(!p||readOnly||saving||monthlyBusy||monthlyUpdateBusy)return;
 monthlyUpdateBusy=true;const release=monthlyHold();try{await monthlyBeforeSwitch({nested:true});await monthlyRefreshDisk();if(anyDirty())await flushMonthly();if(storageError())throw Error(storageError());
  // Conflict review may happen after the polling loop has evicted the request months.
  // Reload the exact target scope (including cross-month merges) before probing or applying.
  await monthlySwitch([...new Set([...monthlyLoaded,...p.q.changes.map(c=>c.date.slice(0,7))])],{preserveSelection:true});
  const d=await folder.getDirectoryHandle(monthlyUpdateDir()),h=await d.getFileHandle(p.q.id+'.json');if(await (await h.getFile()).text()!==p.text)throw Error(storageT('storage.thePendingUpdateChangedReviewItAgain',"待应用更新已变化，请重新核对"));
  if(decision==='incoming'){const probe=WS.applyRequest(monthlyBundle(),p.q);if(!WS.equal(probe.conflicts,p.conflicts)){monthlyUpdateProblem={...p,conflicts:probe.conflicts};throw Error(storageT('storage.theConflictsChangedCloseThisDialogAndReview',"冲突内容已变化，请关闭并重新核对更新"));}}
  const ok=await monthlyApplyOne(p.q,p.text,decision);if(ok){closeDialog();$('notice').hidden=true;renderAll();notify(decision==='skip'?storageMessage('storage.currentContentWasKeptAndTheUpdateSkipped',"已保留当前内容并跳过更新"):storageMessage('storage.confirmedUpdateApplied',"已应用确认更新"));}
 }finally{monthlyUpdateBusy=false;release();}
}
async function monthlyCheckUpdates(){
 if(!monthly||readOnly||monthlyUpdateBusy||monthlyBusy||saving||storageLoading||needsPermission||monthlyRejectedDraft||monthlyReadError||storageError()||inlineEdit||projectRichEditor||$('dialog').open||document.activeElement?.closest('input,textarea,[contenteditable="true"]'))return;
 monthlyUpdateBusy=true;const release=monthlyHold(),scope=[...monthlyLoaded];let changed=false;
 try{
  changed=await monthlyRefreshDisk();
  const d=await monthlyOptionalDir(monthlyUpdateDir());if(!d){if(changed){await monthlyPersistDraft();renderAll();if(anyDirty())scheduleSave();}return;}
  if(storageError())return;
  let count=0;for await(const [name,h]of d.entries()){
   if(h.kind!=='file'||!/^[-a-zA-Z0-9]{8,80}\.json$/.test(name))continue;
   const id=name.slice(0,-5);if(await monthlyHasReceipt(id))continue;if(++count>20)break;
   try{
    const f=await h.getFile();if(f.size>2*1024*1024)throw Error(storageT('storage.theUpdateFileExceedsThe2MibLimit',"更新文件超过2 MiB限制"));const text=await f.text(),q=WS.validateRequest(JSON.parse(text),data.datasetId);if(q.id!==id)throw Error(storageT('storage.theUpdateIdDoesNotMatchItsFilename',"更新编号与文件名不符"));
    await monthlySwitch([...new Set([...scope,...q.changes.map(c=>c.date.slice(0,7))])],{preserveSelection:true});
    if(await monthlyApplyOne(q,text))changed=true;
   }catch(e){notice(storageMessage('storage.confirmedUpdateWasNotAppliedDetail',"确认更新未应用：{detail}",{detail:e.message}),'warning','updates',storageMessage('storage.reviewUpdate',"核对更新"));}
  }
  if(!storageError()&&!anyDirty()&&!WS.equal([...monthlyLoaded].sort(),scope.sort()))await monthlySwitch(scope,{preserveSelection:true});
  if(changed){await monthlyPersistDraft();renderAll();if(anyDirty())scheduleSave();notify(storageMessage('storage.latestFilesAndConfirmedUpdatesSynced',"已同步最新文件／确认更新"));}
 }catch(e){const err=S.friendly(e);saveError=err.message;conflictPending=err.code==='CONFLICT';await monthlyPersistDraft();notice(err.message,'error','storage',storageMessage('storage.reviewUpdateConflicts',"核对冲突"));}
 finally{monthlyUpdateBusy=false;release();updateStatus();}
}
setInterval(()=>{if(!document.hidden)void monthlyCheckUpdates();},10000);
window.addEventListener('focus',()=>void monthlyCheckUpdates());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void monthlyCheckUpdates();});
