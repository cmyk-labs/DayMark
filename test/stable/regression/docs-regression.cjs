// Tests the documentation checker using only a temporary public-file fixture.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'worklog-docs-fixture-'));
const publicFiles=['LICENSE','package.json','README.md','README.zh-CN.md','AGENTS.md','USER.example.md','.gitignore','.gitattributes','assets/README.md','licenses/README.md','docs/quickstart.md','docs/report-style.md','docs/ai-workflow.md','docs/storage.md','docs/development.md','docs/testing.md','test/stable/tools/check-docs.cjs','test/stable/tools/test-browser-server.cjs','test/stable/README.md','test/stable/fixtures/README.md','test/stable/fixtures/legacy-coverage.md'];
const out=require('../tools/paths.cjs').outputDir(__filename);
const report={scope:'Offline public-document fixtures, checker negative cases and pure rich-text conversion; no AI model, browser or business writes',checks:[]};
function copy(rel){const dest=path.join(temp,rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,rel),dest);}
function run(name,ok=true,expected){const r=spawnSync(process.execPath,[path.join(root,'test/stable/tools/check-docs.cjs'),temp],{encoding:'utf8'});fs.writeFileSync(path.join(out,name+'.log'),r.stdout+'\n'+r.stderr);if(ok)assert.equal(r.status,0,r.stderr);else {assert.notEqual(r.status,0);assert.ok(r.stderr.includes(expected),r.stderr);}report.checks.push({name,passed:true,expectedSuccess:ok});return ok?JSON.parse(r.stdout):r;}
function altered(rel,change,body){const p=path.join(temp,rel),old=fs.readFileSync(p,'utf8');try{fs.writeFileSync(p,change(old));body();}finally{fs.writeFileSync(p,old);}}
try{
 for(const f of publicFiles)copy(f);
 fs.mkdirSync(path.join(temp,'test/temp'),{recursive:true});
 for(const file of publicFiles.filter(f=>f.endsWith('.md'))){const body=fs.readFileSync(path.join(root,file),'utf8');const refs=[...Array.from(body.matchAll(/\[[^\]\n]+\]\(([^)\n]+)\)/g),m=>m[1]),...Array.from(body.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g),m=>m[1])];for(const raw of refs){if(/^(?:https?:|mailto:|#|data:)/.test(raw))continue;const clean=raw.split('#')[0].split('?')[0];if(!clean)continue;const rel=path.posix.normalize(path.posix.join(path.posix.dirname(file),clean));if(!fs.existsSync(path.join(temp,rel)))copy(rel);}for(const m of body.matchAll(/^node (test\/[a-zA-Z0-9_./-]+\.cjs)(?:\s|$)/gm))if(!fs.existsSync(path.join(temp,m[1])))copy(m[1]);}
 // Exercise the release CLI in the isolated fixture. No tag, GitHub connection or release is created.
 copy('test/stable/tools/check-release.cjs');
 copy('test/stable/tools/paths.cjs');
 const tag='v'+JSON.parse(fs.readFileSync(path.join(temp,'package.json'),'utf8')).version;
 const notes='docs/releases/'+tag+'.md';
 fs.writeFileSync(path.join(temp,'DayMark.html'),'<meta name="daymark-version" content="'+tag+'">');
 function checkRelease(name,expected,releaseTag=tag){
  const result=spawnSync(process.execPath,[path.join(temp,'test/stable/tools/check-release.cjs')],{
   cwd:temp,encoding:'utf8',env:{...process.env,RELEASE_TAG:releaseTag}
  });
  assert.equal(result.status,expected?1:0,result.stderr);
  if(expected)assert.ok(result.stderr.includes(expected),result.stderr);
  report.checks.push({name,passed:true,expectedSuccess:!expected});
 }
 checkRelease('reject-missing-release','Missing release notes');
 copy(notes);
 checkRelease('accept-release');
 checkRelease('reject-tag-mismatch','Git tag and package.json differ','v0.0.0-invalid');
 altered('DayMark.html',s=>s.replace(tag,'v0.0.0-invalid'),()=>checkRelease('reject-html-version','DayMark.html and package.json differ'));
 altered(notes,s=>s.split('## English')[0],()=>checkRelease('reject-single-language','Chinese and English sections'));
 altered(notes,s=>s.replace('### 升级与数据兼容','### Other'),()=>checkRelease('reject-missing-upgrade','Missing content'));
 altered(notes,s=>s.replace('### Validation and known limitations','### Other'),()=>checkRelease('reject-missing-validation','Missing content'));
 altered(notes,s=>s.replace('/'+tag+'/SHA256SUMS.txt','/other/SHA256SUMS.txt'),()=>checkRelease('reject-other-checksum','Missing versioned link'));
 altered(notes,s=>s.replace(/compare\/v[\d.]+\.\.\./,'compare/'+tag+'...'),()=>checkRelease('reject-self-comparison','Previous release must precede'));
 altered(notes,s=>'TODO\n'+s,()=>checkRelease('reject-unfinished-release','Unfinished release notes'));
 altered(notes,s=>s+'\nC:/'+'Users/example/private\n',()=>run('reject-private-release',false,'Local machine path'));
 // Check the editable example only. Private profiles have no required syntax.
 const template=fs.readFileSync(path.join(temp,'USER.example.md'),'utf8');
 assert.doesNotMatch(template,/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*\|/m,'Keep the profile template free of Markdown tables');
 assert.match(template,/^项目1：\s*$/m);
 assert.match(template,/^项目2：\s*$/m);
 assert.match(template,/^- 项目目录：未授权$/m);
 assert.match(template,/^- AI 会话：未授权$/m);
 report.checks.push({name:'editable-profile-template',passed:true});
 const absent=run('no-profile');assert.equal(absent.privateProfilePresent,false);
 fs.writeFileSync(path.join(temp,'USER.md'),'# Synthetic profile\n\n## 风格覆盖\n每项尽量一句话；保留默认编号、标题和必要指标。\n\n## 授权\n没有外部目录访问授权。\n');
 const custom=run('custom-profile');assert.equal(custom.privateProfilePresent,true);assert.equal(custom.profileContentRead,false);assert.equal(custom.requiredClauses,absent.requiredClauses);
 // Optional profile is intentionally not a parser input; wording and authority need human review.
 altered('README.md',s=>s+'\n[broken](does-not-exist.md)\n',()=>run('reject-broken-link',false,'Broken relative link'));
 altered('README.md',s=>s+'\nC:/'+'Users/example/private\n',()=>run('reject-private-path',false,'Local machine path'));
 altered('.gitignore',s=>s.replace('/USER.md\n',''),()=>run('reject-unignored-profile',false,'Private file not ignored: USER.md'));
 altered('.gitignore',s=>s+'\n/AGENTS.md\n',()=>run('reject-hidden-public-entry',false,'Public file incorrectly ignored: AGENTS.md'));
 altered('.gitignore',s=>s+'\n/DayMark.html\n',()=>run('reject-hidden-program-entry',false,'Public file incorrectly ignored: DayMark.html'));
 altered('.gitignore',s=>s+'\n/LICENSE\n',()=>run('reject-hidden-license-entry',false,'Public file incorrectly ignored: LICENSE'));
 altered('.gitignore',s=>s.replace('/local/\n',''),()=>run('reject-unignored-local',false,'Private file not ignored'));
 altered('.gitignore',s=>s.replace('/test/temp/\n',''),()=>run('reject-unignored-temp',false,'Private file not ignored'));
 const stray=path.join(temp,'test/stray.tmp');fs.writeFileSync(stray,'synthetic');try{run('reject-third-test-entry',false,'test must contain only stable and temp');}finally{fs.unlinkSync(stray);}
 altered('docs/development.md',s=>s+'\nnode test/tools/retired.cjs\n',()=>run('reject-retired-command-path',false,'Missing command target'));
 altered('docs/testing.md',s=>s+'\nnpm run missing:check\n',()=>run('reject-missing-npm-script',false,'Missing npm script'));
 altered('AGENTS.md',s=>s.replaceAll('三方合并','合并'),()=>run('reject-missing-merge-protection',false,'Required safety/routing clause'));
 altered('README.md',s=>s+'\nnpm run browser:start\n',()=>run('reject-duplicate-npm-lifecycle',false,'Duplicated browser lifecycle commands'));
 altered('docs/ai-workflow.md',s=>s.replaceAll('beforeRows','rowBaseline'),()=>run('reject-missing-protocol-clause',false,'Required safety/routing clause'));
 altered('README.md',s=>s+'\nnode test/stable/tools/test-browser-server.cjs start\n',()=>run('reject-duplicate-commands',false,'Duplicated browser lifecycle commands'));
 const p=path.join(temp,'docs/report-style.md');fs.renameSync(p,p+'.hidden');try{run('reject-missing-required-doc',false,'Missing required document');}finally{fs.renameSync(p+'.hidden',p);}
 const ctx=vm.createContext({URL});vm.runInContext(fs.readFileSync(path.join(root,'test/stable/src/worklog-rich.js'),'utf8'),ctx);const R=ctx.WorklogRich;
 for(const [name,body]of [['default-format','1. 模块验证：完成合成样本检查，通过率 94.74%（18/19）。\n2. 结果归档：保存对照结果，全量回归待开展。'],['concise-format','1. 模块验证：完成合成样本检查，通过率 94.74%（18/19）。']]){const rich=R.fromText(body,true);assert.ok(R.valid(rich,body));assert.equal(R.plain(rich),body);assert.ok(rich.blocks.every(b=>b.runs[0].bold===true));assert.ok(R.html(body,rich).includes('<strong>模块验证</strong>'));report.checks.push({name,passed:true,scope:'Existing pure rich-text conversion, not browser visual verification'});}
 report.status='passed';report.total=report.checks.length;fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
