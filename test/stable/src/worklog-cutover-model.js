/* Source-only protocol observation model. NOT a migration writer or authority token. */
'use strict';

/**
 * API: await observe(input, {digest?: async UTF8Text => lowercaseSHA256}).
 * CommonJS only; no IO, handles, global registration or write callbacks. A supplied
 * digest must be pure; its answer (like every supplied observation) is NOT disk
 * authenticity. Default digest uses Web Crypto. Input is snapshotted before await.
 * All results, including failures, are deeply frozen and canCommit:false:
 * {version:1,canCommit:false,state,reason,observationOnly:true,
 *  outstandingLiveChecks:string[],currentTarget:Ref|null,
 *  retention:{policy,materials,records,snapshotAvailable:boolean}}.
 * currentTarget is observed evidence, not a binding/selection instruction. reason
 * is a diagnostic code; snapshotAvailable:false requires retaining caller input.
 *
 * Schema v1 (closed objects unless noted):
 * input = {version:1, transfer:{transferId,datasetId,sourceRootId,targetRootId},
 *   rootRelation:'unverified'|'same-or-cloned', baseline:Ref, candidate:Ref|null,
 *   records:Envelope[], sourceHead:Pointer, targetHead:Pointer,
 *   journal:{preparation:Pointer,fence:Pointer,decision:Pointer}, lineage:Ref[],
 *   materials:{id,root:'source'|'target',text,sha256}[]}
 * Ref = {id,sha256}; Envelope = {id,sha256,text}.
 * Pointer = {status:'absent'|'unknown'} OR
 *   {status:'present',ref:Ref,durability:'observed'|'unknown'}.
 * 'observed' describes a caller's durable-read observation, NOT a verified flush.
 * IDs are ASCII logical labels, never paths, physical identity or authorization.
 * Different IDs cannot disprove clones; same-or-cloned always stops. No gate
 * booleans are accepted; permissions and real identity ALWAYS remain live checks.
 *
 * Envelope text accepts JSON whitespace and property order, including Store.json's
 * JSON.stringify(value,null,2)+'\n'. Hashes bind the EXACT supplied UTF-8 text;
 * parsing never canonicalizes/reserializes it or substitutes another digest.
 * Duplicate decoded keys at every depth (including escaped aliases), malformed
 * JSON and text that cannot round-trip through UTF-8 are rejected. This text-only
 * API cannot detect invalid original bytes already replaced by an upstream decoder;
 * byte-faithful disk reads remain a live check. This is NOT a production protocol.
 * Records are ordinary V2 head observations (format:2, datasetId, revision,
 * metadata.datasetId, config/index/month references; other business fields opaque)
 * Candidate revision must equal baseline revision (rewriting layout is not a
 * business edit). Other graph equivalence remains an outstanding live check.
 * Protocol records are exact objects, all with version:1 and the transfer's four IDs:
 *   target-preparation: {type,...common,sourceHead:Ref,candidateHead:Ref}
 *   source-fence: {type,...common,format:'worklog-cutover-fence',preparation:Ref}
 *   activation-decision: {type,...common,preparation:Ref,fence:Ref,candidateHead:Ref}
 *   target-update: {type,...common,decision:Ref,previousHead:Ref,currentHead:Ref}
 * The fence must be the SOURCE FORMAL HEAD itself, not a V2 sidecar. Its non-2
 * format is deliberately incompatible with the current V2 reader's format check.
 * No actual installation or old-client fencing is performed or certified here.
 * Journal pointers must match these immutable records. At most one preparation,
 * fence and decision is allowed. All update records must form the supplied ordered
 * lineage from candidate to current target; revision alone is never lineage.
 *
 * States: source-active, preparation-incomplete, source-fenced-recovery,
 * decision-observed, target-active-observed, invalid-ambiguous-stop. Names describe
 * protocol evidence ONLY. An ordinary target head is never active without the
 * formal source fence AND matching observed durable journal decision. Unknown or
 * interrupted pointers never authorize fallback. Once fence/decision evidence
 * exists, return to a V2 source stops. Once update evidence exists, returning to
 * the candidate stops; unproven newer lineage requires recovery, never reinstall.
 *
 * Stateless limitation: omitted/forged records and prior observations cannot be
 * discovered. Callers must retain all prior evidence, including unknown/late
 * materials. Output retains supplied material text and requires retention of ALL
 * source/target materials (even unobserved ones); it never offers cleanup, install,
 * rollback or binding actions. Full graph/business/disk validation is out of scope.
 */
