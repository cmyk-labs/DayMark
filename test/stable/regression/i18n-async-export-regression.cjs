// Real monthly lazy-loading, language controls, dialogs and downloads; synthetic memory FSA only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const P=require('../tools/paths.cjs'),{connectTestBrowser}=require('../tools/test-browser.cjs');
const source=P.readApplication(),out=P.outputDir(__filename);
const fixture=fs.readFileSync(path.join(__dirname,'persistence-regression.cjs'),'utf8').match(/const bridge = String.raw`([\s\S]*?)`;\r?\nconst html/)[1];
const monthlyFixture=fs.readFileSync(path.join(__dirname,'monthly-regression.cjs'),'utf8').match(/const bridge=String.raw`([\s\S]*?)`;/)[1];
const bridge=String.raw`
 let releaseExportRead=null,exportReadEntered=false,exportReadGate=null;
 window.ax={
  async init(projects=false){await mt.setup();await mt.migrate();closeDialog();if(projects){selectedProject='Demo';showProjects();}else pickPeriod('month','2026-11');},
  arm(){exportReadEntered=false;exportReadGate=new Promise(resolve=>releaseExportRead=resolve);const original=monthly.month.bind(monthly);monthly.month=async(...args)=>{exportReadEntered=true;await exportReadGate;return original(...args);};},
  entered:()=>exportReadEntered,release:()=>releaseExportRead(),all:()=>exportAllWorkExcel(),
  state:()=>({language:L.getLanguage(),busy:monthlyBusy,head:monthly.text,loaded:monthlyLoaded.size,total:monthly.months().length})
 };
`;
const html=source.replace('await bootFiles();',()=>fixture+monthlyFixture+bridge);
function unzipStored(buffer){const entries={};let offset=0;while(buffer.readUInt32LE(offset)===0x04034b50){assert.equal(buffer.readUInt16LE(offset+8),0,'inline XLSX writer uses stored ZIP entries');const size=buffer.readUInt32LE(offset+18),nameLength=buffer.readUInt16LE(offset+26),extraLength=buffer.readUInt16LE(offset+28),start=offset+30+nameLength+extraLength;entries[buffer.subarray(offset+30,offset+30+nameLength).toString()]=buffer.subarray(start,start+size).toString();offset=start+size;}return entries;}
(async()=>{const browser=await connectTestBrowser(),report={checks:[],failures:[]};try{
 for(const spec of [{name:'work-dialog',button:'exportExcel',title:'Export work records to Excel'},{name:'summary-dialog',button:'summaryButton',title:'Period work summary'},{name:'projects-download',button:'exportExcel',projects:true,download:true},{name:'work-download',direct:true,download:true,initial:'en'}]){
  const context=await browser.newContext({viewport:{width:1440,height:960},acceptDownloads:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.route('https://async-export.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await page.goto('https://async-export.test/');await page.waitForFunction(()=>!!window.ax);await page.evaluate(projects=>ax.init(projects),!!spec.projects);await page.waitForFunction(()=>!ax.state().busy);await page.evaluate(()=>{window.exportLanguageButton=document.getElementById('languageToggle');window.exportLanguageFooter=document.querySelector('.sidebar-foot');});
   if(spec.initial==='en')await page.locator('#languageToggle').click();const before=await page.evaluate(()=>ax.state());assert.ok(before.loaded<before.total,'real unloaded months are required');await page.evaluate(()=>ax.arm());
   const pendingDownload=spec.download?page.waitForEvent('download').catch(()=>null):null;
   if(spec.direct)await page.evaluate(()=>{ax.all();});else await page.locator('#'+spec.button).click();
   await page.waitForFunction(()=>ax.entered());
   // Range dialogs now open before the read and make the sidebar inert. Exercise
   // the same language controller during the pending preview without bypassing inert.
   if(spec.download)await page.locator('#languageToggle').click();
   else{await page.waitForSelector('#dialog[open]');await page.evaluate(()=>DayMarkLanguageUI.setLanguage('en'));}
   const language=before.language==='en'?'zh-CN':'en';assert.equal((await page.evaluate(()=>ax.state())).language,language);await page.evaluate(()=>{ax.release();});await page.waitForFunction(()=>!ax.state().busy);
   if(spec.download){
    const download=await pendingDownload;assert.ok(download,'download was emitted');const name=download.suggestedFilename(),file=path.join(out,spec.name+'.xlsx');await download.saveAs(file);const zip=unzipStored(fs.readFileSync(file)),sheet=zip['xl/worksheets/sheet1.xml'];assert.ok(sheet,'actual workbook contains a sheet');
    if(before.language==='zh-CN'){assert.match(name,/项目/);assert.match(zip['xl/workbook.xml'],/项目/);assert.match(sheet,/>项目</);assert.match(await page.locator('#toast').innerText(),/Exported/);}
    else{assert.doesNotMatch(name,/[\u3400-\u9fff]/);assert.doesNotMatch(zip['xl/workbook.xml'],/[\u3400-\u9fff]/);assert.match(sheet,/>Date</);assert.match(await page.locator('#toast').innerText(),/已导出/);}
    report.checks.push({name:spec.name,initiatingLanguage:before.language,currentLanguage:language,filename:name});
   }else{
    await page.waitForFunction(()=>document.getElementById('summaryMarkdown')?!document.getElementById('summaryMarkdown').readOnly:!document.getElementById('dialogFooter').lastElementChild.disabled);assert.equal(await page.locator('#dialogTitle').innerText(),spec.title,'deferred UI must use the current language, not the export-start language');assert.equal(await page.locator('#dialogLanguageToggle').count(),0);assert.equal(await page.locator('#languageToggle').getAttribute('aria-label'),'切换到中文');report.checks.push({name:spec.name,currentLanguage:language});
   }
   assert.equal(await page.locator('[data-language-toggle],.language-toggle').count(),1);assert.equal(await page.locator('#dialogLanguageToggle,.page-heading [data-language-toggle]').count(),0);assert.equal(await page.locator('#languageToggle').evaluate(el=>el===window.exportLanguageButton&&el.parentElement===window.exportLanguageFooter&&el.parentElement===document.querySelector('.sidebar-foot')),true,'async export does not replace or move the sole language entry');
   assert.equal((await page.evaluate(()=>ax.state())).head,before.head,'language changes and exports do not commit business data');assert.deepEqual(errors,[]);
  }catch(error){report.failures.push({name:spec.name,error:String(error.stack||error),pageErrors:errors});await page.screenshot({path:path.join(out,spec.name+'-failure.png')}).catch(()=>{});}
  finally{await context.close();}
 }
 }finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}console.log(JSON.stringify(report,null,2));assert.deepEqual(report.failures,[]);
})().catch(e=>{console.error(e);process.exitCode=1;});
