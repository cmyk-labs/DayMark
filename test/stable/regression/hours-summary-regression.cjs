const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { connectTestBrowser } = require('../tools/test-browser.cjs');

const root = path.join(__dirname, '../../..');
const out = process.env.WORKLOG_TEST_OUTPUT || require('../tools/paths.cjs').outputDir(__filename);
fs.mkdirSync(out, { recursive: true });

const source = require('../tools/paths.cjs').readApplication();
// Synthetic, explicit inputs. Never read business/history JSON as a regression fixture.
const sampleRecords = {
  '2025-12-24':['09:30:00','18:30:00'],
  '2026-10-28':['09:30:00','19:30:00'], '2026-10-29':['09:30:00','20:30:00'], '2026-10-30':['09:45:00',''],
  '2026-11-06':['09:00:00','19:00:00'],
  '2026-11-09':['09:00:00','19:00:00'], '2026-11-10':['09:00:00','19:00:00'],
  '2026-11-11':['09:00:00','19:00:00'], '2026-11-12':['09:00:00','19:00:00'], '2026-11-13':['09:00:01','19:00:02'],
  '2026-11-16':['09:00:00','19:00:00'], '2026-11-17':['','18:30:00'], '2026-11-18':['09:00:00',''], '2026-11-19':['09:30:00','']
};
// [period, request days, valid days, integer seconds, overtime seconds, missing, live].
// These literal expectations are independently calculated, not obtained from the app.
const expectedWeeks = [
 ['2025-12-22',1,1,25200,0,0,false], ['2026-10-26',3,2,61200,3600,1,false],
 ['2026-11-02',1,1,28800,0,0,false], ['2026-11-09',5,5,144001,1,0,false], ['2026-11-16',4,2,54000,0,2,true]
];
const expectedMonths = [['2025-12',1,1,25200,0,0,false],['2026-10',3,2,61200,3600,1,false],['2026-11',10,8,226801,1,2,true]];
async function sheetRows(page,xml){return page.evaluate(xml=>{const d=new DOMParser().parseFromString(xml,'application/xml');if(d.querySelector('parsererror'))throw Error('Invalid sheet XML');return [...d.querySelectorAll('sheetData row')].map(r=>[...r.querySelectorAll('c')].map(c=>[...c.querySelectorAll('t')].map(t=>t.textContent).join('')||c.querySelector('v')?.textContent||''));},xml);}

function unzip(buf) {
  const files = {};
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const size = buf.readUInt32LE(offset + 18);
    const nameSize = buf.readUInt16LE(offset + 26);
    const extra = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameSize).toString();
    const start = offset + 30 + nameSize + extra;
    files[name] = buf.subarray(start, start + size).toString();
    offset = start + size;
  }
  return files;
}

const bridge = String.raw`
let lastDownloaded = null;const summaryNativeDownload=download;
scheduleSave = () => {};
ensureYear = async () => {};
maybeAutoStart = () => {};
clockNow = () => '18:30:00';
download = (bytes, name, type) => {
  const arr = bytes instanceof Uint8Array ? Array.from(bytes) : Array.from(new TextEncoder().encode(String(bytes)));
  lastDownloaded = { bytes: arr, name, type };
};
data = C.make('2025-12-01');data.records=[];
hours = emptyHours();hours.settings={standardHours:8,lunchStart:'12:00',lunchEnd:'14:00',autoStart:false,autoStartFrom:'09:00',autoStartTo:'10:15',autoEnd:false};
calendar = emptyAux('calendar');catalog = emptyCatalog();
function seedSummary(records){hours.records={};calendar.marks={};for(const [date,[start,end]] of Object.entries(records)){hours.records[date]={start,end,endSource:'manual',rule:{standardHours:8,lunchStart:'12:00',lunchEnd:'14:00'}};calendar.marks[date]={type:'work'};}rebuildHolidays();}
seedSummary(SAMPLE_RECORDS);
now = '2026-11-19';
viewMonth = '2026-11';
viewYear = '2026';
dir = { name: MAIN };
folder = { name: PROJECT };
renderAll();

window.hTest = {
  lastDownload: () => lastDownloaded,
  nativeDownload(){download=summaryNativeDownload;},
  stats:()=>({weeks:allWeeklySummaries().map(s=>[s.week,s.count,s.days,Math.round(s.total*3600),Math.round(s.ot*3600),s.missing,s.live]),months:allMonthlySummaries().map(s=>[s.month,s.count,s.days,Math.round(s.total*3600),Math.round(s.ot*3600),s.missing,s.live])}),
  navigation(){seedSummary({'2024-02-29':['09:00','19:00'],'2025-12-31':['09:00','19:00'],'2026-10-31':['09:00','19:00'],'2026-11-19':['09:00','19:00']});hoursTab='daily';hoursDetailScope='month';hoursMonth='2026-11';hoursCardWeek='';hoursCardMonth='';renderHours();},
  range:()=>hoursRange(),
  boundary(){seedSummary({'2025-12-31':['09:00','19:00'],'2026-01-01':['09:00','20:00'],'2026-01-04':['09:00','17:00'],'2026-01-05':['09:00','19:00']});hoursSummaryYear='';hoursTab='weekly';renderHours();},
  uiState: () => ({ hoursTab, hoursDetailScope, hoursMonth, hoursWeek, hoursCardWeek, hoursCardMonth, hoursSummaryYear })
};
`.replace('SAMPLE_RECORDS', JSON.stringify(sampleRecords));

