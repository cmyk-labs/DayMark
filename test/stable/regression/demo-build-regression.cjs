// Verifies the standalone GitHub Pages live-demo build in dedicated Chrome (including non-FSA browsers).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const P = require('../tools/paths.cjs');
const { connectTestBrowser } = require('../tools/test-browser.cjs');

const out = P.outputDir(__filename);
const demoDir = path.join(out, 'demo-site');
const mainFile = P.applicationPath();
const shaBefore = crypto.createHash('sha256').update(fs.readFileSync(mainFile)).digest('hex');

execFileSync(process.execPath, [path.join(P.stableRoot, 'tools/build-demo.cjs'), '--out', demoDir], {
  cwd: P.projectRoot,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe']
});

const shaAfter = crypto.createHash('sha256').update(fs.readFileSync(mainFile)).digest('hex');
assert.equal(shaAfter, shaBefore, 'build-demo.cjs must never modify root DayMark.html');
const demoHtml = fs.readFileSync(path.join(demoDir, 'index.html'), 'utf8');
assert.ok(fs.existsSync(path.join(demoDir, '.nojekyll')), '.nojekyll must be emitted for GitHub Pages');

(async () => {
  const browser = await connectTestBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    // Simulate browsers without File System Access API (Safari / Firefox / Mobile).
    await context.addInitScript(() => {
      try { delete window.showDirectoryPicker; } catch {}
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://demo.daymark.test/**', r => r.fulfill({ contentType: 'text/html', body: demoHtml }));

    // 1. Default Chinese sandbox boot
    await page.goto('https://demo.daymark.test/');
    await page.waitForSelector('#demoBanner .demo-badge');
    assert.equal(await page.locator('#demoBanner .demo-badge').innerText(), '在线演示');
    assert.match(await page.locator('#recordsView').innerText(), /官网改版|产品调研/);
    assert.equal(await page.locator('#dialog').isVisible(), false, 'must boot directly without folder setup modal');

    await page.click('#help');
    assert.match(await page.locator('#guide-start').innerText(), /虚构示例/);
    assert.doesNotMatch(await page.locator('#guide-start').innerText(), /新建一个专用文件夹/);
    assert.match(await page.locator('#guide-updates').innerText(), /在线演示跟随网站更新/);
    await page.click('#dialogClose');

    const toggle = async () => {
      await page.click('#languageToggle');
      await page.waitForFunction(() => !document.getElementById('main').inert);
    };
    await page.waitForFunction(()=>document.getElementById('recordsView').scrollTop > 0,null,{timeout:4000});
    const task = page.locator('#recordsView .rt-task').last();
    await task.locator('.rt-check').click();
    await page.waitForFunction(() => [...document.querySelectorAll('#recordsView .rt-task')].at(-1)?.dataset.checked==='true');
    // Toggle UI language in place -> demo banner updates live
    await page.click('#languageToggle');
    assert.equal(await page.locator('#demoBanner .demo-badge').innerText(), 'LIVE DEMO');

    await page.waitForFunction(() => !document.getElementById('main').inert);
    assert.match(await page.locator('#recordsView').innerText(), /Interview analysis/);
    assert.match(page.url(), /lang=en/);
    assert.ok(await page.locator('#recordsView').evaluate(e=>e.scrollHeight-e.scrollTop-e.clientHeight<5));
    assert.equal(await page.locator('[data-demo-action=switchSample]').count(),0);
    assert.equal(await task.getAttribute('data-checked'),'false');
    assert.ok(await page.locator('#recordsView strong').count()>=30);
    assert.equal(await page.locator('#recordsView [data-row="d:2026-11-15"]').first().evaluate(el=>/Overtime/.test(el.closest('tr').innerText)),false);
    await toggle();
    assert.equal(await task.getAttribute('data-checked'),'true','switching restores edits in this language');
    await page.click('[data-demo-action="reset"]');
    await page.waitForFunction(() => !document.getElementById('main').inert);
    assert.equal(await task.getAttribute('data-checked'),'false','reset restores original content');
    // 2. Direct ?lang=en sandbox boot + views + sample switch
    await page.goto('https://demo.daymark.test/?lang=en');
    await page.waitForSelector('#demoBanner .demo-badge');
    assert.equal(await page.locator('#demoBanner .demo-badge').innerText(), 'LIVE DEMO');
    assert.match(await page.locator('#recordsView').innerText(), /Website Refresh|Product Research/);

    // Switch across Projects, Hours, and Year archive views
    await page.click('#sideProjects');
    await page.waitForSelector('.project-rail');
    assert.match(await page.locator('.project-rail').innerText(), /Product & Experience/);

    await page.click('#languageToggle');
    await page.waitForFunction(() => !document.getElementById('main').inert);
    assert.match(await page.locator('.project-rail').innerText(), /数据分析平台/);
    assert.match(page.url(), /lang=zh-CN/);
    await page.click('#sideHours');
    await page.waitForSelector('#hoursTodayBar');
    assert.ok(await page.locator('tr[data-hour-date]').count() > 5);

    await toggle();
    assert.ok(await page.locator('tr[data-hour-date]').count() > 5);
    await page.click('#sideStats');
    await toggle();
    assert.ok(await page.locator('body.is-stats').count());
    await page.click('#archive [data-year="2026"]');
    await page.waitForSelector('.year-overview');
    assert.equal(await page.locator('.month-preview').count(), 12);

    assert.deepEqual(errors, []);
    console.log('PASS: standalone demo boots without showDirectoryPicker, supports ?lang=en/zh-CN, switches views cleanly, and leaves DayMark.html untouched');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
