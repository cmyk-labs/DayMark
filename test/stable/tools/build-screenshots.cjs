// Generates 100% synthetic high-DPI Light/Dark & English/Chinese screenshots into assets/screenshots/.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('./paths.cjs');
const { connectTestBrowser } = require('./test-browser.cjs');

// A 16:10 desktop composition keeps the four README thumbnails consistent and legible.
// Override with --viewport=1920x1080 --scale=2 for a different display setup.
const options = { width: 1920, height: 1200, scale: 2 };
for (const arg of process.argv.slice(2)) {
  const viewport = /^--viewport=(\d+)x(\d+)$/.exec(arg);
  const scale = /^--scale=(\d+(?:\.\d+)?)$/.exec(arg);
  if (viewport) {
    options.width = Number(viewport[1]);
    options.height = Number(viewport[2]);
  } else if (scale) {
    options.scale = Number(scale[1]);
  } else {
    throw Error('Unknown screenshot option: ' + arg);
  }
}
if (options.width < 1024 || options.width > 3840 || options.height < 600 || options.height > 2160 || options.scale < 1 || options.scale > 3) {
  throw Error('Use a desktop viewport (1024–3840 × 600–2160) and a scale from 1 to 3.');
}

const tempDemo = path.join(P.outputDir(__filename), 'demo-render');
execFileSync(process.execPath, [path.join(P.stableRoot, 'tools/build-demo.cjs'), '--out', tempDemo], {
  cwd: P.projectRoot,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe']
});

const demoHtml = fs.readFileSync(path.join(tempDemo, 'index.html'), 'utf8');
const shotsDir = path.join(P.projectRoot, 'assets', 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

(async () => {
  const browser = await connectTestBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: options.width, height: options.height },
      deviceScaleFactor: options.scale
    });
    const page = await context.newPage();
    await page.route('**/*', r => r.abort());
    await page.route('https://shots.daymark.test/**', r => r.fulfill({ contentType: 'text/html', body: demoHtml }));

    for (const [langCode, fileTag] of [['en', 'en'], ['zh-CN', 'zh']]) {
      await page.goto('https://shots.daymark.test/?lang=' + langCode);
      await page.waitForSelector('#demoBanner .demo-badge');
      // Hide demo banner and dismiss first-time tip bar so screenshots match clean native desktop usage
      await page.evaluate(() => {
        const banner = document.getElementById('demoBanner');
        if (banner) banner.hidden = true;
        const dismissTip = document.querySelector('#dismissTip, [data-action="dismissGuide"], #dismissGuide');
        if (dismissTip) dismissTip.click();
        const viewbar = document.querySelector('.viewbar');
        if (viewbar && !viewbar.querySelector('#searchResults')) {
          const gotIt = viewbar.querySelector('button');
          if (gotIt) gotIt.click();
        }
        const toast = document.getElementById('toast');
        if (toast) toast.hidden = true;
      });

      const captureBothThemes = async viewName => {
        for (const theme of ['light', 'dark']) {
          const currentTheme = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
          if (currentTheme !== theme) {
            await page.click('#themeToggle');
          }
          await page.waitForTimeout(180);
          await page.mouse.move(0, 0);
          const target = path.join(shotsDir, `${viewName}-${fileTag}-${theme}.png`);
          await page.screenshot({ path: target, animations: 'disabled' });
          console.log('Saved', path.relative(P.projectRoot, target));
        }
      };

      // 1. Work log: keep the latest rich record and task list fully visible.
      await page.click('#sideToday');
      await page.waitForSelector('[data-row="d:2026-11-18"]');
      await page.keyboard.press('Escape');
      await page.evaluate(() => {
        const anchor = document.querySelector('[data-row="d:2026-11-18"]');
        if (anchor) anchor.scrollIntoView({ block: 'end', behavior: 'instant' });
      });
      await page.waitForTimeout(150);
      await captureBothThemes('work');

      // 2. Project Workspace View
      await page.click('#sideProjects');
      await page.waitForSelector('.project-rail .project-item');
      await page.locator('.project-rail .project-item').first().click();
      await page.waitForTimeout(150);
      await captureBothThemes('projects');

      // 3. Hours Dashboard View (expand overview cards for full visual richness)
      await page.click('#sideHours');
      await page.waitForSelector('#hoursTodayBar');
      await page.evaluate(() => {
        const overview = document.querySelector('.hours-overview');
        if (overview && !overview.open) overview.querySelector('summary')?.click();
      });
      await page.waitForTimeout(150);
      await captureBothThemes('hours');

      // 4. Yearly overview, starting at January so the full year is shown when space permits.
      await page.click('#archive [data-year="2026"]');
      await page.waitForSelector('.year-overview .month-preview');
      await page.waitForTimeout(250);
      await page.evaluate(() => {
        const jan = document.querySelector('.month-preview[data-month="2026-01"]');
        if (jan) jan.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await page.waitForTimeout(150);
      await captureBothThemes('year');
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
