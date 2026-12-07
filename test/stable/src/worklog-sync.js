/* Pure reconciliation helpers. Embedded, no network or runtime dependencies. */
(function(root){
'use strict';
const C=root.WorklogCore,R=root.WorklogRich;
const storageText=(key,fallback)=>root.WorklogMonthly?.t(key,fallback)||fallback;
const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
function canonical(x){if(Array.isArray(x))return x.map(canonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));return x;}
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
// Presentation metadata is language-independent; canonical conflict paths stay unchanged.
const conflictLabel=(key,fallback,params)=>({key:'storage.'+key,fallback,params});
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
function merge(base,local,remote,choice){
 const conflicts=[];
 function clash(b,l,r,p){conflicts.push({path:p,base:copy(b),local:copy(l),remote:copy(r),presentation:conflictLabel('conflictField','冲突字段：{path}',{path:p.startsWith('记录.')?'records.'+p.slice(3).replace(/\.正文$/,'.work'):p})});return copy(choice==='remote'?r:l);}
 function node(b,l,r,p){
  if(equal(l,b)||equal(l,r))return copy(r);if(equal(r,b))return copy(l);
  if(p.startsWith('hours.records.')&&p.split('.').length===3){
   // Only monotonically advancing automatic ends of the SAME open shift can combine.
   const shift=x=>x&&Object.fromEntries(Object.entries(x).filter(([k])=>!['end','endDate','endSource'].includes(k)));
   const auto=x=>x?.endSource==='auto'&&x.end&&x.endDate===p.slice(14);
   if(b&&l&&r&&equal(shift(b),shift(l))&&equal(shift(b),shift(r))&&(!b.end||b.endSource==='auto')){
    if(auto(l)&&auto(r))return copy(l.end>r.end?l:r);
    if(auto(l)&&r.endSource==='manual')return copy(r);
    if(auto(r)&&l.endSource==='manual')return copy(l);
   }
   return clash(b,l,r,p);
  }
  if(p.endsWith('.正文'))return clash(b,l,r,p);
  if(object(b)&&object(l)&&object(r)){
   const out={};for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){const v=node(b[k],l[k],r[k],p?`${p}.${k}`:k);if(v!==undefined)Object.defineProperty(out,k,{value:v,enumerable:true,writable:true,configurable:true});}return out;
  }
  return clash(b,l,r,p);
 }
 const result=copy(remote),toMap=rows=>Object.fromEntries(rows.map(r=>{const x=copy(r);x['正文']={work:r.work,...(r.workRich?{workRich:r.workRich}:{})};delete x.work;delete x.workRich;return [r.id,x];}));
 const bm=toMap(base.data.records),lm=toMap(local.data.records),rm=toMap(remote.data.records),rows=[];
 for(const id of new Set([...Object.keys(bm),...Object.keys(lm),...Object.keys(rm)])){
  const row=node(bm[id],lm[id],rm[id],'记录.'+id);if(row){Object.assign(row,row['正文']);delete row['正文'];rows.push(row);}
 }
 result.data.records=rows.sort(C.compare);
 for(const k of new Set([...Object.keys(base.data),...Object.keys(local.data),...Object.keys(remote.data)])){
  if(['records','revision','commitId','updatedAt','datasetId'].includes(k))continue;
  const v=node(base.data[k],local.data[k],remote.data[k],'data.'+k);if(v===undefined)delete result.data[k];else result.data[k]=v;
 }
 result.hours=node(base.hours,local.hours,remote.hours,'hours');result.calendar=node(base.calendar,local.calendar,remote.calendar,'calendar');result.catalog=node(base.catalog,local.catalog,remote.catalog,'catalog');
 return {bundle:result,conflicts};
}
function content(b){const d=copy(b.data);for(const k of ['revision','commitId','updatedAt'])delete d[k];return {data:d,hours:b.hours,calendar:b.calendar,catalog:b.catalog};}
function validateProjectGroups(q,datasetId){
 if(!q||q.version!==3||q.kind!=='project-groups'||!/^[-a-zA-Z0-9]{8,80}$/.test(q.id)||q.datasetId!==datasetId||!Array.isArray(q.changes)||q.changes.length||!Array.isArray(q.groups)||!q.groups.length||q.groups.length>200||!Array.isArray(q.memberships)||!q.memberships.length||q.memberships.length>1000)throw Error(storageText('storage.invalidProjectGroupingUpdateIdentityOrStructure',"项目分组更新身份或结构无效"));
 const ids=new Set(),names=new Set();for(const g of q.groups){if(!object(g)||!/^[-a-zA-Z0-9]{8,80}$/.test(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name!==g.name.trim()||g.name.length>80||g.name==='未分组'||ids.has(g.id)||names.has(g.name))throw Error(storageText('storage.invalidProjectGroupNameOrId',"项目分组名称或标识无效"));ids.add(g.id);names.add(g.name);}
 const projects=new Set();for(const m of q.memberships){if(!object(m)||typeof m.project!=='string'||!m.project.trim()||m.project!==m.project.trim()||m.project.length>200000||projects.has(m.project)||!ids.has(m.after)||!(m.before===null||typeof m.before==='string'&&/^[-a-zA-Z0-9]{8,80}$/.test(m.before)))throw Error(storageText('storage.invalidProjectGroupMembershipOrBaseline',"项目分组归属或原值无效"));projects.add(m.project);}
 return q;
}
function applyProjectGroups(bundle,q,force){
 const out=copy(bundle),conflicts=[],catalog=out.catalog;catalog.groups||=[];
 for(const g of q.groups){const byId=catalog.groups.find(x=>x.id===g.id),byName=catalog.groups.find(x=>x.name===g.name);
  if(byId&&byId.name!==g.name||byName&&byName.id!==g.id){conflicts.push({path:'分组 '+g.name+' 名称或标识已变化，请核对后重新发布',local:byId||byName,remote:g,presentation:conflictLabel('groupIdentityChanged','分组 {name} 名称或标识已变化，请核对后重新发布',{name:g.name})});continue;}
  if(!byId)catalog.groups.push({id:g.id,name:g.name});
 }
 if(conflicts.length)return {bundle:out,conflicts};
 if(catalog.groups.length>200)throw Error(storageText('storage.projectGroupCountExceedsTheLimit',"项目分组数量超过限制"));
 for(const m of q.memberships){const p=Object.hasOwn(catalog.projects,m.project)?catalog.projects[m.project]:null,local=p?.groupId||null;
  if(local===m.after)continue;
  if(local!==m.before&&!force){conflicts.push({path:'项目 '+m.project+' 分组归属',local,remote:m.after,presentation:conflictLabel('projectMembership','项目 {name} 分组归属',{name:m.project})});continue;}
  if(p)p.groupId=m.after;else Object.defineProperty(catalog.projects,m.project,{value:{description:'',status:'active',versions:[],groupId:m.after},enumerable:true,writable:true,configurable:true});
 }
 catalog.version=2;return {bundle:out,conflicts};
}
function validateRequest(q,datasetId){
 if(q?.version===3)return validateProjectGroups(q,datasetId);
 if(!q||![1,2].includes(q.version)||!/^[-a-zA-Z0-9]{8,80}$/.test(q.id)||q.datasetId!==datasetId||!Array.isArray(q.changes)||!q.changes.length||q.changes.length>100)throw Error(storageText('storage.invalidUpdateIdentityOrStructure',"更新文件身份或结构无效"));
 const ids=new Set();for(const c of q.changes){
  const id=q.version===1?'d:'+c.date:c.rowId;
  if(!C.validDate(c.date)||typeof id!=='string'||ids.has(id)||!Array.isArray(c.merges)||!(c.before===null||object(c.before))||!object(c.after))throw Error(storageText('storage.invalidUpdateDateIdOrBaseline',"更新日期、标识或原值无效"));ids.add(id);
  if(q.version===2){
   if(!['update','create'].includes(c.operation)||!Number.isSafeInteger(c.order)||c.order<0||(c.order===0?id!=='d:'+c.date:!/^[-a-zA-Z0-9]{8,80}$/.test(id)))throw Error(storageText('storage.invalidUpdateTargetRowOrOperation',"更新目标行或操作无效"));
   if(c.operation==='create'){
    if(c.order===0||c.before!==null||c.merges.length||!Array.isArray(c.beforeRows)||c.beforeRows.some(r=>!object(r)||typeof r.id!=='string'||!Number.isSafeInteger(r.order)||r.order<0)||new Set(c.beforeRows.map(r=>r.id)).size!==c.beforeRows.length||new Set(c.beforeRows.map(r=>r.order)).size!==c.beforeRows.length||c.order!==Math.max(0,...c.beforeRows.map(r=>r.order))+1)throw Error(storageText('storage.invalidNewRecordBaseline',"新增记录基准无效"));
   }else if(c.order>0&&c.before===null)throw Error(storageText('storage.additionalRecordUpdateHasNoBaseline',"附加记录更新缺少原值"));
  }
  for(const x of [c.before,c.after].filter(Boolean)){if(typeof x.work!=='string'||x.work.length>200000||typeof x.project!=='string'||x.project.length>200000)throw Error(storageText('storage.invalidUpdateTextOrProject',"更新正文或项目无效"));if(x.workRich&&!R.valid(x.workRich,x.work))throw Error(storageText('storage.invalidUpdateRichText',"更新富文本无效"));}
 }
 return q;
}
function applyRequest(bundle,q,force=false){
 validateRequest(q,bundle.data.datasetId);if(q.version===3)return applyProjectGroups(bundle,q,force);
 const out=copy(bundle),conflicts=[];
 for(const c of q.changes){const id=q.version===1?'d:'+c.date:c.rowId,row=out.data.records.find(r=>r.id===id),before=c.before;
  if(c.date<out.data.startDate)throw Error(storageText('storage.theUpdatePrecedesTheRecordStartDateExplicitly',"更新早于记录起始日，请先明确调整起始日"));
  if(q.version===2&&c.operation==='create'){
   const incoming={id,date:c.date,order:c.order,work:c.after.work,project:c.after.project,workRich:c.after.workRich||R.fromText(c.after.work,true)};
   if(row){if(!equal(row,incoming))conflicts.push({path:c.date+' 新增记录标识已存在（不可覆盖）',local:row,remote:incoming,presentation:conflictLabel('newRecordIdExists','{date} 新增记录标识已存在（不可覆盖）',{date:c.date})});continue;}
   const currentRows=out.data.records.filter(r=>r.date===c.date).sort(C.compare).map(({id,order})=>({id,order}));
   if(!equal(currentRows,c.beforeRows)){conflicts.push({path:c.date+' 同日记录结构已变化，请重新发布',local:currentRows,remote:c.beforeRows,presentation:conflictLabel('dayStructureChanged','{date} 同日记录结构已变化，请重新发布',{date:c.date})});continue;}
   out.data.records.push(incoming);continue;
  }
  if(row&&q.version===2&&(row.date!==c.date||row.order!==c.order)){conflicts.push({path:c.date+' 目标行结构已变化',local:row,remote:c,presentation:conflictLabel('targetStructureChanged','{date} 目标行结构已变化',{date:c.date})});continue;}
  if(!row&&before){conflicts.push({path:c.date+' 记录已删除',local:null,remote:c.after,presentation:conflictLabel('recordDeleted','{date} 记录已删除',{date:c.date})});continue;}
  const current=row||{work:'',project:''},target=row||C.ensure(out.data,id);
  for(const col of ['work','project']){
   const unit=(x)=>col==='work'?{work:x?.work||'',workRich:x?.workRich||R.fromText(x?.work||'',true)}:(x?.project||'');
   const b=unit(before),l=unit(current),r=unit(c.after);if(equal(b,r)||equal(l,r))continue;
   const gs=out.data.merges.filter(g=>g.col===col&&g.rowIds.includes(id)),expected=c.merges.filter(g=>g.col===col);
   if(!equal(gs,expected)){conflicts.push({path:c.date+' '+col+' 合并关系已变化',local:gs,remote:expected,presentation:conflictLabel('mergeChanged','{date} {column} 合并关系已变化',{date:c.date,column:col})});continue;}
   if(!equal(l,b)&&!force){conflicts.push({path:c.date+' '+(col==='work'?'正文':'项目'),local:l,remote:r,presentation:col==='work'?conflictLabel('workConflict','{date} 正文',{date:c.date}):conflictLabel('projectConflict','{date} 项目',{date:c.date})});continue;}
   if(col==='work')Object.assign(target,r);else target.project=r;
  }
 }
 // A merged column must be updated as a whole; never silently alter adjacent dates.
 if(!conflicts.length){out.data.records.sort(C.compare);C.validate(out.data);}
 return {bundle:out,conflicts};
}
root.WorklogSync={copy,equal,merge,content,validateRequest,applyRequest};
})(window);
