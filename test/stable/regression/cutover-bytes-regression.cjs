'use strict';
// Pure byte observations only. No filesystem handles, browser or writer.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {captureBytes}=require('../src/worklog-cutover-model.js');
const M=require('../src/worklog-monthly.js');
const sha=bytes=>createHash('sha256').update(Uint8Array.from(bytes)).digest('hex');
const encode=text=>Array.from(new TextEncoder().encode(text));
let count=0;
function check(name,fn){fn();count++;console.log('PASS: '+name);}
function frozen(value){if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));for(const v of Object.values(value))frozen(v);}}
(async()=>{
 const json='{"id":"synthetic-request","work":"合成文本"}\r\n';
 const cases=[
  ['plain JSON',encode(json),true,true],
  ['leading BOM',[239,187,191,...encode(json)],false,true],
  ['two leading BOMs',[239,187,191,239,187,191,...encode(json)],false,true],
  ['invalid UTF-8 in JSON string',[...encode('{"work":"'),255,...encode('"}')],false,false],
  ['truncated UTF-8',[226,130],false,false],
  ['encoded surrogate',[237,160,128],false,false],
  ['overlong encoding',[192,175],false,false],
  ['literal replacement character',encode('"\ufffd"'),true,true],
  ['interior BOM is content',encode('{"work":"\ufeff"}'),true,true],
  ['escaped surrogate is ASCII JSON',encode('"\\ud800"'),true,true],
  ['unknown binary',[0,1,255,128,250],false,false],
  ['ASCII binary is not a request',[0,1,2,3],true,true],
  ['invalid JSON is not validated',encode('{broken'),true,true],
  ['empty material',[],true,true]
 ];
 for(const [name,bytes,compatible,valid]of cases){const result=await captureBytes(bytes),text=await new Blob([Uint8Array.from(bytes)]).text();check(name,()=>{
  assert.equal(result.status,'captured');assert.equal(result.applicationDecodedText,text,'match actual Blob/File text decoding');assert.equal(result.rawSha256,sha(bytes));assert.equal(result.applicationTextSha256,sha(encode(text)));assert.equal(result.textDigestCompatible,compatible);assert.equal(result.utf8Valid,valid);assert.equal(result.byteLength,bytes.length);assert.deepEqual(result.retention.inputSnapshot,bytes);assert.equal(result.canCommit,false);assert.equal(result.observationOnly,true);assert.equal(result.requestValidation,'NOT_PERFORMED');frozen(result);
 });assert.equal(result.applicationTextSha256,await M.digest(text),'align with current Store digest, not a new ledger contract');}
 const plain=await captureBytes(encode(json)),bom=await captureBytes([239,187,191,...encode(json)]);
 check('BOM reproduces raw/application identity divergence without repairing retained bytes',()=>{assert.equal(bom.applicationTextSha256,plain.rawSha256);assert.notEqual(bom.rawSha256,plain.rawSha256);assert.equal(bom.textDigestCompatible,false);assert.deepEqual(bom.retention.inputSnapshot.slice(0,3),[239,187,191]);});
 const equivalent=await captureBytes(encode('{ "work": "合成文本", "id": "synthetic-request" }'));
 check('equivalent JSON does not collapse original-byte identity',()=>{assert.deepEqual(JSON.parse(equivalent.applicationDecodedText),JSON.parse(plain.applicationDecodedText));assert.notEqual(equivalent.rawSha256,plain.rawSha256);});
 const sparse=[];sparse.length=1;
 for(const [name,input]of [['negative',[-1]],['overflow',[256]],['fraction',[1.5]],['string byte',['1']],['NaN',[NaN]],['sparse',sparse],['typed buffer',new Uint8Array([1])],['object',{}],['null',null]]){const result=await captureBytes(input);check('invalid '+name,()=>{assert.equal(result.status,'invalid');assert.equal(result.canCommit,false);assert.equal(result.textDigestCompatible,null);frozen(result);});}
 let invoked=false;const accessor=[];Object.defineProperty(accessor,'0',{get(){invoked=true;return 0;},enumerable:true});const rejected=await captureBytes(accessor);
 check('input accessor not invoked',()=>{assert.equal(invoked,false);assert.equal(rejected.status,'invalid');assert.equal(rejected.retention.snapshotAvailable,false);});
 let entered,unblock;const started=new Promise(r=>entered=r),gate=new Promise(r=>unblock=r),input=encode(json),saved=[...input],calls=[];
 const options={digestBytes:async bytes=>{const hash=sha(bytes);calls.push([...bytes]);bytes.fill(0);if(calls.length===1){entered();await gate;}return hash;}};
 const pending=captureBytes(input,options);await started;input.fill(65);options.digestBytes=()=>{throw Error('replacement must not run');};unblock();const captured=await pending;
 check('snapshot before await, captured callback and expendable callback byte copies',()=>{assert.equal(captured.rawSha256,sha(saved));assert.equal(captured.applicationTextSha256,sha(saved));assert.deepEqual(captured.retention.inputSnapshot,saved);assert.deepEqual(calls,[saved,saved]);frozen(captured);});
 for(const [name,digestBytes]of [['invalid hash',async()=> 'no'],['exception',async()=>{throw Error('private detail must not escape');}]]){const result=await captureBytes([255],{digestBytes});check(name+' preserves input without leaking callback error',()=>{assert.equal(result.status,'invalid');assert.deepEqual(result.retention.inputSnapshot,[255]);assert.ok(!JSON.stringify(result).includes('private detail'));assert.equal(result.canCommit,false);frozen(result);});}
 let getterCalled=false;const opts={};Object.defineProperty(opts,'digestBytes',{enumerable:true,get(){getterCalled=true;return sha;}});const result=await captureBytes([1],opts);
 check('digest accessor rejected without invocation',()=>{assert.equal(getterCalled,false);assert.equal(result.status,'invalid');assert.deepEqual(result.retention.inputSnapshot,[1]);});
 const forged=await captureBytes([255],{digestBytes:async()=> 'a'.repeat(64)});
 check('supplied digest is not authenticity or encoding authority',()=>{assert.equal(forged.status,'captured');assert.equal(forged.rawSha256,forged.applicationTextSha256);assert.equal(forged.textDigestCompatible,false);assert.equal(forged.canCommit,false);});
 console.log(`cutover-bytes regression: ${count} checks passed; byte observations only, no forwarding or protocol writer`);
})().catch(error=>{console.error(error);process.exitCode=1;});
