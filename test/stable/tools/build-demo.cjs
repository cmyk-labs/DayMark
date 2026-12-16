// Builds a standalone GitHub Pages live-demo HTML into an isolated output directory.
// Never modifies DayMark.html; uses 100% synthetic in-memory sample datasets.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const P = require('./paths.cjs');
const { SYNTHETIC_DATASETS } = require('../fixtures/demo-dataset.cjs');

const args = process.argv.slice(2);
let outDir = path.join(P.tempRoot, 'demo');
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) {
    outDir = path.resolve(args[++i]);
  }
}

const resolvedMain = path.resolve(P.applicationPath());
assert.notEqual(path.resolve(outDir, 'DayMark.html'), resolvedMain, 'Demo output must never overwrite root DayMark.html');

const source = P.readApplication();
assert.ok(source.includes('await bootFiles();'), 'Expected bootFiles() entry in DayMark.html');
assert.ok(source.includes('<div id="notice" class="notice" hidden></div>'), 'Expected #notice anchor in DayMark.html');

const demoCss = `
.demo-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 12px;padding:8px 12px;border:1px solid var(--border-strong);border-radius:var(--radius);background:var(--primary-soft);color:var(--text-2);font-size:12.5px;line-height:1.45}
body:not(.is-projects) #main>.demo-banner{flex-shrink:0}
.demo-banner-lead{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 280px}
.demo-badge{display:inline-flex;align-items:center;padding:2px 7px;border-radius:999px;background:var(--primary-soft);color:var(--primary-ink);font-size:11px;font-weight:600;letter-spacing:.02em;white-space:nowrap}
.demo-banner-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.demo-banner-actions .button{height:26px;padding:0 10px;font-size:12px}
.demo-banner-actions a.button{text-decoration:none;display:inline-flex;align-items:center}
@media (max-width:760px){.demo-banner{margin:8px 0 10px;padding:8px 10px}}
`;

const demoMarkup = `<div id="demoBanner" class="demo-banner" role="region" aria-label="Demo sandbox"></div>\n    <div id="notice" class="notice" hidden></div>`;

