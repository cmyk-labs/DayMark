// Candidate selection changes the HTML input only, never fixtures or assertions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const P=require('../tools/paths.cjs'),root=path.join(P.outputDir(__filename),'fixture');
const tool=path.join(root,'test/stable/tools/paths.cjs');fs.mkdirSync(path.dirname(tool),{recursive:true});fs.copyFileSync(require.resolve('../tools/paths.cjs'),tool);
const original=process.env.WORKLOG_TEST_SOURCE;
try{
 delete process.env.WORKLOG_TEST_SOURCE;const F=require(tool);
 assert.throws(()=>F.applicationPath(),/exactly one main HTML/);
 const legacy=path.join(root,'工作记录.html'),english=path.join(root,'DayMark.html'),candidate=path.join(root,'candidate.html');
 fs.writeFileSync(legacy,'legacy bytes');assert.equal(F.applicationPath(),legacy);assert.equal(F.readApplication(),'legacy bytes');
 fs.writeFileSync(candidate,'candidate bytes');process.env.WORKLOG_TEST_SOURCE='candidate.html';assert.equal(F.applicationPath(),candidate);assert.equal(F.readApplication(),'candidate bytes');assert.equal(F.applicationPath({source:''}),legacy,'Build defaults must ignore test-source overrides');
 process.env.WORKLOG_TEST_SOURCE=candidate;assert.equal(F.readApplication(),'candidate bytes');
 delete process.env.WORKLOG_TEST_SOURCE;fs.renameSync(legacy,english);assert.equal(F.applicationPath(),english);assert.equal(F.readApplication(),'legacy bytes');
 const lower=path.join(root,'daymark.html'),renaming=path.join(root,'renaming.html');fs.renameSync(english,renaming);fs.renameSync(renaming,lower);assert.equal(F.applicationPath(),lower,'actual lowercase entry remains readable without duplicate alias detection');fs.renameSync(lower,renaming);fs.renameSync(renaming,english);
 fs.writeFileSync(legacy,'retained legacy bytes');assert.throws(()=>F.applicationPath(),/exactly one main HTML/,'Two apparent main entries require explicit selection');
 assert.equal(F.applicationPath({source:'DayMark.html'}),english);assert.equal(fs.readFileSync(legacy,'utf8'),'retained legacy bytes');
 console.log('PASS: legacy/English main HTML, explicit relative/absolute candidate, ambiguity rejection and build/test override isolation');
}finally{if(original===undefined)delete process.env.WORKLOG_TEST_SOURCE;else process.env.WORKLOG_TEST_SOURCE=original;fs.rmSync(root,{recursive:true,force:true});}
