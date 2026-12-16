'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const {prepare}=require('../tools/prepare-release.cjs');
const out=P.outputDir(__filename);
const dir=path.join(out,'synthetic'),file=path.join(dir,'DayMark.html');
fs.mkdirSync(dir,{recursive:true});
const html=P.readApplication().replace('await bootFiles();',`
 // In-memory handles and ownership only. No system picker or real data.
 ensureYear=async()=>{};folder={};dir={};releaseOwner=()=>{};renderAll();
 window.fixture={dirty:value=>{dirty=value},locked:value=>{readOnly=value},showAbout};
`);
const oldVersion=html.match(/name="daymark-version" content="(v[\d.]+)"/)[1],next='v99.0.0';
const notes={'zh-CN':['测试更新'],en:['Synthetic update']};
const old=prepare(html,oldVersion,notes,false);
const update=prepare(html.replace(oldVersion,next),next,notes,false);
fs.writeFileSync(file,old.bytes);
const base='https://cmyk-labs.github.io/DayMark/updates/';
(async()=>{
 const browser=await connectTestBrowser();
 try{
  const page=await browser.newPage({viewport:{width:1280,height:850}}),errors=[],requests=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
  let tamper='latest.json',current=update.manifest;
  await page.route('https://**/*',async route=>{
   const url=route.request().url();
   requests.push(url);
   const name=url.slice(base.length),body={'latest.json':current,[next+'/DayMark.html']:update.bytes}[name];
   if(!url.startsWith(base)||!body)return route.abort();
   const copy=Buffer.from(body);if(tamper===name)copy[0]^=1;
   await route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},body:copy});
  });
  await page.addInitScript(()=>{
   const files=new Map();
   function handle(name){
    return {getFile:async()=>new File([files.get(name)||''],name),
     createWritable:async()=>{
      let content;
      return {write:async bytes=>{content=bytes;},abort:async()=>{},close:async()=>{
       if(window.damage&&name==='DayMark.html'){window.damage=false;files.set(name,'fault');}
       else files.set(name,content);
      }};
     }};
   }
   window.files=files;
   window.showDirectoryPicker=async()=>({name:'synthetic',getFileHandle:async name=>handle(name),
     getDirectoryHandle:async name=>({getFileHandle:async f=>handle(name+'/'+f)})});
  });
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(text=>files.set('DayMark.html',text),old.bytes.toString());
  assert.deepEqual(requests,[]);
  await page.click('.dm-opt-in .button:not(.primary)');
  await page.click('#help');
  const guide=await page.locator('#guide-updates').innerText();
  assert.match(guide,/立即更新/);assert.doesNotMatch(guide,/开发副本|在线演示/);
  await page.click('#dialogClose');
  assert.deepEqual(requests,[],'reading the guide must not make requests');
  await page.click('#brand');
  await page.click('#updateAbout');
  assert.equal(await page.isChecked('#updateAuto'),false);
  await page.click('#updateCheck');
  const waitFor=async word=>page.waitForFunction(word=>document.querySelector('.dm-update-state')?.textContent.includes(word),word,{timeout:5000});
  await waitFor('验证失败');assert.equal(await page.locator('#updateInstall').count(),0);
  tamper='';await page.click('#updateCheck');await page.waitForSelector('#updateInstall');
  assert.ok(await page.locator('#updateDialog').innerText().then(t=>t.includes(next)));
  await page.screenshot({path:path.join(out,'update.png')});
  const loaded=requests.length;
  await page.reload();
  await page.waitForSelector('#updateBadge');
  assert.equal(requests.length,loaded);
  await page.click('#updateBadge');
  await page.getByRole('button',{name:'忽略此版本'}).click();
  assert.equal(await page.isVisible('#updateBadge'),false);
  await page.click('#brand');await page.click('#updateAbout');
  await page.setViewportSize({width:320,height:640});
  assert.ok(await page.locator('#updateDialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
  await page.setViewportSize({width:1280,height:850});
  await page.evaluate(text=>files.set('DayMark.html',text),old.bytes.toString());
  for(const setting of ['dirty','locked']){
   await page.evaluate(s=>fixture[s](true),setting);await page.click('#updateInstall');await waitFor('保存记录');await page.evaluate(s=>fixture[s](false),setting);
  }
  // A release can be withdrawn after its notification has been cached.
  current=old.manifest;
  await page.click('#updateInstall');await waitFor('发布信息已变化');
  await page.click('#updateRetry');await waitFor('最新版本');
  assert.equal(await page.locator('#updateInstall').count(),0);
  assert.equal(await page.isVisible('#updateBadge'),false);
  current=update.manifest;
  await page.click('#updateCheck');await page.waitForSelector('#updateInstall');
  current=JSON.stringify({...JSON.parse(update.manifest),requiresMigration:true});
  await page.click('#updateInstall');await waitFor('发布信息已变化');
  assert.equal(await page.evaluate(()=>files.size),1);
  assert.ok(requests.every(url=>url===base+'latest.json'));
  await page.click('#updateRetry');
  await page.waitForSelector('#updateInstall',{state:'detached'});
  assert.equal(await page.locator('#updateDialog a.button').getAttribute('href'),'https://github.com/cmyk-labs/DayMark/releases/download/'+next+'/DayMark.html');
  current=update.manifest;
  await page.click('#updateRetry');await page.waitForSelector('#updateInstall');
  tamper=next+'/DayMark.html';
  await page.click('#updateInstall');await waitFor('验证失败');
  assert.equal(await page.evaluate(()=>files.size),1);
  tamper='';await page.evaluate(()=>files.set('DayMark.html','edited'));
  await page.click('#updateInstall');await waitFor('不匹配');
  assert.equal(await page.evaluate(()=>files.get('DayMark.html')),'edited');
  await page.evaluate(text=>{files.set('DayMark.html',text);window.damage=true},old.bytes.toString());
  await page.click('#updateInstall');await waitFor('已恢复');
  const fileHash=name=>page.evaluate(async name=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',files.get(name))),b=>b.toString(16).padStart(2,'0')).join(''),name);
  assert.equal(await fileHash('DayMark.html'),JSON.parse(old.manifest).sha256);
  await page.click('#updateInstall');await waitFor('重新加载');
  assert.equal(await fileHash('DayMark.html'),JSON.parse(update.manifest).sha256);
  assert.equal(await fileHash('.daymark-updates/previous.html'),JSON.parse(old.manifest).sha256);
  assert.ok(requests.every(url=>url.startsWith(base)&&!url.includes('?')));
  assert.deepEqual(errors,[]);
  // Reload the same temporary file with the actual verified bytes.
  fs.writeFileSync(file,update.bytes);await page.reload();
  assert.equal(await page.locator('meta[name=daymark-version]').getAttribute('content'),next);
  await page.evaluate(()=>localStorage.setItem('daymark:updates:attempt',String(Date.now()-86401000)));
  await page.click('#brand');await page.click('#updateAbout');await page.click('#updateAuto');await waitFor('最新版本');
  const count=requests.length;
  await page.reload();await page.waitForTimeout(240);assert.equal(requests.length,count);
  assert.deepEqual(errors,[]);
  // Exercise the native browser file writer against disposable origin-private files.
  const isolated=await browser.newPage();
  await isolated.route('https://program.test/**',route=>route.fulfill({contentType:'text/html',body:'<title>Isolated writer</title>'}));
  await isolated.goto('https://program.test/');
  await isolated.addScriptTag({content:fs.readFileSync(require.resolve('../src/worklog-update.js'),'utf8')});
  const disk=await isolated.evaluate(async({before,after,version})=>{
   const root=await navigator.storage.getDirectory(),file=await root.getFileHandle('DayMark.html',{create:true});
   const stream=await file.createWritable();await stream.write(before);await stream.close();
   const self=before.match(/name="daymark-self" content="([0-9a-f]{64})"/)[1];
   await DayMarkUpdater.replaceProgram(root,{version,self},new TextEncoder().encode(after),()=>{},()=>{});
   const previous=await (await root.getDirectoryHandle('.daymark-updates')).getFileHandle('previous.html');
   return (await (await file.getFile()).text())===after && (await (await previous.getFile()).text())===before;
  },{before:old.bytes.toString(),after:update.bytes.toString(),version:oldVersion});
  assert.equal(disk,true);
  await isolated.close();
  console.log('PASS: packaged file URL, opt-in, cooldown, tamper, edits, locks, rollback, install, reload');
 } finally {await browser.close();fs.unlinkSync(file)}
})().catch(e=>{console.error(e);process.exitCode=1});
