/* Test evidence only: incompatible source-head proposal, NOT a cutover implementation.
 * Boundary: current embedded core + unchanged current monthly module, synthetic FSA.
 * No page controller/auto-migration, browser draft lifecycle, native FSA, other browser,
 * or historical HTML is exercised. Passing does NOT exclude all historical clients.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const paths = require('../tools/paths.cjs');
// Keep even an explicit candidate inside this lane; never read a parent/private input.
const application = paths.applicationPath();
const relative = path.relative(paths.projectRoot, application);
assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative), 'local application only');
const html = paths.readApplication();
const core = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(source => source.includes('root.WorklogCore=api'));
assert.ok(core, 'current embedded core required');
const source = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const monthly = source('worklog-monthly.js');
assert.ok(html.includes(monthly), 'tested monthly source must equal the current HTML module');
const NOW = '2026-02-03T12:00:00.000Z';
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [NOW])); }
  static now() { return Date.parse(NOW); }
}
let sequence = 0;
const context = vm.createContext({
  crypto: { subtle: webcrypto.subtle, randomUUID: () =>
    '00000000-0000-4000-8000-' + (++sequence).toString(16).padStart(12, '0') },
  Date: FixedDate, TextEncoder, Blob, DOMException, console
});
context.window = context;
for (const [name, text] of [['core', core], ['rich', source('worklog-rich.js')], ['monthly', monthly]]) {
  vm.runInContext(text, context, { filename: name });
}
const { WorklogCore: C, WorklogMonthly: M } = context;
const plain = value => JSON.parse(JSON.stringify(value));
const errorCode = code => error => error.code === code;
const locked = error => error.name === 'NoModificationAllowedError' && error.message === 'synthetic exclusive lock';
const closeError = error => error.code === 'TEST_CLOSE_UNCERTAIN' && error.message === 'synthetic close outcome uncertain';
const invalidFence = error => error.code === 'MONTHLY' &&
  error.message === '系统清单无效；未读取旧格式文件代替新数据。';
const missing = () => new DOMException('synthetic missing entry', 'NotFoundError');

// One-shot event gates control ordering, not elapsed time. Timeout is only a hang diagnostic.
class Operations {
  constructor() { this.events = []; this.gates = []; this.removals = []; }
  gate(phase, file) {
    let arrive, release;
    const reached = new Promise(resolve => { arrive = resolve; });
    const resumed = new Promise(resolve => { release = resolve; });
    const gate = { phase, file, arrive, resumed, release, used: false,
      async wait(operation) {
        let timer;
        try {
          await Promise.race([reached, operation.then(() => { throw Error('operation ended before gate'); }),
            new Promise((_, reject) => { timer = setTimeout(() => reject(Error('gate not reached: ' + phase)), 5000); })]);
        } finally { clearTimeout(timer); }
      }
    };
    this.gates.push(gate);
    return gate;
  }
  async hit(phase, file) {
    this.events.push({ phase, file });
    const gate = this.gates.find(item => !item.used && item.phase === phase && item.file === file);
    if (gate) { gate.used = true; gate.arrive(); await gate.resumed; }
  }
}
class FileHandle {
  constructor(name, location, operations, text = '') {
    Object.assign(this, { kind: 'file', name, location, operations, text, locked: false, closeMode: null });
  }
  async getFile() {
    const text = this.text, bytes = new TextEncoder().encode(text);
    return { size: bytes.length, lastModified: 0, text: async () => text,
      arrayBuffer: async () => bytes.buffer.slice(0) };
  }
  async createWritable(options) {
    assert.equal(options.mode, 'exclusive');
    await this.operations.hit('before-lock', this.location);
    if (this.locked) throw new DOMException('synthetic exclusive lock', 'NoModificationAllowedError');
    this.locked = true;
    await this.operations.hit('locked', this.location);
    let staged = options.keepExistingData ? this.text : '', active = true;
    const finish = () => { active = false; this.locked = false; };
    return {
      write: async text => { assert.ok(active); assert.equal(typeof text, 'string'); staged = text; },
      close: async () => {
        assert.ok(active);
        await this.operations.hit('before-close', this.location);
        const mode = this.closeMode; this.closeMode = null;
        if (mode === 'corrupt-throw') this.text = '{';
        else if (mode !== 'old-throw' && mode !== 'old-acknowledged') this.text = staged;
        finish();
        await this.operations.hit('closed', this.location);
        if (['old-throw', 'committed-throw', 'corrupt-throw'].includes(mode)) {
          throw Object.assign(Error('synthetic close outcome uncertain'), { code: 'TEST_CLOSE_UNCERTAIN' });
        }
      },
      abort: async () => { if (active) finish(); }
    };
  }
}
class DirectoryHandle {
  constructor(name = 'synthetic', location = '', operations = new Operations()) {
    Object.assign(this, { kind: 'directory', name, location, operations, children: new Map() });
  }
  async child(name, kind, create) {
    let child = this.children.get(name);
    const location = this.location ? this.location + '/' + name : name;
    if (!child && create) {
      child = kind === 'file' ? new FileHandle(name, location, this.operations) :
        new DirectoryHandle(name, location, this.operations);
      this.children.set(name, child);
    }
    if (!child) throw missing();
    if (child.kind !== kind) throw new DOMException('synthetic wrong type', 'TypeMismatchError');
    return child;
  }
  async getFileHandle(name, { create = false } = {}) { return this.child(name, 'file', create); }
  async getDirectoryHandle(name, { create = false } = {}) { return this.child(name, 'directory', create); }
  async *entries() { yield* this.children; }
  async removeEntry(name) {
    if (!this.children.has(name)) throw missing();
    this.operations.removals.push(this.location + '/' + name);
    this.children.delete(name);
  }
}
async function inventory(dir, prefix = '') {
  const out = {};
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'directory') Object.assign(out, await inventory(handle, prefix + name + '/'));
    else out[prefix + name] = handle.text;
  }
  return out;
}
const hooks = {
  parseHours(text) { const value = JSON.parse(text); assert.equal(value.version, 1); return value; },
  validateConfig(config) { assert.ok(config.settings && config.calendar && config.catalog); },
  summarize(bundle, month) {
    return { entries: [], actualDates: [], days: bundle.data.records.filter(row => row.date.startsWith(month)).length, projects: 1 };
  }
};
const ROW = 'd:2026-02-02', ORIGINAL = 'synthetic original snapshot', DRAFT = 'synthetic unsaved draft sentinel';
function bundle() {
  const data = C.make('2026-02-02');
  data.datasetId = 'synthetic-cutover-fence'; data.updatedAt = NOW;
  const row = C.ensure(data, ROW); row.work = ORIGINAL; row.project = 'Synthetic';
  return { data, hours: { version: 1, settings: {}, records: {} },
    calendar: { years: {}, marks: {} }, catalog: { version: 1, projects: {} } };
}
async function fixture(layout) {
  const dir = new DirectoryHandle();
  const store = await M.Store.migrate(dir, bundle(), hooks, { layout });
  const head = await dir.getFileHandle(store.layout.manifest);
  const originalText = store.text, originalFiles = await inventory(dir);
  const history = await store.history(); assert.equal(history.length, 1);
  const draft = await store.load(store.months());
  C.setValue(draft.data, ROW, 'work', DRAFT);
  const draftText = JSON.stringify(draft);
  const fence = M.json({ format: 'daymark-layout-fence', protocol: 1,
    datasetId: 'synthetic-cutover-fence', sourceLayout: layout,
    expectedHeadSha256: await M.digest(originalText), operationId: 'synthetic-cutover-0001' });
  return { dir, store, head, originalText, originalFiles, history: history[0], draft, draftText, fence };
}
// Local adversary only. This proposed schema is NOT recognized/enabled by production.
// Lock THEN compare exact expected bytes, never restore old bytes after uncertain close.
async function syntheticFenceAttempt(f, expected = f.originalText) {
  const stream = await f.head.createWritable({ mode: 'exclusive', keepExistingData: false });
  try {
    if (await (await f.head.getFile()).text() !== expected) {
      throw Object.assign(Error('synthetic stale expected head'), { code: 'TEST_EXPECTED_HEAD_MISMATCH' });
    }
    await stream.write(f.fence);
    await stream.close();
    if (await (await f.head.getFile()).text() !== f.fence) {
      throw Object.assign(Error('synthetic fence readback mismatch'), { code: 'TEST_FENCE_READBACK' });
    }
  } finally { await stream.abort(); }
}
async function retained(f, staged = {}) {
  const files = await inventory(f.dir);
  for (const [name, text] of Object.entries({ ...f.originalFiles, ...staged })) {
    if (name !== f.store.layout.manifest) assert.equal(files[name], text, 'retained bytes: ' + name);
  }
  assert.equal(JSON.stringify(f.draft), f.draftText, 'caller-owned synthetic draft is not discarded or rewritten');
  assert.equal(f.draft.data.records.find(row => row.id === ROW).work, DRAFT);
  assert.deepEqual(f.dir.operations.removals, []);
  // Read the preserved original snapshot through the actual Store, not just an inventory count.
  const old = new M.Store(f.dir, plain(f.history.manifest),
    JSON.parse(files[f.history.manifest.index.path]), JSON.parse(files[f.history.manifest.config.path]),
    f.originalText, hooks, f.store.layout);
  assert.equal((await old.load(old.months())).data.records.find(row => row.id === ROW).work, ORIGINAL);
  assert.equal(f.head.locked, false);
}
async function stagedBeforeHeadLock(f) {
  const files = await inventory(f.dir);
  const staged = Object.fromEntries(Object.entries(files).filter(([name]) => !(name in f.originalFiles)));
  assert.equal(Object.keys(staged).length, 2, 'one changed month and one new index staged before head lease');
  assert.equal(Object.keys(staged).filter(name => name.startsWith(f.store.layout.months + '/')).length, 1);
  assert.equal(Object.keys(staged).filter(name => name.startsWith(f.store.layout.objects + '/')).length, 1);
  assert.equal(f.head.text, f.originalText);
  assert.equal(f.head.locked, false);
  return staged;
}
async function rejectsFenceOnReopen(f) {
  const before = await inventory(f.dir);
  assert.equal(await M.Store.exists(f.dir), true, 'fence is present, not an absent legacy root');
  await assert.rejects(() => M.Store.open(f.dir, hooks), invalidFence);
  assert.deepEqual(await inventory(f.dir), before, 'reopen rejection does not mutate the directory');
}
let checks = 0;
function pass(layout, label) { console.log('PASS:', layout + ':', label); checks++; }

async function saveLoses(layout) {
  const f = await fixture(layout), gate = f.dir.operations.gate('before-lock', f.head.location);
  const saving = assert.rejects(() => f.store.save(f.draft), errorCode('CONFLICT'));
  await gate.wait(saving);
  const staged = await stagedBeforeHeadLock(f);
  await syntheticFenceAttempt(f);
  gate.release(); await saving;
  assert.equal(f.head.text, f.fence); assert.equal(f.store.text, f.originalText);
  await rejectsFenceOnReopen(f); await retained(f, staged);
  pass(layout, 'cached ordinary save stages first but cannot overwrite a winning incompatible head');
}
async function saveWins(layout) {
  const f = await fixture(layout), gate = f.dir.operations.gate('before-lock', f.head.location);
  const fencing = assert.rejects(() => syntheticFenceAttempt(f), errorCode('TEST_EXPECTED_HEAD_MISMATCH'));
  await gate.wait(fencing);
  await f.store.save(f.draft);
  assert.equal(f.store.manifest.revision, 1);
  const committed = f.head.text;
  gate.release(); await fencing;
  assert.equal(f.head.text, committed); assert.notEqual(committed, f.fence);
  const reopened = await M.Store.open(f.dir, hooks);
  assert.equal(reopened.manifest.revision, 1);
  assert.equal((await reopened.load(reopened.months())).data.records.find(row => row.id === ROW).work, DRAFT);
  await retained(f);
  pass(layout, 'save wins first; stale expected-head fence attempt rejects, preserving committed draft');
}
async function saveLeaseWins(layout) {
  const f = await fixture(layout), gate = f.dir.operations.gate('locked', f.head.location);
  const saving = f.store.save(f.draft);
  await gate.wait(saving);
  await assert.rejects(() => syntheticFenceAttempt(f), locked);
  assert.equal(f.head.text, f.originalText);
  gate.release(); await saving;
  assert.equal(f.store.manifest.revision, 1); await retained(f);
  pass(layout, 'exclusive save lease rejects concurrent fencing rather than allowing two writable streams');
}
async function restoreLoses(layout) {
  const f = await fixture(layout);
  await f.store.save(f.draft); // Restore now has a genuinely different historical target.
  const expected = f.store.text, gate = f.dir.operations.gate('before-lock', f.head.location);
  const restoring = assert.rejects(() => f.store.restore(f.history), errorCode('CONFLICT'));
  await gate.wait(restoring);
  // Capture proposal from the actual newer expected head, not a stale snapshot.
  f.fence = M.json({ format: 'daymark-layout-fence', protocol: 1, datasetId: 'synthetic-cutover-fence',
    sourceLayout: layout, expectedHeadSha256: await M.digest(expected), operationId: 'synthetic-restore-race' });
  const before = await inventory(f.dir);
  await syntheticFenceAttempt(f, expected);
  gate.release(); await restoring;
  assert.equal(f.head.text, f.fence); assert.equal(f.store.text, expected);
  await retained(f, before); await rejectsFenceOnReopen(f);
  pass(layout, 'historical restore losing final-head race cannot remove fence or roll back current files');
}
async function garbageCollection(layout) {
  for (const race of ['contended-lease', 'fence-before-lease', 'already-fenced']) {
    const f = await fixture(layout);
    const objects = await f.dir.getDirectoryHandle(f.store.layout.objects);
    const orphan = await objects.getFileHandle('ffffffff-ffff-4fff-8fff-ffffffffffff.json', { create: true });
    orphan.text = '{"synthetic":"eligible unreferenced object"}\n';
    assert.deepEqual(plain(await f.store.collectGarbage({ dryRun: true, minAgeMs: 0 })),
      { files: 1, bytes: new TextEncoder().encode(orphan.text).length }, 'non-vacuous deletion candidate');
    const before = await inventory(f.dir);
    if (race === 'contended-lease') {
      const gate = f.dir.operations.gate('before-close', f.head.location);
      const fencing = syntheticFenceAttempt(f); await gate.wait(fencing);
      await assert.rejects(() => f.store.collectGarbage({ dryRun: false, minAgeMs: 0 }), locked);
      assert.deepEqual(await inventory(f.dir), before);
      gate.release(); await fencing;
    } else if (race === 'fence-before-lease') {
      const gate = f.dir.operations.gate('before-lock', f.head.location);
      const collecting = assert.rejects(() => f.store.collectGarbage({ dryRun: false, minAgeMs: 0 }), errorCode('CONFLICT'));
      await gate.wait(collecting); await syntheticFenceAttempt(f);
      gate.release(); await collecting;
    } else {
      await syntheticFenceAttempt(f);
      await assert.rejects(() => f.store.collectGarbage({ dryRun: false, minAgeMs: 0 }), errorCode('CONFLICT'));
    }
    assert.equal(f.head.text, f.fence); await retained(f, before);
    pass(layout, 'GC ' + race + ' prevents deletion of an eligible orphan and all original files');
  }
}
async function sidecarIsNotFence(layout) {
  const f = await fixture(layout);
  // Valid V2 source plus a well-formed proposal marker beside it: no production marker schema exists.
  const sidecar = await f.dir.getFileHandle('layout-migration.json', { create: true });
  sidecar.text = M.json({ format: 'daymark-layout-migration', protocol: 1, state: 'fenced',
    datasetId: 'synthetic-cutover-fence', expectedHeadSha256: await M.digest(f.originalText) });
  const marker = sidecar.text;
  const reopened = await M.Store.open(f.dir, hooks);
  assert.equal(reopened.manifest.format, 2); assert.equal(reopened.manifest.revision, 0);
  await f.store.save(f.draft);
  assert.equal(f.store.manifest.revision, 1); assert.equal(sidecar.text, marker);
  assert.equal((await (await M.Store.open(f.dir, hooks)).load(['2026-02'])).data.records.find(row => row.id === ROW).work, DRAFT);
  await retained(f);
  pass(layout, 'negative control: a sidecar claiming fenced beside valid V2 is ignored; cached save still commits');
}
async function uncertainFenceClose(layout) {
  for (const mode of ['old-throw', 'committed-throw', 'corrupt-throw', 'old-acknowledged']) {
    const f = await fixture(layout), gate = f.dir.operations.gate('before-lock', f.head.location);
    const oldSurvives = mode.startsWith('old-');
    const saving = oldSurvives ? f.store.save(f.draft) :
      assert.rejects(() => f.store.save(f.draft), errorCode('CONFLICT'));
    await gate.wait(saving);
    const staged = await stagedBeforeHeadLock(f);
    f.head.closeMode = mode;
    await assert.rejects(() => syntheticFenceAttempt(f), mode === 'old-acknowledged' ? errorCode('TEST_FENCE_READBACK') : closeError);
    const expected = oldSurvives ? f.originalText : mode === 'committed-throw' ? f.fence : '{';
    assert.equal(f.head.text, expected, 'classify by observable bytes, not close return/exception');
    assert.equal(f.head.locked, false);
    if (oldSurvives) {
      const reopened = await M.Store.open(f.dir, hooks);
      assert.equal(reopened.manifest.revision, 0);
      assert.equal((await reopened.load(reopened.months())).data.records.find(row => row.id === ROW).work, ORIGINAL);
    } else if (mode === 'committed-throw') await rejectsFenceOnReopen(f);
    else await assert.rejects(() => M.Store.open(f.dir, hooks), error => error.name === 'SyntaxError');
    gate.release(); await saving;
    if (oldSurvives) {
      // An uncertain attempt leaving old bytes provides NO isolation: a legitimate save can win.
      assert.equal(JSON.parse(f.head.text).revision, 1);
      assert.equal((await (await M.Store.open(f.dir, hooks)).load(['2026-02'])).data.records.find(row => row.id === ROW).work, DRAFT);
    } else {
      assert.equal(f.head.text, expected); assert.equal(f.store.text, f.originalText);
    }
    await retained(f, staged);
    pass(layout, 'uncertain fence close ' + mode + ': exact head outcome, staged/original bytes and draft retained');
  }
}
(async () => {
  for (const layout of ['legacy', 'en']) {
    await saveLoses(layout); await saveWins(layout); await saveLeaseWins(layout);
    await restoreLoses(layout); await garbageCollection(layout);
    await sidecarIsNotFence(layout); await uncertainFenceClose(layout);
  }
  console.log('PASS:', checks, 'synthetic current-Store fence checks');
  console.log('BOUNDARY: current core/monthly only; proposed fence is not enabled.');
  console.log('NOT TESTED: current page auto-migration/controller, real draft persistence, native FSA durability/locking, other browsers or historical HTML.');
  console.log('No claim that all old clients are excluded; an old head after uncertain close is NOT fenced.');
})().catch(error => { console.error(error); process.exitCode = 1; });
