// Filesystem-only layout contract. No browser or business-data access.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const P=require('../tools/paths.cjs'),root=path.resolve(__dirname,'../../..');
const testEntries=fs.readdirSync(path.join(root,'test')).sort();
assert.equal(P.projectRoot,root);assert.ok(testEntries.includes('stable')&&testEntries.every(n=>n==='stable'||n==='temp'));
for(const name of ['src','tools','regression','performance','fixtures'])assert.ok(fs.statSync(path.join(P.stableRoot,name)).isDirectory());
const state=require('../tools/test-browser-state.cjs');assert.equal(state.home,path.join(P.tempRoot,'.browser-runtime'));
assert.equal(fs.existsSync(path.join(P.stableRoot,'tools','backup-current.cjs')),false,'retired backup tool must not remain in tools/');
for(const file of ['build-rich.cjs','build-monthly.cjs','build-i18n.cjs','build-about.cjs','check-docs.cjs','audit-storage.cjs','publish-approved-days.cjs','publish-approved-project-groups.cjs'])assert.ok(fs.existsSync(path.join(P.stableRoot,'tools',file)));
// Exercise the public selection contract instead of matching the runner's source formatting.
const {plan,groups}=require('../tools/run-regressions.cjs');
const entries=fs.readdirSync(__dirname).filter(n=>n.endsWith('-regression.cjs')).sort();
assert.deepEqual(plan([]),{names:entries,browser:true});
for(const group of Object.keys(groups))assert.ok(plan([group]).names.length);
assert.deepEqual(plan(['storage','monthly-regression.cjs','publish-update']).names,
 ['monthly','monthly-sync','publish-update','monthly-conflict-baseline','persistence','reliability'].map(n=>n+'-regression.cjs'));
assert.equal(plan(['offline']).browser,false);
for(const file of ['AGENTS.md','docs/testing.md','test/stable/README.md']){
 const body=fs.readFileSync(path.join(root,file),'utf8');
 for(const m of body.matchAll(/(?:^|\x60)npm test -- ([^\x60\r\n]+)/gm))
  plan(m[1].split(/\s+/).filter(s=>s!=='--list'));
}
assert.equal(plan(['docs','test-source-regression.cjs']).browser,false);
assert.equal(plan(['offline','assistant']).browser,true);
assert.equal(plan(['offline','chrome-reuse']).browser,true);
for(const invalid of ['../tools/check-docs.cjs','missing','constructor','', '--typo'])
 assert.throws(()=>plan(['docs',invalid]),/Unknown regression/);
const listing=execFileSync(process.execPath,[path.join(P.stableRoot,'tools/run-regressions.cjs'),'--list','storage','monthly'],{encoding:'utf8'});
assert.match(listing,/6 scripts .*managed Chrome required/);
console.log('PASS: full discovery, offline and browser groups, legacy filenames, deduplication and invalid targets');
let scripts=0;for(const dir of ['regression','performance','tools'])for(const name of fs.readdirSync(path.join(P.stableRoot,dir)).filter(n=>n.endsWith('.cjs'))){const file=path.join(P.stableRoot,dir,name),source=fs.readFileSync(file,'utf8');new vm.Script(source,{filename:file});scripts++;for(const m of source.matchAll(/require\(['"](\.[^'"]+\.cjs)['"]\)/g))assert.ok(fs.existsSync(path.resolve(m[1].startsWith('./test/')?root:path.dirname(file),m[1])),'missing dependency '+file+' -> '+m[1]);}
console.log('PASS: two test partitions, fixed entries, runtime path and '+scripts+' CJS files resolve');
const label='layout-probe-'+crypto.randomUUID(),old=process.env.WORKLOG_TEST_OUTPUT,temp=fs.mkdtempSync(path.join(os.tmpdir(),'worklog-layout-'));
try{
 delete process.env.WORKLOG_TEST_OUTPUT;const a=P.outputDir(label+'.cjs'),b=P.outputDir(label+'.cjs');assert.equal(a,b);assert.equal(path.dirname(path.dirname(a)),path.join(P.tempRoot,label));assert.equal(path.basename(a),'artifacts');assert.ok(fs.statSync(a).isDirectory());
 process.env.WORKLOG_TEST_OUTPUT=temp;assert.equal(P.outputDir(label+'.cjs'),temp);fs.writeFileSync(path.join(temp,'probe.txt'),'synthetic');
 assert.ok(!fs.existsSync(path.join(P.stableRoot,'regression','artifacts')));assert.ok(!fs.existsSync(path.join(P.stableRoot,'regression','rich-text')));
 console.log('PASS: direct-run output is task-scoped temp; same-process reuse and explicit output override work');
}finally{if(old===undefined)delete process.env.WORKLOG_TEST_OUTPUT;else process.env.WORKLOG_TEST_OUTPUT=old;fs.rmSync(path.join(P.tempRoot,label),{recursive:true,force:true});fs.rmSync(temp,{recursive:true,force:true});}
// Verify all four build scripts support non-mutating --check against an explicit candidate copy.
const candidateDir=fs.mkdtempSync(path.join(os.tmpdir(),'worklog-build-check-'));
try{
 const candidate=path.join(candidateDir,'DayMark.html');fs.copyFileSync(P.applicationPath({source:''}),candidate);
 const env={...process.env,WORKLOG_BUILD_HTML:candidate};
 for(const tool of ['build-rich.cjs','build-monthly.cjs','build-i18n.cjs','build-about.cjs'])execFileSync(process.execPath,[path.join(P.stableRoot,'tools',tool),'--check'],{cwd:root,env,encoding:'utf8'});
 fs.writeFileSync(candidate,fs.readFileSync(candidate,'utf8').replace('<script id="worklog-rich-module">','<script id="worklog-rich-module">/* drift */'));
 assert.throws(()=>execFileSync(process.execPath,[path.join(P.stableRoot,'tools/build-rich.cjs'),'--check'],{cwd:root,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 console.log('PASS: all four build scripts verify embedded module parity via --check');
}finally{fs.rmSync(candidateDir,{recursive:true,force:true});}
console.log('ALL TEST LAYOUT CHECKS PASSED');
