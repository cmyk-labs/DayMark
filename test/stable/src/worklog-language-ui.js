/* In-place language switching: no renderer, business IO, dialog rebuild or editor commit. */
(function(root){
'use strict';
const attached=new WeakMap();
function attach(locale,{document:doc=root.document,rich=root.WorklogRich}={}){
 if(!doc||!locale?.translate)throw TypeError('A document and language instance are required');
 if(attached.has(doc)){const old=attached.get(doc);if(old.locale!==locale)throw Error('A different language instance is already attached');return old;}
 const win=doc.defaultView||root,abort=new AbortController(),composing=new Set(),buttons=[];let pending=null,destroyed=false,restoreFrame=0,scrollIntent=0;
 const style=doc.createElement('style');style.id='daymark-language-controls';style.textContent='.language-toggle{flex:0 0 auto;min-width:36px;height:32px;border:1px solid var(--border);background:var(--surface);color:var(--text-2);font:600 12px/1 system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap}.sidebar-foot>.language-toggle{width:32px;min-width:32px;height:32px;border:0;background:none;font-family:inherit;font-weight:500;color:var(--text-2);letter-spacing:0}.sidebar-foot>.language-toggle:hover{background:var(--surface-3)}.language-toggle[aria-busy="true"]{opacity:.65}';doc.head.append(style);
 function makeButton(id,parent){if(!parent)return;const button=doc.createElement('button');button.id=id;button.type='button';button.className='icon-button language-toggle';button.setAttribute('data-language-toggle','');parent.appendChild(button);buttons.push(button);}
 makeButton('languageToggle',doc.querySelector('.sidebar-foot'));
 function labels(){for(const button of buttons){button.textContent=locale.toggleLabel();button.title=locale.toggleTitle();button.setAttribute('aria-label',locale.toggleTitle());if(pending)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');}}
 function capture(){const active=doc.activeElement,selection=win.getSelection?.();let range=null,input=null;try{if(selection?.rangeCount)range=selection.getRangeAt(0).cloneRange();if(active&&typeof active.selectionStart==='number')input={start:active.selectionStart,end:active.selectionEnd,direction:active.selectionDirection};}catch{}
  const scrollers=[...doc.querySelectorAll('*')].filter(el=>{if(el.scrollTop||el.scrollLeft)return true;if(typeof el.scrollTop!=='number')return false;const css=win.getComputedStyle(el);return /^(auto|scroll|overlay)$/.test(css.overflowY)||/^(auto|scroll|overlay)$/.test(css.overflowX);});if(doc.scrollingElement&&!scrollers.includes(doc.scrollingElement))scrollers.push(doc.scrollingElement);return {active,range,input,anchor:selection?.anchorNode,anchorOffset:selection?.anchorOffset,focus:selection?.focusNode,focusOffset:selection?.focusOffset,scroll:scrollers.map(el=>[el,el.scrollLeft,el.scrollTop])};
 }
 function restore(state){if(destroyed)return;const {active,range,input,scroll}=state;if(active?.isConnected&&doc.activeElement!==active)active.focus?.({preventScroll:true});if(input&&active?.isConnected)try{active.setSelectionRange(input.start,input.end,input.direction);}catch{}
  try{if(range?.startContainer.isConnected&&range.endContainer.isConnected){const selection=win.getSelection?.();if(selection&&(selection.anchorNode!==state.anchor||selection.anchorOffset!==state.anchorOffset||selection.focusNode!==state.focus||selection.focusOffset!==state.focusOffset)){if(selection.setBaseAndExtent&&state.anchor?.isConnected&&state.focus?.isConnected)selection.setBaseAndExtent(state.anchor,state.anchorOffset,state.focus,state.focusOffset);else{selection.removeAllRanges();selection.addRange(range);}}}}catch{/* A changed UI-only selection must not prevent restoring scroll. */}
  for(const [el,x,y]of scroll)if(el.isConnected){el.scrollLeft=x;el.scrollTop=y;}
 }
 function apply(){if(destroyed)return;const state=capture(),intent=scrollIntent;doc.documentElement.lang=locale.getLanguage();doc.documentElement.setAttribute('data-language',locale.getLanguage());locale.translate(doc);rich?.translateRendered?.(doc);labels();restore(state);if(restoreFrame)win.cancelAnimationFrame(restoreFrame);restoreFrame=win.requestAnimationFrame(()=>{restoreFrame=0;if(intent!==scrollIntent)return;for(const [el,x,y]of state.scroll)if(el.isConnected){el.scrollLeft=x;el.scrollTop=y;}});}
 function composingNow(){for(const el of composing)if(!el.isConnected)composing.delete(el);return composing.size>0;}
 function request(next){if(destroyed)return false;if(next!=='en'&&next!=='zh-CN')throw RangeError('Unsupported interface language');if(composingNow()){pending=next===locale.getLanguage()?null:next;labels();return false;}pending=null;locale.setLanguage(next);labels();return true;}
 function toggle(){return request((pending||locale.getLanguage())==='zh-CN'?'en':'zh-CN');}
 function target(event){const el=event.target?.closest?.('[data-language-toggle]');return buttons.includes(el)?el:null;}
 doc.addEventListener('pointerdown',event=>{if(target(event)){event.preventDefault();event.stopImmediatePropagation();}},{capture:true,signal:abort.signal});
 doc.addEventListener('mousedown',event=>{if(target(event)){event.preventDefault();event.stopImmediatePropagation();}},{capture:true,signal:abort.signal});
 doc.addEventListener('click',event=>{if(target(event)){event.preventDefault();event.stopImmediatePropagation();toggle();}},{capture:true,signal:abort.signal});
 doc.addEventListener('keydown',event=>{if(target(event)&&['Enter',' '].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)toggle();}},{capture:true,signal:abort.signal});
 for(const type of ['wheel','touchmove'])win.addEventListener(type,()=>scrollIntent++,{capture:true,passive:true,signal:abort.signal});
 doc.addEventListener('pointerdown',event=>{if(!target(event))scrollIntent++;},{capture:true,signal:abort.signal});
 doc.addEventListener('keydown',event=>{if(!target(event)&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End',' '].includes(event.key))scrollIntent++;},{capture:true,signal:abort.signal});
 doc.addEventListener('compositionstart',event=>composing.add(event.target),{capture:true,signal:abort.signal});
 doc.addEventListener('compositionend',event=>{composing.delete(event.target);queueMicrotask(()=>{if(!destroyed&&pending&&!composingNow()){const next=pending;pending=null;request(next);}});},{capture:true,signal:abort.signal});
 const unsubscribe=locale.subscribe(apply);const controller=Object.freeze({locale,apply,setLanguage:request,toggle,destroy(){destroyed=true;unsubscribe();abort.abort();if(restoreFrame)win.cancelAnimationFrame(restoreFrame);buttons.forEach(b=>b.remove());style.remove();attached.delete(doc);}});attached.set(doc,controller);apply();return controller;
}
const api=Object.freeze({attach});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WorklogLanguageUI=api;
})(globalThis);
