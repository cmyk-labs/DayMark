// Filesystem-only layout contract. No browser or business-data access.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const P=require('../tools/paths.cjs'),root=path.resolve(__dirname,'../../..');
const testEntries=fs.readdirSync(path.join(root,'test')).sort();
assert.equal(P.projectRoot,root);assert.ok(testEntries.includes('stable')&&testEntries.every(n=>n==='stable'||n==='temp'));
for(const name of ['src','tools','regression','performance','fixtures'])assert.ok(fs.statSync(path.join(P.stableRoot,name)).isDirectory());
const state=require('../tools/test-browser-state.cjs');assert.equal(state.home,path.join(P.tempRoot,'.browser-runtime'));
assert.equal(fs.existsSync(path.join(P.stableRoot,'tools','backup-current.cjs')),false,'retired backup tool must not remain in tools/');
for(const file of ['build-rich.cjs','build-monthly.cjs','build-i18n.cjs','build-about.cjs','check-docs.cjs','audit-storage.cjs','publish-approved-days.cjs','publish-approved-project-groups.cjs'])assert.ok(fs.existsSync(path.join(P.stableRoot,'tools',file)));
const runner=fs.readFileSync(path.join(P.stableRoot,'tools/run-regressions.cjs'),'utf8');assert.ok(runner.includes("path.join(projectRoot,'test/stable/regression')"));assert.ok(!runner.includes('recursive:true}).filter'));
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
