// Serial runner: requires an already-running dedicated Chrome. Never launches it.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {projectRoot,readState,request,publicState}=require('./test-browser-state.cjs');
(async()=>{
 const state=readState(),before=await request(state,'/status');if(before.leases.length)throw Error('已有测试正在运行；请等待后串行执行。');
 const testDir=path.join(projectRoot,'test/stable/regression'),requested=process.argv.slice(2),names=requested.length?requested:fs.readdirSync(testDir).filter(n=>n.endsWith('-regression.cjs')).sort();
 for(const name of names)if(!/^[a-z0-9-]+\.cjs$/.test(name)||!fs.existsSync(path.join(testDir,name)))throw Error('Invalid test entry: '+name);
 const output=path.resolve(process.env.WORKLOG_TEST_OUTPUT||require('./paths.cjs').outputDir(__filename));fs.mkdirSync(output,{recursive:true});const results=[];
 for(const name of names){
  const dir=path.join(output,path.basename(name,'.cjs'));fs.mkdirSync(dir,{recursive:true});const log=path.join(dir,'run.log'),fd=fs.openSync(log,'w'),started=Date.now();
  const result=await new Promise(resolve=>{const child=spawn(process.execPath,[path.join(testDir,name)],{cwd:projectRoot,windowsHide:true,env:{...process.env,WORKLOG_TEST_OUTPUT:dir},stdio:['ignore',fd,fd]});let timedOut=false;const timer=setTimeout(()=>{timedOut=true;child.kill();},600000);child.on('error',error=>{clearTimeout(timer);resolve({code:null,error:error.message});});child.on('close',(code,signal)=>{clearTimeout(timer);resolve({code,signal,timedOut});});});fs.closeSync(fd);
  const status=await request(state,'/status');if(status.browserPid!==state.browserPid||status.instanceId!==state.instanceId)throw Error('专用 Chrome 被替换，中止剩余测试。');if(status.leases.length)throw Error('测试退出后租约未清理，中止剩余测试。');
  results.push({name,...result,elapsedMs:Date.now()-started,log,browserPid:status.browserPid,instanceId:status.instanceId});console.log(`${result.code===0?'PASS':'FAIL'} ${name} (${Math.round((Date.now()-started)/1000)}s) Chrome PID=${status.browserPid}`);
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({browser:publicState(state),results},null,2));
 }
 const failed=results.filter(r=>r.code!==0);console.log(`${results.length-failed.length}/${results.length} scripts passed; same Chrome PID ${state.browserPid}`);if(failed.length)process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1;});
