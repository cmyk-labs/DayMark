// One project-owned Chrome process. Only this manager may launch/stop it.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {projectRoot,home,stateFile,lockDir,alive,playwrightVersion,readState,request,publicState}=require('./test-browser-state.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function defaultChromeCandidates(){
 if(process.platform==='win32')return ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',path.join(process.env.LOCALAPPDATA||os.homedir(),'Google/Chrome/Application/chrome.exe')];
 if(process.platform==='darwin')return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',path.join(os.homedir(),'Applications/Google Chrome.app/Contents/MacOS/Google Chrome')];
 return ['/usr/bin/google-chrome-stable','/usr/bin/google-chrome','/opt/google/chrome/google-chrome','/opt/google/chrome/chrome'];
}
function chromePath(){const explicit=process.env.WORKLOG_CHROME_PATH;const candidates=explicit?[explicit]:defaultChromeCandidates();const p=candidates.find(p=>fs.existsSync(p)&&/^(?:chrome(?:\.exe)?|google chrome|google-chrome(?:-stable)?)$/i.test(path.basename(p)));if(!p)throw Error('未找到 Google Chrome；可设置 WORKLOG_CHROME_PATH。不回退到 Edge。');return path.resolve(p);}
async function serve(headless){
 fs.mkdirSync(home,{recursive:true});
 try{fs.mkdirSync(lockDir);}catch(e){if(e.code==='EEXIST')return;throw e;}
 const id=crypto.randomUUID();fs.writeFileSync(path.join(lockDir,'owner.json'),JSON.stringify({managerPid:process.pid,instanceId:id,startedAt:new Date().toISOString()}),{mode:0o600});
 let server,control,record,timer,closing=false;const leases=new Map();
 const log=(event,data={})=>console.log(JSON.stringify({time:new Date().toISOString(),event,instanceId:id,...data}));
 const reap=()=>{for(const [key,l]of leases)if(!alive(l.pid)){leases.delete(key);log('client-exited',{pid:l.pid});}};
 async function shutdown(reason){if(closing)return;closing=true;clearInterval(timer);log('stopping',{reason});try{if(server)await server.close();}finally{if(control)await new Promise(r=>control.close(r));let ours=false;try{ours=JSON.parse(fs.readFileSync(stateFile,'utf8')).instanceId===id;}catch{}if(ours)fs.unlinkSync(stateFile);fs.rmSync(lockDir,{recursive:true,force:true});log('stopped');}}
 try{
  // A stale manifest may represent an orphan browser. Never silently launch another.
  if(fs.existsSync(stateFile))throw Error('遗留实例清单存在，请核对旧实例；禁止自动覆盖或重复启动。');
  const executablePath=chromePath(),version=playwrightVersion();
  const {chromium}=require('./playwright.cjs');
  server=await chromium.launchServer({executablePath,headless,host:'127.0.0.1',port:0});
  const profileArg=server.process().spawnargs.find(x=>x.startsWith('--user-data-dir=')),profile=profileArg?.slice('--user-data-dir='.length);
  const realTmp=fs.existsSync(os.tmpdir())?fs.realpathSync(os.tmpdir()):path.resolve(os.tmpdir()),realProfile=profile&&fs.existsSync(profile)?fs.realpathSync(profile):(profile?path.resolve(profile):'');
  const norm=p=>process.platform==='linux'?p:p.toLowerCase();
  if(!realProfile||!(norm(realProfile).startsWith(norm(realTmp)+path.sep)||norm(path.resolve(profile)).startsWith(norm(path.resolve(os.tmpdir()))+path.sep)))throw Error('浏览器没有使用 Playwright 独立临时 profile，拒绝继续。');
  record={schema:1,projectRoot,instanceId:id,token:crypto.randomBytes(32).toString('hex'),managerPid:process.pid,browserPid:server.process().pid,endpoint:server.wsEndpoint(),playwrightVersion:version,executablePath,profile,headless,startedAt:new Date().toISOString()};
  // Query the browser over its native connection; this is not another launch.
  const probe=await chromium.connect(record.endpoint);try{record.browserVersion=probe.version();}finally{await probe.close();}
  control=http.createServer(async(req,res)=>{
   const reply=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify({instanceId:id,...data}));};
   if(req.headers.authorization!=='Bearer '+record.token||req.headers['x-test-instance']!==id)return reply(403,{error:'Unauthorized'});
   let text='';try{for await(const c of req){text+=c;if(text.length>4096)throw Error('Request too large');}const body=text?JSON.parse(text):{};reap();
    if(closing||!alive(record.browserPid))return reply(503,{error:'专用 Chrome 已停止；不会自动重启。'});
    if(req.method==='GET'&&req.url==='/status')return reply(200,{...publicState(record),leases:[...leases.values()]});
    if(req.method==='POST'&&req.url==='/lease'){
     if(body.playwrightVersion!==version)return reply(409,{error:'Playwright 版本与专用实例不一致；拒绝连接。'});
     if(!alive(body.pid)||typeof body.label!=='string')return reply(400,{error:'Invalid test client'});
     if(leases.size&&(body.exclusive||[...leases.values()].some(x=>x.exclusive)))return reply(409,{error:'专用 Chrome 正被独占测试使用，或仍有其他测试；请串行运行。'});
     const lease=crypto.randomUUID();leases.set(lease,{pid:body.pid,label:body.label.slice(0,180),exclusive:!!body.exclusive});log('acquire',{pid:body.pid,label:body.label.slice(0,180),count:leases.size});return reply(200,{lease,browserPid:record.browserPid});
    }
    if(req.method==='POST'&&req.url==='/release'){leases.delete(body.lease);return reply(200,{released:true});}
    if(req.method==='POST'&&req.url==='/stop'){
     if(leases.size)return reply(409,{error:'仍有 '+leases.size+' 个测试连接，拒绝关闭共享 Chrome。'});
     reply(200,{stopping:true});void shutdown('explicit stop').catch(e=>{console.error(e.message);process.exitCode=1;});return;
    }
    reply(404,{error:'Unknown operation'});
   }catch(e){reply(400,{error:e.message});}
  });
  await new Promise((resolve,reject)=>{control.once('error',reject);control.listen(0,'127.0.0.1',resolve);});
  record.control='http://127.0.0.1:'+control.address().port;
  const tmp=stateFile+'.'+id+'.tmp';fs.writeFileSync(tmp,JSON.stringify(record,null,2),{mode:0o600});fs.renameSync(tmp,stateFile);
  log('started',{browserPid:record.browserPid,browserVersion:record.browserVersion,headless});
  timer=setInterval(reap,2000);timer.unref();
  server.on('close',()=>{if(!closing)void shutdown('browser exited').catch(e=>console.error(e.message));});
  process.once('SIGINT',()=>void shutdown('SIGINT'));process.once('SIGTERM',()=>void shutdown('SIGTERM'));
 }catch(e){console.error(e.message);await shutdown('startup failed');process.exitCode=1;}
}
async function start(headless){
 fs.mkdirSync(home,{recursive:true});
 if(fs.existsSync(stateFile)){const s=readState();const status=await request(s,'/status');if(status.headless!==headless)throw Error('专用 Chrome 已在运行，启动模式不同；不会重复启动，请先显式 stop。');if(status.playwrightVersion!==playwrightVersion())throw Error('运行中的专用实例 Playwright 版本不同，请先显式 stop。');return {...status,reused:true};}
 if(!fs.existsSync(lockDir)){
  const fd=fs.openSync(path.join(home,'server.log'),'a');try{const child=spawn(process.execPath,[__filename,'--serve',...(headless?[]:['--headed'])],{cwd:projectRoot,detached:true,stdio:['ignore',fd,fd],windowsHide:true});child.on('error',e=>console.error(e.message));child.unref();}finally{fs.closeSync(fd);}
 }
 for(let i=0;i<240;i++){
  await sleep(250);
  if(fs.existsSync(stateFile)){const s=readState();const status=await request(s,'/status');if(status.headless!==headless)throw Error('并发启动请求模式不同；已保留先启动的唯一实例。');return {...status,reused:false};}
  if(fs.existsSync(lockDir)){try{const owner=JSON.parse(fs.readFileSync(path.join(lockDir,'owner.json'),'utf8'));if(!alive(owner.managerPid))throw Error('实例管理器异常退出，保留锁以防孤儿 Chrome 被重复启动；请人工核查。');}catch(e){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}}
 }
 throw Error('专用 Chrome 未就绪；不会重试启动。请查看 test/temp/.browser-runtime/server.log。');
}
async function main(){const command=process.argv[2]||'status';if(command==='--serve')return serve(!process.argv.includes('--headed'));if(command==='start')return console.log(JSON.stringify(await start(!process.argv.includes('--headed')),null,2));
 if(command==='status')return console.log(JSON.stringify(await request(readState(),'/status'),null,2));
 if(command==='stop'){const s=readState();await request(s,'/stop',{});for(let i=0;i<120;i++){if(!fs.existsSync(lockDir)&&!alive(s.browserPid)){console.log('专用 Chrome 已停止；未操作其他浏览器。');return;}await sleep(250);}throw Error('停止未完成，请检查管理器日志；未强杀进程。');}
 throw Error('Usage: node test/stable/tools/test-browser-server.cjs start [--headed] | status | stop');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
