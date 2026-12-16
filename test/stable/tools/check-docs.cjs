// Offline documentation and repository boundary checks. Never reads USER.md contents or business data.
// Usage: node test/stable/tools/check-docs.cjs [isolated-document-root]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'../../..');
const publicDocs=['README.md','README.zh-CN.md','AGENTS.md','USER.example.md','assets/README.md','licenses/README.md','docs/quickstart.md','docs/report-style.md','docs/ai-workflow.md','docs/storage.md','docs/development.md','docs/testing.md','test/stable/README.md','test/stable/fixtures/README.md','test/stable/fixtures/legacy-coverage.md'];
const releaseDir=path.join(root,'docs/releases');
if(fs.existsSync(releaseDir)){
 for(const entry of fs.readdirSync(releaseDir,{withFileTypes:true})){
  assert.ok(entry.isFile()&&/^v\d+\.\d+\.\d+\.md$/.test(entry.name),'Unexpected release document');
  publicDocs.push('docs/releases/'+entry.name);
 }
}
for(const meta of ['LICENSE','package.json'])assert.ok(fs.existsSync(path.join(root,meta)),'Missing required open-source file: '+meta);
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
assert.equal(pkg.license,'MIT','package.json license must match MIT LICENSE');
const text=Object.fromEntries(publicDocs.map(p=>{assert.ok(fs.existsSync(path.join(root,p)),'Missing required document: '+p);return [p,fs.readFileSync(path.join(root,p),'utf8')];}));
const extraPatterns=process.env.WORKLOG_PRIVATE_PATTERNS?new RegExp(process.env.WORKLOG_PRIVATE_PATTERNS,'i'):null;
const localPathPattern=/(?:[A-Z]:[\\/](?:Users|Work|Program Files)[\\/]|\/Users\/[a-zA-Z0-9._-]+\/|\/home\/[a-zA-Z0-9._-]+\/|WindowsApps[\\/])/i;
let links=0,commands=0;
function checkRelRef(file,href){
 if(!href||/^(?:https?:|mailto:|#|data:)/.test(href))return;
 const target=decodeURIComponent(href.split('#')[0].split('?')[0]);if(!target)return;
 const absolute=path.resolve(root,path.dirname(file),target);
 const rel=path.relative(root,absolute);assert.ok(!rel.startsWith('..')&&!path.isAbsolute(rel),'Link escapes project: '+file);
 assert.notEqual(path.basename(absolute),'USER.md','Optional private profile must not be a required link: '+file);
 assert.ok(fs.existsSync(absolute),'Broken relative link in '+file+': '+href);
 if(absolute.endsWith('.svg')){
  const svg=fs.readFileSync(absolute,'utf8');
  assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/.test(svg),'Invalid UTF-8 or XML control char in SVG: '+href);
 }
 links++;
}
for(const [file,body]of Object.entries(text)){
 const isReadme=file==='README.md'||file==='README.zh-CN.md';
 assert.ok((file.startsWith('docs/releases/')&&body.startsWith('## 简体中文'))||body.startsWith('# ')||(isReadme&&(body.startsWith('<p align="center">')||/^<h1 align="center">[\s\S]*?\S[\s\S]*?<\/h1>/.test(body))&&/^##\s+/m.test(body)),'Missing document heading: '+file);
 assert.ok(!localPathPattern.test(body),'Local machine path in public document: '+file);
 if(extraPatterns)assert.ok(!extraPatterns.test(body),'Custom private pattern matched in public document: '+file);
 for(const match of body.matchAll(/\[[^\]\n]+\]\(([^)\n]+)\)/g))checkRelRef(file,match[1]);
 for(const match of body.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g))checkRelRef(file,match[1]);
 for(const m of body.matchAll(/(?:^|\x60)npm (?:run ([a-zA-Z0-9:_-]+)|test\b)/gm)){
  const name=m[1]||'test';
  assert.ok(Object.hasOwn(pkg.scripts,name),'Missing npm script in '+file+': '+name);
  commands++;
 }
 for(const m of body.matchAll(/^node (test\/[a-zA-Z0-9_./-]+\.cjs)(?:\s|$)/gm)){assert.ok(fs.existsSync(path.join(root,m[1])),'Missing command target in '+file+': '+m[1]);commands++;}
}
const required={
 'AGENTS.md':['严禁数据泄露','docs/report-style.md','docs/ai-workflow.md','docs/storage.md','docs/development.md','docs/testing.md','USER.md','不存在时直接使用默认风格','有效授权','当前任务边界','已正式保存','SHA-256','三方合并','inbox/',/(?:禁止|禁用|不得)[^。\n]*git add -f/,'npm run check:docs'],
 'USER.example.md':['日报风格覆盖','项目与证据位置','AI 工具与会话来源','访问与操作授权','未授权','逐次确认','不视为新增授权'],
 'docs/report-style.md':['事项—动作—结果','加粗事项标题','不强求统一字数','相邻条目明确分工','XX.XX%（x/x）','必要的专业术语','理论估算／尚未实测'],
 'docs/ai-workflow.md':['未经我确认','跨日会话','原描述／修改／补充','rowId','beforeRows','pending','skipped','applied','正式正文','SHA-256','不修改HTML程序代码'],
 'docs/storage.md':['SHA-256','完整业务目录','三方合并','不可变','跨午夜','整数秒累计','人工设定的项目边界','audit-storage.cjs'],
 'docs/development.md':['build-rich.cjs','build-monthly.cjs','build-i18n.cjs','build-about.cjs','--check','白名单',/不(?:会|能)自动解绑已被/],
 'docs/testing.md':['npm test -- storage','专用 Chrome','npm test -- offline','独占租约','禁止盲目删锁','等效覆盖','AI 补日报流程验收','人工审阅','不存在 `USER.md`'],
 'docs/quickstart.md':['不需要 Node.js','访问与操作授权','USER.md','不会自动配置 AI 客户端'],
};
let clauses=0;for(const [file,needles]of Object.entries(required))for(const n of needles){assert.ok(n instanceof RegExp?n.test(text[file]):text[file].includes(n),'Required safety/routing clause missing in '+file+': '+n);clauses++;}
for(const file of publicDocs.filter(p=>p!=='docs/testing.md'))assert.ok(!/(?:node test\/stable\/tools\/test-browser-server\.cjs |npm run browser:)(?:start|status|stop)/.test(text[file]),'Duplicated browser lifecycle commands: '+file);
assert.ok(fs.existsSync(path.join(root,'.gitignore')),'Missing .gitignore');
const deny=['USER.md','工作记录系统/系统.json','备份/example.json','daymark-data/manifest.json','backups/example.json','DayMark开源方案.md','dist-demo/index.html','SHA256SUMS.txt','node_modules/playwright/index.js','test/日报-2030-01-15-已确认.json','test/日报复核-example/evidence.json','test/temp/example/artifacts/result.json','test/temp/.browser-runtime/instance.json','test/temp/reviews/approved/sample.json','test/temp/reports/result.md','local/reports/old.txt','.env','.idea/workspace.xml'];
const allow=['DayMark.html','LICENSE','package.json',...publicDocs,'.gitignore','.gitattributes','.github/workflows/ci.yml','.github/workflows/pages.yml','.github/workflows/release.yml','assets/readme/hero.svg','assets/readme/hero-dark.svg','assets/screenshots/work-en-light.png','test/stable/tools/check-docs.cjs','test/stable/src/worklog-rich.js'];
const testEntries=fs.readdirSync(path.join(root,'test')).sort();
assert.ok(testEntries.includes('stable')&&testEntries.every(n=>n==='stable'||n==='temp'),'test must contain only stable and temp');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'worklog-docs-ignore-'));
try{
 execFileSync('git',['-c','init.templateDir=','init','--quiet',temp],{stdio:'pipe'});
 const args=['-c','core.quotePath=false','--git-dir='+path.join(temp,'.git'),'--work-tree='+root,'check-ignore','--no-index','--stdin'];
 const output=execFileSync('git',args,{cwd:root,input:[...deny,...allow].join('\n')+'\n',encoding:'utf8',stdio:['pipe','pipe','pipe']});
 const ignored=new Set(output.trim().split(/\r?\n/));for(const p of deny)assert.ok(ignored.has(p),'Private file not ignored: '+p);for(const p of allow)assert.ok(!ignored.has(p),'Public file incorrectly ignored: '+p);
}finally{fs.rmSync(temp,{recursive:true,force:true});}
console.log(JSON.stringify({status:'passed',publicDocuments:publicDocs.length,relativeLinks:links,commandTargets:commands,requiredClauses:clauses,ignoreCases:deny.length+allow.length,privateProfilePresent:fs.existsSync(path.join(root,'USER.md')),profileContentRead:false,browserStarted:false,businessFilesReadOrWritten:false,scope:'Static documentation, open-source metadata and Git ignore checks; not an AI factual review or browser test'},null,2));
