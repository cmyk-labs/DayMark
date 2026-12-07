// Maintenance-only shared Chrome state. Never uses a personal browser profile.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const projectRoot=path.resolve(__dirname,'../../..');
const home=path.join(projectRoot,'test/temp/.browser-runtime'),stateFile=path.join(home,'instance.json'),lockDir=path.join(home,'instance.lock');
function alive(pid){if(!Number.isInteger(pid)||pid<=0)return false;try{process.kill(pid,0);return true;}catch(e){return e.code!=='ESRCH';}}
function playwrightVersion(){require('./playwright.cjs');const main=Object.keys(require.cache).find(p=>path.basename(p)==='index.js'&&path.basename(path.dirname(p))==='playwright');if(!main)throw Error('Cannot identify installed Playwright version');return JSON.parse(fs.readFileSync(path.join(path.dirname(main),'package.json'),'utf8')).version;}
function readState(){let s;try{s=JSON.parse(fs.readFileSync(stateFile,'utf8'));}catch{throw Error('专用 Chrome 未就绪。请先运行 node test/stable/tools/test-browser-server.cjs start；测试不会自行启动浏览器。');}
 if(s.schema!==1||s.projectRoot!==projectRoot||!s.instanceId||!s.token||!Number.isInteger(s.managerPid)||!Number.isInteger(s.browserPid))throw Error('专用 Chrome 状态不匹配，拒绝连接。');
 for(const [value,protocol]of [[s.endpoint,'ws:'],[s.control,'http:']]){const u=new URL(value);if(u.protocol!==protocol||u.hostname!=='127.0.0.1'||u.username||u.password)throw Error('只允许连接本项目的本机专用 Chrome。');}
 return s;
}
function request(s,route,body){return new Promise((resolve,reject)=>{const data=body===undefined?null:JSON.stringify(body),req=http.request(new URL(route,s.control),{method:data?'POST':'GET',headers:{Authorization:'Bearer '+s.token,'X-Test-Instance':s.instanceId,...(data?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{})},timeout:5000},res=>{let text='';res.setEncoding('utf8');res.on('data',c=>{text+=c;if(text.length>65536)res.destroy(Error('Oversized response'));});res.on('error',reject);res.on('end',()=>{try{const value=JSON.parse(text);if(res.statusCode!==200)throw Error(value.error||'Browser manager rejected request');if(value.instanceId!==s.instanceId)throw Error('Browser instance identity mismatch');resolve(value);}catch(e){reject(e);}});});req.on('timeout',()=>req.destroy(Error('专用 Chrome 管理器连接超时；不会另起浏览器。')));req.on('error',reject);req.end(data);});}
function publicState(s){return {instanceId:s.instanceId,managerPid:s.managerPid,browserPid:s.browserPid,browser:'Chrome',browserVersion:s.browserVersion,playwrightVersion:s.playwrightVersion,headless:s.headless,startedAt:s.startedAt,executablePath:s.executablePath,profile:s.profile};}
module.exports={projectRoot,home,stateFile,lockDir,alive,playwrightVersion,readState,request,publicState};
