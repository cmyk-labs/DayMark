const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {connectTestBrowser}=require('../tools/test-browser.cjs');
const source=require('../tools/paths.cjs').readApplication();
const bridge=`
scheduleSave=()=>{};cache=()=>{};ensureYear=async()=>{};maybeAutoStart=()=>{};maybeAutoEnd=()=>{};
window.workdaysTest={
 setup({records=[],punches={},marks={},holidays=[],merge=[],clock='17:00:00'}={}){
  now='2026-11-16';clockNow=()=>clock;viewMonth='2026-11';viewYear='2026';yearsOpen=new Set(['2026']);viewMode='month';
  data=C.make('2026-11-01');data.records=records.map((r,i)=>{const order=records.slice(0,i).filter(x=>x.date===r.date).length;return {id:order?'case-'+i:'d:'+r.date,order,work:'',project:'',...r};});
  calendar={version:1,years:{'2026':{days:holidays}},marks,flags:{}};rebuildHolidays();
  hours=emptyHours();hours.settings.autoStart=false;hours.settings.autoEnd=false;hours.records=punches;
  catalog=emptyCatalog();dir={name:MAIN};folder=null;
  for(const indices of merge)C.merge(data,indices.map(i=>data.records[i].id),'work','共同完成工作');
  C.validate(data);renderAll();
  const before=JSON.stringify({data,hours,calendar,catalog}),result=actualWorkStats('2026-11');
  if(before!==JSON.stringify({data,hours,calendar,catalog}))throw Error('statistics mutated source data');
  return {result,badge:document.querySelector('[data-work-month="2026-11"]')?.textContent};
 },
 clock(value){clockNow=()=>value;renderClock();return {result:actualWorkStats('2026-11'),badge:document.querySelector('[data-work-month="2026-11"]').textContent};},
 types(){return data.records.map(r=>dayType(r.date,C.rowsBetween(data,r.date,r.date)));}
};window.workdaysTest.setup();`;
const html=source.replace('await bootFiles();',bridge);
const row=(date,work='',project='')=>({date,work,project});
const valid={start:'09:00',end:'18:00'};
const cases=[
 ['empty',{},[]],
 ['project only',{records:[row('2026-11-09','','Demo')]},[]],
 ['work text',{records:[row('2026-11-09','完成开发')]},['2026-11-09']],
 ['multiple rows and projects count once',{records:[row('2026-11-09','设计','A'),row('2026-11-09','开发','B')]},['2026-11-09']],
 ['punches without text',{punches:{'2026-11-09':valid}},['2026-11-09']],
 ['past start only',{punches:{'2026-11-09':{start:'09:00',end:''}}},[]],
 ['past end only',{punches:{'2026-11-09':{start:'',end:'18:00'}}},[]],
 ['missing punch with text',{records:[row('2026-11-09','完成测试')],punches:{'2026-11-09':{start:'09:00',end:''}}},['2026-11-09']],
 ['zero duration',{punches:{'2026-11-09':{start:'09:00',end:'09:00'}}},[]],
 ['reversed times',{punches:{'2026-11-09':{start:'18:00',end:'09:00'}}},[]],
 ['lunch only',{punches:{'2026-11-09':{start:'12:00',end:'13:00'}}},[]],
 ['positive time before rounding',{punches:{'2026-11-09':{start:'09:00',end:'09:01'}}},['2026-11-09']],
 ['future records and punches',{records:[row('2026-11-17','未来计划')],punches:{'2026-11-17':valid}},[]],
 ['manual rest wins',{records:[row('2026-11-09','遗留内容')],punches:{'2026-11-09':valid},marks:{'2026-11-09':{type:'rest'}}},[]],
 ...['休息日','请假','休假','年假','调休'].map(word=>[word+' wins over punches and another work row',{records:[row('2026-11-09',word),row('2026-11-09','遗留工作')],punches:{'2026-11-09':valid}},[]]),
 ['weekend work',{records:[row('2026-11-14','周末处理故障')]},['2026-11-14']],
 ['weekend punches without text',{punches:{'2026-11-14':valid}},['2026-11-14']],
 ['holiday label only',{records:[row('2026-11-12','测试假日')],holidays:[{date:'2026-11-12',name:'测试假日',isOffDay:true}]},[]],
 ['holiday label plus valid time',{records:[row('2026-11-12','测试假日')],punches:{'2026-11-12':valid},holidays:[{date:'2026-11-12',name:'测试假日',isOffDay:true}]},['2026-11-12']],
 ['holiday work',{records:[row('2026-11-12','假日上线')],marks:{'2026-11-12':{type:'off',name:'测试假日'}}},['2026-11-12']],
 ['overtime mark alone',{marks:{'2026-11-14':{type:'overtime'}}},[]],
 ['overtime with work',{records:[row('2026-11-14','上线')],marks:{'2026-11-14':{type:'overtime'}}},['2026-11-14']],
 ['makeup day with work',{records:[row('2026-11-14','补班工作')],holidays:[{date:'2026-11-14',name:'调休',isOffDay:false}]},['2026-11-14']],
 ['makeup day empty',{records:[row('2026-11-14')],marks:{'2026-11-14':{type:'work'}}},[]],
 ['today ongoing',{punches:{'2026-11-16':{start:'09:00',end:''}}},['2026-11-16']],
 ['today at start',{punches:{'2026-11-16':{start:'09:00',end:''}},clock:'09:00:00'},[]],
 ['today within lunch',{punches:{'2026-11-16':{start:'12:00',end:''}},clock:'13:00:00'},[]],
 ['merged work crossing weekend',{records:['2026-11-13','2026-11-14','2026-11-15','2026-11-16'].map(d=>row(d)),merge:[[0,1,2,3]]},['2026-11-13','2026-11-16']],
 ['merged weekend with independent punch',{records:['2026-11-13','2026-11-14','2026-11-15','2026-11-16'].map(d=>row(d)),merge:[[0,1,2,3]],punches:{'2026-11-14':valid}},['2026-11-13','2026-11-14','2026-11-16']],
 ['merged holiday excluded',{records:['2026-11-11','2026-11-12','2026-11-13'].map(d=>row(d)),merge:[[0,1,2]],holidays:[{date:'2026-11-12',name:'测试假日',isOffDay:true}]},['2026-11-11','2026-11-13']],
 ['work intentionally merged on weekend',{records:['2026-11-14','2026-11-15'].map(d=>row(d)),merge:[[0,1]]},['2026-11-14','2026-11-15']],
 ['whitespace and holiday marker',{records:[row('2026-11-09','   ','Demo'),row('2026-11-10','节假日')]},[]]
];
(async()=>{
 const browser=await connectTestBrowser();
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://workdays.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await page.goto('https://workdays.test/');await page.waitForFunction(()=>!!window.workdaysTest);
  for(const [name,input,dates] of cases){const state=await page.evaluate(x=>workdaysTest.setup(x),input);assert.deepEqual(state.result.dates,dates,name);assert.equal(state.badge,String(dates.length),name+' numeric badge');}
  await page.evaluate(()=>workdaysTest.setup({punches:{'2026-11-16':{start:'09:00',end:''}},clock:'09:00:00'}));
  const live=await page.evaluate(()=>workdaysTest.clock('09:01:00'));assert.equal(live.badge,'1');assert.equal(live.result.live,true);
  const badge=page.locator('[data-work-month="2026-11"]');assert.match(await badge.getAttribute('aria-label'),/含今天进行中/);
  await badge.hover();await page.waitForFunction(()=>{const tip=document.getElementById('monthCountTip');return tip&&!tip.hidden&&tip.textContent.includes('含今天进行中');});
  assert.deepEqual(errors,[]);console.log('PASS: '+cases.length+' actual-workday cases; live badge update; source data stays unchanged.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