const html = source.replace('await bootFiles();', () => bridge);

(async () => {
  const browser = await connectTestBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, timezoneId:'Asia/Shanghai' });
    await page.clock.setFixedTime(new Date('2026-11-19T18:30:00+08:00'));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://hours-sum.test/**', r => r.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://hours-sum.test/');
    await page.waitForFunction(() => !!window.hTest);
    assert.deepEqual(await page.evaluate(()=>hTest.stats()),{weeks:expectedWeeks,months:expectedMonths});
    console.log('PASS: fixed synthetic fixture, exact periods/counts/integer seconds/missing/live; no business-data dependency');

    // 1. Open Hours view & verify default middle cards + meta (valid days & daily avg)
    await page.click('#sideHours');
    assert.equal(await page.locator('#hoursSummary .hours-stat').count(), 4);
    assert.match(await page.locator('#hoursSummary .hours-summary-group').first().innerText(), /本周[\s\S]*有效打卡\s*\d+\s*天[\s\S]*日均/);
    assert.match(await page.locator('#hoursSummary .hours-summary-group').nth(1).innerText(), /本月[\s\S]*有效打卡\s*\d+\s*天[\s\S]*日均/);
    console.log('PASS: default middle summary cards display total, overtime, valid days and daily average');

    // 2. Step middle cards backward through historical weeks & months
    await page.click('[data-action="cardPrevWeek"]'); // -> 2026-11-09 — 11.15
    const prevWeekCard = await page.locator('#hoursSummary .hours-summary-group').first().innerText();
    assert.match(prevWeekCard, /所选周[\s\S]*11\.09 — 11\.15[\s\S]*历史/);
    assert.match(prevWeekCard, /有效打卡\s*5\s*天/);

    await page.click('[data-action="cardPrevMonth"]'); // -> 2026年10月
    const prevMonthCard = await page.locator('#hoursSummary .hours-summary-group').nth(1).innerText();
    assert.match(prevMonthCard, /所选月[\s\S]*2026年10月[\s\S]*历史/);
    assert.match(prevMonthCard, /17\.0[\s\S]*1\.0[\s\S]*有效打卡\s*2\s*天[\s\S]*日均\s*8\.5\s*h[\s\S]*1\s*天待补卡/);

    // Drill from middle Week card ("明细") -> switches bottom table to weekly detail for 2026-11-09
    await page.click('[data-action="drillCardWeek"]');
    let ui = await page.evaluate(() => hTest.uiState());
    assert.equal(ui.hoursTab, 'daily');
    assert.equal(ui.hoursDetailScope, 'week');
    assert.equal(ui.hoursWeek, '2026-11-09');
    assert.equal(await page.locator('tr[data-hour-date]').count(), 5, '2026-11-09 week has 5 punch days');
    assert.match(await page.locator('#hoursMonthSummary').innerText(), /所选周总工时[\s\S]*有效打卡 5 天[\s\S]*日均/);
    await page.screenshot({ path: path.join(out, 'hours-history-card-drill.png') });

    // Reset middle cards back to current week & month
    await page.click('[data-action="cardCurrentWeek"]');
    await page.click('[data-action="cardCurrentMonth"]');
    assert.match(await page.locator('#hoursSummary .hours-summary-group').first().innerText(), /本周/);
    assert.match(await page.locator('#hoursSummary .hours-summary-group').nth(1).innerText(), /本月/);
    console.log('PASS: middle week/month cards support stepping history, resetting, and drilling into details');

    // 3. Switch bottom tab to "按周汇总" (Weekly Summary Table)
    await page.click('[data-action="setHoursTab"][data-tab="weekly"]');
    const weekRows = page.locator('tr[data-summary-week]');
    assert.equal(await weekRows.count(), 5, '5 distinct recorded weeks across 2025-12, 2026-10, and 2026-11');
    assert.match(await page.locator('#hoursMonthSummary').innerText(), /共 5 周[\s\S]*累计总工时[\s\S]*累计加班[\s\S]*有效打卡[\s\S]*总日均/);
    const octWeekText = await page.locator('tr[data-summary-week="2026-10-26"]').innerText();
    assert.match(octWeekText, /2026\.10\.26 — 11\.01[\s\S]*1 天待补卡[\s\S]*2 天[\s\S]*17\.0[\s\S]*8\.5[\s\S]*1\.0/);
    await page.screenshot({ path: path.join(out, 'hours-weekly-summary.png') });

    // Year filter in Weekly Summary
    await page.selectOption('#hoursSummaryYear', '2025');
    assert.equal(await weekRows.count(), 1);
    assert.equal(await weekRows.first().getAttribute('data-summary-week'), '2025-12-22');
    await page.selectOption('#hoursSummaryYear', '');
    assert.equal(await weekRows.count(), 5);

    // Click a weekly summary row -> drills down to that week's daily records!
    await page.click('tr[data-summary-week="2026-10-26"]');
    ui = await page.evaluate(() => hTest.uiState());
    assert.equal(ui.hoursTab, 'daily');
    assert.equal(ui.hoursDetailScope, 'week');
    assert.equal(ui.hoursWeek, '2026-10-26');
    assert.equal(await page.locator('tr[data-hour-date]').count(), 3);
    console.log('PASS: 按周汇总 tab aggregates historical weeks, filters by year, and drills down on click');

    // 4. Switch bottom tab to "按月汇总" (Monthly Summary Table)
    await page.click('[data-action="setHoursTab"][data-tab="monthly"]');
    const monthRows = page.locator('tr[data-summary-month]');
    assert.equal(await monthRows.count(), 3, '3 recorded months: 2026-11, 2026-10, 2025-12');
    const octMonthText = await page.locator('tr[data-summary-month="2026-10"]').innerText();
    assert.match(octMonthText, /2026年10月[\s\S]*1 天待补卡[\s\S]*2 天[\s\S]*17\.0[\s\S]*8\.5[\s\S]*1\.0/);
    await page.screenshot({ path: path.join(out, 'hours-monthly-summary.png') });

    // Click October row -> drills down to October daily records!
    await page.click('tr[data-summary-month="2026-10"]');
    ui = await page.evaluate(() => hTest.uiState());
    assert.equal(ui.hoursTab, 'daily');
    assert.equal(ui.hoursDetailScope, 'month');
    assert.equal(ui.hoursMonth, '2026-10');
    assert.equal(await page.locator('tr[data-hour-date]').count(), 3);
    console.log('PASS: 按月汇总 tab aggregates historical months and drills down on click');

    // 5. Export Hours Excel: Weekly Summary, Monthly Summary, 3-Sheet Workbook & Week Scope
    await page.click('[data-action="setHoursTab"][data-tab="weekly"]');
    await page.click('#exportExcel');
    assert.equal(await page.locator('input[name="hoursExportType"][value="weekly"]').isChecked(), true, 'defaults to weekly report when on weekly tab');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(out, 'hours-export-dialog.png') });
    await page.locator('#dialogFooter').getByRole('button', { name: '导出', exact: true }).click();
    let dl = await page.evaluate(() => hTest.lastDownload());
    assert.equal(dl.name, '工时按周汇总-全部.xlsx');
    let files = unzip(Buffer.from(dl.bytes));
    assert.match(files['xl/workbook.xml'], /按周工时汇总/);
    assert.match(files['xl/worksheets/sheet1.xml'], /2026\.10\.26 — 11\.01/);
    assert.match(files['xl/worksheets/sheet1.xml'], /日均工时\(h\)/);
    const weeklyExport=(await sheetRows(page,files['xl/worksheets/sheet1.xml'])).slice(1).map(r=>[r[1],r[3],r[4],r[5],r[6],r[7]]).sort((a,b)=>a[0].localeCompare(b[0]));
    assert.deepEqual(weeklyExport,[['2025-12-22','1','7.0','7.0','0.0','0'],['2026-10-26','2','17.0','8.5','1.0','1'],['2026-11-02','1','8.0','8.0','0.0','0'],['2026-11-09','5','40.0','8.0','0.0','0'],['2026-11-16','2','15.0','7.5','0.0','2']]);

    // Export 3-sheet comprehensive workbook
    await page.click('#exportExcel');
    await page.locator('input[name="hoursExportType"][value="workbook"]').check();
    await page.locator('#dialogFooter').getByRole('button', { name: '导出', exact: true }).click();
    dl = await page.evaluate(() => hTest.lastDownload());
    assert.equal(dl.name, '工时综合报表-全部.xlsx');
    files = unzip(Buffer.from(dl.bytes));
    assert.match(files['xl/workbook.xml'], /打卡明细[\s\S]*按周汇总[\s\S]*按月汇总/);
    assert.ok(files['xl/worksheets/sheet1.xml'] && files['xl/worksheets/sheet2.xml'] && files['xl/worksheets/sheet3.xml']);
    const monthlyExport=(await sheetRows(page,files['xl/worksheets/sheet3.xml'])).slice(1).sort((a,b)=>a[0].localeCompare(b[0]));
    assert.deepEqual(monthlyExport,[['2025年12月','1','7.0','7.0','0.0','0'],['2026年10月','2','17.0','8.5','1.0','1'],['2026年11月','8','63.0','7.9','0.0','2']]);
    assert.equal((await sheetRows(page,files['xl/worksheets/sheet1.xml'])).length,15);
    console.log('PASS: weekly and 3-sheet exports match independently calculated exact rows, not just sheet names');

    // Migrated legacy coverage: a UI missing-only filter must not silently narrow export.
    await page.locator('[data-action="setHoursTab"][data-tab="daily"]').click();await page.selectOption('#hoursMonthSelect','11');
    await page.locator('[data-action="sortHours"]').click();assert.equal(await page.locator('tr[data-hour-date]').first().getAttribute('data-hour-date'),'2026-11-06');await page.locator('[data-action="sortHours"]').click();assert.equal(await page.locator('tr[data-hour-date]').first().getAttribute('data-hour-date'),'2026-11-19');
    await page.locator('[data-action="hoursMissing"]').click();assert.deepEqual((await page.locator('tr[data-hour-date]').evaluateAll(rs=>rs.map(r=>r.dataset.hourDate))).sort(),['2026-11-17','2026-11-18']);
    const openExport=()=>page.locator('#exportExcel').click(),submitExport=()=>page.locator('#dialogFooter').getByRole('button',{name:'导出',exact:true}).click();
    const exportedDates=async()=>{const d=await page.evaluate(()=>hTest.lastDownload());return (await sheetRows(page,unzip(Buffer.from(d.bytes))['xl/worksheets/sheet1.xml'])).slice(1).map(r=>r[0]).sort();};
    await openExport();assert.ok(await page.locator('input[name="hoursExportScope"][value="all"]').isChecked());await submitExport();assert.deepEqual(await exportedDates(),Object.keys(sampleRecords).sort());
    await openExport();await page.check('input[name="hoursExportScope"][value="month"]');await submitExport();assert.deepEqual(await exportedDates(),Object.keys(sampleRecords).filter(d=>d.startsWith('2026-11')).sort());
    await openExport();await page.check('input[name="hoursExportScope"][value="custom"]');await page.fill('#hoursExportStart','2026-11-18');await page.fill('#hoursExportEnd','2026-11-17');assert.ok(await page.locator('#dialogFooter .primary').isDisabled());
    await page.fill('#hoursExportStart','2026-12-01');await page.fill('#hoursExportEnd','2026-12-31');assert.ok(await page.locator('#dialogFooter .primary').isDisabled());assert.match(await page.locator('#hoursExportPreview').innerText(),/没有打卡/);
    await page.fill('#hoursExportStart','2026-11-17');await page.fill('#hoursExportEnd','2026-11-18');await submitExport();assert.deepEqual(await exportedDates(),['2026-11-17','2026-11-18']);
    await openExport();await page.check('input[name="hoursExportScope"][value="custom"]');await page.fill('#hoursExportStart','2026-11-19');await page.fill('#hoursExportEnd','2026-11-19');await submitExport();const liveExport=await page.evaluate(()=>hTest.lastDownload());const liveRows=await sheetRows(page,unzip(Buffer.from(liveExport.bytes))['xl/worksheets/sheet1.xml']);assert.equal(liveRows.length,2);assert.equal(liveRows[1][4],'7.0');
    await page.locator('[data-action="hoursMissing"]').click();
    console.log('PASS: migrated sort, missing-only filter versus all/month/custom exports, invalid/empty range and live-duration export');

    await page.evaluate(()=>hTest.boundary());
    assert.deepEqual(await page.evaluate(()=>hTest.stats()),{weeks:[['2025-12-29',3,3,82800,3600,0,false],['2026-01-05',1,1,28800,0,0,false]],months:[['2025-12',1,1,28800,0,0,false],['2026-01',3,3,82800,3600,0,false]]});
    for(const [year,expected]of [['2025',['2025-12-29']],['2026',['2025-12-29','2026-01-05']]]){await page.selectOption('#hoursSummaryYear',year);assert.deepEqual((await page.locator('tr[data-summary-week]').evaluateAll(rs=>rs.map(r=>r.dataset.summaryWeek))).sort(),expected);}
    await page.selectOption('#hoursSummaryYear','');await page.locator('tr[data-summary-week="2025-12-29"]').click();assert.deepEqual((await page.locator('tr[data-hour-date]').evaluateAll(rs=>rs.map(r=>r.dataset.hourDate))).sort(),['2025-12-31','2026-01-01','2026-01-04']);
    console.log('PASS: cross-year week appears under both years; Sunday stays in old week, Monday starts next; cross-month drill preserves dates');

    await page.evaluate(()=>hTest.navigation());const overview=await page.locator('#hoursSummary').innerText();
    for(const month of ['2026-10','2025-12','2024-02']){await page.locator('[data-action="hoursPreviousMonth"]').click();assert.equal((await page.evaluate(()=>hTest.range())).month,month);assert.equal(await page.locator('#hoursSummary').innerText(),overview);}
    assert.equal((await page.evaluate(()=>hTest.range())).end,'2024-02-29');assert.ok(await page.locator('[data-action="hoursPreviousMonth"]').isDisabled());
    for(const month of ['2025-12','2026-10','2026-11']){await page.locator('[data-action="hoursNextMonth"]').click();assert.equal((await page.evaluate(()=>hTest.range())).month,month);}assert.ok(await page.locator('[data-action="hoursNextMonth"]').isDisabled());
    await page.selectOption('#hoursYear','2025');assert.deepEqual(await page.locator('#hoursMonthSelect option').evaluateAll(os=>os.map(o=>o.value)),['12']);assert.equal(await page.locator('#hoursSummary').innerText(),overview);
    console.log('PASS: migrated sparse month navigation, leap-day boundary, year selector and independent overview');

    // 6. Mobile responsive check (no horizontal overflow on summary tabs)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('[data-action="setHoursTab"][data-tab="weekly"]');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'weekly summary fits 390px mobile width');
    await page.click('[data-action="setHoursTab"][data-tab="monthly"]');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'monthly summary fits 390px mobile width');
    console.log('PASS: mobile responsive layout on weekly and monthly summary tabs');

    await page.evaluate(()=>hTest.nativeDownload());await page.locator('#exportExcel').click();await page.check('input[name="hoursExportType"][value="daily"]');const downloadEvent=page.waitForEvent('download');await page.locator('#dialogFooter').getByRole('button',{name:'导出',exact:true}).click();const nativeFile=await downloadEvent;assert.match(nativeFile.suggestedFilename(),/\.xlsx$/);const nativePath=path.join(out,'native-hours-export.xlsx');await nativeFile.saveAs(nativePath);assert.deepEqual((await sheetRows(page,unzip(fs.readFileSync(nativePath))['xl/worksheets/sheet1.xml'])).slice(1).map(r=>r[0]).sort(),['2024-02-29','2025-12-31','2026-10-31','2026-11-19']);
    console.log('PASS: real application XLSX download/saveAs contains all selected records');
    assert.deepEqual(errors, []);
    console.log('ALL HOURS SUMMARY REGRESSION CHECKS PASSED.');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
