// Distributed inside DayMark.html. Only the release pipeline binds the trusted key.
(() => {
'use strict';
const origin = 'https://cmyk-labs.github.io/DayMark/updates/';
const releases = 'https://github.com/cmyk-labs/DayMark/releases/';
const app = 'DayMark.html', limit = 16 * 1024 * 1024;
const versionPattern = /^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const utf8 = new TextEncoder();
const decode = bytes => new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
const base64 = s => Uint8Array.from(atob(s),ch => ch.charCodeAt(0));
const algorithm = {name:'ECDSA',hash:'SHA-256'};
const fail = code => { throw new Error(code); };
async function hash(bytes) {
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
}
function newer(a,b) {
 if(!versionPattern.test(a)||!versionPattern.test(b))fail('untrusted');
 const next=a.slice(1).split('.').map(Number), current=b.slice(1).split('.').map(Number);
 for(let i=0;i<3;i++)if(next[i]!==current[i])return next[i]>current[i];
 return false;
}
async function get(path,max) {
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 try {
  const response=await fetch(origin+path,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal});
  if(!response.ok||Number(response.headers.get('Content-Length'))>max)fail('offline');
  const reader=response.body.getReader(),chunks=[];
  let length=0;
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   length+=value.length;
   if(length>max){controller.abort();fail('untrusted');}
   chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
 } finally {clearTimeout(timeout);}
}
async function verifiedManifest(key,bytes,signature) {
 const publicKey=await crypto.subtle.importKey('spki',base64(key),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 if(!await crypto.subtle.verify(algorithm,publicKey,signature,bytes))fail('untrusted');
 const m=JSON.parse(decode(bytes));
 if(m.product!=='DayMark'||!versionPattern.test(m.version)||!Number.isSafeInteger(m.size)||m.size<1||m.size>limit||
    !/^[a-f0-9]{64}$/.test(m.sha256)||typeof m.requiresMigration!=='boolean'||
    !['zh-CN','en'].every(lang=>Array.isArray(m.notes?.[lang])&&m.notes[lang].every(s=>typeof s==='string')))fail('untrusted');
 return m;
}
async function validateFile(bytes,version,key,expected) {
 // The fingerprint covers the original bytes, with just its own fixed-width field zeroed.
 const text=decode(bytes);
 const match=text.match(/<meta name="daymark-self" content="([0-9a-f]{64})">/);
 if(!match||text.match(/<meta\s+name="daymark-version" content="(v[\d.]+)">/)?.[1]!==version||
    !text.includes('<meta name="daymark-key" content="'+key+'">')||
    (expected&&expected!==match[1])||
    await hash(utf8.encode(text.replace(match[0],match[0].replace(match[1],'0'.repeat(64)))))!==match[1])fail('modified');
}
async function downloadProgram(m,key){
 const bytes=await get(m.version+'/'+app,m.size);
 if(bytes.length!==m.size||await hash(bytes)!==m.sha256)fail('untrusted');
 await validateFile(bytes,m.version,key);
 return bytes;
}
async function read(handle){
 const file=await handle.getFile();
 if(file.size>limit)fail('modified');
 return new Uint8Array(await file.arrayBuffer());
}
async function write(handle,bytes,check=async()=>{},beforeClose=()=>{}){
 const stream=await handle.createWritable({mode:'exclusive'});
 try {await check();await stream.write(bytes);await check();beforeClose();await stream.close();}
 catch(error){await stream.abort().catch(()=>{});throw error;}
}
async function replaceProgram(root,config,bytes,stillSafe,progress){
 const file=await root.getFileHandle(app);
 const old=await read(file);
 await validateFile(old,config.version,config.key,config.self);
 const before=await hash(old),after=await hash(bytes);
 progress('backup');
 const dir=await root.getDirectoryHandle('.daymark-updates',{create:true});
 const backup=await dir.getFileHandle('previous.html',{create:true});
 const prior=await read(backup);
 if(prior.length){
  const v=decode(prior).match(/<meta\s+name="daymark-version" content="(v[\d.]+)">/)?.[1];
  if(!v)fail('modified');
  await validateFile(prior,v,config.key);
 }
 stillSafe();
 const previousDigest=await hash(prior);
 await write(backup,old,async()=>{
  if(await hash(await read(backup))!==previousDigest)fail('modified');
  stillSafe();
 });
 if(await hash(await read(backup))!==before)fail('backupError');
 progress('writing');
 const verify=async()=>{
  if(await hash(await read(file))!==before)fail('modified');
  stillSafe();
 };
 // A failed write before close leaves the original intact. Restore only a failed commit.
 let committing=false;
 try {
  await write(file,bytes,verify,()=>{committing=true});
  if(await hash(await read(file))!==after)fail('writeError');
 }catch(error){
  if(!committing)throw error;
  try{
   const disk=await hash(await read(file));
   if(disk===before)fail('unchanged');
   if(await hash(await read(backup))!==before)fail('backupError');
   await write(file,old,async()=>{if(await hash(await read(file))!==disk)fail('modified')});
   if(await hash(await read(file))!==before)fail('writeError');
  }catch(recovery){if(recovery.message==='unchanged')fail('unchanged');fail('recover');}
  fail('restored');
 }
}
function mount({locale,programDirectory,canInstall,hold}){
 const doc=document, el=id=>doc.getElementById(id), msg=k=>locale.t('update.'+k);
 const field=k=>doc.querySelector('meta[name="daymark-'+k+'"]')?.content;
 const config={version:field('version'),key:field('key'),self:field('self')};
 const bound=!!config.key&&config.key!=='unbound';
 const path=location.pathname.split('/').map(part=>decodeURIComponent(part));
 const native=location.protocol==='file:'&&path.at(-1)===app&&typeof showDirectoryPicker==='function'&&!!navigator.locks;
 const pref='daymark:updates:';
 const readPref=k=>{try{return localStorage.getItem(pref+k)}catch{return null}};
 const save=(k,v)=>{try{localStorage.setItem(pref+k,v)}catch{}};
 let manifest=null,checking=false,installing=false,applied=false,status='',sequence=0;
 const panel=doc.createElement('dialog');
 panel.className='dm-update';panel.id='updateDialog';panel.setAttribute('aria-labelledby','updateTitle');
 doc.body.append(panel);
 const badge=doc.createElement('button');
 badge.type='button';badge.id='updateBadge';badge.className='dm-update-badge';
 badge.hidden=true;el('brand').after(badge);
 function node(tag,text,style=''){
  const n=doc.createElement(tag);n.textContent=text;n.className=style;return n;
 }
 function button(text,action,primary=false){
  const b=node('button',text,'button'+(primary?' primary':''));
  b.type='button';b.onclick=action;return b;
 }
 function link(text,href){
  const a=node('a',text,'button');a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
 }
 function refresh(){
  const available=manifest&&newer(manifest.version,config.version);
  badge.hidden=!available||readPref('ignore')===manifest.version;
  badge.textContent='↑ '+msg('new');
  if(el('updateAbout'))el('updateAbout').textContent=config.version+' · '+msg(available?'new':'title');
  if(!panel.open)return;
  const focus=doc.activeElement?.id;
  const title=node('h2',msg(applied?'complete':available?'available':'title'));title.id='updateTitle';
  const ver=node('p',config.version+(available?'  →  '+manifest.version:''),'dm-versions');
  const footer=node('div','','dm-update-actions');
  const state=node('p',status?msg(status):'','dm-update-state');
  state.setAttribute('role','status');
  panel.replaceChildren(title,ver);
  if(available&&!applied&&!installing){
   const list=node('ul','');
   for(const note of manifest.notes[locale.getLanguage()].slice(0,5))list.append(node('li',note));
   const notes=link(msg('notes'),releases+'tag/'+manifest.version);notes.className='dm-link';panel.append(list,notes);
   if(native||manifest.requiresMigration)panel.append(node('p',msg(manifest.requiresMigration?'migration':'scope'),'field-note'));
  }
  if(bound&&!installing&&!applied){
   const label=node('label','','dm-auto'),check=doc.createElement('input');
   check.type='checkbox';check.id='updateAuto';check.checked=readPref('auto')==='on';
   check.onchange=()=>{save('auto',check.checked?'on':'off');if(check.checked)autoCheck();else sequence++;};
   label.append(check,msg('auto'));
   const auto=node('div','','dm-auto');label.className='dm-auto-label';auto.append(label);panel.append(auto);
   if(available){const retry=button(msg('check'),()=>checkNow(false));retry.id='updateRetry';retry.disabled=checking;auto.append(retry)}
   const last=Number(readPref('last'));
   panel.append(node('p',msg('privacy')+(last?' '+msg('last')+new Date(last).toLocaleString(locale.getLanguage()):''),'field-note'));
  }
  if(!bound)panel.append(node('p',msg('manual'),'field-note'));
  if(available&&!native&&!applied&&!manifest.requiresMigration)panel.append(node('p',msg('unsupported'),'field-note'));
  panel.append(state,footer);
  if(applied){footer.append(button(msg('reload'),()=>location.reload(),true));return}
  if(installing)return;
  if(available)footer.append(button(msg('ignore'),()=>{save('ignore',manifest.version);panel.close();refresh()}));
  footer.append(button(msg(available?'defer':'later'),()=>panel.close()));
  const manual=!bound||!native||manifest?.requiresMigration||['offline','failed','permission','modified','unchanged','backupError','restored'].includes(status);
  if(manual&&(available||!bound||status==='offline'))footer.append(link(msg('download'),releases+(available?'download/'+manifest.version:'latest/download')+'/'+app));
  if(bound){
   const b=button(msg('check'),()=>checkNow(false),!available);b.id='updateCheck';b.disabled=checking;if(!available)footer.append(b);
   if(available&&native&&!manifest.requiresMigration){
    const install=button(msg('install'),installNow,true);install.id='updateInstall';install.disabled=checking;footer.append(install);
   }
  }
  if(focus&&panel.contains(el(focus)))el(focus).focus({preventScroll:true});
 }
 function show(){if(!panel.open)panel.showModal();refresh();panel.querySelector('button.primary:not(:disabled),button#updateCheck:not(:disabled)')?.focus()}
 badge.onclick=show;
 panel.addEventListener('keydown',e=>e.stopPropagation());
 panel.addEventListener('cancel',e=>{if(installing||applied)e.preventDefault()});
 window.addEventListener('beforeunload',e=>{if(installing){e.preventDefault();e.returnValue=''}});
 locale.subscribe(refresh);
 async function checkNow(silent){
  if(checking||installing||applied||!bound)return;
  const id=++sequence;
  checking=true;save('attempt',Date.now());
  status='checking';refresh();
  try{
   const [json,sig]=await Promise.all([get('latest.json',65536),get('latest.sig',64)]);
   const next=await verifiedManifest(config.key,json,sig);
   if(id!==sequence)return;
   if(manifest&&newer(manifest.version,next.version))fail('untrusted');
   save('cache',JSON.stringify([decode(json),btoa(String.fromCharCode(...sig))]));
   manifest=next;save('last',Date.now());status=newer(next.version,config.version)?'':'current';
  } catch(e){status=silent?'':e.message==='untrusted'?'untrusted':'offline';}
  finally{checking=false;if(id!==sequence)status='';refresh();}
 }
 // A notification should survive a reload during the daily cooldown. Never trust
 // browser storage alone, even for the version or release notes.
 async function restoreNotice(){
  try{
   const [text,sig]=JSON.parse(readPref('cache'));
   if(typeof text!=='string'||text.length>65536||typeof sig!=='string'||sig.length>100)return;
   const cached=await verifiedManifest(config.key,utf8.encode(text),base64(sig));
   if(!manifest&&!checking&&newer(cached.version,config.version)){manifest=cached;refresh()}
  }catch{} // Missing, expired or invalid local entry.
 }
 function autoCheck(){
  if(!bound||readPref('auto')!=='on'||doc.hidden)return;
  const elapsed=Date.now()-Number(readPref('attempt'));
  if(elapsed>=86400000||elapsed<0)void checkNow(true);
 }
 async function installNow(){
  if(!native||!bound||!manifest||checking||installing||applied||manifest.requiresMigration||!newer(manifest.version,config.version))return;
  const candidate=manifest;
  const safe=()=>{if(!canInstall())fail('busy')};
  const progress=key=>{status=key;refresh()};
  installing=true;
  try{
   safe();
   let root=programDirectory();
   if(!root||root.kind!=='directory'||root.name!==path.at(-2)||['daymark-data','工作记录系统'].includes(root.name)){
    root=await showDirectoryPicker({id:'daymark-program',mode:'readwrite'});
   }else if(await root.requestPermission({mode:'readwrite'})!=='granted')fail('permission');
   if(!root.name||root.name!==path.at(-2)||['daymark-data','工作记录系统'].includes(root.name))fail('modified');
   progress('downloading');
   const bytes=await downloadProgram(candidate,config.key);
   await navigator.locks.request('daymark-program-update',{ifAvailable:true},async lock=>{
    if(!lock)fail('busy');
    safe();
    const release=hold();
    try{await replaceProgram(root,config,bytes,safe,progress);applied=true;status='done';}
    finally{if(!applied)release();}
   });
  }catch(e){
   status=e.name==='AbortError'?'cancelled':['modified','busy','untrusted','backupError','restored','recover','unchanged','permission'].includes(e.message)?e.message:'failed';
  }finally{installing=false;refresh()}
 }
 if(bound){
  if(!readPref('auto')){
   const prompt=node('div','','dm-opt-in');
   prompt.append(node('span',msg('ask')),button(msg('no'),()=>choose(false)),button(msg('enable'),()=>choose(true),true));
   function choose(on){save('auto',on?'on':'off');prompt.remove();if(on)autoCheck()}
   el('main').prepend(prompt);
   locale.subscribe(()=>{if(prompt.isConnected){const [text,no,yes]=prompt.children;text.textContent=msg('ask');no.textContent=msg('no');yes.textContent=msg('enable')}});
  }
  void restoreNotice();autoCheck();setInterval(autoCheck,3600000);doc.addEventListener('visibilitychange',autoCheck);
 }
 return {about(){
  const b=button('',show);b.id='updateAbout';
  el('dialog').querySelector('.dialog-header').prepend(b);refresh();
 }};
}
globalThis.DayMarkUpdater=Object.freeze({mount,verifiedManifest,replaceProgram,newer,validateFile,downloadProgram});
})();
