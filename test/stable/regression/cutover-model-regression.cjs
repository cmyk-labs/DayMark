/* Synthetic in-memory protocol tests only: no browser, business data, IO or builds. */
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const globalsBefore = Reflect.ownKeys(globalThis);
const {observe} = require('../src/worklog-cutover-model.js');
assert.deepEqual(Reflect.ownKeys(globalThis), globalsBefore, 'Module must not register globals');
const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
// Exact serializer expression used by the supplied worklog-monthly.js Store.
// No Store/HTML execution or disk fixtures: full business graph checks stay live.
const storeJSON = value => JSON.stringify(value, null, 2) + '\n';
const clone = value => JSON.parse(JSON.stringify(value));
const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' :
  value && typeof value === 'object' ? '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}' : JSON.stringify(value);
const absent = () => ({status:'absent'});
const unknown = () => ({status:'unknown'});
const present = ref => ({status:'present',ref:clone(ref),durability:'observed'});
const reference = item => ({id:item.id,sha256:item.sha256});
function add(data, id, value, serialize = value.format === 2 ? storeJSON : canonical) {
  const text = serialize(value), item = {id,text,sha256:digest(text)};
  data.records.push(item); return reference(item);
}
function replaceSourceText(data, text) {
  // Synthetic malformed-text fixture construction, never an observer repair path.
  data.records[0].text = text; data.records[0].sha256 = digest(text);
  data.baseline = reference(data.records[0]); data.sourceHead = present(data.baseline);
}
function getRef(data, id) { return reference(data.records.find(r => r.id === id)); }
function getRecord(data, id) { return JSON.parse(data.records.find(r => r.id === id).text); }
function v2(layout, revision = 7) {
  const folder = layout === 'legacy' ? '对象/' : 'objects/';
  const updatedAt = '2026-01-02T03:04:05.000Z';
  return {format:2,datasetId:'synthetic-dataset',revision,updatedAt,
    metadata:{datasetId:'synthetic-dataset',revision,updatedAt,commitId:'11111111-1111-4111-8111-111111111111',note:'业务正文不变'},
    config:{path:folder + '22222222-2222-4222-8222-222222222222.json',sha256:'a'.repeat(64)},
    index:{path:folder + '33333333-3333-4333-8333-333333333333.json',sha256:'b'.repeat(64)},
    months:{'2026-01':{path:(layout === 'legacy' ? '月份/' : 'months/') + '2026-01/44444444-4444-4444-8444-444444444444.json',sha256:'c'.repeat(64)}},cross:[]};
}
function protocol(data, type, fields) { return {version:1,type,...data.transfer,...fields}; }
function fixture(stage = 'active', serializeHead = storeJSON, serializeProtocol = canonical) {
  const data = {version:1,transfer:{transferId:'synthetic-transfer',datasetId:'synthetic-dataset',sourceRootId:'logical-source',targetRootId:'logical-target'},
    rootRelation:'unverified',baseline:null,candidate:null,records:[],sourceHead:absent(),targetHead:absent(),
    journal:{preparation:absent(),fence:absent(),decision:absent()},lineage:[],materials:[]};
  for (const [id,root,text] of [['unknown-material','source','opaque\u0000 中文\r\n'],['late-request','source',' { "pending" : true }\r\n'],['receipt','target','\r\n{"status":"applied"}\n']]) {
    data.materials.push({id,root,text,sha256:digest(text)});
  }
  data.baseline = add(data, 'baseline', v2('legacy'), serializeHead);
  data.sourceHead = present(data.baseline);
  if (stage === 'source') return data;
  data.candidate = add(data, 'candidate', v2('en'), serializeHead);
  const prep = add(data, 'preparation', protocol(data, 'target-preparation', {sourceHead:data.baseline,candidateHead:data.candidate}), serializeProtocol);
  data.journal.preparation = present(prep);
  if (stage === 'preparation') return data;
  const fence = add(data, 'fence', protocol(data, 'source-fence', {format:'worklog-cutover-fence',preparation:prep}), serializeProtocol);
  data.sourceHead = present(fence); data.journal.fence = present(fence);
  if (stage === 'fenced') return data;
  const decision = add(data, 'decision', protocol(data, 'activation-decision', {preparation:prep,fence,candidateHead:data.candidate}), serializeProtocol);
  data.journal.decision = present(decision);
  if (stage === 'decision') return data;
  data.targetHead = present(data.candidate);
  if (stage === 'active') return data;
  appendUpdate(data, 'edit-1', 8);
  if (stage === 'updated') return data;
  appendUpdate(data, 'edit-2', 11);
  return data;
}
function appendUpdate(data, id, revision) {
  const previousHead = data.targetHead.ref, currentHead = add(data, id, v2('en', revision));
  const update = add(data, id + '-link', protocol(data, 'target-update', {decision:getRef(data,'decision'),previousHead,currentHead}));
  data.lineage.push(update); data.targetHead = present(currentHead);
}
// Change a record while preserving genuine test hashes and dependent links. This
// avoids negative tests accidentally succeeding only because of an unrelated hash.
function editRecord(data, id, change) {
  const values = new Map(data.records.map(r => [r.id, JSON.parse(r.text)]));
  change(values.get(id));
  const replaceRefs = value => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.id === 'string' && Object.hasOwn(value, 'sha256') && !Object.hasOwn(value, 'text')) {
      const item = data.records.find(r => r.id === value.id); if (item) value.sha256 = item.sha256;
    }
    for (const v of Object.values(value)) replaceRefs(v);
  };
  for (const item of data.records) {
    const value = values.get(item.id); replaceRefs(value);
    item.text = value.format === 2 ? storeJSON(value) : canonical(value); item.sha256 = digest(item.text);
  }
  replaceRefs(data);
}
function frozen(value) {
  if (value && typeof value === 'object') { assert.ok(Object.isFrozen(value)); for (const v of Object.values(value)) frozen(v); }
}
let checks = 0;
function pass(label) { checks++; console.log('PASS:', label); }
async function check(label, data, state, reason) {
  const before = clone(data), result = await observe(data, {digest});
  assert.equal(result.state, state, label + ': ' + result.reason);
  if (reason) assert.equal(result.reason, reason, label);
  assert.equal(result.canCommit, false); assert.equal(result.observationOnly, true); frozen(result);
  assert.deepEqual(data, before, label + ': caller mutation');
  assert.deepEqual(clone(result.retention.materials), Array.isArray(before.materials) ? before.materials : []);
  assert.deepEqual(clone(result.retention.records), Array.isArray(before.records) ? before.records : []);
  assert.equal(result.retention.policy, 'RETAIN_ALL_SOURCE_TARGET_AND_UNOBSERVED_MATERIALS');
  for (const required of ['LIVE_PERMISSIONS_AND_WRITE_AUTHORITY','REAL_DIRECTORY_IDENTITY_AND_CLONES','REAL_DRAFTS_AND_OWNER_RECONCILIATION','FULL_HISTORICAL_GRAPH_AND_BUSINESS_VALIDATION','LATE_PUBLISHERS_AND_OLD_CLIENT_FENCING','DURABLE_POINTERS_AND_STABLE_READBACK']) assert.ok(result.outstandingLiveChecks.includes(required));
  for (const forbidden of ['authorityToken','install','reinstall','rollback','delete','actions','canActivate']) assert.equal(Object.hasOwn(result,forbidden), false);
  pass(label); return result;
}
async function reject(label, mutate, reason, stage = 'active') {
  const data = fixture(stage); mutate(data); return check(label, data, 'invalid-ambiguous-stop', reason);
}
(async () => {
  // Crash/interleaving table: each row is a complete independent supplied snapshot.
  const table = [
    ['only legacy head', 'source', null, 'source-active', 'SOURCE_ONLY'],
    ['candidate and preparation, no authority transfer', 'preparation', null, 'preparation-incomplete'],
    ['candidate before preparation journal write', 'preparation', d => d.journal.preparation = absent(), 'preparation-incomplete'],
    ['formal fence installed, no decision yet', 'fenced', null, 'source-fenced-recovery'],
    ['fence installed before fence journal readback', 'fenced', d => d.journal.fence = absent(), 'source-fenced-recovery'],
    ['fence artifact exists before formal pointer replacement', 'fenced', d => d.sourceHead = present(d.baseline), 'invalid-ambiguous-stop', 'RETURN_TO_SOURCE_AFTER_FENCE'],
    ['decision without target ordinary head', 'decision', null, 'decision-observed'],
    ['decision bytes but no durable decision pointer', 'decision', d => d.journal.decision = absent(), 'source-fenced-recovery'],
    ['interrupted decision readback', 'active', d => d.journal.decision.durability = 'unknown', 'source-fenced-recovery'],
    ['initial target observed after matching decision', 'active', null, 'target-active-observed'],
    ['target updated after activation', 'updated', null, 'target-active-observed'],
    ['two target updates including revision gap', 'twice', null, 'target-active-observed'],
    ['old source and ordinary target coexist', 'preparation', d => d.targetHead = present(d.candidate), 'invalid-ambiguous-stop', 'DUAL_USABLE_ROOTS'],
    ['ordinary target before any decision', 'fenced', d => d.targetHead = present(d.candidate), 'invalid-ambiguous-stop', 'TARGET_HEAD_BEFORE_DECISION'],
    ['unresolved target after decision', 'decision', d => d.targetHead = unknown(), 'source-fenced-recovery'],
    ['unresolved source after activation', 'active', d => d.sourceHead = unknown(), 'source-fenced-recovery'],
    ['missing source after activation', 'active', d => d.sourceHead = absent(), 'source-fenced-recovery'],
    ['unknown source before preparation', 'source', d => d.sourceHead = unknown(), 'invalid-ambiguous-stop'],
    ['unknown target while source appears active', 'source', d => d.targetHead = unknown(), 'invalid-ambiguous-stop'],
    ['source durability unknown', 'source', d => d.sourceHead.durability = 'unknown', 'invalid-ambiguous-stop'],
    ['missing target after target edit', 'updated', d => d.targetHead = absent(), 'source-fenced-recovery', 'TARGET_DISAPPEARED_AFTER_UPDATE'],
    ['reinstall initial candidate after target edits forbidden', 'updated', d => d.targetHead = present(d.candidate), 'invalid-ambiguous-stop', 'TARGET_ROLLBACK_TO_CANDIDATE'],
    ['source return even after decision pointers removed', 'decision', d => { d.sourceHead = present(d.baseline); d.journal.fence = absent(); d.journal.decision = absent(); }, 'invalid-ambiguous-stop', 'RETURN_TO_SOURCE_AFTER_FENCE'],
    ['source return after decision with target absent', 'decision', d => d.sourceHead = present(d.baseline), 'invalid-ambiguous-stop', 'RETURN_TO_SOURCE_AFTER_FENCE'],
    ['preparation mistakenly installed as source head', 'preparation', d => d.sourceHead = present(getRef(d,'preparation')), 'invalid-ambiguous-stop', 'SOURCE_HEAD_NOT_FORMAL_FENCE']
  ];
  for (const [label,stage,change,state,reason] of table) { const d = fixture(stage); if (change) change(d); await check(label,d,state,reason); }
  for (const key of ['preparation','fence','decision']) {
    for (const status of ['absent','unknown','unconfirmed']) {
      const d = fixture(); d.journal[key] = status === 'unconfirmed' ? {...d.journal[key],durability:'unknown'} : {status};
      await check('active target with ' + key + ' ' + status, d, 'source-fenced-recovery');
    }
  }
  for (const revision of [0,7,999]) {
    const d = fixture(); d.targetHead = present(add(d, 'unlinked-head', {...v2('en',revision),note:'unproven concurrent edit'}));
    const r = await check('unlinked current target revision ' + revision + ' never selects candidate', d, 'source-fenced-recovery', 'TARGET_LINEAGE_UNPROVEN');
    assert.deepEqual(clone(r.currentTarget), d.targetHead.ref);
  }
  const updated = fixture('twice');
  const updateResult = await check('current edited target preserved, no initial-candidate output action',updated,'target-active-observed');
  assert.deepEqual(clone(updateResult.currentTarget),updated.targetHead.ref);
  assert.notDeepEqual(clone(updateResult.currentTarget),updated.candidate);
  await reject('forked unaccounted update records', d => { const u = getRecord(d,'edit-1-link'); add(d,'fork-link',{...u,currentHead:add(d,'fork-head',v2('en',20))}); }, 'UNACCOUNTED_TARGET_UPDATES','updated');
  await reject('lineage reordered', d => d.lineage.reverse(), 'BROKEN_TARGET_LINEAGE','twice');
  await reject('duplicate lineage reference', d => d.lineage.push(clone(d.lineage[0])), 'BROKEN_TARGET_LINEAGE','updated');
  await reject('missing middle of lineage', d => d.lineage.shift(), 'BROKEN_TARGET_LINEAGE','twice');
  await reject('update edge cannot point to source', d => editRecord(d,'edit-1-link',r => r.previousHead = d.baseline), 'INVALID_HEAD_REFERENCE','updated');
  await reject('update links wrong decision type', d => editRecord(d,'edit-1-link',r => r.decision = d.candidate), 'WRONG_RECORD_TYPE','updated');
  await reject('update revision does not advance', d => editRecord(d,'edit-1',r => r.revision = 6), 'NONADVANCING_TARGET_UPDATE','updated');
  await reject('activation decision is not a lineage edge', d => d.lineage.push(getRef(d,'decision')), 'WRONG_RECORD_TYPE');
  await reject('source changed while preparing', d => { editRecord(d,'baseline',r => r.revision = 8); }, 'CANDIDATE_REVISION_MISMATCH','preparation');
  await reject('unrelated source head cannot become baseline by revision', d => d.sourceHead = present(d.candidate), 'SOURCE_HEAD_CHANGED','preparation');

  // Typed, versioned records, references and collisions (all rehashed correctly).
  await reject('input version mismatch', d => d.version = 2, 'UNSUPPORTED_VERSION');
  await reject('same logical root IDs stop', d => d.transfer.targetRootId = d.transfer.sourceRootId, 'ROOT_IDENTITY_AMBIGUOUS');
  await reject('clone suspicion stops despite distinct logical IDs', d => d.rootRelation = 'same-or-cloned', 'ROOT_IDENTITY_AMBIGUOUS');
  await reject('claimed real identity not accepted as gate', d => d.rootRelation = 'distinct-authorized', 'ROOT_IDENTITY_AMBIGUOUS');
  await reject('authorization gate cannot enable commit', d => d.permissionsGranted = true, 'INVALID_SCHEMA');
  await reject('malformed logical identity', d => d.transfer.datasetId = '../physical-root', 'INVALID_IDENTITY');
  await reject('numeric identity not coerced', d => d.transfer.datasetId = 3, 'INVALID_IDENTITY');
  await reject('unknown protocol record type', d => editRecord(d,'decision',r => r.type = 'commit-token'), 'UNKNOWN_RECORD_TYPE');
  await reject('protocol version mismatch', d => editRecord(d,'decision',r => r.version = 2), 'UNSUPPORTED_RECORD_VERSION');
  await reject('identity links cannot cross transfers', d => editRecord(d,'decision',r => r.transferId = 'another-transfer'), 'RECORD_IDENTITY_MISMATCH');
  await reject('dataset mismatch in V2 head', d => editRecord(d,'candidate',r => r.metadata.datasetId = 'other'), 'INVALID_V2_HEAD');
  await reject('noninteger revision', d => editRecord(d,'candidate',r => r.revision = 7.5), 'INVALID_V2_HEAD');
  await reject('negative revision', d => editRecord(d,'baseline',r => r.revision = -1), 'INVALID_V2_HEAD');
  await reject('fence must use exact incompatible format', d => editRecord(d,'fence',r => r.format = 3), 'NOT_INCOMPATIBLE_FENCE');
  await reject('V2 format flag is not incompatible fence', d => editRecord(d,'fence',r => r.format = 2), 'INVALID_V2_HEAD');
  await reject('V2 head masquerading as sidecar fence', d => {
    editRecord(d,'baseline',r => { r.type = 'source-fence'; r.fenced = true; }); d.journal.fence = present(d.baseline);
  }, 'WRONG_RECORD_TYPE','source');
  const sidecar = fixture('source'); editRecord(sidecar,'baseline',r => r.cutover = {fenced:true});
  await check('V2 sidecar flag leaves source ordinary, never fenced', sidecar,'source-active');
  await reject('fence preparation wrong typed record', d => editRecord(d,'fence',r => r.preparation = d.candidate), 'WRONG_RECORD_TYPE');
  await reject('decision fence wrong typed record', d => editRecord(d,'decision',r => r.fence = getRef(d,'preparation')), 'WRONG_RECORD_TYPE');
  await reject('decision candidate mismatch', d => editRecord(d,'decision',r => r.candidateHead = d.baseline), 'DECISION_LINK_MISMATCH');
  await reject('preparation source mismatch', d => editRecord(d,'preparation',r => r.sourceHead = d.candidate), 'PREPARATION_HEAD_MISMATCH');
  await reject('journal says fence but points at decision', d => d.journal.fence = present(getRef(d,'decision')), 'WRONG_RECORD_TYPE');
  await reject('ordinary target points to protocol record', d => d.targetHead = present(getRef(d,'decision')), 'INVALID_V2_HEAD');
  await reject('ref with extra fields rejected even if identity matches', d => editRecord(d,'decision',r => r.candidateHead.gate = true), 'INVALID_REFERENCE');
  await reject('uppercase SHA rejected', d => d.baseline.sha256 = 'A'.repeat(64), 'INVALID_REFERENCE');
  await reject('short SHA rejected', d => d.baseline.sha256 = 'a', 'INVALID_REFERENCE');
  await reject('hash substitution rejected', d => d.records[0].sha256 = 'c'.repeat(64), 'HASH_MISMATCH');
  await reject('dangling pointer ID', d => d.targetHead.ref.id = 'missing', 'MISSING_OR_MISMATCHED_REFERENCE');
  await reject('mismatching ref hash', d => d.targetHead.ref.sha256 = 'd'.repeat(64), 'MISSING_OR_MISMATCHED_REFERENCE');
  await reject('pointer status invalid', d => d.sourceHead.status = 'ready', 'INVALID_POINTER');
  await reject('unknown pointer may not smuggle reference', d => d.sourceHead.status = 'unknown', 'INVALID_POINTER');
  await reject('boolean durability is not proof', d => d.journal.decision.durability = true, 'INVALID_POINTER');
  await reject('record ID collision', d => d.records.push(clone(d.records[0])), 'RECORD_COLLISION');
  await reject('identical hash with another ID is ambiguous alias', d => d.records.push({...d.records[0],id:'alias'}), 'RECORD_COLLISION');
  await reject('same ID different content collision', d => { const r = add(d,'baseline',v2('en',90)); assert.ok(r); }, 'RECORD_COLLISION');
  await reject('conflicting preparations', d => add(d,'second-prep',{...getRecord(d,'preparation'),sourceHead:d.candidate}), 'CONFLICTING_PROTOCOL_RECORDS');
  await reject('conflicting fences', d => add(d,'second-fence',{...getRecord(d,'fence'),preparation:d.candidate}), 'CONFLICTING_PROTOCOL_RECORDS');
  await reject('conflicting decisions', d => add(d,'second-decision',{...getRecord(d,'decision'),candidateHead:d.baseline}), 'CONFLICTING_PROTOCOL_RECORDS');
  await reject('unknown material hash mismatch stops but retains bytes', d => d.materials[0].text += 'late', 'MATERIAL_HASH_MISMATCH');
  await reject('material identity collisions', d => d.materials.push(clone(d.materials[0])), 'MATERIAL_COLLISION');
  await reject('path traversal reference', d => editRecord(d,'candidate',r => r.config.path = 'objects/../secret.json'), 'INVALID_HEAD_REFERENCE');
  await reject('malformed month ref', d => editRecord(d,'candidate',r => r.months['2026-13'] = r.config), 'INVALID_HEAD_MONTH');
  await reject('month reference hash checked structurally', d => editRecord(d,'candidate',r => r.months['2026-01'] = {path:'months/2026-01/a.json',sha256:'bad'}), 'INVALID_HEAD_REFERENCE');
  for (const [label,text,reason] of [
    ['invalid record JSON','{','INVALID_RECORD_JSON'],
    ['whitespace cannot excuse missing head fields',' {"format":2}','INVALID_V2_HEAD'],
    ['duplicate JSON fields','{"format":2,"format":2}','DUPLICATE_JSON_KEY'],
    ['array instead of record','[]','INVALID_RECORD_OBJECT']
  ]) await reject(label,d => replaceSourceText(d,text),reason,'source');

  // Raw-byte binding: real Store formatting is accepted without normalization.
  const reverseKeys = value => Array.isArray(value) ? value.map(reverseKeys) : value && typeof value === 'object' ?
    Object.fromEntries(Object.entries(value).reverse().map(([key,v]) => [key,reverseKeys(v)])) : value;
  const formats = [
    ['Store.json pretty + LF',storeJSON],
    ['pretty + CRLF',value => storeJSON(value).replace(/\n/g,'\r\n')],
    ['surrounding JSON whitespace',value => ' \t\r\n' + storeJSON(value) + '\r\n\t '],
    ['compact insertion order',JSON.stringify],
    ['compact sorted keys',canonical],
    ['reversed nested property order',value => storeJSON(reverseKeys(value))],
    ['escaped keys and path separators',value => storeJSON(value).replaceAll('"datasetId"','"dataset\\u0049d"').replaceAll('/','\\/')],
    ['equivalent exponent spelling',value => storeJSON(value).replaceAll('"revision": 7','"revision": 7e0')]
  ];
  const headHashes = new Set();
  for (const [label,serialize] of formats) {
    const d = fixture('active',serialize,storeJSON);
    const raw = d.records[0].text, expectedHash = digest(raw);
    assert.deepEqual(JSON.parse(raw),v2('legacy'));
    const r = await check('exact head formatting: ' + label,d,'target-active-observed');
    assert.equal(r.retention.records[0].text,raw); assert.equal(r.retention.records[0].sha256,expectedHash);
    assert.deepEqual(clone(r.currentTarget),d.candidate); headHashes.add(expectedHash);
    for (const record of r.retention.records) assert.equal(record.sha256,digest(record.text));
  }
  assert.equal(headHashes.size,formats.length,'equal parsed heads with distinct raw bytes must have distinct hashes');
  pass('different whitespace, order and lexical spelling bind distinct raw-text SHA-256 values');
  await reject('CRLF text cannot reuse LF hash', d => { d.records[0].text = d.records[0].text.replace(/\n/g,'\r\n'); }, 'HASH_MISMATCH','source');
  await reject('canonical digest cannot authenticate pretty head text', d => {
    d.records[0].sha256 = digest(canonical(JSON.parse(d.records[0].text)));
    d.baseline.sha256 = d.records[0].sha256; d.sourceHead.ref.sha256 = d.records[0].sha256;
  }, 'HASH_MISMATCH','source');
  const escapedContent = fixture('source');
  const contentHead = v2('legacy'); contentHead.metadata.note = '{"x":1,"x":2},[]: \\"quoted\\" 中文 😀';
  contentHead.opaque = [{same:1},{same:2,nested:{same:3}}];
  replaceSourceText(escapedContent,storeJSON(contentHead));
  await check('punctuation inside values and repeated keys in different objects are not duplicates',escapedContent,'source-active');
  const rawHead = storeJSON(v2('legacy'));
  for (const [label,fragment] of [
    ['nested duplicate','{"a":1,"a":2}'],
    ['nested escaped alias','{"a":1,"\\u0061":2}'],
    ['duplicate inside array','[{"nested":{"a":1,"a":2}}]'],
    ['escaped alias inside array','[{"a":1,"\\u0061":2}]'],
    ['prototype-key alias','{"__proto__":1,"\\u005f_proto__":2}'],
    ['escaped quote alias','{"a\\"b":1,"a\\u0022b":2}'],
    ['escaped slash alias','{"a/b":1,"a\\/b":2}'],
    ['escaped backslash alias','{"a\\\\b":1,"a\\u005cb":2}'],
    ['escaped supplementary Unicode alias','{"😀":1,"\\ud83d\\ude00":2}']
  ]) await reject(label,d => replaceSourceText(d,rawHead.replace('{','{"opaque":' + fragment + ',')),'DUPLICATE_JSON_KEY','source');
  await reject('duplicate nested metadata key',d => replaceSourceText(d,rawHead.replace('"metadata": {','"metadata": { "note":"duplicate",')),'DUPLICATE_JSON_KEY','source');
  await reject('escaped alias of top-level format',d => replaceSourceText(d,rawHead.replace('{','{"for\\u006dat":2,')),'DUPLICATE_JSON_KEY','source');
  await reject('duplicate keys in protocol record also rejected',d => {
    const item = d.records.find(r => r.id === 'decision'); item.text = item.text.replace('{','{"version":1,'); item.sha256 = digest(item.text);
  },'DUPLICATE_JSON_KEY');
  for (const [label,text] of [
    ['trailing comma',rawHead.replace(/}\n$/,',}\n')],
    ['comment prefix','/*not JSON*/' + rawHead],
    ['trailing second JSON value',rawHead + '{}'],
    ['invalid escape',rawHead.replace('业务正文不变','\\uZZZZ')],
    ['raw control character',rawHead.replace('业务正文不变','\u0000')],
    ['BOM is not silently stripped','\ufeff' + rawHead]
  ]) await reject(label,d => replaceSourceText(d,text),'INVALID_RECORD_JSON','source');
  for (const [label,surrogate] of [['high','\ud800'],['low','\udc00']]) {
    await reject('raw unpaired ' + label + ' surrogate in head text',d => replaceSourceText(d,rawHead.replace('业务正文不变',surrogate)),'NON_ROUND_TRIPPABLE_UTF8','source');
    await reject('raw unpaired ' + label + ' surrogate in retained material',d => {
      d.materials[0].text = surrogate; d.materials[0].sha256 = digest(surrogate);
    },'NON_ROUND_TRIPPABLE_UTF8');
  }
  const escapedSurrogate = fixture('source');
  replaceSourceText(escapedSurrogate,rawHead.replace('业务正文不变','\\ud800'));
  await check('ASCII JSON escape is round-trippable text, unlike a raw unpaired surrogate',escapedSurrogate,'source-active');
  // Supplied Store.safePath allows these names; UUID-only was an incorrect review assumption.
  for (const filename of ['config.json','index.json','.hidden.json','part..name.json','_-9.json']) {
    const d = fixture('source'); editRecord(d,'baseline',r => r.config.path = '对象/' + filename);
    await check('Store.safePath-compatible filename: ' + filename,d,'source-active');
  }
  for (const filename of ['../secret.json','nested/file.json','back\\slash.json','white space.json','bad%.json','file.JSON','name.json/child']) {
    await reject('invalid reference filename: ' + filename,d => editRecord(d,'candidate',r => r.config.path = 'objects/' + filename),'INVALID_HEAD_REFERENCE');
  }

  // Late arrivals never become cleanup candidates or silently establish authority.
  for (const stage of ['source','fenced','active','updated']) {
    const d = fixture(stage), originalMaterials = clone(d.materials);
    const text = '\r\n { "latePublisher": "still running", "unknownField": 9 } \r\n';
    d.materials.push({id:'arrived-after-snapshot',root:'source',text,sha256:digest(text)});
    const state = stage === 'source' ? 'source-active' : stage === 'fenced' ? 'source-fenced-recovery' : 'target-active-observed';
    const r = await check('late publisher material retained during ' + stage,d,state);
    assert.deepEqual(clone(r.retention.materials.slice(0,3)),originalMaterials);
    assert.equal(r.retention.materials[3].text,text);
    assert.ok(r.outstandingLiveChecks.includes('LATE_PUBLISHERS_AND_OLD_CLIENT_FENCING'));
  }
  await reject('unknown protocol material stops and retains full record', d => add(d,'future-protocol',{version:2,type:'future-fence'}), 'UNKNOWN_RECORD_TYPE');
  await reject('comma-separated property cannot spoof closed schema', d => { delete d.transfer.sourceRootId; delete d.transfer.targetRootId; d.transfer['sourceRootId,targetRootId'] = 'fake'; }, 'INVALID_IDENTITY');
  await reject('missing candidate despite complete preparation', d => d.candidate = null, 'PREPARATION_HEAD_MISMATCH');
  await reject('unknown extra transfer gate', d => d.transfer.authorized = true, 'INVALID_IDENTITY');
  await reject('protocol ref null', d => editRecord(d,'decision',r => r.fence = null), 'INVALID_REFERENCE');
  await reject('non-array lineage', d => d.lineage = {}, 'INVALID_INVENTORY');
  await reject('non-array material inventory', d => d.materials = {}, 'INVALID_INVENTORY');

  // Purity, determinism, immutability, asynchronous TOCTOU and negative API inputs.
  const data = fixture('twice'), before = clone(data);
  const first = await observe(data,{digest}), second = await observe(data,{digest});
  assert.deepEqual(first,second); assert.deepEqual(data,before); frozen(first);
  const reordered = clone(data); reordered.records.reverse();
  const rr = await observe(reordered,{digest}); assert.equal(rr.state,first.state); assert.equal(rr.reason,first.reason);
  assert.throws(() => { first.canCommit = true; },TypeError);
  assert.throws(() => first.outstandingLiveChecks.pop(),TypeError);
  assert.throws(() => { first.retention.records[0].text = 'changed'; },TypeError);
  pass('deterministic, order-independent validation with deeply frozen outputs and untouched inputs');

  let release, calls = 0;
  const waiting = new Promise(resolve => { release = resolve; });
  const mutable = fixture('updated'), original = clone(mutable);
  const options = {digest:async text => { if (++calls === 1) await waiting; return digest(text); }};
  const pending = observe(mutable,options);
  assert.equal(calls,1,'first await reached only after snapshot');
  mutable.sourceHead = present(mutable.baseline); mutable.records.length = 0;
  mutable.materials[0].text = 'caller mutation'; mutable.lineage.length = 0;
  mutable.transfer.transferId = 'mutated'; options.digest = () => { throw Error('must not use new callback'); };
  release(); const result = await pending;
  assert.equal(result.state,'target-active-observed'); assert.equal(result.canCommit,false);
  assert.deepEqual(clone(result.retention.materials),original.materials);
  assert.deepEqual(clone(result.retention.records),original.records); frozen(result);
  pass('input and digest function captured before first await; caller mutations cannot alter observations');

  for (const [label,options,reason] of [
    ['digest returns malformed hash',{digest:() => 'fake'},'INVALID_DIGEST_RESULT'],
    ['digest throws private detail',{digest:() => { throw Error('PRIVATE_DETAIL'); }},'INVALID_INPUT_OR_DIGEST_FAILURE'],
    ['digest rejects promise',{digest:async () => { throw Error('private text'); }},'INVALID_INPUT_OR_DIGEST_FAILURE'],
    ['write callback option rejected',{digest,write:() => assert.fail('no write callback')},'INVALID_OPTIONS'],
    ['nonfunction digest rejected',{digest:true},'INVALID_DIGEST_PROVIDER']
  ]) {
    const r = await observe(fixture(),options); assert.equal(r.state,'invalid-ambiguous-stop'); assert.equal(r.reason,reason); assert.equal(r.canCommit,false); frozen(r); pass(label);
  }
  let invoked = false;
  const accessor = fixture(); Object.defineProperty(accessor,'version',{enumerable:true,get(){ invoked = true; throw Error('no'); }});
  const ar = await observe(accessor,{digest}); assert.equal(invoked,false); assert.equal(ar.canCommit,false); assert.equal(ar.reason,'NON_JSON_PROPERTY'); frozen(ar); pass('input getters are rejected without execution');
  const opt = {}; Object.defineProperty(opt,'digest',{enumerable:true,get(){ invoked = true; }});
  assert.equal((await observe(fixture(),opt)).reason,'INVALID_DIGEST_PROVIDER'); assert.equal(invoked,false); pass('digest getter rejected without invocation');
  for (const [label,value] of [['null',null],['undefined',undefined],['function',() => {}],['date',new Date(0)],['NaN',NaN]]) {
    const r = await observe(value,{digest}); assert.equal(r.state,'invalid-ambiguous-stop'); assert.equal(r.canCommit,false); frozen(r); pass('non-JSON/schema input: ' + label);
  }
  const cyclic = fixture(); cyclic.extra = cyclic;
  assert.equal((await observe(cyclic,{digest})).reason,'CYCLIC_INPUT'); pass('cyclic input rejected');
  const sparse = fixture(); sparse.lineage = new Array(1);
  assert.equal((await observe(sparse,{digest})).reason,'NON_JSON_ARRAY'); pass('sparse arrays rejected');
  const nonEnumerable = fixture(); Object.defineProperty(nonEnumerable,'hidden',{value:true});
  assert.equal((await observe(nonEnumerable,{digest})).reason,'NON_JSON_PROPERTY'); pass('non-enumerable hidden gates rejected');
  const fake = fixture('source'); fake.materials = [];
  fake.records[0].sha256 = 'f'.repeat(64); fake.baseline.sha256 = 'f'.repeat(64); fake.sourceHead.ref.sha256 = 'f'.repeat(64);
  const fakeResult = await observe(fake,{digest:() => 'f'.repeat(64)});
  assert.equal(fakeResult.state,'source-active'); assert.equal(fakeResult.canCommit,false);
  assert.ok(fakeResult.outstandingLiveChecks.includes('REAL_DIRECTORY_IDENTITY_AND_CLONES'));
  pass('supplied digest can simulate evidence, never authenticates disk or grants authority');
  if (globalThis.crypto?.subtle) {
    const r = await observe(fixture()); assert.equal(r.state,'target-active-observed'); assert.equal(r.canCommit,false); pass('default Web Crypto SHA-256 path');
  } else {
    assert.equal((await observe(fixture())).reason,'DIGEST_UNAVAILABLE'); pass('missing default Web Crypto fails closed');
  }
  assert.deepEqual(Reflect.ownKeys(globalThis),globalsBefore);
  console.log('cutover-model regression: ' + checks + ' checks passed (pure observations only; canCommit:false).');
})().catch(error => { console.error(error); process.exitCode = 1; });
