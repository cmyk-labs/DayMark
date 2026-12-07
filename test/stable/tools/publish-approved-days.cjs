// Publish ONLY explicitly approved records. Never writes 系统.json or month files.
// Usage: node test/stable/tools/publish-approved-days.cjs path/to/approved.json
// Legacy: {date,work,project}. Explicit: {operation:'create'|'update',rowId,date,work,project}.
// Creates require a stable rowId saved with the approved input; never infer identity from project names.
// The application commits and writes 更新回执/<id>.json.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {openStorage}=require('./storage-paths.cjs');
if(!process.argv[2])throw Error('请指定已获用户确认的日报 JSON 文件；不会自动选择或覆盖已有稿件');
const input=JSON.parse(fs.readFileSync(path.resolve(process.argv[2]),'utf8')),approved=Array.isArray(input)?input:[input];
assert.ok(approved.length>0&&approved.length<=100);
const version=approved.some(a=>a.operation!==undefined||a.rowId!==undefined)?2:1,ids=new Set(),cache=new Map();
const storage=openStorage(),{dir,layout,manifest:m}=storage;
const changes=approved.map(a=>{
 assert.match(a.date,/^\d{4}-\d{2}-\d{2}$/);assert.equal(new Date(a.date+'T00:00:00Z').toISOString().slice(0,10),a.date);assert.ok(a.date>=m.metadata.startDate);
 for(const key of ['work','project'])assert.ok(typeof a[key]==='string'&&a[key].length<=200000);
 const operation=a.operation||'update';assert.ok(['update','create'].includes(operation),'操作必须明确为 update 或 create');
 const rowId=a.rowId||(operation==='update'?'d:'+a.date:null);assert.ok(typeof rowId==='string','新增记录必须在输入中保存稳定 rowId');assert.ok(!ids.has(rowId),'同一请求不能重复更新目标行');ids.add(rowId);
 if(rowId.startsWith('d:'))assert.equal(rowId,'d:'+a.date);else assert.match(rowId,/^[-a-zA-Z0-9]{8,80}$/);
 const key=a.date.slice(0,7);let month=cache.get(key);if(!month){
  const ref=m.months[key];month={records:[],merges:[]};if(ref){month=storage.readReference(ref,'months');assert.equal(month.datasetId,m.datasetId);assert.equal(month.version,2);assert.equal(month.month,key);}cache.set(key,month);
 }
 const row=month.records.find(r=>r.id===rowId),groups=[...month.merges,...(m.cross||[]).map(({months,...g})=>g)].filter(g=>g.rowIds.includes(rowId));
 let order=row?.order||0,beforeRows;
 if(operation==='create'){
  assert.ok(!rowId.startsWith('d:')&&!row,'新增标识已存在或不是附加记录，请核对，不会重复新增');
  beforeRows=month.records.filter(r=>r.date===a.date).sort((x,y)=>x.order-y.order).map(({id,order})=>({id,order}));order=Math.max(0,...beforeRows.map(r=>r.order))+1;
  month.records.push({id:rowId,date:a.date,order,work:a.work,project:a.project});
 }else{assert.ok(row||rowId==='d:'+a.date,'更新目标不存在');if(row)assert.equal(row.date,a.date);}
 return {date:a.date,...(version===2?{operation,rowId,order,...(beforeRows?{beforeRows}:{})}:{}),before:row?{work:row.work,project:row.project,...(row.workRich?{workRich:row.workRich}:{})}:null,after:{work:a.work,project:a.project},merges:groups};
});
const id=crypto.randomUUID(),q={version,id,datasetId:m.datasetId,baseRevision:m.revision,createdAt:new Date().toISOString(),changes};const out=JSON.stringify(q,null,2)+'\n';assert.ok(Buffer.byteLength(out)<=2*1024*1024,'更新文件超过2 MiB，请分批提交');
const inbox=path.join(dir,layout.inbox);fs.mkdirSync(inbox,{recursive:true});const temp=path.join(inbox,id+'.tmp'),dest=path.join(inbox,id+'.json');const fd=fs.openSync(temp,'wx');try{fs.writeFileSync(fd,out,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
try{storage.assertStable();fs.renameSync(temp,dest);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
console.log(JSON.stringify({status:'pending',id,dates:approved.map(a=>a.date),request:dest,receipt:path.join(dir,layout.receipts,id+'.json'),message:'仅发布待应用更新，尚未宣称正式保存。页面刷新／切回后处理，请核验回执和正式正文。'},null,2));
