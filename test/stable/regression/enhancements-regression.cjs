const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { connectTestBrowser } = require('../tools/test-browser.cjs');

const root = path.join(__dirname, '../../..');
const out = process.env.WORKLOG_TEST_OUTPUT || require('../tools/paths.cjs').outputDir(__filename);
fs.mkdirSync(out, { recursive: true });

const R = require('../src/worklog-rich.js');
const source = require('../tools/paths.cjs').readApplication();
const fixtureDir = path.join(__dirname, '../fixtures/legacy-sample');
const rawSample = JSON.parse(fs.readFileSync(path.join(fixtureDir, '工作记录数据.json'), 'utf8'));
const rawHours = JSON.parse(fs.readFileSync(path.join(fixtureDir, '工时.json'), 'utf8'));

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

// 1. Unit check: fragmented runs in rawSample (2026-11-19 "报表导出与样式完" + "善") are coalesced by R.resolve & R.markdown
const nov19 = rawSample.records.find(r => r.date === '2026-11-19');
const resolvedNov19 = R.resolve(nov19.work, nov19.workRich);
assert.equal(resolvedNov19.blocks[1].runs[0].text, '报表导出与样式完善', 'adjacent bold runs should coalesce');
assert.match(R.html(nov19.work, nov19.workRich, { query: '完善' }), /<mark class="rt-search">完善<\/mark>/, 'cross-fragment query highlights after coalescing');
assert.match(R.markdown(nov19.work, nov19.workRich), /2\. \*\*报表导出与样式完善\*\*：/, 'markdown export merges bold runs cleanly');

const bridge = String.raw`
let saveCalls = 0, lastDownloaded = null;
scheduleSave = () => { saveCalls++; };
ensureYear = async () => {};
maybeAutoStart = () => {};
download = (bytes, name, type) => {
  const arr = bytes instanceof Uint8Array ? Array.from(bytes) : Array.from(new TextEncoder().encode(String(bytes)));
  lastDownloaded = { bytes: arr, name, type };
};
data = C.validate(SAMPLE_DATA);
hours = parseHours(JSON.stringify(SAMPLE_HOURS));
hours.settings.autoStart = false;
hours.settings.autoEnd = true;
calendar = emptyAux('calendar');
catalog = emptyCatalog();
now = '2026-11-19';
viewMonth = '2026-11';
viewYear = '2026';
dir = { name: MAIN };
folder = { name: PROJECT };
cacheKey = 'work-journal:test-enhancements';
renderAll();

window.enhTest = {
  state: () => C.clone(data),
  contentMatchesValidated: () => C.content(data) === C.content(C.validate(data)),
  setNow(d) { now = d; viewMonth = d.slice(0, 7); viewYear = d.slice(0, 4); renderAll(); },
  pasteMatrix(col, ids, text) {
    selection = { col, ids, anchor: ids[0] };
    pasteText(text);
  },
  copyRows(col, ids) {
    selection = { col, ids, anchor: ids[0] };
    return captureSelectionClip();
  },
  clearSelectedRows(ids) {
    selection = { col: 'work', ids, anchor: ids[0] };
    clearRows();
  },
  doc: () => inlineEdit?.rich?.get(),
  edit: (day, col = 'work') => startEdit('d:' + day, col),
  stop: (commit = true) => stopEdit({ commit }),
  lastDownload: () => lastDownloaded,
  autoEndStats(times) {
    saveCalls = 0;
    lastAutoEndFlushAt = 0;
    dirty = false;
    auxState = newAuxState();
    hours.records[now] = { start: '09:30:00', end: '' };
    const results = [];
    for (const t of times) {
      clockNow = () => t;
      maybeAutoEnd({ throttle: true });
      results.push({
        end: hours.records[now].end,
        saveCalls,
        autoEndOnlyDirty,
        blocksUnload: !readOnly && ((anyDirty() && !autoEndOnlyDirty) || saving)
      });
    }
    clearTimeout(autoEndTimer);
    return results;
  }
};
`.replace('SAMPLE_DATA', JSON.stringify(rawSample)).replace('SAMPLE_HOURS', JSON.stringify(rawHours));

const html = source.replace('await bootFiles();', () => bridge);

