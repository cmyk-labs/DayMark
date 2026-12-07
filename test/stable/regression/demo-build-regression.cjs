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
    assert.equal(await page.locator('#demoBanner .demo-badge').innerText(), '演示沙盒');
    assert.match(await page.locator('#recordsView').innerText(), /官网改版|产品调研/);
    assert.equal(await page.locator('#dialog').isVisible(), false, 'must boot directly without folder setup modal');

    // Toggle UI language in place -> demo banner updates live
    await page.click('#languageToggle');
    assert.equal(await page.locator('#demoBanner .demo-badge').innerText(), 'LIVE DEMO');

    // 2. Direct ?lang=en sandbox boot + views + sample switch
    await page.goto('https://demo.daymark.test/?lang=en');
    await page.waitForSelector('#demoBanner .demo-badge');
    assert.equal(await page.locator('#demoBanner .demo-badge').innerText(), 'LIVE DEMO');
    assert.match(await page.locator('#recordsView').innerText(), /Website Refresh|Product Research/);

    // Switch across Projects, Hours, and Year archive views
    await page.click('#sideProjects');
    await page.waitForSelector('.project-rail');
    assert.match(await page.locator('.project-rail').innerText(), /Product & Experience/);

    await page.click('#sideHours');
    await page.waitForSelector('#hoursTodayBar');
    assert.ok(await page.locator('tr[data-hour-date]').count() > 5);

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
