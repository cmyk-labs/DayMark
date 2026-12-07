// Maintenance paths; no business reads or browser startup.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const projectRoot=path.resolve(__dirname,'../../..'),stableRoot=path.join(projectRoot,'test/stable'),tempRoot=path.join(projectRoot,'test/temp');
const runs=new Map();
function outputDir(file){
 const label=path.basename(file,path.extname(file)).replace(/[^a-zA-Z0-9_-]/g,'-');
 if(process.env.WORKLOG_TEST_OUTPUT){const dest=path.resolve(process.env.WORKLOG_TEST_OUTPUT);fs.mkdirSync(dest,{recursive:true});return dest;}
 if(!runs.has(label)){const stamp=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID().slice(0,8),dest=path.join(tempRoot,label,stamp,'artifacts');fs.mkdirSync(dest,{recursive:true});runs.set(label,dest);}
 return runs.get(label);
}
function applicationPath({source=process.env.WORKLOG_TEST_SOURCE}={}){
 if(source)return path.resolve(projectRoot,source);
 const found=fs.readdirSync(projectRoot).filter(name=>['DayMark.html','daymark.html','工作记录.html'].includes(name)).map(name=>path.join(projectRoot,name));
 if(found.length!==1)throw Error('Expected exactly one main HTML; use WORKLOG_TEST_SOURCE for an explicit test candidate');
 return found[0];
}
function readApplication(){return fs.readFileSync(applicationPath(),'utf8');}
module.exports={projectRoot,stableRoot,tempRoot,outputDir,applicationPath,readApplication};
