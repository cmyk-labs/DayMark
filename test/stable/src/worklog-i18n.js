/* Presentation-only language support for single-file embedding. No network or business IO. */
(function(root){
'use strict';
const LANGUAGE_KEY='daymark:language',DEFAULT_LANGUAGE='zh-CN';
const ZH={
 'app.name':'日迹','language.switchEnglish':'Switch to English','language.switchChinese':'切换到中文',
 'nav.work':'工作','nav.projects':'项目','nav.hours':'工时','nav.archive':'日期归档',
 'common.close':'关闭','common.cancel':'取消','common.save':'保存','common.confirm':'确定','common.delete':'删除','common.edit':'编辑','common.more':'更多','common.all':'全部','common.retry':'重试','common.today':'今天','common.search':'搜索','common.help':'使用说明',
 'action.undo':'撤销','action.redo':'重做','action.export':'导出','action.history':'历史版本','action.punchIn':'上班打卡','action.punchOut':'下班打卡','action.jumpDate':'定位日期',
 'status.active':'进行中','status.done':'已完成','status.paused':'暂停','status.saved':'已保存','status.saving':'正在保存','status.readOnly':'只读',
 'field.date':'日期','field.type':'类型','field.work':'工作内容','field.project':'项目','field.start':'上班','field.end':'下班','field.hours':'工时','field.status':'状态','field.description':'介绍','field.version':'版本','field.note':'说明','field.weekday':'星期',
 'sheet.work':'工作记录','sheet.projects':'项目','sheet.versions':'版本记录','sheet.relatedWork':'相关工作记录','sheet.hours':'工时','sheet.dailyHours':'打卡明细','sheet.weeklyHours':'按周汇总','sheet.monthlyHours':'按月汇总',
 'day.workday':'工作日','day.rest':'休息日','day.holiday':'节假日','day.overtime':'加班','day.leave':'请假','day.vacation':'休假','day.makeup':'补班',
 'export.work':'工作记录','export.projects':'项目','export.hours':'工时','export.weeklyHours':'工时按周汇总','export.monthlyHours':'工时按月汇总','export.hoursWorkbook':'工时综合报表','export.summary':'工作汇总','export.recovery':'恢复草稿','export.filtered':'筛选结果','export.count':'已导出 {count} 条记录',
 'editor.bold':'加粗','editor.list':'编号列表','editor.bullet':'圆点列表','editor.tasks':'任务勾选框','editor.link':'超链接','editor.insert':'插入','editor.done':'完成','editor.expand':'展开编辑','editor.paragraph':'正文','editor.heading':'小标题'
};
const EN={
 'app.name':'DayMark','language.switchEnglish':'Switch to English','language.switchChinese':'切换到中文',
 'nav.work':'Work','nav.projects':'Projects','nav.hours':'Hours','nav.archive':'Date archive',
 'common.close':'Close','common.cancel':'Cancel','common.save':'Save','common.confirm':'Confirm','common.delete':'Delete','common.edit':'Edit','common.more':'More','common.all':'All','common.retry':'Retry','common.today':'Today','common.search':'Search','common.help':'Help',
 'action.undo':'Undo','action.redo':'Redo','action.export':'Export','action.history':'History','action.punchIn':'Clock in','action.punchOut':'Clock out','action.jumpDate':'Go to date',
 'status.active':'In progress','status.done':'Completed','status.paused':'Paused','status.saved':'Saved','status.saving':'Saving','status.readOnly':'Read only',
 'field.date':'Date','field.type':'Type','field.work':'Work description','field.project':'Project','field.start':'Clock in','field.end':'Clock out','field.hours':'Hours','field.status':'Status','field.description':'Description','field.version':'Version','field.note':'Notes','field.weekday':'Weekday',
 'sheet.work':'Work Records','sheet.projects':'Projects','sheet.versions':'Versions','sheet.relatedWork':'Related Work','sheet.hours':'Hours','sheet.dailyHours':'Clock Entries','sheet.weeklyHours':'Weekly Summary','sheet.monthlyHours':'Monthly Summary',
 'day.workday':'Workday','day.rest':'Rest day','day.holiday':'Holiday','day.overtime':'Overtime','day.leave':'Leave','day.vacation':'Vacation','day.makeup':'Make-up workday',
 'export.work':'Work-Records','export.projects':'Projects','export.hours':'Work-Hours','export.weeklyHours':'Weekly-Hours','export.monthlyHours':'Monthly-Hours','export.hoursWorkbook':'Hours-Workbook','export.summary':'Work-Summary','export.recovery':'Recovery-Draft','export.filtered':'Filtered','export.count':'Exported {count} {count|record|records}',
 'editor.bold':'Bold','editor.list':'Numbered list','editor.bullet':'Bullet list','editor.tasks':'Task list','editor.link':'Link','editor.insert':'Insert','editor.done':'Done','editor.expand':'Expand editor','editor.paragraph':'Paragraph','editor.heading':'Heading'
};
Object.freeze(ZH);Object.freeze(EN);let dictionaries=Object.freeze({'zh-CN':ZH,en:EN});
function register(pack){
 if(!pack||typeof pack!=='object'||!pack['zh-CN']||!pack.en)throw TypeError('Both language dictionaries are required');
 const zh=Object.keys(pack['zh-CN']).sort(),en=Object.keys(pack.en).sort();if(JSON.stringify(zh)!==JSON.stringify(en))throw Error('Language pack keys differ');
 const next={'zh-CN':{...dictionaries['zh-CN']},en:{...dictionaries.en}},slots=s=>[...new Set([...s.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)(?:\|[^{}|]+\|[^{}|]+)?\}/g)].map(m=>m[1]))].sort();
 for(const key of zh){if(!/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(key))throw Error('Invalid translation key: '+key);
  for(const locale of ['zh-CN','en']){const value=pack[locale][key];if(typeof value!=='string'||Object.hasOwn(next[locale],key))throw Error('Invalid or duplicate translation: '+key);next[locale][key]=value;}
  if(JSON.stringify(slots(next.en[key]))!==JSON.stringify(slots(next['zh-CN'][key])))throw Error('Translation parameters differ: '+key);
 }
 dictionaries=Object.freeze({'zh-CN':Object.freeze(next['zh-CN']),en:Object.freeze(next.en)});
}
const htmlEscape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function language(value){if(value==='zh-CN'||value==='en')return value;throw new RangeError('Unsupported interface language');}
function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}
function validMonth(value){return typeof value==='string'&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(value);}
function create({storage=null,initialLanguage,onError=()=>{}}={}){
 let current=DEFAULT_LANGUAGE,forced=null;const listeners=new Set(),messages=new WeakMap();const report=e=>{try{onError(e);}catch{}};const effective=()=>forced||current;
 if(initialLanguage!==undefined)current=language(initialLanguage);
 else try{const saved=storage?.getItem(LANGUAGE_KEY);if(saved==='en'||saved==='zh-CN')current=saved;}catch(e){report(e);}
 function t(key,params={},locale=effective()){language(locale);const value=dictionaries[locale][key];if(typeof value!=='string')throw Error('Unknown translation key: '+key);
  // Explicit dictionary tokens only; interpolate user values afterwards, without inspecting their text.
  const template=value.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\|([^{}|]+)\|([^{}|]+)\}/g,(_,name,one,many)=>{if(!Object.hasOwn(params,name))throw Error('Missing translation parameter: '+name);const n=Number(params[name]);if(!Number.isFinite(n))throw Error('Invalid plural count: '+name);return Math.abs(n)===1?one:many;});
  const text=template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(_,name)=>{if(!Object.hasOwn(params,name))throw Error('Missing translation parameter: '+name);return String(params[name]);});
  return text;
 }
 function message(key,params={}){const captured=Object.freeze({...params});t(key,captured);const value=Object.freeze({toString:()=>t(key,captured),[Symbol.toPrimitive]:()=>t(key,captured)});messages.set(value,{key,params:captured});return value;}
 function h(key,params={}){return '<span data-i18n="'+htmlEscape(key)+'" data-i18n-params="'+htmlEscape(JSON.stringify(params))+'">'+htmlEscape(t(key,params))+'</span>';}
 function withLanguage(locale,fn){language(locale);if(typeof fn!=='function')throw TypeError('A synchronous presentation callback is required');const previous=forced;forced=locale;try{return fn();}finally{forced=previous;}}
 function displayDayType(value,locale=effective()){language(locale);const types={'工作日':'day.workday','休息日':'day.rest','节假日':'day.holiday','加班':'day.overtime','请假':'day.leave','休假':'day.vacation','补班':'day.makeup'};if(Object.hasOwn(types,value))return t(types[value],{},locale);for(const prefix of ['加班','节假日'])if(typeof value==='string'&&value.startsWith(prefix+'-'))return t(types[prefix],{},locale)+'-'+value.slice(prefix.length+1);return String(value??'');}
 function projectStatus(code,locale=effective()){const keys={active:'status.active',done:'status.done',paused:'status.paused'};return Object.hasOwn(keys,code)?t(keys[code],{},locale):String(code??'');}
 function forLanguage(locale=effective()){language(locale);return Object.freeze({getLanguage:()=>locale,t:(key,params)=>t(key,params,locale),h:(key,params)=>withLanguage(locale,()=>h(key,params)),exportName:(kind,opts={})=>exportName(kind,{...opts,locale}),scopeLabel:value=>scopeLabel(value,locale),rangeLabel:(start,end)=>rangeLabel(start,end,locale),weekday:(date,opts={})=>weekday(date,{...opts,locale}),monthLabel:month=>monthLabel(month,locale),displayDayType:value=>displayDayType(value,locale),projectStatus:code=>projectStatus(code,locale)});}
 function setLanguage(next,{persist=true}={}){language(next);const previous=current;current=next;if(persist)try{storage?.setItem(LANGUAGE_KEY,next);}catch(e){report(e);}if(previous!==next)for(const fn of [...listeners])try{fn(next,previous);}catch(e){report(e);}return current;}
 function subscribe(fn){if(typeof fn!=='function')throw TypeError('A language listener must be a function');listeners.add(fn);return ()=>listeners.delete(fn);}
 function toggle(){return setLanguage(current==='zh-CN'?'en':'zh-CN');}
 function toggleLabel(){return current==='zh-CN'?'EN':'中';}
 function toggleTitle(){return t(current==='zh-CN'?'language.switchEnglish':'language.switchChinese');}
 function rangeLabel(start,end,locale=effective()){language(locale);if(!validDate(start)||!validDate(end)||start>end)throw RangeError('Invalid export date range');return start+(locale==='en'?'-to-':'至')+end;}
 // Accept only the application's existing range labels; never translate arbitrary user text.
 function scopeLabel(value,locale=effective()){language(locale);if(value==='全部'||value==='All')return t('common.all',{},locale);if(validDate(value)||validMonth(value))return value;
  const year=typeof value==='string'&&value.match(/^(\d{4})年?$/);if(year)return year[1]+(locale==='en'?'':'年');
  const filtered=typeof value==='string'&&value.match(/^(?:筛选结果|Filtered)-(\d{4}-\d{2}-\d{2})$/);if(filtered&&validDate(filtered[1]))return t('export.filtered',{},locale)+'-'+filtered[1];
  const range=typeof value==='string'&&value.match(/^(\d{4}-\d{2}-\d{2})(?:至|-to-)(\d{4}-\d{2}-\d{2})$/);if(range)return rangeLabel(range[1],range[2],locale);
  throw RangeError('Unsupported export scope label');
 }
 const formats={work:'xlsx',projects:'xlsx',hours:'xlsx',weeklyHours:'xlsx',monthlyHours:'xlsx',hoursWorkbook:'xlsx',summary:'md',recovery:'json'};
 function exportName(kind,{label,date,start,end,locale=effective()}={}){language(locale);if(!Object.hasOwn(formats,kind))throw RangeError('Unsupported export kind');const suffix=start!==undefined||end!==undefined?rangeLabel(start,end,locale):scopeLabel(label===undefined?date:label,locale);return t('export.'+kind,{},locale)+'-'+suffix+'.'+formats[kind];}
 function weekday(date,{short=false,locale=effective()}={}){language(locale);if(!validDate(date))throw RangeError('Invalid date');const index=new Date(date+'T12:00:00Z').getUTCDay();return locale==='en'?(short?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])[index]:(short?'周':'星期')+'日一二三四五六'[index];}
 function monthLabel(month,locale=effective()){language(locale);if(!validMonth(month))throw RangeError('Invalid month');const year=month.slice(0,4),n=+month.slice(5);return locale==='en'?['January','February','March','April','May','June','July','August','September','October','November','December'][n-1]+' '+year:year+'年'+n+'月';}
 // Bind only explicitly annotated interface nodes. Never walk or replace business text.
 const attributes=[['data-i18n-title','title'],['data-i18n-label','aria-label'],['data-i18n-aria-label','aria-label'],['data-i18n-placeholder','placeholder'],['data-i18n-data-label','data-label'],['data-i18n-project-tip','data-project-tip'],['data-i18n-tip','data-project-tip']];
 function textTarget(el){return !el.children.length&&!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&(el.tagName!=='OPTION'||el.hasAttribute('value'))&&!el.isContentEditable&&!el.closest?.('[contenteditable="true"],textarea');}
 function bind(el,key,params={},target='text'){if(!el||el.closest?.('[data-i18n-user]'))return false;const text=t(key,params);if(target==='text'){if(!textTarget(el))return false;el.setAttribute('data-i18n',key);el.textContent=text;}else{const match=attributes.find(x=>x[1]===target);if(!match)throw Error('Unsupported translation target: '+target);el.setAttribute(match[0],key);el.setAttribute(target,text);}el.setAttribute(target==='text'?'data-i18n-params':'data-i18n-params-'+target,JSON.stringify(params));return true;}
 function bindText(el,text){if(!el||!textTarget(el)||el.closest?.('[data-i18n-user]'))return false;const descriptor=text&&typeof text==='object'?messages.get(text):null;if(descriptor)return bind(el,descriptor.key,descriptor.params);el.removeAttribute?.('data-i18n');el.removeAttribute?.('data-i18n-params');el.textContent=String(text);return true;}
 function translate(scope){if(!scope?.querySelectorAll)throw TypeError('A DOM scope is required');const selector=['[data-i18n]',...attributes.map(([attr])=>'['+attr+']')].join(','),nodes=[...(scope.matches?.(selector)?[scope]:[]),...scope.querySelectorAll(selector)];for(const el of nodes){
   if(el.closest?.('[data-i18n-user]'))continue;const raw=el.getAttribute('data-i18n-params'),params=raw?JSON.parse(raw):{};
   for(const [attr,target]of attributes)if(el.hasAttribute(attr)){const specific=el.getAttribute('data-i18n-params-'+target);el.setAttribute(target,t(el.getAttribute(attr),specific?JSON.parse(specific):params));}
   if(el.hasAttribute('data-i18n')&&textTarget(el))el.textContent=t(el.getAttribute('data-i18n'),params);
  }}
 return Object.freeze({getLanguage:effective,setLanguage,toggle,toggleLabel,toggleTitle,subscribe,t,message,h,bind,bindText,withLanguage,forLanguage,displayDayType,projectStatus,exportName,scopeLabel,rangeLabel,weekday,monthLabel,translate});
}
const api=Object.freeze({create,register,get dictionaries(){return dictionaries;},LANGUAGE_KEY,DEFAULT_LANGUAGE,validDate,validMonth});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WorklogI18n=api;
})(globalThis);
