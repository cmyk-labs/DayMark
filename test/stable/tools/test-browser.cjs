// Explicit native-protocol connection; no launch, no auto-start, no Edge fallback.
const path=require('node:path');
const {chromium}=require('./playwright.cjs');
const {readState,request,playwrightVersion}=require('./test-browser-state.cjs');
async function connectTestBrowser(options={}){
 const state=readState(),label=options.label||path.basename(process.argv[1]||'interactive');
 const lease=await request(state,'/lease',{pid:process.pid,label,playwrightVersion:playwrightVersion(),exclusive:!!options.exclusive||/^(monthly-performance|performance-benchmark)\.cjs$/.test(label)});
 let browser,releasing;
 function release(){return releasing||(releasing=(async()=>{try{await request(state,'/release',{lease:lease.lease});}catch(e){console.error('[Chrome lease cleanup]',e.message);}})());}
 try{
  browser=await chromium.connect(state.endpoint,{timeout:15000});
  if(browser.version()!==state.browserVersion)throw Error('专用 Chrome 版本与清单不符。');
  const close=browser.close.bind(browser);let closing;
  // Native connect gives each client its own contexts. Never call BrowserServer.close here.
  browser.close=(...args)=>closing||(closing=(async()=>{let error;try{for(const context of browser.contexts())try{await context.close();}catch(e){error=e;}}finally{try{await close(...args);}finally{await release();}}if(error)throw error;})());
  browser.once('disconnected',()=>void release());
  console.error(`[shared Chrome] pid=${state.browserPid} instance=${state.instanceId} client=${label}`);
  return browser;
 }catch(e){if(browser)await browser.close().catch(()=>{});await release();throw Error('连接专用 Chrome 失败；未启动替代浏览器。'+String(e.message).replaceAll(state.endpoint,'[private endpoint]').replaceAll(state.token,'[private token]'));}
}
module.exports={connectTestBrowser};
