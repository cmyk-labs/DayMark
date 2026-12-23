// Serial only. An offline selection never reads Chrome state or loads Playwright.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { projectRoot, outputDir } = require('./paths.cjs');
const { readState, request, publicState } = require('./test-browser-state.cjs');
const testDir = path.join(projectRoot, 'test/stable/regression');
const suffix = '-regression.cjs';

// Unknown/new tests require managed Chrome until explicitly classified offline.
const groups = {
  offline: [
    'docs', 'release-integrity', 'test-layout', 'test-source', 'storage-tools', 'storage-audit', 'publish-update',
    'publish-project-groups', 'i18n-core', 'i18n-api', 'i18n-export-content', 'rich-i18n',
    'brand-assets', 'layout-graph', 'cutover-model', 'cutover-bytes', 'cutover-fence', 'storage-layout-migration', 'memory'
  ],
  storage: ['monthly', 'monthly-sync', 'publish-update', 'monthly-conflict-baseline', 'persistence', 'reliability'],
  compat: ['connection', 'english-root', 'file-entry', 'storage-layout-migration', 'storage-tools', 'storage-audit',
    'layout-graph', 'cutover-model', 'cutover-bytes', 'cutover-fence', 'cutover-client'],
  editor: ['calendar-split', 'rich-text', 'edit-scroll', 'enhancements', 'multi-record-navigation'],
  publish: ['multi-record-navigation', 'publish-update', 'publish-project-groups', 'project-group-update'],
  calendar: ['year-project', 'year-calendar', 'year-day-highlight'],
  hours: ['hours-workbench', 'hours-summary', 'actual-workdays', 'hours-dialog', 'hours-dialog-proportion', 'hours-eight', 'hours-pointer-tip'],
  projects: ['project-workbench', 'project-inline-card', 'project-context-menu', 'project-filter', 'project-group-toggle',
    'project-list-alignment', 'project-list-style', 'project-navigation', 'project-default-width', 'project-tool-tip', 'three-tooltips'],
  shell: ['fixed-layout', 'work-table-layout', 'header-tools-order', 'page-heading', 'archive-toggle', 'sidebar-help', 'sidebar-language-layout'],
  brand: ['about-brand', 'about-effects', 'about-streak-restart', 'brand-assets'],
  i18n: ['i18n-core', 'i18n-api', 'i18n-export', 'i18n-export-content', 'i18n-async-export', 'rich-i18n', 'bilingual-ui', 'bilingual-layout'],
  tooling: ['test-layout', 'test-source', 'chrome-reuse', 'docs', 'demo-build', 'program-update']
};

function plan(args) {
  const files = fs.readdirSync(testDir, { withFileTypes: true })
    .filter(f => f.isFile() && /^[a-z0-9-]+-regression\.cjs$/.test(f.name))
    .map(f => f.name).sort();
  const selected = new Set();
  for (const arg of args) {
    const names = Object.hasOwn(groups, arg) ? groups[arg] : [arg];
    for (const name of names) {
      const file = name.endsWith(suffix) ? name : name + suffix;
      if (!files.includes(file)) throw Error('Unknown regression or group: ' + name + ' (npm test -- --list)');
      selected.add(file);
    }
  }
  const names = args.length ? [...selected] : files;
  if (!names.length) throw Error('No regression scripts found');
  const browser = names.some(n => !groups.offline.includes(n.slice(0, -suffix.length)));
  return { names, browser };
}

async function checkBrowser(state) {
  const status = await request(state, '/status');
  if (status.browserPid !== state.browserPid || status.instanceId !== state.instanceId)
    throw Error('专用 Chrome 被替换，中止剩余测试。');
  if (status.leases.length) throw Error('专用 Chrome 仍有测试租约，请检查后串行执行。');
}

function run(file, dir, fd) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [path.join(testDir, file)], {
      cwd: projectRoot, windowsHide: true, env: { ...process.env, WORKLOG_TEST_OUTPUT: dir },
      stdio: ['ignore', fd, fd]
    });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 600000);
    child.on('error', error => { clearTimeout(timer); resolve({ code: null, error: error.message }); });
    child.on('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, timedOut }); });
  });
}

async function main(args) {
  const list = args.includes('--list');
  const { names, browser } = plan(args.filter(a => a !== '--list'));
  if (list) {
    console.log('Groups: ' + Object.keys(groups).join(' '));
    console.log(`${names.length} scripts · ${browser ? 'managed Chrome required' : 'offline'}`);
    for (const file of names) {
      const name = file.slice(0, -suffix.length);
      const tags = Object.keys(groups).filter(g => groups[g].includes(name));
      console.log(name, tags.join(' '));
    }
    return;
  }

  const state = browser ? readState() : null;
  if (state) await checkBrowser(state);
  const output = outputDir(__filename);
  const results = [];
  const label = state ? 'Chrome PID=' + state.browserPid : 'offline';
  console.log('Results:', path.relative(projectRoot, output));
  for (const name of names) {
    const dir = path.join(output, path.basename(name, '.cjs'));
    fs.mkdirSync(dir, { recursive: true });
    const log = path.join(dir, 'run.log'), fd = fs.openSync(log, 'w'), started = Date.now();
    let result;
    try { result = await run(name, dir, fd); }
    finally { fs.closeSync(fd); }
    if (state) await checkBrowser(state);
    results.push({ name, ...result, elapsedMs: Date.now() - started, log,
      browserPid: state?.browserPid ?? null, instanceId: state?.instanceId ?? null });
    const passed = result.code === 0 && !result.timedOut;
    if (!passed) process.exitCode = 1;
    console.log(`${passed ? 'PASS' : 'FAIL'} ${name} (${Date.now() - started}ms) ${label}`);
    if (!passed) {
      console.error(result.error || (result.timedOut ? 'Timeout' : 'See log'), path.relative(projectRoot, log));
      // Offline CI has no persistent workspace for inspecting a failed script.
      if (process.env.GITHUB_ACTIONS === 'true' && !state) console.error(fs.readFileSync(log, 'utf8').slice(-4000));
    }
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({
      browser: state ? publicState(state) : null, results
    }, null, 2));
  }
  const passed = results.filter(r => r.code === 0 && !r.timedOut).length;
  console.log(`${passed}/${results.length} scripts passed; ${label}`);
}

module.exports = { plan, groups };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