const HASH = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const LIVE_CHECKS = Object.freeze([
  'LIVE_PERMISSIONS_AND_WRITE_AUTHORITY', 'REAL_DIRECTORY_IDENTITY_AND_CLONES',
  'REAL_DRAFTS_AND_OWNER_RECONCILIATION', 'FULL_HISTORICAL_GRAPH_AND_BUSINESS_VALIDATION',
  'LATE_PUBLISHERS_AND_OLD_CLIENT_FENCING', 'DURABLE_POINTERS_AND_STABLE_READBACK',
  'ALL_SOURCE_TARGET_MATERIAL_RETENTION'
]);
class ModelError extends Error {}
function requireThat(ok, code) { if (!ok) throw new ModelError(code); }
function plain(value) {
  return value !== null && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
// Reject accessors/non-JSON values rather than invoking caller code while cloning.
function snapshot(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') { requireThat(Number.isFinite(value), 'NON_JSON_INPUT'); return value; }
  requireThat(Array.isArray(value) || plain(value), 'NON_JSON_INPUT');
  requireThat(!seen.has(value), 'CYCLIC_INPUT'); seen.add(value);
  const array = Array.isArray(value), result = array ? [] : Object.create(null);
  const keys = Reflect.ownKeys(value);
  if (array) requireThat(keys.length === value.length + 1, 'NON_JSON_ARRAY');
  for (const key of keys) {
    if (array && key === 'length') continue;
    const d = Object.getOwnPropertyDescriptor(value, key);
    requireThat(typeof key === 'string' && d.enumerable && Object.hasOwn(d, 'value'), 'NON_JSON_PROPERTY');
    if (array) requireThat(/^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length, 'NON_JSON_ARRAY');
    Object.defineProperty(result, key, {value:snapshot(d.value, seen), enumerable:true, writable:true, configurable:true});
  }
  seen.delete(value); return result;
}
function freeze(value) {
  if (value && typeof value === 'object') { for (const item of Object.values(value)) freeze(item); Object.freeze(value); }
  return value;
}
function parseRecord(text) {
  let value; try { value = JSON.parse(text); } catch { throw new ModelError('INVALID_RECORD_JSON'); }
  // JSON.parse validates the grammar but silently overwrites duplicate keys. Walk
  // its original lexical structure, decoding key strings without changing text.
  // Primitives need no tokens; the validated grammar disambiguates keys/values.
  const stack = [];
  for (const match of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\],:]/g)) {
    const token = match[0], frame = stack.at(-1);
    if (token === '{' || token === '[') stack.push({keys:token === '{' ? new Set() : null, key:true});
    else if (token === '}' || token === ']') stack.pop();
    else if (frame?.keys) {
      if (token === ',') frame.key = true;
      else if (token === ':') frame.key = false;
      else if (frame.key) {
        const key = JSON.parse(token);
        requireThat(!frame.keys.has(key), 'DUPLICATE_JSON_KEY'); frame.keys.add(key);
      }
    }
  }
  requireThat(plain(value), 'INVALID_RECORD_OBJECT'); return value;
}
function shape(value, keys, code = 'INVALID_SCHEMA') {
  const expected = keys ? keys.split(' ') : [];
  requireThat(plain(value) && Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key)), code);
}
function ref(value) { shape(value, 'id sha256', 'INVALID_REFERENCE'); requireThat(ID.test(value.id) && typeof value.id === 'string' && typeof value.sha256 === 'string' && HASH.test(value.sha256), 'INVALID_REFERENCE'); }
function same(a, b) { return !!a && !!b && a.id === b.id && a.sha256 === b.sha256; }
function pointer(value) {
  requireThat(plain(value), 'INVALID_POINTER');
  if (value.status === 'present') {
    shape(value, 'status ref durability', 'INVALID_POINTER'); ref(value.ref);
    requireThat(['observed','unknown'].includes(value.durability), 'INVALID_POINTER');
  } else { shape(value, 'status', 'INVALID_POINTER'); requireThat(['absent','unknown'].includes(value.status), 'INVALID_POINTER'); }
}
function pathReference(value, prefix) {
  requireThat(plain(value) && typeof value.path === 'string' && typeof value.sha256 === 'string' && HASH.test(value.sha256), 'INVALID_HEAD_REFERENCE');
  // Filename alphabet matches supplied Store.safePath; role/layout prefix is
  // checked separately. Store accepts both UUID names and config.json/index.json.
  requireThat(value.path.startsWith(prefix) && /^[a-zA-Z0-9_.-]+\.json$/.test(value.path.slice(prefix.length)), 'INVALID_HEAD_REFERENCE');
}
function head(value, datasetId, layout) {
  requireThat(plain(value) && value.format === 2 && value.datasetId === datasetId && plain(value.metadata) && value.metadata.datasetId === datasetId && Number.isSafeInteger(value.revision) && value.revision >= 0 && plain(value.months), 'INVALID_V2_HEAD');
  const objects = layout === 'legacy' ? '对象/' : 'objects/', months = layout === 'legacy' ? '月份/' : 'months/';
  pathReference(value.config, objects); pathReference(value.index, objects);
  for (const [month, file] of Object.entries(value.months)) {
    requireThat(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), 'INVALID_HEAD_MONTH'); pathReference(file, months + month + '/');
  }
}
async function defaultByteDigest(input) {
  requireThat(!!globalThis.crypto?.subtle, 'DIGEST_UNAVAILABLE');
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', input);
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function defaultDigest(text) { return defaultByteDigest(new TextEncoder().encode(text)); }

/**
 * captureBytes(number[], {digestBytes?: async Uint8Array => lowercaseSHA256})
 * Pure capture of CALLER-SUPPLIED bytes; never reads a file or proves inventory
 * completeness. Accept only a dense JSON byte array, not a mutable/shared buffer.
 * Snapshot before await; hash callbacks receive expendable copies, never retained
 * data. All outputs are frozen observations with canCommit:false.
 * textDigestCompatible compares actual bytes to TextEncoder(File.text semantics):
 * a necessary encoding condition, NOT JSON/request validation or forwarding rights.
 * BOM/invalid UTF-8 stay byte-for-byte in retention; they are NOT repaired. Both
 * hashes are explicitly named so raw and existing application digests cannot be
 * silently substituted. Supplied digests are observations, not authentication.
 */
async function captureBytes(input, options = {}) {
  let data;
  const finish = fields => freeze({version:1, observationOnly:true, canCommit:false,
    requestValidation:'NOT_PERFORMED', ...fields,
    retention:{snapshotAvailable:data !== undefined, inputSnapshot:data ?? null,
      policy:'RETAIN_ORIGINAL_INPUT_NO_REENCODING'}});
  try {
    data = snapshot(input);
    requireThat(Array.isArray(data) && data.every(x => Number.isInteger(x) && x >= 0 && x <= 255), 'INVALID_BYTE_ARRAY');
    shape(options, Object.hasOwn(options, 'digestBytes') ? 'digestBytes' : '', 'INVALID_OPTIONS');
    const descriptor = Object.getOwnPropertyDescriptor(options, 'digestBytes');
    requireThat(!descriptor || Object.hasOwn(descriptor, 'value') && typeof descriptor.value === 'function', 'INVALID_DIGEST_PROVIDER');
    const digest = descriptor ? descriptor.value : defaultByteDigest;
    const raw = Uint8Array.from(data);
    // File.text() strips a leading UTF-8 BOM and replaces invalid sequences.
    const text = new TextDecoder('utf-8', {fatal:false, ignoreBOM:false}).decode(raw);
    const encoded = new TextEncoder().encode(text);
    let utf8Valid = true;
    try { new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(raw); } catch { utf8Valid = false; }
    const textDigestCompatible = raw.length === encoded.length && raw.every((x, i) => x === encoded[i]);
    const hash = async bytes => {
      const result = await digest(Uint8Array.from(bytes));
      requireThat(typeof result === 'string' && HASH.test(result), 'INVALID_DIGEST_RESULT'); return result;
    };
    const rawSha256 = await hash(raw), applicationTextSha256 = await hash(encoded);
    return finish({status:'captured', reason:textDigestCompatible ? 'TEXT_BYTES_UNCHANGED' : 'TEXT_REENCODING_CHANGES_BYTES',
      byteLength:raw.length, rawSha256, applicationTextSha256, utf8Valid, textDigestCompatible, applicationDecodedText:text});
  } catch (error) {
    return finish({status:'invalid', reason:error instanceof ModelError ? error.message : 'INVALID_INPUT_OR_DIGEST_FAILURE',
      textDigestCompatible:null});
  }
}

async function observe(input, options = {}) {
  let data;
  const finish = (state, reason, currentTarget = null) => freeze({
    version:1, canCommit:false, state, reason, observationOnly:true,
    outstandingLiveChecks:[...LIVE_CHECKS], currentTarget,
    retention:{policy:'RETAIN_ALL_SOURCE_TARGET_AND_UNOBSERVED_MATERIALS',
      materials:Array.isArray(data?.materials) ? data.materials : [],
      records:Array.isArray(data?.records) ? data.records : [],
      snapshotAvailable:!!data}
  });
  try {
    data = snapshot(input); // Must precede the first asynchronous digest call.
    shape(options, Object.hasOwn(options, 'digest') ? 'digest' : '', 'INVALID_OPTIONS');
    const descriptor = Object.getOwnPropertyDescriptor(options, 'digest');
    requireThat(!descriptor || Object.hasOwn(descriptor, 'value') && typeof descriptor.value === 'function', 'INVALID_DIGEST_PROVIDER');
    const digest = descriptor ? descriptor.value : defaultDigest;
    shape(data, 'version transfer rootRelation baseline candidate records sourceHead targetHead journal lineage materials');
    requireThat(data.version === 1, 'UNSUPPORTED_VERSION');
    shape(data.transfer, 'transferId datasetId sourceRootId targetRootId', 'INVALID_IDENTITY');
    for (const id of Object.values(data.transfer)) requireThat(typeof id === 'string' && ID.test(id), 'INVALID_IDENTITY');
    requireThat(data.transfer.sourceRootId !== data.transfer.targetRootId && data.rootRelation === 'unverified', 'ROOT_IDENTITY_AMBIGUOUS');
    ref(data.baseline); if (data.candidate !== null) ref(data.candidate);
    shape(data.journal, 'preparation fence decision');
    for (const p of [data.sourceHead, data.targetHead, ...Object.values(data.journal)]) pointer(p);
    requireThat(Array.isArray(data.records) && Array.isArray(data.lineage) && Array.isArray(data.materials), 'INVALID_INVENTORY');
    const byId = new Map(), byHash = new Map(), parsed = new Map(), materialIds = new Set();
    const hash = async text => {
      const bytes = new TextEncoder().encode(text);
      requireThat(new TextDecoder('utf-8', {fatal:true,ignoreBOM:true}).decode(bytes) === text, 'NON_ROUND_TRIPPABLE_UTF8');
      const result = await digest(text);
      requireThat(typeof result === 'string' && HASH.test(result), 'INVALID_DIGEST_RESULT'); return result;
    };
    for (const item of data.records) {
      shape(item, 'id sha256 text', 'INVALID_ENVELOPE'); ref({id:item.id, sha256:item.sha256});
      requireThat(typeof item.text === 'string', 'INVALID_ENVELOPE');
      requireThat(!byId.has(item.id) && !byHash.has(item.sha256), 'RECORD_COLLISION');
      requireThat(await hash(item.text) === item.sha256, 'HASH_MISMATCH');
      const value = parseRecord(item.text);
      byId.set(item.id, item); byHash.set(item.sha256, item); parsed.set(item.id, value);
    }
    for (const item of data.materials) {
      shape(item, 'id root text sha256', 'INVALID_MATERIAL'); ref({id:item.id, sha256:item.sha256});
      requireThat(['source','target'].includes(item.root) && typeof item.text === 'string', 'INVALID_MATERIAL');
      const key = item.root + ':' + item.id;
      requireThat(!materialIds.has(key), 'MATERIAL_COLLISION'); materialIds.add(key);
      requireThat(await hash(item.text) === item.sha256, 'MATERIAL_HASH_MISMATCH');
    }
    const get = reference => {
      ref(reference); requireThat(same(byId.get(reference.id), reference), 'MISSING_OR_MISMATCHED_REFERENCE'); return parsed.get(reference.id);
    };
    const typed = (reference, type) => { const value = get(reference); requireThat(value.format !== 2 && value.type === type, 'WRONG_RECORD_TYPE'); return value; };
    for (const p of [data.sourceHead, data.targetHead, ...Object.values(data.journal)]) if (p.status === 'present') get(p.ref);
    head(get(data.baseline), data.transfer.datasetId, 'legacy');
    if (data.candidate) {
      head(get(data.candidate), data.transfer.datasetId, 'en');
      requireThat(get(data.candidate).revision === get(data.baseline).revision, 'CANDIDATE_REVISION_MISMATCH');
    }
    const roles = new Map(), updates = [];
    const fields = {
      'target-preparation':'sourceHead candidateHead',
      'source-fence':'format preparation',
      'activation-decision':'preparation fence candidateHead',
      'target-update':'decision previousHead currentHead'
    };
    for (const item of data.records) {
      const value = parsed.get(item.id);
      if (value.format === 2) {
        head(value, data.transfer.datasetId, same(item, data.baseline) ? 'legacy' : 'en'); continue;
      }
      requireThat(Object.hasOwn(fields, value.type), 'UNKNOWN_RECORD_TYPE');
      shape(value, 'version type transferId datasetId sourceRootId targetRootId ' + fields[value.type], 'INVALID_PROTOCOL_RECORD');
      requireThat(value.version === 1, 'UNSUPPORTED_RECORD_VERSION');
      for (const key of Object.keys(data.transfer)) requireThat(value[key] === data.transfer[key], 'RECORD_IDENTITY_MISMATCH');
      if (value.type === 'target-update') updates.push(item);
      else { requireThat(!roles.has(value.type), 'CONFLICTING_PROTOCOL_RECORDS'); roles.set(value.type, item); }
      if (value.type === 'target-preparation') {
        requireThat(same(value.sourceHead, data.baseline) && same(value.candidateHead, data.candidate), 'PREPARATION_HEAD_MISMATCH');
        get(value.sourceHead); get(value.candidateHead);
      } else if (value.type === 'source-fence') {
        requireThat(value.format === 'worklog-cutover-fence', 'NOT_INCOMPATIBLE_FENCE'); typed(value.preparation, 'target-preparation');
      } else if (value.type === 'activation-decision') {
        typed(value.preparation, 'target-preparation'); const f = typed(value.fence, 'source-fence');
        requireThat(same(value.preparation, f.preparation) && same(value.candidateHead, data.candidate), 'DECISION_LINK_MISMATCH'); get(value.candidateHead);
      } else {
        typed(value.decision, 'activation-decision'); head(get(value.previousHead), data.transfer.datasetId, 'en'); head(get(value.currentHead), data.transfer.datasetId, 'en');
        requireThat(get(value.currentHead).revision > get(value.previousHead).revision, 'NONADVANCING_TARGET_UPDATE');
      }
    }
    const prep = roles.get('target-preparation'), fence = roles.get('source-fence'), decision = roles.get('activation-decision');
    for (const [key, type] of [['preparation','target-preparation'],['fence','source-fence'],['decision','activation-decision']]) {
      const p = data.journal[key]; if (p.status === 'present') typed(p.ref, type);
    }
    // Validate all reference shapes, even where equality checks alone would pass.
    for (const value of parsed.values()) if (value.format !== 2) {
      for (const key of fields[value.type].split(' ').filter(k => k !== 'format')) ref(value[key]);
    }
    let tip = data.candidate;
    const lineageIds = new Set();
    for (const r of data.lineage) {
      const update = typed(r, 'target-update');
      requireThat(!lineageIds.has(r.id) && same(update.previousHead, tip) && same(update.decision, decision), 'BROKEN_TARGET_LINEAGE');
      lineageIds.add(r.id); tip = update.currentHead;
    }
    requireThat(updates.length === lineageIds.size, 'UNACCOUNTED_TARGET_UPDATES');
    const source = data.sourceHead, target = data.targetHead;
    const sourceValue = source.status === 'present' ? get(source.ref) : null;
    const targetValue = target.status === 'present' ? get(target.ref) : null;
    if (targetValue) head(targetValue, data.transfer.datasetId, 'en');
    if (sourceValue?.format === 2) {
      requireThat(!targetValue, 'DUAL_USABLE_ROOTS');
      requireThat(!fence && !decision, 'RETURN_TO_SOURCE_AFTER_FENCE');
      requireThat(same(source.ref, data.baseline), 'SOURCE_HEAD_CHANGED');
      if (source.durability !== 'observed' || target.status === 'unknown' || Object.values(data.journal).some(p => p.status === 'unknown' || p.durability === 'unknown')) return finish('invalid-ambiguous-stop', 'UNKNOWN_POINTER');
      return finish(prep || data.candidate ? 'preparation-incomplete' : 'source-active', prep ? 'PREPARATION_OBSERVED_SOURCE_STILL_ACTIVE' : 'SOURCE_ONLY');
    }
    if (!sourceValue) return finish(fence || decision ? 'source-fenced-recovery' : 'invalid-ambiguous-stop', 'SOURCE_POINTER_UNRESOLVED');
    requireThat(sourceValue.type === 'source-fence' && same(source.ref, fence), 'SOURCE_HEAD_NOT_FORMAL_FENCE');
    const durable = (p, r) => p.status === 'present' && p.durability === 'observed' && same(p.ref, r);
    if (targetValue && !decision) return finish('invalid-ambiguous-stop', 'TARGET_HEAD_BEFORE_DECISION');
    if (source.durability !== 'observed' || !durable(data.journal.preparation, prep) || !durable(data.journal.fence, fence) || !durable(data.journal.decision, decision)) return finish('source-fenced-recovery', 'DURABLE_MATCHING_DECISION_UNPROVEN');
    if (target.status === 'unknown' || target.durability === 'unknown') return finish('source-fenced-recovery', 'TARGET_POINTER_UNRESOLVED');
    if (target.status === 'absent') return finish(updates.length ? 'source-fenced-recovery' : 'decision-observed', updates.length ? 'TARGET_DISAPPEARED_AFTER_UPDATE' : 'DECISION_WITHOUT_TARGET_HEAD');
    requireThat(!updates.length || !same(target.ref, data.candidate), 'TARGET_ROLLBACK_TO_CANDIDATE');
    if (!same(target.ref, tip)) return finish('source-fenced-recovery', 'TARGET_LINEAGE_UNPROVEN', target.ref);
    return finish('target-active-observed', updates.length ? 'TARGET_UPDATE_LINEAGE_OBSERVED' : 'INITIAL_TARGET_HEAD_OBSERVED', target.ref);
  } catch (error) {
    // Do not return arbitrary digest exception text (it may contain caller secrets).
    const code = error instanceof ModelError ? error.message : 'INVALID_INPUT_OR_DIGEST_FAILURE';
    return finish('invalid-ambiguous-stop', code);
  }
}
module.exports = Object.freeze({observe, captureBytes});
