'use strict';
// Native Event.timeStamp / performance.now only: Playwright's clock API patches
// Event.timeStamp and masks the input-queue delay this regression must exercise.
// All business data is synthetic memory data. No personal folder/profile access.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const base=read('persistence-regression.cjs').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1],fixture=read('archive-toggle-regression.cjs').match(/const fixture=String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const html=P.readApplication().replace('await bootFiles();',()=>base+fixture+'window.restartTest={open:showAbout,ready:()=>!monthlyBusy};');
const out=P.outputDir(__filename);fs.mkdirSync(out,{recursive:true});const checks=[],observations=[],errors=[];
(async()=>{const browser=await connectTestBrowser();try{
 const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai'}),p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.inputTrace=[];document.addEventListener('pointerup',e=>{if(e.target.closest?.('#aboutLogo'))inputTrace.push({inputAt:e.timeStamp,handledAt:performance.now(),trusted:e.isTrusted});},true);});
 await p.route('**/*',r=>r.request().url().startsWith('https://about-restart.test/')?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.goto('https://about-restart.test/');await p.waitForFunction(()=>window.restartTest&&restartTest.ready());const business=await p.evaluate(()=>archiveTest.state());await p.evaluate(()=>restartTest.open());await p.evaluate(async()=>{await Promise.all(document.getElementById('dialog').getAnimations().map(a=>a.finished.catch(()=>{})));window.originalAboutLogo=document.getElementById('aboutLogo');});
 const box=await p.locator('#aboutLogo').boundingBox(),tap=()=>p.mouse.click(box.x+box.width/2,box.y+box.height/2),label=()=>p.locator('#aboutTapFeedback .about-tap-feedback').last().textContent();
 async function burst(n){for(let i=1;i<=n;i++){if(i>1)await p.waitForTimeout(55);await tap();assert.equal(await label(),i>=10?'暴击 ×'+i:'摸鱼 +1');}}
 await burst(15);checks.push('first native mouse streak reaches critical');
 for(const gap of [380,700,1500]){await p.waitForTimeout(gap);await burst(12);assert.equal(await p.evaluate(()=>originalAboutLogo===document.getElementById('aboutLogo')),true);checks.push('critical retriggers in same dialog after '+gap+'ms idle');}
 // Already-critical -> real idle -> second burst. Delay the 10th input's delivery,
 // not its occurrence, with an explicit 400ms test-only renderer stall.
 for(let round=0;round<3;round++){
  await p.waitForTimeout(800);await p.evaluate(()=>inputTrace=[]);await burst(9);
  await p.evaluate(()=>{setTimeout(()=>{window.stallStart=performance.now();const end=performance.now()+400;while(performance.now()<end){}window.stallEnd=performance.now();},20);});
  await p.waitForTimeout(70);await tap();
  const detail=await p.evaluate(()=>({times:inputTrace,stallStart,stallEnd,sameLogo:originalAboutLogo===document.getElementById('aboutLogo')})),a=detail.times.at(-2),z=detail.times.at(-1),text=await label();
  const record={round,text,inputGap:z.inputAt-a.inputAt,handlerGap:z.handledAt-a.handledAt,deliveryDelay:z.handledAt-z.inputAt,...detail};observations.push(record);
  fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify({checks,observations,errors},null,2));
  assert.ok(detail.times.every(e=>e.trusted),'real automated Chrome input, not dispatched DOM events');
  assert.ok(record.inputGap>0&&record.inputGap<300,'fixture must deliver a timely physical-input timestamp');
  assert.ok(record.handlerGap>300&&record.deliveryDelay>250,'fixture must actually delay handler delivery across the threshold');
  assert.equal(text,'暴击 ×10','queued timely input must not be mistaken for a real 300ms gap');assert.equal(detail.sameLogo,true);
  // After the queue drains, a genuine idle gap must still restart normally.
  await p.waitForTimeout(380);await tap();assert.equal(await label(),'摸鱼 +1');
 }
 checks.push('three interrupted/restarted bursts preserve timely queued tenth hit despite >300ms handler delay');
 checks.push('real >=300ms idle still resets to ordinary reward; configured boundary respected');
 // Conversely, two genuinely separated inputs queued behind one longer stall
 // must not become a false combo just because their handlers run back-to-back.
 await p.waitForTimeout(380);await p.evaluate(()=>inputTrace=[]);await burst(9);
 await p.evaluate(()=>{setTimeout(()=>{const end=performance.now()+650;while(performance.now()<end){}},20);});
 await p.waitForTimeout(70);const queuedFirst=tap();await p.waitForTimeout(380);const queuedSecond=tap();await Promise.all([queuedFirst,queuedSecond]);
 const compressed=await p.evaluate(()=>inputTrace.slice(-2)),first=compressed[0],second=compressed[1];
 const separated={case:'separated-inputs-compressed-delivery',inputGap:second.inputAt-first.inputAt,handlerGap:second.handledAt-first.handledAt,text:await label(),times:compressed};observations.push(separated);
 fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify({checks,observations,errors},null,2));
 assert.ok(separated.inputGap>=300,'genuinely separated inputs');assert.ok(separated.handlerGap<300,'delivery was compressed by the stall');assert.equal(separated.text,'摸鱼 +1');checks.push('queued inputs >=300ms apart remain disconnected even with compressed delivery');
 // Explicit lifecycle cleanup is not the same as an inactivity timeout.
 await p.waitForTimeout(380);await burst(12);await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await tap();assert.equal(await label(),'摸鱼 +1');checks.push('explicit blur cleanup still resets the streak');
 await p.waitForTimeout(700);assert.equal(await p.locator('.about-tap-feedback').count(),0);assert.equal(await p.evaluate(()=>archiveTest.state()),business);assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,observations,errors,scope:'Synthetic memory data, native browser clocks and trusted automated mouse input, controlled main-thread stalls. Reproduces queue-timing defect, not proof of the user device cause.'},null,2));console.log('PASS: '+checks.length+' native streak restart checks');
 await context.close();
}finally{await browser.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
