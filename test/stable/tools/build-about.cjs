// Build-time only. The distributed HTML does not read files from test/.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),target=process.env.WORKLOG_BUILD_HTML?path.resolve(root,process.env.WORKLOG_BUILD_HTML):require('./paths.cjs').applicationPath({source:''});
const js=fs.readFileSync(path.join(root,'test/stable/src/worklog-about.js'),'utf8'),css=fs.readFileSync(path.join(root,'test/stable/src/worklog-about.css'),'utf8');
assert.ok(!/<\/script/i.test(js));assert.ok(!/<\/style/i.test(css));const before=fs.readFileSync(target,'utf8');let after=before;
for(const [tag,id,body,anchor,side]of [['style','worklog-about-style',css,'</style>','after'],['script','worklog-about-module',js,'<script id="worklog-rich-module">','before']]){
 const start='<'+tag+' id="'+id+'">',block=start+'\n'+body+'\n</'+tag+'>',count=after.split(start).length-1;assert.ok(count<=1,'Duplicate '+id);
 if(count)after=after.replace(new RegExp('<'+tag+' id="'+id+'">[\\s\\S]*?<\\/'+tag+'>'),()=>block);
 else{assert.ok(after.includes(anchor),'Missing build anchor');after=after.replace(anchor,()=>side==='after'?anchor+'\n'+block:block+'\n'+anchor);}
}
if(process.argv.includes('--check')){assert.equal(after,before,'About module differs from source; run build-about.cjs');console.log('About module matches embedded source.');}
else{fs.writeFileSync(target,after,'utf8');console.log('Built embedded about decoration module.');}
