const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const P=require('../tools/paths.cjs'),{LAYOUTS}=require('../src/worklog-monthly.js'),{openStorage,resolveDataDirectory}=require('../tools/storage-paths.cjs');
const root=path.join(P.outputDir(__filename),'synthetic');fs.mkdirSync(root,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function inventory(dir,prefix=''){const result={};for(const name of fs.readdirSync(dir).sort()){const f=path.join(dir,name),rel=prefix+name;if(fs.statSync(f).isDirectory())Object.assign(result,inventory(f,rel+'/'));else result[rel]=hash(fs.readFileSync(f));}return result;}
try{
 for(const layout of Object.values(LAYOUTS)){
  const parent=path.join(root,layout.id),dir=path.join(parent,layout.id==='en'?'daymark-data':'工作记录系统');fs.mkdirSync(dir,{recursive:true});
  const put=(rel,value)=>{const bytes=JSON.stringify(value),file=path.join(dir,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);return {path:rel,sha256:hash(bytes)};};
  const id='storage-tools-'+layout.id,month=put(layout.months+'/2026-11/month.json',{version:2,datasetId:id,month:'2026-11',records:[{id:'d:2026-11-20',date:'2026-11-20',order:0,work:'原日报 保存',project:'A'}],merges:[],hours:{}});
  const config=put(layout.objects+'/config.json',{catalog:{version:1,projects:{A:{description:'中文 user content',status:'active',versions:[]}}}}),index=put(layout.objects+'/index.json',{version:2,datasetId:id,months:{'2026-11':{file:month,projects:{A:['2026-11-20']}}}});
  const manifest={format:2,datasetId:id,revision:4,metadata:{datasetId:id,startDate:'2026-11-01'},months:{'2026-11':month},cross:[],config,index};put(layout.manifest,manifest);
  const formal=inventory(dir),input=path.join(parent,'approved.json'),run=tool=>JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'../tools',tool),input],{encoding:'utf8',stdio:['ignore','pipe','pipe'],env:{...process.env,WORKLOG_DATA_DIR:dir}}));
  assert.equal(resolveDataDirectory({root:parent,override:''}),dir);const storage=openStorage({root:parent,override:''});assert.equal(storage.layout.id,layout.id);assert.equal(storage.readReference(month,'months').records[0].work,'原日报 保存');storage.assertStable();
  fs.writeFileSync(input,JSON.stringify({date:'2026-11-20',work:'已确认 中文',project:'A'}));const day=run('publish-approved-days.cjs');assert.equal(day.status,'pending');assert.equal(path.dirname(day.request),path.join(dir,layout.inbox));assert.equal(path.dirname(day.receipt),path.join(dir,layout.receipts));const q=JSON.parse(fs.readFileSync(day.request,'utf8'));assert.equal(q.changes[0].before.work,'原日报 保存');assert.equal(q.changes[0].after.work,'已确认 中文');
  fs.writeFileSync(input,JSON.stringify({groups:[{id:'synthetic-group-1',name:'User group',projects:['A']}]}));const group=run('publish-approved-project-groups.cjs');assert.equal(path.dirname(group.request),path.join(dir,layout.inbox));assert.equal(JSON.parse(fs.readFileSync(group.request,'utf8')).kind,'project-groups');assert.equal(fs.existsSync(group.receipt),false);assert.equal(fs.existsSync(day.receipt),false);
  const after=inventory(dir);for(const [file,digest]of Object.entries(formal))assert.equal(after[file],digest);assert.equal(Object.keys(after).length,Object.keys(formal).length+2);assert.ok(fs.readdirSync(path.join(dir,layout.inbox)).every(n=>n.endsWith('.json')));
  const raw=fs.readFileSync(path.join(dir,layout.manifest));fs.appendFileSync(path.join(dir,layout.manifest),'\n');assert.throws(()=>storage.assertStable(),/changed/);fs.writeFileSync(path.join(dir,layout.manifest),raw);
  const other=Object.values(LAYOUTS).find(l=>l!==layout);fs.writeFileSync(path.join(dir,other.manifest),'');assert.throws(()=>openStorage({override:dir}),/ambiguous/);assert.throws(()=>storage.assertStable(),/ambiguous/);assert.throws(()=>run('publish-approved-project-groups.cjs'));fs.unlinkSync(path.join(dir,other.manifest));
  fs.mkdirSync(path.join(dir,other.receipts));assert.throws(()=>openStorage({override:dir}),/Opposite-layout/);fs.rmdirSync(path.join(dir,other.receipts));
  const inbox=path.join(dir,layout.inbox),retained=inbox+'-retained',external=path.join(parent,'outside-target');fs.mkdirSync(external);fs.renameSync(inbox,retained);fs.symlinkSync(external,inbox,'junction');assert.throws(()=>run('publish-approved-project-groups.cjs'));assert.deepEqual(fs.readdirSync(external),[]);fs.unlinkSync(inbox);fs.renameSync(retained,inbox);
  fs.mkdirSync(path.join(parent,layout.id==='en'?'工作记录系统':'daymark-data'));assert.throws(()=>resolveDataDirectory({root:parent,override:''}),/ambiguous/);assert.throws(()=>storage.assertStable(),/ambiguous/);
  assert.throws(()=>storage.readReference({path:'../private.json',sha256:'a'.repeat(64)},'objects'),/Unsafe|layout/);
  fs.writeFileSync(path.join(dir,month.path),'{}');assert.throws(()=>storage.readReference(month,'months'),/checksum/);
  console.log('PASS:',layout.id,'publishers only create scoped requests; stable-head, dual-layout/root, checksum, path and symlink protections');
 }
}finally{fs.rmSync(root,{recursive:true,force:true});}
