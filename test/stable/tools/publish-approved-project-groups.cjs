// Publish only an explicitly approved one-off project grouping. No formal data writes.
// Input: {groups:[{id:"stable UUID",name:"group name",projects:["exact project name"]}]}.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {openStorage}=require('./storage-paths.cjs');
assert.ok(process.argv[2],'请指定明确确认的项目分组 JSON，不会自动选择稿件');
const approved=JSON.parse(fs.readFileSync(path.resolve(process.argv[2]),'utf8'));
assert.ok(Array.isArray(approved.groups)&&approved.groups.length>0&&approved.groups.length<=200);
const storage=openStorage(),{dir,layout,manifest:m}=storage;
function load(ref){return storage.readReference(ref,'objects');}
const config=load(m.config),index=load(m.index),catalog=config.catalog;assert.ok([1,2].includes(catalog.version));assert.equal(index.datasetId,m.datasetId);
const known=new Set([...Object.keys(catalog.projects),...Object.values(index.months).flatMap(x=>Object.keys(x.projects))]),ids=new Set(),names=new Set(),projects=new Set(),memberships=[];
const groups=approved.groups.map(g=>{
 assert.match(g.id,/^[-a-zA-Z0-9]{8,80}$/);assert.ok(typeof g.name==='string'&&g.name.trim()===g.name&&g.name.length>0&&g.name.length<=80&&g.name!=='未分组');assert.ok(!ids.has(g.id)&&!names.has(g.name),'分组标识或名称重复');ids.add(g.id);names.add(g.name);
 const byId=(catalog.groups||[]).find(x=>x.id===g.id),byName=(catalog.groups||[]).find(x=>x.name===g.name);assert.ok((!byId||byId.name===g.name)&&(!byName||byName.id===g.id),'已有同名分组或标识冲突，请读取最新配置后核对，不会覆盖');
 assert.ok(Array.isArray(g.projects)&&g.projects.length);
 for(const project of g.projects){assert.ok(typeof project==='string'&&project===project.trim()&&project.length<=200000&&known.has(project),'指定项目不存在：'+project);assert.ok(!projects.has(project),'同一项目不能分配到多个组');projects.add(project);memberships.push({project,before:catalog.projects[project]?.groupId||null,after:g.id});}
 return {id:g.id,name:g.name};
});assert.ok(memberships.length<=1000);assert.ok(new Set([...(catalog.groups||[]).map(g=>g.id),...ids]).size<=200);
const id=crypto.randomUUID(),q={version:3,kind:'project-groups',id,datasetId:m.datasetId,baseRevision:m.revision,createdAt:new Date().toISOString(),changes:[],groups,memberships},text=JSON.stringify(q,null,2)+'\n';assert.ok(Buffer.byteLength(text)<=2*1024*1024);
const inbox=path.join(dir,layout.inbox);fs.mkdirSync(inbox,{recursive:true});const temp=path.join(inbox,id+'.tmp'),request=path.join(inbox,id+'.json'),fd=fs.openSync(temp,'wx');try{fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
try{storage.assertStable();fs.renameSync(temp,request);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
console.log(JSON.stringify({status:'pending',id,request,receipt:path.join(dir,layout.receipts,id+'.json'),groups,projects:[...projects],message:'仅发布一次性已确认分组更新；不是系统默认配置，须由页面应用并核验正式回执。'},null,2));
