/* About-only decoration. No business data, storage, network, audio or preview controller. */
(function(root){
'use strict';
const mounted=new WeakMap();
function mount({dialog,body,locale}){
 mounted.get(dialog)?.destroy();
 const document=dialog.ownerDocument,window=document.defaultView,abort=new window.AbortController(),signal=abort.signal;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),fine=window.matchMedia('(hover:hover) and (pointer:fine)'),runs=new Map();
 const logo=body.querySelector('.about-logo'),svg=logo.querySelector('svg');
 svg.id='aboutLogoArt';svg.setAttribute('aria-hidden','true');
 const extra=document.createElementNS(svg.namespaceURI,'g');extra.innerHTML="<linearGradient id=\"aboutSheenGrad\" x1=\"0\" y1=\"-25\" x2=\"0\" y2=\"25\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0\" stop-color=\"#7bd6ff\" stop-opacity=\"0\"/><stop offset=\".2\" stop-color=\"#a7e6ff\" stop-opacity=\".28\"/><stop offset=\".45\" stop-color=\"#e5f6ff\" stop-opacity=\".70\"/><stop offset=\".6\" stop-color=\"#f4f0ff\" stop-opacity=\".62\"/><stop offset=\".8\" stop-color=\"#bdaaff\" stop-opacity=\".28\"/><stop offset=\"1\" stop-color=\"#bdaaff\" stop-opacity=\"0\"/></linearGradient><linearGradient id=\"aboutPearlEdge\" x1=\"0\" y1=\"-25\" x2=\"0\" y2=\"25\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#c4f0ff\" stop-opacity=\"0\"/><stop offset=\".35\" stop-color=\"#e9faff\" stop-opacity=\".24\"/><stop offset=\".5\" stop-color=\"#f9fcff\" stop-opacity=\".55\"/><stop offset=\".7\" stop-color=\"#e6dcff\" stop-opacity=\".2\"/><stop offset=\"1\" stop-color=\"#c9b8ff\" stop-opacity=\"0\"/></linearGradient><filter id=\"aboutPearlSoft\" x=\"-50%\" y=\"-30%\" width=\"200%\" height=\"160%\"><feGaussianBlur stdDeviation=\".45\"/></filter><clipPath id=\"aboutSheenClip\"><rect width=\"32\" height=\"32\" rx=\"9\"/></clipPath>";
 for(const node of [...extra.children]){node.setAttribute('data-about-decoration','');svg.querySelector('defs').append(node);}
 extra.innerHTML="<g clip-path=\"url(#aboutSheenClip)\" pointer-events=\"none\"><g id=\"aboutLogoSheen\" opacity=\"0\"><g transform=\"translate(16 16) rotate(-45)\"><path d=\"M-5-25 C4-18 8-6 6 5 C4 15 0 22-5 25 C0 13 1-12-5-25Z\" fill=\"url(#aboutSheenGrad)\" filter=\"url(#aboutPearlSoft)\"/><path d=\"M-5-25 C4-18 8-6 6 5 C4 15 0 22-5 25\" fill=\"none\" stroke=\"url(#aboutPearlEdge)\" stroke-width=\".65\" stroke-linecap=\"round\"/></g></g></g>";const light=extra.firstElementChild;light.setAttribute('data-about-decoration','');svg.querySelector(':scope > rect').after(light);
 // Independent hit light, below the original white mark. Hover sheen remains a separate gesture.
 const hitGradient=document.createElementNS(svg.namespaceURI,'radialGradient');hitGradient.id='aboutHitGrad';hitGradient.setAttribute('data-about-decoration','');hitGradient.innerHTML='<stop stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#c8e8ff" stop-opacity=".2"/>';svg.querySelector('defs').append(hitGradient);
 const hit=document.createElementNS(svg.namespaceURI,'rect');for(const [key,value]of Object.entries({id:'aboutLogoHit',width:'32',height:'32',rx:'9',fill:'url(#aboutHitGrad)',opacity:'0','pointer-events':'none','data-about-decoration':''}))hit.setAttribute(key,value);light.after(hit);
 const tip=document.createElement('span');tip.id='aboutTapFeedback';tip.className='about-feedback-layer';tip.setAttribute('aria-hidden','true');
 const status=document.createElement('span');status.id='aboutTapStatus';status.className='about-sr-only';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');dialog.append(tip,status);
 const refs={logo,logoSheen:svg.querySelector('#aboutLogoSheen'),tapFeedback:tip,tapStatus:status,close:dialog.querySelector('#dialogClose')};
 const $=id=>refs[id],getSelection=()=>window.getSelection(),getComputedStyle=el=>window.getComputedStyle(el),performance=window.performance;
 const requestAnimationFrame=fn=>window.requestAnimationFrame(fn),cancelAnimationFrame=id=>window.cancelAnimationFrame(id);
 let frame=0,logoHeld=null,sheen=null,hitMotion=null,selecting=false,destroyed=false,feedbackSerial=0;
 const MAX_TIP_FONT=32,STREAK_GAP=300,TIP_MS=680,TIP_RISE=48,MAX_FEEDBACK=16;
 const streak={count:0,level:0,lastAt:null,timer:0},feedbacks=[];
 const listen=(target,type,fn,options={})=>target.addEventListener(type,fn,{...(typeof options==='boolean'?{capture:options}:options),signal});
function canPlay(){return inputAllowed()&&!reduced.matches&&!selecting&&!logoHeld&&getSelection().isCollapsed&&getComputedStyle(dialog).transform==='none';}
function release(target,run){if(runs.get(target)!==run)return;run.layer?.remove();target.classList.remove('about-rhythm-active');target.dataset.rhythmState='idle';for(const key of ['followX','pointerX','waveStrength'])delete target.dataset[key];runs.delete(target);}
function stopText(){if(frame)cancelAnimationFrame(frame);frame=0;for(const [target,run] of runs)release(target,run);}
function inputAllowed(){return !destroyed&&dialog.open&&dialog.classList.contains('about-dialog')&&body.isConnected&&!document.hidden;}
function logoAllowed(){return inputAllowed()&&!reduced.matches;}
function syncLogoState(){$('logo').dataset.pulseState=logoHeld?'held':hasRewards()?'reward':sheen?'sheen':'idle';}
function clearHover(){const old=sheen;sheen=null;if(old)old.cancel();}
function hasRewards(){return feedbacks.length>0;}
function stopRewards(){resetStreak();hideFeedback();locale.bindText($('tapStatus'),'');}
function dropCapture(held){if(held?.kind==='pointer'&&$('logo').hasPointerCapture(held.pointerId))$('logo').releasePointerCapture(held.pointerId);}
function stopHit(){const old=hitMotion;hitMotion=null;if(old)old.cancel();}
function pulseHit(){
 stopHit();if(reduced.matches)return;
 // A new accepted hit starts bright immediately; no wait, queue, scale or whole-dialog flash.
 const a=hit.animate([{opacity:.5},{opacity:.16,offset:.35},{opacity:0}],{duration:180,easing:'ease-out',fill:'both'});hitMotion=a;
 a.finished.then(()=>{if(hitMotion!==a)return;hitMotion=null;a.cancel();},()=>{});
}
function stopLogoEffects(){clearHover();stopHit();const held=logoHeld;logoHeld=null;dropCapture(held);stopRewards();syncLogoState();}
function stopAll(){stopText();stopLogoEffects();}
function hoverLogo(){if(!logoAllowed()||logoHeld||hasRewards()||selecting||sheen)return;$('logo').dataset.hoverCount=String(Number($('logo').dataset.hoverCount||0)+1);const a=$('logoSheen').animate([{transform:'translate(-24px,24px)',opacity:0,offset:0},{opacity:1,offset:.1},{opacity:1,offset:.9},{transform:'translate(24px,-24px)',opacity:0,offset:1}],{duration:650,easing:'linear',fill:'both'});sheen=a;syncLogoState();a.finished.then(()=>{if(sheen!==a)return;sheen=null;a.cancel();syncLogoState();},()=>{});}
function criticalSpec(level){return{level,font:level<=3?18:level<=6?24:MAX_TIP_FONT,hue:220+75*(1-Math.exp(-Math.log2(level+1)/2))};}
function removeFeedback(item){
 const index=feedbacks.indexOf(item);if(index<0)return;
 feedbacks.splice(index,1);clearTimeout(item.timer);item.motion?.cancel();item.element.remove();syncLogoState();
}
function hideFeedback(){for(const item of [...feedbacks])removeFeedback(item);}
function paintFeedback(item){
 const {element:e,main,spec,count}=item,wanted=spec?.font||13;
 main.textContent=spec?locale.t('about.critical',{n:count}):locale.t('about.reward');
 main.style.color=spec?`hsl(${spec.hue} 72% ${document.documentElement.dataset.theme==='dark'?76:44}%)`:'var(--primary-ink)';
 e.dataset.mode=spec?'critical':'normal';e.dataset.level=String(spec?.level||0);e.dataset.fontTarget=String(wanted);
 const b=logo.getBoundingClientRect(),h=dialog.getBoundingClientRect(),sx=h.width/dialog.offsetWidth||1,sy=h.height/dialog.offsetHeight||1,right=b.right+10*sx;
 const available=Math.max(1,($('close').getBoundingClientRect().left-right)/sx-6);
 item.drift=Math.min(6,available*.06);const width=available-item.drift;
 e.style.left=((right-h.left)/sx-dialog.clientLeft)+'px';e.style.width=width+'px';
 // Every hit is measured at its final tier size: no inherited half-faded or half-grown text.
 const range=document.createRange();range.selectNodeContents(main);let fitted=wanted;
 for(;fitted>10;fitted-=.25){main.style.fontSize=fitted+'px';if(range.getBoundingClientRect().width/sx<=width-1)break;}
 main.style.fontSize=Math.max(10,fitted)+'px';range.detach();
 item.height=main.getBoundingClientRect().height/sy;
 // Center on the Logo, giving short upward travel room without moving the introduction.
 item.baseY=(b.top-h.top+b.height/2)/sy-dialog.clientTop-item.height/2;
 e.style.top=item.baseY+'px';
 item.rise=Math.min(TIP_RISE,Math.max(0,item.baseY-8));
}
function flightFrames(item){
 const move=(x,y,scale)=>`translate(${item.drift*x}px,${-item.rise*y}px) scale(${scale})`;
 return [{opacity:1,transform:move(0,0,1)},
  {opacity:.9,transform:move(.3,.4,.96),offset:.2},
  {opacity:.3,transform:move(.65,.78,.88),offset:.55},
  {opacity:0,transform:move(1,1,.8)}];
}
function emitFeedback(count,spec){
 // Reduced motion uses one quiet, freshly updated label, without flashes or animated trails.
 if(reduced.matches)hideFeedback();
 // Rendering can delay timer delivery; expired flights must not occupy the cap.
 for(const old of [...feedbacks])if(performance.now()>=old.expiresAt)removeFeedback(old);
 // A generous emergency bound, not a normal two/three-line display limit.
 // At pathological input rates coalesce into the newest flight without evicting
 // any older one, restarting a fade, extending a deadline or queuing a replay.
 if(feedbacks.length>=MAX_FEEDBACK){
  const latest=feedbacks.at(-1);latest.count=count;latest.spec=spec;paintFeedback(latest);
  latest.motion?.effect.setKeyframes(flightFrames(latest));return;
 }
 const element=document.createElement('span'),main=document.createElement('span');element.className='about-tap-feedback';main.className='about-tap-main';element.append(main);tip.append(element);
 const item={element,main,count,spec,motion:null,timer:0};
 element.dataset.feedbackId=String(++feedbackSerial);element.dataset.phase=reduced.matches?'quiet':'floating';feedbacks.push(item);paintFeedback(item);item.expiresAt=performance.now()+TIP_MS;
 if(!reduced.matches){
  // New hits never reposition, dim, restart or shorten any existing flight.
  const motion=element.animate(flightFrames(item),{duration:TIP_MS,easing:'cubic-bezier(.2,.65,.3,1)',fill:'both'});
  item.motion=motion;motion.finished.then(()=>{if(item.motion===motion)removeFeedback(item);},()=>{});
 }
 item.timer=setTimeout(()=>removeFeedback(item),TIP_MS);syncLogoState();
}
function resetStreak(){clearTimeout(streak.timer);streak.timer=0;streak.count=0;streak.level=0;streak.lastAt=null;}
function activationTime(event){
 const now=performance.now(),at=event?.timeStamp;
 return Number.isFinite(at)&&at>=0&&at<=now?at:now;
}
function armStreakEnd(){
 clearTimeout(streak.timer);const expected=streak.lastAt;
 streak.timer=setTimeout(()=>{
  streak.timer=0;if(streak.lastAt!==expected)return;
  if(performance.now()-expected<STREAK_GAP){armStreakEnd();return;}
  // A timely input may already be queued while rendering blocks the main thread.
  // Expire the announcement only; the next activation compares its own timestamp
  // against the retained baseline. Real gaps >=300ms still restart at one.
  locale.bindText($('tapStatus'),'');
 },Math.max(1,STREAK_GAP-(performance.now()-expected)));
}
function resetSession(){resetStreak();hideFeedback();locale.bindText($('tapStatus'),'');for(const key of ['rewardCount','pressCount','criticalCount'])$('logo').dataset[key]='0';}
function beginPress(kind,detail){if(!inputAllowed()||logoHeld)return null;clearHover();stopText();const held={kind,...detail};logoHeld=held;$('logo').dataset.pressCount=String(Number($('logo').dataset.pressCount||0)+1);syncLogoState();return {held};}
function showReward(at){if(streak.lastAt!==null&&(at<streak.lastAt||at-streak.lastAt>=STREAK_GAP))resetStreak();streak.count++;streak.lastAt=at;streak.level=Math.floor(streak.count/10);const spec=streak.count>=10?criticalSpec(streak.level):null;logo.dataset.rewardCount=String(Number(logo.dataset.rewardCount||0)+1);armStreakEnd();pulseHit();emitFeedback(streak.count,spec);if(spec){if(streak.count%10===0){logo.dataset.criticalCount=String(Number(logo.dataset.criticalCount||0)+1);locale.bind($('tapStatus'),'about.criticalSpeech',{n:spec.level});}}else if(streak.count===1)locale.bind($('tapStatus'),'about.reward');}
function finishPress(activate,event){if(!logoHeld)return;const held=logoHeld;logoHeld=null;dropCapture(held);if(!inputAllowed()){stopLogoEffects();return;}if(activate)showReward(activationTime(event));syncLogoState();}
function activateLogo(event){if(beginPress('activation',{}))finishPress(true,event);}
function createRun(target,x,y,now){const box=target.getBoundingClientRect(),source=target.querySelector('.about-rhythm-source'),parts=[];let layer=null,radius=24,amplitude=Number(target.dataset.rhythm)||0;
 if(source){const node=source.firstChild;if(!node||node.nodeType!==Node.TEXT_NODE)return null;const text=node.data,font=getComputedStyle(source),range=document.createRange();radius=Math.max(22,parseFloat(font.fontSize)*1.55);const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(locale.getLanguage(),{granularity:'grapheme'}).segment(text)].map(s=>({text:s.segment,index:s.index})):(()=>{let index=0;return Array.from(text,s=>{const p={text:s,index};index+=s.length;return p;});})();
  for(const s of segments){if(/^\s+$/u.test(s.text))continue;range.setStart(node,s.index);range.setEnd(node,s.index+s.text.length);const r=range.getBoundingClientRect();if(r.width>0)parts.push({text:s.text,left:r.left-box.left,top:r.top-box.top,height:r.height,cx:r.left-box.left+r.width/2,cy:r.top-box.top+r.height/2});}range.detach();if(!parts.length)return null;
  layer=document.createElement('span');layer.className='about-rhythm-layer';layer.setAttribute('aria-hidden','true');for(const p of parts){const glyph=document.createElement('span');glyph.className='about-rhythm-glyph';glyph.textContent=p.text;Object.assign(glyph.style,{left:p.left+'px',top:p.top+'px',font:font.font,lineHeight:p.height+'px',color:font.color,letterSpacing:font.letterSpacing});layer.append(glyph);p.element=glyph;}target.append(layer);target.classList.add('about-rhythm-active');
 }
 const left=parts.length?Math.min(...parts.map(p=>p.cx)):0,right=parts.length?Math.max(...parts.map(p=>p.cx)):box.width,run={box,parts,layer,radius,amplitude,left,right,x:x-box.left,y:y-box.top,wantedX:x-box.left,wantedY:y-box.top,strength:0,lastFrame:now,hovered:true};runs.set(target,run);return run;
}
function wake(){if(!frame){const now=performance.now();for(const run of runs.values())run.lastFrame=now;frame=requestAnimationFrame(tick);}}
function track(target,x,y){
 if(!canPlay())return;const now=performance.now(),existing=runs.get(target),run=existing||createRun(target,x,y,now);if(!run)return;
 const nextX=x-run.box.left,nextY=y-run.box.top;
 // Compare against the last accepted position so slow movement accumulates,
 // while sub-1.5px jitter neither changes the pose nor wakes a settled flight.
 if(existing&&run.hovered&&Math.hypot(nextX-run.wantedX,nextY-run.wantedY)<1.5)return;
 run.wantedX=nextX;run.wantedY=nextY;run.hovered=true;wake();
}
function leave(target){const run=runs.get(target);if(run){run.hovered=false;wake();}}
function tick(now){frame=0;if(!canPlay()){stopAll();return;}

 let unsettled=false;
 for(const [target,run] of runs){
  const dt=Math.min(50,Math.max(0,now-run.lastFrame));run.lastFrame=now;
  const follow=1-Math.exp(-dt/145),goal=run.hovered?1:0;
  run.x+=(run.wantedX-run.x)*follow;run.y+=(run.wantedY-run.y)*follow;
  run.strength+=(goal-run.strength)*(1-Math.exp(-dt/(run.hovered?70:130)));
  const positionSettled=Math.abs(run.wantedX-run.x)<.02&&Math.abs(run.wantedY-run.y)<.02;
  if(positionSettled){run.x=run.wantedX;run.y=run.wantedY;}
  if(Math.abs(goal-run.strength)<.001)run.strength=goal;
  if(!run.hovered&&run.strength===0){release(target,run);continue;}
  const settled=positionSettled&&run.strength===goal;
  target.dataset.rhythmState=run.hovered?(settled?'held':'tracking'):'settling';target.dataset.followX=run.x.toFixed(3);target.dataset.pointerX=run.wantedX.toFixed(3);target.dataset.waveStrength=run.strength.toFixed(3);
  for(const p of run.parts){const z=(p.cx-run.x)/run.radius,vertical=Math.exp(-Math.pow((p.cy-run.y)/(p.height*.9),2)),wave=(1-1.8*z*z)*Math.exp(-z*z),dy=-run.amplitude*run.strength*wave*vertical,value=`translateY(${dy.toFixed(3)}px)`;if(p.element.style.transform!==value)p.element.style.transform=value;}
  if(!settled)unsettled=true;
 }
 // Keep the layer/pose while hovered, but spend no frames on a stationary pose.
 if(unsettled)frame=requestAnimationFrame(tick);
}

// Only Logo events suppress defaults. Other global listeners observe/clean decoration.
listen(logo,'pointerenter',e=>{if(e.pointerType==='mouse'&&e.buttons===0&&fine.matches)hoverLogo();});
listen(logo,'pointerdown',e=>{if(e.button!==0||!e.isPrimary)return;e.preventDefault();logo.classList.add('pointer-focus');logo.focus({preventScroll:true});const started=beginPress('pointer',{pointerId:e.pointerId});if(started)logo.setPointerCapture(e.pointerId);});
listen(logo,'mousedown',e=>{if(e.button===0)e.preventDefault();});
listen(logo,'selectstart',e=>e.preventDefault());listen(logo,'dragstart',e=>e.preventDefault());
listen(logo,'pointerup',e=>{if(logoHeld?.kind!=='pointer'||logoHeld.pointerId!==e.pointerId)return;const b=logo.getBoundingClientRect();finishPress(e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom,e);});
listen(logo,'lostpointercapture',()=>{if(logoHeld?.kind==='pointer')finishPress(false);});
listen(logo,'keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();if(!e.repeat)beginPress('key',{key:e.key});});
listen(logo,'keyup',e=>{if(e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();if(logoHeld?.kind==='key'&&logoHeld.key===e.key)finishPress(true,e);});
listen(document,'keydown',()=>logo.classList.remove('pointer-focus'),true);
listen(logo,'blur',()=>{logo.classList.remove('pointer-focus');if(logoHeld?.kind==='key')finishPress(false);});
listen(logo,'click',e=>{if(e.detail===0&&!logoHeld)activateLogo(e);});
for(const target of body.querySelectorAll('[data-rhythm]')){const hit=target.querySelector('.about-rhythm-source')||target;const move=e=>{if(e.pointerType==='mouse'&&e.buttons===0&&fine.matches)track(target,e.clientX,e.clientY);};listen(hit,'pointerenter',move);listen(hit,'pointermove',move);listen(hit,'pointerleave',()=>leave(target));}
listen(window,'pointerdown',e=>{selecting=true;if(logo.contains(e.target))stopText();else stopAll();},true);
listen(window,'pointerup',()=>{selecting=false;},true);listen(window,'pointercancel',()=>{selecting=false;stopAll();},true);
listen(window,'blur',()=>{selecting=false;stopAll();});listen(window,'resize',stopAll);listen(document,'visibilitychange',stopAll);
listen(document,'selectionchange',()=>{if(!getSelection().isCollapsed)stopAll();});listen(body,'scroll',stopAll);
listen(reduced,'change',stopAll);listen(fine,'change',stopAll);
function refreshPresentation(){
 stopText();clearHover();const held=logoHeld;logoHeld=null;dropCapture(held);
 // Keep each live hit's own animation/deadline. Older trails are decorative and may be dropped
 // on text-metric changes; the newest translated reward retains its identity and opacity.
 const latest=feedbacks.at(-1);for(const item of [...feedbacks])if(item!==latest)removeFeedback(item);
 if(latest){paintFeedback(latest);latest.motion?.effect.setKeyframes(flightFrames(latest));}
 syncLogoState();
}
const unsubscribe=locale.subscribe(refreshPresentation),themeObserver=new window.MutationObserver(refreshPresentation);
themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
function destroy(){if(destroyed)return;destroyed=true;abort.abort();unsubscribe();themeObserver.disconnect();stopAll();tip.remove();status.remove();svg.querySelectorAll('[data-about-decoration]').forEach(el=>el.remove());if(mounted.get(dialog)===controller)mounted.delete(dialog);}
// A queued close event from an older dialog must not dispose a just-reopened instance.
listen(dialog,'close',()=>{if(!dialog.open)destroy();});
const controller=Object.freeze({destroy});mounted.set(dialog,controller);locale.bind(logo,'about.tap',{},'aria-label');resetSession();return controller;
}
const api=Object.freeze({mount});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WorklogAbout=api;
})(globalThis);