const demoBootstrap = `
(async function bootLiveDemo() {
  const DEMO_DATA = ${JSON.stringify(SYNTHETIC_DATASETS)};
  const RELEASE_URL = 'https://github.com/cmyk-labs/DayMark/releases/latest/download/DayMark.html';
  const REPO_URL = 'https://github.com/cmyk-labs/DayMark';
  const params = new URLSearchParams(location.search);
  const queryLang = params.get('lang');
  if (queryLang === 'en' || queryLang === 'zh-CN') {
    try { L.setLanguage(queryLang); } catch {}
  }
  let activeSampleLang = L.getLanguage() === 'en' ? 'en' : 'zh-CN';

  // Classify English sample labels just like their Chinese equivalents, only in the demo.
  REST_WORDS.push('Rest day','Leave','Time off');
  const realToday = C.today;
  let pinnedDate = DEMO_DATA[activeSampleLang].today;
  C.today = date => date ? realToday(date) : pinnedDate;
  clockNow = () => '18:36:00';
  ensureYear = async () => {};
  saveBinding = async () => {};
  idbGet = async () => null;
  idbSet = async () => {};
  claimOwner = async () => { readOnly = false; };

  class DemoFile {
    constructor(name, text = '') {
      this.name = name;
      this.kind = 'file';
      this.text = text;
      this.writer = false;
    }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
    async getFile() {
      const text = this.text;
      return { arrayBuffer: async () => new TextEncoder().encode(text).buffer, size: new Blob([text]).size, lastModified: Date.now(), text: async () => text };
    }
    async createWritable(options) {
      if (this.writer && options?.mode === 'exclusive') throw new DOMException('busy', 'NoModificationAllowedError');
      this.writer = true;
      let staged = '';
      return {
        write: async chunk => { staged = String(chunk); },
        close: async () => { this.text = staged; this.writer = false; },
        abort: async () => { this.writer = false; }
      };
    }
  }

  class DemoDirectory {
    constructor(name) {
      this.name = name;
      this.kind = 'directory';
      this.children = new Map();
    }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
    async getFileHandle(name, { create = false } = {}) {
      let h = this.children.get(name);
      if (h && h.kind !== 'file') throw new DOMException('wrong kind', 'TypeMismatchError');
      if (!h) {
        if (!create) throw new DOMException('missing', 'NotFoundError');
        h = new DemoFile(name);
        this.children.set(name, h);
      }
      return h;
    }
    async getDirectoryHandle(name, { create = false } = {}) {
      let h = this.children.get(name);
      if (h && h.kind !== 'directory') throw new DOMException('wrong kind', 'TypeMismatchError');
      if (!h) {
        if (!create) throw new DOMException('missing', 'NotFoundError');
        h = new DemoDirectory(name);
        this.children.set(name, h);
      }
      return h;
    }
    async *entries() { yield* this.children.entries(); }
    async removeEntry(name) { this.children.delete(name); }
  }

  function richSample(text) {
    const rich = R.fromText(text,true);
    for (const block of rich.blocks) {
      if (block.kind !== 'ordered' || block.runs.length !== 1) continue;
      const body = block.runs[0].text, cut = body.indexOf(': ');
      if (cut > 0 && cut < 48) block.runs = [{text:body.slice(0,cut),bold:true},{text:body.slice(cut)}];
    }
    return rich;
  }

  function buildDemoBundle(sampleKey) {
    const spec = DEMO_DATA[sampleKey] || DEMO_DATA['zh-CN'];
    pinnedDate = spec.today;
    const d = C.make(spec.startDate);
    d.datasetId = sampleKey === 'en' ? '11111111-2222-4333-8444-555555555555' : '66666666-2222-4333-8444-777777777777';
    d.records = spec.records.map(item => {
      const taskLines = (item.tasks || []).map(t => (t.checked ? '[x] ' : '[ ] ') + t.text);
      const fullWork = [item.work, ...taskLines].filter(Boolean).join('\\n');
      const rich = fullWork && fullWork !== 'Rest day' && fullWork !== '休息日' ? richSample(fullWork) : undefined;
      return {
        id: item.id || ('d:' + item.date),
        date: item.date,
        order: item.order || 0,
        work: fullWork,
        ...(rich && R.valid(rich, fullWork) ? { workRich: rich } : {}),
        project: item.project || ''
      };
    });
    d.merges = (spec.merges || []).map((m, idx) => ({
      id: '88888888-2222-4333-8444-' + String(idx + 1).padStart(12, '0'),
      col: m.col,
      rowIds: [...m.rowIds]
    }));
    const validatedData = C.validate(d);

    const h = emptyHours();
    h.settings.autoStart = false;
    h.settings.autoEnd = false;
    for (const [date, [start, end]] of Object.entries(spec.hours || {})) {
      h.records[date] = { start, end, endDate: date, endSource: 'manual', rule: C.clone(h.settings) };
    }
    const validatedHours = parseHours(JSON.stringify(h));

    const cal = emptyAux('calendar');
    cal.marks = C.clone(spec.marks || {});

    const rawProjects = {};
    for (const [name, p] of Object.entries(spec.projects || {})) {
      const descRich = p.description ? richSample(p.description) : undefined;
      rawProjects[name] = {
        groupId: p.groupId,
        color: p.color || 'default',
        status: p.status || 'active',
        description: p.description || '',
        ...(descRich && R.valid(descRich, p.description) ? { descriptionRich: descRich } : {}),
        versions: (p.versions || []).map(v => {
          const noteRich = v.note ? richSample(v.note) : undefined;
          return {
            id: v.id,
            title: v.title,
            date: v.date,
            note: v.note || '',
            ...(noteRich && R.valid(noteRich, v.note) ? { noteRich } : {})
          };
        })
      };
    }
    const validatedCatalog = parseCatalog(JSON.stringify({
      version: 2,
      groups: spec.groups || [],
      projects: rawProjects
    }));

    return {
      spec,
      bundle: {
        data: validatedData,
        hours: validatedHours,
        calendar: cal,
        catalog: validatedCatalog
      }
    };
  }

  const sessions = new Map();
  let switching = false;
  monthlyEmergencyCache = () => {};
  let intent;
  function capturePosition(){
    const scroller = $('recordsView');
    const top = scroller.getBoundingClientRect().top;
    const anchor = [...scroller.querySelectorAll('[data-row]')].find(e => e.getBoundingClientRect().bottom > top + 48);
    return { id:anchor?.dataset.row, offset:anchor?.getBoundingClientRect().top, scroll:scroller.scrollTop, atEnd:scroller.scrollTop > 0 && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 4 };
  }
  for (const event of ['click','keydown']) window.addEventListener(event, e => {
    if (e.target.closest?.('[data-language-toggle]') && (event==='click'||['Enter',' '].includes(e.key))) intent = capturePosition();
  }, true);
  async function resetDemo(sampleKey, reset = false) {
    const old = activeSampleLang, spec = DEMO_DATA[sampleKey];
    const keep = !reset && sessions.has(old);
    const scroller = $('recordsView');
    const position = intent || capturePosition();
    intent = null;
    const mode = viewMode, month = viewMonth, year = viewYear, selected = C.clone(selection);
    const localized = value => Object.keys(spec.projects)[Object.keys(DEMO_DATA[old].projects).indexOf(value)] || '';
    const project = localized(selectedProject), filter = localized($('projectFilter').value);
    const search = $('search').value;
    if (keep) await monthlyBeforeSwitch();
    monthlySearchAbort?.abort();
    monthlySearch = null;
    $('search').value = '';
    $('projectFilter').value = '';
    if (reset) sessions.clear();
    if (!sessions.has(sampleKey)) {
      const { bundle } = buildDemoBundle(sampleKey);
      const rootDir = new DemoDirectory('daymark-demo');
      await M.Store.migrate(rootDir, bundle, monthlyHooks(), { layout: sampleKey === 'en' ? 'en' : 'legacy' });
      sessions.set(sampleKey,rootDir);
    }
    pinnedDate = now = spec.today;
    try { localStorage.removeItem('work-journal:monthly:' + (sampleKey==='en'?'11111111-2222-4333-8444-555555555555':'66666666-2222-4333-8444-777777777777') + ':emergency'); } catch {}
    await activateMonthly(sessions.get(sampleKey), spec.folderLabel);
    activeSampleLang = sampleKey;
    if (keep) {
      await monthlySwitch(monthly.months());
      selectedProject = project;
      viewMode = mode; viewYear = year; viewMonth = month;
      yearsOpen.add(year);
      if (selected.ids.every(id => C.getRow(data,id))) selection = selected;
      $('projectFilter').value = filter;
      $('search').value = search;
      renderAll();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const row = position.id && [...scroller.querySelectorAll('[data-row]')].find(e => e.dataset.row === position.id);
      scroller.scrollTop = position.atEnd ? scroller.scrollHeight : row ? scroller.scrollTop + row.getBoundingClientRect().top - position.offset : position.scroll;
    } else {
      // Wait until the header and initial translated view have settled.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (viewMode === 'month' && viewMonth === now.slice(0,7)) scroller.scrollTop = scroller.scrollHeight;
      }));
    }
    const url = new URL(location.href);
    url.searchParams.set('lang',sampleKey);
    if (location.protocol !== 'file:') window.history.replaceState(null,'',url);
    renderDemoBanner();
  }

  async function changeSample(reset = false) {
    if (switching) return;
    switching = true;
    const main = $('main');
    main.inert = true;
    try {
      if (monthlyBusy) await monthlyIdle;
      do {
        await resetDemo(L.getLanguage(), reset);
        reset = false;
      } while (activeSampleLang !== L.getLanguage());
    } catch {
      L.setLanguage(activeSampleLang);
      notify(activeSampleLang === 'en' ? 'Could not switch samples. Try again.' : '示例切换失败，请重试。');
    } finally {
      main.inert = false;
      switching = false;
    }
  }
  function renderDemoBanner() {
    const el = document.getElementById('demoBanner');
    if (!el || el.hidden) return;
    const isEn = L.getLanguage() === 'en';
    el.setAttribute('aria-label', isEn ? 'Live demo sandbox' : '在线演示');
    el.innerHTML =
      '<div class="demo-banner-lead">' +
        '<span class="demo-badge">' + (isEn ? 'LIVE DEMO' : '在线演示') + '</span>' +
        '<span>' + (isEn
          ? 'Sample data resets on refresh.'
          : '虚构示例，刷新后重置。') + '</span>' +
      '</div>' +
      '<div class="demo-banner-actions">' +
        '<button type="button" class="button" data-demo-action="reset">' + (isEn ? 'Reset' : '重置') + '</button>' +
        '<a class="button primary" href="' + RELEASE_URL + '" target="_blank" rel="noopener">' + (isEn ? 'Download DayMark' : '下载 DayMark') + '</a>' +
      '</div>';
  }

  document.getElementById('demoBanner')?.addEventListener('click', e => {
    const action = e.target.closest('[data-demo-action]')?.dataset.demoAction;
    if (action === 'reset') void changeSample(true);
  });

  showFileSetup = function showDemoFolderNotice() {
    const isEn = L.getLanguage() === 'en';
    openDialog(
      isEn ? 'Live Demo Sandbox' : '在线演示沙盒说明',
      isEn ? 'In-memory virtual storage' : '浏览器内存虚拟目录',
      '<p class="field-note">' + (isEn
        ? 'This online preview runs against an isolated in-memory File System adapter so you can explore Work, Projects, Hours, and exports in any browser without granting local disk access. Download the single-file DayMark.html to connect a real local folder in desktop Chrome or Edge.'
        : '当前在线预览运行在隔离的浏览器内存目录上，无需授予本地磁盘权限即可在任意浏览器中体验工作表、项目归档、工时核算与导出功能。如需正式保存自己的本地数据，请下载单文件版 DayMark.html 并在桌面版 Chrome 或 Edge 中连接本地文件夹。') + '</p>',
      [
        { text: isEn ? 'Close' : '关闭', action: closeDialog },
        { text: isEn ? 'Reset demo data' : '重置演示数据', action: () => { closeDialog(); void changeSample(true); } },
        { text: isEn ? 'View GitHub Repo' : '查看 GitHub 仓库', primary: true, action: () => { window.open(REPO_URL, '_blank', 'noopener'); closeDialog(); } }
      ]
    );
  };

  L.subscribe(() => { if (L.getLanguage() !== activeSampleLang) void changeSample(); });
  await changeSample(true);
})();
`;

const marker = 'rows.map(r=>r.work.trim())';
assert.ok(source.split(marker).length >= 3, 'Review rest-day classification before building the demo');
let demoHtml = source
  .replaceAll(marker, "rows.map(r=>demoMarker(r.work))")
  .replace("r.work.trim()==='休息日'", "demoMarker(r.work)==='休息日'")
  .replace('function dayType(date,rows){', "function demoMarker(s){const t=s.trim();return t==='Rest day'?'休息日':t==='Leave'?'请假':t==='Time off'?'调休':t;}\nfunction dayType(date,rows){")
  .replace('</style>', () => demoCss + '</style>')
  .replace('<div id="notice" class="notice" hidden></div>', () => demoMarkup)
  .replace('await bootFiles();', () => demoBootstrap);

fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'index.html');
fs.writeFileSync(outFile, demoHtml, 'utf8');
fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');

console.log(JSON.stringify({
  status: 'built',
  output: outFile,
  bytes: Buffer.byteLength(demoHtml, 'utf8'),
  mainHtmlModified: false
}, null, 2));
