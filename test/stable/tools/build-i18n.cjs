// Embed the presentation module without external runtime dependencies.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),target=process.env.WORKLOG_BUILD_HTML?path.resolve(root,process.env.WORKLOG_BUILD_HTML):require('./paths.cjs').applicationPath({source:''}),source=fs.readFileSync(path.join(root,'test/stable/src/worklog-i18n.js'),'utf8');
assert.ok(!/<\/script/i.test(source),'Embedded source must not contain a closing script tag');
const I=require('../src/worklog-i18n.js'),packDir=path.join(root,'test/stable/src/i18n');
const packs=fs.existsSync(packDir)?fs.readdirSync(packDir).filter(n=>n.endsWith('.json')).sort().map(name=>{const pack=JSON.parse(fs.readFileSync(path.join(packDir,name),'utf8'));I.register(pack);return pack;}):[];
const registrations=packs.map(pack=>'\nWorklogI18n.register('+JSON.stringify(pack).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+');').join('');
const before=fs.readFileSync(target,'utf8'),tag='<script id="worklog-i18n-module">',script=tag+'\n'+source+registrations+'\n</script>',matches=before.match(/<script id="worklog-i18n-module">/g)||[];assert.ok(matches.length<=1,'Duplicate language module');
let after;if(matches.length)after=before.replace(/<script id="worklog-i18n-module">[\s\S]*?<\/script>/,()=>script);else{const anchor='<script id="worklog-rich-module">';assert.equal(before.split(anchor).length,2,'Expected one module insertion anchor');after=before.replace(anchor,()=>script+'\n'+anchor);}
const ui=fs.readFileSync(path.join(root,'test/stable/src/worklog-language-ui.js'),'utf8');assert.ok(!/<\/script/i.test(ui),'Language UI source must not contain a closing script tag');const uiTag='<script id="worklog-language-ui-module">',uiBlock=uiTag+'\n'+ui+'\n</script>';
assert.ok((after.match(/<script id="worklog-language-ui-module">/g)||[]).length<=1,'Duplicate language UI module');
if(after.includes(uiTag))after=after.replace(/<script id="worklog-language-ui-module">[\s\S]*?<\/script>/,()=>uiBlock);else after=after.replace('<script id="worklog-rich-module">',()=>uiBlock+'\n<script id="worklog-rich-module">');
// The help document, navigation and styles are also available offline.
for(const [tag,ext,anchor] of [['script','js',uiTag],['style','css','<style id="worklog-about-style">']]){
 const code=fs.readFileSync(require.resolve('../src/worklog-help.'+ext),'utf8');
 const start='<'+tag+' id="worklog-help-'+ext+'">',block=start+'\n'+code+'\n</'+tag+'>';
 assert.ok(!code.includes('</'+tag)&&after.split(start).length<=2&&after.includes(anchor));
 after=after.includes(start)?after.replace(new RegExp(start+'[\\s\\S]*?</'+tag+'>'),()=>block):after.replace(anchor,()=>block+'\n'+anchor);
}
if(process.argv.includes('--check')){assert.equal(after,before,'Language module differs from source; run build-i18n.cjs');console.log('Language module matches embedded source.');}else{fs.writeFileSync(target,after,'utf8');console.log('Built embedded presentation language module.');}