(async () => {
  const browser = await connectTestBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1480, height: 960 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://enhance.test/**', r => r.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://enhance.test/');
    await page.waitForFunction(() => !!window.enhTest);

    // 2. Space-separated multi-keyword AND search + multi-term highlighting
    await page.fill('#search', 'Schema 校验');
    await page.waitForTimeout(220);
    const resultCount = await page.locator('.result-row').count();
    assert.ok(resultCount >= 3, 'multi-keyword search "Schema 校验" should match multiple records');
    const marks = await page.locator('.result-row mark').allInnerTexts();
    assert.ok(marks.some(m => /schema/i.test(m)) && marks.some(m => m === '校验'), 'both keywords highlighted');
    console.log('PASS: multi-keyword AND search and multi-term highlighting');

    // 3. Work Excel export with filtered scope & custom date range
    await page.click('#exportExcel');
    assert.equal(await page.locator('#dialogTitle').innerText(), '导出工作记录 Excel');
    assert.equal(await page.locator('input[name="workExportScope"][value="filtered"]').isChecked(), true);
    await page.screenshot({ path: path.join(out, 'work-export-dialog.png') });
    await page.locator('input[name="workExportScope"][value="custom"]').check();
    await page.fill('#workExportStart', '2026-11-18');
    await page.fill('#workExportEnd', '2026-11-19');
    assert.match(await page.locator('#workExportPreview').innerText(), /将导出 2 行（涉及 2 天）/);
    await page.locator('#dialogFooter').getByRole('button', { name: '导出', exact: true }).click();
    const dl = await page.evaluate(() => enhTest.lastDownload());
    assert.equal(dl.name, '工作记录-2026-11-18至2026-11-19.xlsx');
    const sheetXml = unzip(Buffer.from(dl.bytes))['xl/worksheets/sheet1.xml'];
    assert.ok(sheetXml.includes('2026-11-18') && sheetXml.includes('2026-11-19'));
    assert.ok(!sheetXml.includes('2026-11-06'), 'custom range export excludes out-of-range dates');
    await page.fill('#search', '');
    await page.waitForTimeout(220);
    console.log('PASS: work Excel export supports filtered and custom date scopes');

    // 4. Stage Summary (Bi-weekly / Weekly Markdown generator)
    await page.click('#summaryButton');
    assert.equal(await page.locator('#dialogTitle').innerText(), '阶段工作汇总');
    await page.locator('[data-preset="biweek"]').click();
    const statsText = await page.locator('#summaryStats').innerText();
    assert.match(statsText, /实际工作\s*9\s*天/);
    assert.match(statsText, /有效记录\s*9\s*条/);
    const md = await page.locator('#summaryMarkdown').inputValue();
    assert.match(md, /### 核心工作台项目/);
    assert.match(md, /1\. \*\*接口契约核对\*\*：/);
    assert.ok(!md.includes('休息日'), 'summary filters out rest day markers');
    await page.screenshot({ path: path.join(out, 'summary-dialog.png') });
    await page.selectOption('#summaryGroup', 'date');
    const dateMd = await page.locator('#summaryMarkdown').inputValue();
    assert.match(dateMd, /### 2026\.11\.19（周四） · 核心工作台项目/);
    await page.locator('#dialogFooter').getByRole('button', { name: '下载 .md', exact: true }).click();
    const mdDl = await page.evaluate(() => enhTest.lastDownload());
    assert.match(mdDl.name, /^工作汇总-.*\.md$/);
    await page.click('#dialogClose');
    console.log('PASS: stage summary generates project/date grouped Markdown with workdays & hours stats');

    // 5. Empty projects no longer render a suggested previous-project button.
    await page.evaluate(() => enhTest.setNow('2026-11-20'));
    assert.equal(await page.locator('[data-action="fillPrevProject"]').count(), 0);
    await page.evaluate(() => enhTest.edit('2026-11-20', 'project'));
    await page.locator('.cell-editor').fill('核心工作台项目');
    await page.evaluate(() => enhTest.stop());
    const afterQuick = await page.evaluate(() => enhTest.state());
    assert.equal(afterQuick.records.find(r => r.date === '2026-11-20').project, '核心工作台项目');
    assert.equal(await page.locator('[data-row="d:2026-11-16"][data-col="project"]').getAttribute('rowspan'), '5', 'auto-merged with previous 4 workdays');
    console.log('PASS: no project suggestion button; explicit project entry still auto-merges adjacent rows');

    // 6. Markdown live shortcuts in rich editor (### , 1. , - , [ ] )
    await page.evaluate(() => enhTest.edit('2026-11-20', 'work'));
    const editor = page.locator('.rt-editor');
    await editor.pressSequentially('### 今日重点');
    assert.equal((await page.evaluate(() => enhTest.doc())).blocks[0].kind, 'heading');
    assert.equal(await editor.locator('h4').innerText(), '今日重点');
    await editor.press('Enter');
    await editor.pressSequentially('1. 接口联调');
    await editor.press('Enter');
    await editor.pressSequentially('回归验证');
    let doc = await page.evaluate(() => enhTest.doc());
    assert.equal(doc.blocks[1].kind, 'ordered');
    assert.equal(doc.blocks[2].kind, 'ordered');
    assert.match(R.plain(doc), /1\. 接口联调\n2\. 回归验证/);
    await editor.press('Enter');
    await editor.press('Enter');
    await editor.pressSequentially('- 补充日志');
    doc = await page.evaluate(() => enhTest.doc());
    assert.equal(doc.blocks.at(-1).kind, 'bullet');
    await editor.press('Enter');
    await editor.press('Enter');
    await editor.pressSequentially('[ ] 发布检查');
    doc = await page.evaluate(() => enhTest.doc());
    assert.equal(doc.blocks.at(-1).kind, 'task');
    assert.equal(doc.blocks.at(-1).checked, false);
    await page.evaluate(() => enhTest.stop(true));
    console.log('PASS: Markdown live shortcuts (### , 1. , - , [ ] ) in rich editor');

    // 7. Rich consistency across internal copy/paste, multi-row plain paste, clearRows, and right-click "previous"
    await page.evaluate(() => {
      const text = enhTest.copyRows('work', ['d:2026-11-19']);
      enhTest.pasteMatrix('work', ['d:2026-11-20'], text);
    });
    await page.locator('#dialogFooter').getByRole('button', { name: '确认粘贴', exact: true }).click();
    assert.ok((await page.evaluate(() => enhTest.state())).records.find(r => r.date === '2026-11-20').workRich?.blocks.some(b => b.runs.some(r => r.bold)), 'internal cell copy-paste preserves workRich');
    assert.equal(await page.evaluate(() => enhTest.contentMatchesValidated()), true);

    await page.evaluate(() => enhTest.pasteMatrix('work', ['d:2026-11-19'], '第一行纯文本\n第二行纯文本'));
    await page.locator('#dialogFooter').getByRole('button', { name: '确认粘贴', exact: true }).click();
    assert.equal((await page.evaluate(() => enhTest.state())).records.find(r => r.date === '2026-11-19').workRich, undefined, 'external multi-row paste strips stale workRich');
    assert.equal(await page.evaluate(() => enhTest.contentMatchesValidated()), true, 'memory content matches validated disk content');

    // Undo plain paste, test clearRows and right-click previous
    await page.click('#undo');
    await page.evaluate(() => enhTest.clearSelectedRows(['d:2026-11-20']));
    assert.equal((await page.evaluate(() => enhTest.state())).records.find(r => r.date === '2026-11-20').workRich, undefined, 'clearRows removes workRich in memory');
    assert.equal(await page.evaluate(() => enhTest.contentMatchesValidated()), true);

    await page.locator('[data-row="d:2026-11-20"][data-col="work"]').click({ button: 'right', position: { x: 24, y: 16 } });
    await page.locator('#contextMenu [data-command="previous"]').click();
    assert.ok((await page.evaluate(() => enhTest.state())).records.find(r => r.date === '2026-11-20').workRich?.blocks.some(b => b.runs.some(r => r.bold)), 'right-click previous preserves workRich');
    console.log('PASS: rich consistency across copy/paste, multi-row paste, clearRows and previous');

    // 8. Auto-end clock disk write throttling
    const autoStats = await page.evaluate(() => enhTest.autoEndStats(['18:01:00', '18:01:15', '18:02:30']));
    assert.equal(autoStats[0].saveCalls, 1, 'first auto-end schedules save');
    assert.equal(autoStats[1].saveCalls, 1, 'second tab switch within 5 min does not re-trigger immediate disk save');
    assert.equal(autoStats[2].saveCalls, 1, 'third tab switch within 5 min stays throttled');
    assert.equal(autoStats[2].end, '18:02:30', 'latest second is still captured in memory and draft cache');
    assert.equal(autoStats[2].blocksUnload, false, 'autoEndOnlyDirty never blocks window close');
    console.log('PASS: auto-end clock throttles disk writes while keeping immediate draft cache');

    assert.deepEqual(errors, []);
    console.log('ALL ENHANCEMENT REGRESSION CHECKS PASSED.');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
