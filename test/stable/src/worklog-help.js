(function manual(){
'use strict';
// Only a reading position survives closing the dialog. No work data or queries are stored.
let position;
function render({demo,monthly,dev,icon}){
 const local=!demo,legacy=!monthly;
 const text=key=>`<span data-i18n="manual.${key}"></span>`;
 const sequence=(n,fn)=>Array.from({length:n},(_,i)=>fn(i+1)).join('');
 const chapter=(id,...parts)=>({id,html:`<section id="guide-${id}" class="help-group"><h3 tabindex="-1">${text(id)}</h3>${parts.filter(Boolean).join('')}</section>`});
 const heading=k=>`<h4>${text(k)}</h4>`;
 const paragraph=k=>`<p>${text(k)}</p>`;
 const steps=(k,n)=>`<ol>${sequence(n,i=>`<li>${text(k+'.'+i)}</li>`)}</ol>`;
 const bullets=(k,n)=>`<ul>${sequence(n,i=>`<li>${text(k+'.'+i)}</li>`)}</ul>`;
 const note=(type,k)=>`<p class="help-note help-${type}"><strong>${text(type)}</strong>${text(k)}</p>`;
 const tip=k=>note('tip',k),warning=k=>note('warning',k);
 const formula=k=>`<p><strong>${text(k)}</strong></p>`;
 function table(k,rows,columns,keycaps=false){
  const row=i=>`<tr>${sequence(columns,j=>{
   const value=text(`${k}.${i}.${j}`);
   if(i===1)return `<th scope="col">${value}</th>`;
   if(j===1)return `<th scope="row">${keycaps?`<kbd>${value}</kbd>`:value}</th>`;
   return `<td>${value}</td>`;
  })}</tr>`;
  return `<table class="help-table cols-${columns}"><thead>${row(1)}</thead><tbody>${sequence(rows-1,i=>row(i+1))}</tbody></table>`;
 }
 const keys=(k,n,c)=>table(k,n,c,true);
 const link=(key,url)=>`<a class="help-link" target="_blank" rel="noopener noreferrer" href="https://github.com/cmyk-labs/DayMark/${url}">${text(key)}</a>`;
 const external=k=>link(k,'releases/latest');
 const jump=id=>`<button type="button" class="help-link" data-jump="${id}">${text('read')} ${text(id)} <span aria-hidden="true">→</span></button>`;
 const question=(i,to)=>`<details data-item="${i}"><summary>${text('q'+i)}</summary>${paragraph('a'+i)}${to==='ai'?link('workflow','blob/main/docs/ai-workflow.md'):jump(to)}</details>`;
 const chapters=[
  chapter('start',
   local && heading('setup'),
   local && steps('setup1',4),
   demo && heading('try'),
   demo && paragraph('try1'),
   demo && warning('try2'),
   heading('first'),
   steps('first1',3),
   local && tip('first2'),
   local && jump('data'),
   demo && tip('first3'),
   heading('layout'),
   table('layout1',6,2),
  ),
  chapter('work',
   heading('dates'),
   bullets('dates1',3),
   warning('dates2'),
   heading('compose'),
   warning('replace'),
   paragraph('compose1'),
   table('compose2',5,2),
   paragraph('compose3'),
   jump('keys'),
   heading('template'),
   steps('template1',3),
   tip('template2'),
   heading('merge'),
   bullets('merge1',4),
  ),
  chapter('projects',
   heading('create'),
   steps('create1',3),
   heading('manage'),
   table('manage1',6,2),
   heading('versions'),
   paragraph('versions1'),
   jump('data'),
  ),
  chapter('hours',
   heading('clock'),
   table('clock1',5,2),
   heading('rules'),
   paragraph('rules1'),
   table('rules2',5,2),
   formula('rules3'),
   table('rules4',4,3),
   heading('days'),
   bullets('days1',3),
   heading('drill'),
   paragraph('drill1'),
  ),
  chapter('stats',
   heading('year'),
   steps('year1',3),
   heading('counts'),
   table('counts1',5,2),
   tip('counts2'),
  ),
  chapter('search',
   heading('filter'),
   bullets('filter1',3),
   heading('tasks'),
   steps('tasks1',3),
   table('tasks2',3,2),
   heading('gaps'),
   paragraph('gaps1'),
  ),
  chapter('export',
   heading('summary'),
   steps('summary1',3),
   tip('summary2'),
   heading('excel'),
   table('excel1',4,2),
   bullets('excel2',2),
  ),
  chapter('data',
   demo && warning('data1'),
   heading('locations'),
   `<div class="help-folders"><strong>${text('folder')}</strong>
    <div><code>DayMark.html</code>${text('program')}</div>
    <div><code>daymark-data/</code>${text('store')}</div>
    <div><code>.daymark-updates/previous.html</code>${text('previous')}</div></div>`,
   heading('save'),
   table('save1',6,2),
   warning('saveRisk'),
   heading('backup'),
   table('backup1',4,2),
   monthly && heading('independent'),
   monthly && steps('independent1',3),
   monthly && heading('recover'),
   monthly && steps('recover1',3),
   legacy && heading('connect'),
   legacy && paragraph('connect1'),
   heading('move'),
   steps('move1',2),
   warning('move2'),
  ),
  chapter('updates',
   demo && paragraph('updates1'),
   dev && paragraph('updates2'),
   heading('updateCheck'),
   paragraph('updateCheck1'),
   heading('install'),
   steps('install1',3),
   tip('install2'),
   jump('data'),
   heading('manual'),
   paragraph('manual1'),
   steps('manual2',3),
   external('manual3'),
   heading('rollback'),
   paragraph('rollback1'),
  ),
  chapter('keys',
   heading('grid'),
   keys('grid1',10,2),
   heading('editing'),
   keys('editing1',7,2),
   heading('heat'),
   paragraph('heat1'),
  ),
  chapter('faq',
   question(1,'data'),
   question(2,'start'),
   question(3,'data'),
   question(4,'data'),
   question(5,'hours'),
   question(6,'hours'),
   question(7,'stats'),
   question(8,'stats'),
   question(9,'data'),
   question(10,'data'),
   question(11,'updates'),
   question(12,'hours'),
   question(13,'data'),
   question(14,'ai'),
  )
 ];
 const button=(id,symbol)=>`<button type="button" data-i18n-label="manual.${id}" data-i18n-title="manual.${id}" id="guide-${id}">${icon(symbol)}</button>`;
 return `<div class="help-doc">
  <aside class="help-side">
   <div class="help-tools">
    <div class="help-query">${icon('search')}<input id="guide-query" type="text" autocomplete="off" data-i18n-placeholder="manual.query" data-i18n-label="manual.query">${button('clear','x')}</div>
    <select id="guide-picker" data-i18n-label="manual.contents">${chapters.map(({id})=>`<option value="${id}" data-i18n="manual.${id}"></option>`).join('')}</select>
   </div>
   <div class="help-results" hidden><span role="status"></span>${button('prev','chev-l')}${button('next','chev-r')}</div>
   <nav data-i18n-label="manual.contents">${chapters.map(({id},index)=>`<button type="button" data-jump="${id}" aria-controls="guide-${id}"><span class="help-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>${text(id)}</button>`).join('')}</nav>
  </aside>
  <div class="help-reader" tabindex="0" role="region" data-i18n-label="shell.help">${chapters.map(c=>c.html).join('')}</div>
 </div>`;
}
function remember(host){
 const reader=host.querySelector('.help-reader');
 if(!reader||!reader.clientHeight)return;
 CSS.highlights?.delete('guide-match');
 const section=activeSection(reader);
 position={id:section.id,offset:reader.scrollTop-section.offsetTop,open:[...reader.querySelectorAll('details[open]')].map(e=>e.dataset.item)};
}
function activeSection(reader){
 if(reader.scrollTop+reader.clientHeight>=reader.scrollHeight-2)return reader.lastElementChild;
 return [...reader.children].reverse().find(s=>s.offsetTop<=reader.scrollTop+32)||reader.firstElementChild;
}
function attach(host,L){
 const get=s=>host.querySelector(s),reader=get('.help-reader'),nav=get('nav'),picker=get('#guide-picker'),input=get('#guide-query');
 const results=get('.help-results'),prev=get('#guide-prev'),next=get('#guide-next'),clear=get('#guide-clear');
 let current,marked,hits=[],index=0;
 function sync(){
  const section=activeSection(reader),id=section.id.slice(6);
  if(current===id)return;
  current=id;picker.value=id;
  const b=nav.querySelector(`[data-jump="${id}"]`);
  nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
  b.setAttribute('aria-current','location');
  const top=b.offsetTop-nav.scrollTop;
  if(top<0)nav.scrollTop=b.offsetTop;
  else if(top+b.offsetHeight>nav.clientHeight)nav.scrollTop+=top+b.offsetHeight-nav.clientHeight;
 }
 function jump(id,focus){
  const section=get('#guide-'+id);
  if(focus)section.querySelector('h3').focus({preventScroll:true});
  const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  reader.scrollTo({top:id==='start'?0:section.offsetTop,behavior});
 }
 host.addEventListener('click',e=>{
  const target=e.target.closest('[data-jump]');
  if(target)jump(target.dataset.jump,reader.contains(target));
 });
 picker.onchange=()=>jump(picker.value,false);
 reader.onscroll=sync;
 function reveal(i){
  CSS.highlights?.delete('guide-match');
  marked?.classList.remove('help-match');
  const n=hits.length;
  index=n?(i+n)%n:0;
  marked=hits[index];
  prev.disabled=next.disabled=n<2;
  results.firstElementChild.textContent=n?`${index+1} / ${n}`:L.t('manual.none');
  if(!marked)return;
  const details=marked.closest('details');
  if(details)details.open=true;
  marked.classList.add('help-match');
  if(CSS.highlights){
   const ranges=[],word=input.value.trim().toLowerCase();
   const walker=document.createTreeWalker(marked,NodeFilter.SHOW_TEXT);
   for(let node=walker.nextNode();node;node=walker.nextNode()){
    const value=node.data.toLowerCase();
    for(let start=value.indexOf(word);word&&start>=0;start=value.indexOf(word,start+word.length)){
     if(start+word.length>node.length)break;
     const range=new Range();
     range.setStart(node,start);range.setEnd(node,start+word.length);
     ranges.push(range);
    }
   }
   if(ranges.length)CSS.highlights.set('guide-match',new Highlight(...ranges));
  }
  const offset=marked.getBoundingClientRect().top-reader.getBoundingClientRect().top;
  reader.scrollTo({top:reader.scrollTop+offset-Math.min(80,reader.clientHeight*.2),behavior:'instant'});
  sync();
 }
 function search(){
  const query=input.value.trim().toLowerCase();
  results.hidden=!query;clear.hidden=!input.value;
  // Direct topics and table labels precede incidental mentions in longer paragraphs.
  const score=el=>el.matches('h3,h4')?0:el.matches('tr')&&el.firstElementChild.textContent.toLowerCase().includes(query)?1:2;
  hits=query?[...reader.querySelectorAll('h3,h4,li,tr,p,summary,.help-folders div')]
   .filter(el=>el.textContent.toLowerCase().includes(query)).sort((a,b)=>score(a)-score(b)):[];
  reveal(0);
 }
 input.oninput=e=>{if(!e.isComposing)search()};
 input.oncompositionend=search;
 input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();reveal(index+(e.shiftKey?-1:1))}
 };
 clear.onclick=()=>{input.value='';search();input.focus()};
 prev.onclick=()=>reveal(index-1);next.onclick=()=>reveal(index+1);
 if(document.activeElement===input)document.getElementById('dialogClose').focus({preventScroll:true});
 clear.hidden=true;
 if(position){
  for(const id of position.open)get(`details[data-item="${id}"]`).open=true;
  const section=get('#'+position.id);
  reader.scrollTop=section.offsetTop+Math.min(position.offset,section.offsetHeight-1);
 }
 sync();
}
globalThis.DayMarkHelp=Object.freeze({render,attach,remember});
})();
