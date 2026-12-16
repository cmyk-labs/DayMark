// Report paths and rule IDs only. Never print the matching text or local terms.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..');
function git(...args){return execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:64*1024*1024})}
const deny=/(^|\/)(?:USER\.md(?:\..*)?|daymark-data|工作记录系统|test\/temp|local|\.daymark-updates|\.env(?!\.example$).*|\.ssh|\.npmrc|\.git-credentials|id_rsa|node_modules|.*\.(?:pem|key|p12|pfx|log|jsonl|har|sqlite|db|xlsx|docx|zip))($|\/)/i;
const rules=[
 ['private-key',/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
 ['token',/\b(?:gh[pousr]_|github_pat_|sk-(?:proj-|ant-)?|AIza|xox[baprs]-|glpat-|npm_)[\w-]{18,}|(?:AKIA|ASIA)[A-Z0-9]{16}|\beyJ[\w-]{14,}\.[\w-]{10,}\.[\w-]{10,}/],
 ['credential',/(?:password|passwd|api[_-]?key|auth[_-]?token|access[_-]?token|client[_-]?secret|secret|authorization)['"]?\s*[:=]\s*['"][^\s'"]{8,}['"]|Bearer\s+[a-zA-Z0-9._~+/-]{15,}|https?:\/\/[^/\s"']+:[^/\s"']+@/i],
 ['local-path',/\b[a-z]:[\\/]+(?:users|work|projects|desktop|documents|code|data)[\\/]+|\/(?:home|Users)\/[^ /]+\/|\\\\[a-z0-9-]+\\(?:Users|work)\\/i],
 ['contact',/[\w.+-]+@(?!users\.noreply\.github\.com\b|example\.(?:org|com|net)\b)[\w.-]+\.[a-z]{2,}\b|(?:^|\D)1[3-9]\d{9}(?!\d)/i]
];
function inspect(name,body,terms=[]){
 if(deny.test(name))return 'private-path';
 if(terms.some(t=>(name+'\n'+body).toLowerCase().includes(t.toLowerCase())))return 'local-term';
 for(const [key,re] of rules){
  if(re.test(body))return key;
 }
}
function check(){
 const file='local/privacy-terms.txt',termsPath=path.join(root,file);
 const staged=git('ls-files','--stage','-z').split('\0').filter(Boolean);
 if(staged.some(row=>deny.test(row.split('\t')[1])))throw Error('Private path tracked in index. Unstage it before checking.');
 if(!fs.lstatSync(path.join(root,'.gitignore')).isFile())throw Error('Missing ignore rules');
 git('check-ignore','-q','--no-index',file);
 if(fs.existsSync(termsPath)&&(!fs.lstatSync(path.dirname(termsPath)).isDirectory()||!fs.lstatSync(termsPath).isFile()))throw Error('Local privacy list must be a regular file');
 const terms=fs.existsSync(termsPath)?fs.readFileSync(termsPath,'utf8').split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#')):[];
 const errors=new Set(),files=new Set();
 function review(name,bytes){
  files.add(name);
  if(bytes.includes(0)&&!name.endsWith('.png')){errors.add('unexpected binary');return}
  const reason=inspect(name,bytes.includes(0)?'':bytes.toString('utf8'),terms);
  if(reason)errors.add(reason+' '+(reason==='local-term'?'(redacted)':name));
 }
 const changed=new Set(git('diff','--cached','--name-only','--diff-filter=ACMR','-z').split('\0'));
 for(const row of staged){
  const [head,name]=row.split('\t');
  if(!head.startsWith('100')||!head.endsWith(' 0'))throw Error('Unsupported index entry');
  if(changed.has(name))review(name,execFileSync('git',['show',':'+name],{cwd:root,maxBuffer:32*1024*1024}));
  const full=path.join(root,name);
  if(!fs.existsSync(full))continue;
  if(!fs.lstatSync(full).isFile())throw Error('Non-regular worktree entry');
  review(name,fs.readFileSync(full));
 }
 for(const name of git('ls-files','--others','--exclude-standard','-z').split('\0').filter(Boolean)){
  if(deny.test(name))throw Error('Unignored private path. Review local exclusions.');
  if(!['test/stable/','docs/','.github/workflows/'].some(prefix=>name.startsWith(prefix)))throw Error('Review unexpected untracked file before publishing.');
  const full=path.join(root,name);
  if(!fs.lstatSync(full).isFile())throw Error('Non-regular untracked entry');
  review(name,fs.readFileSync(full));
 }
 if(errors.size)throw Error('Privacy review required: '+[...errors].join(', '));
 console.log('Privacy checks passed: '+files.size+' candidate files, '+terms.length+' private terms. Review images separately.');
}
module.exports={inspect};
if(require.main===module)check();
