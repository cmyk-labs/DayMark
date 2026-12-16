'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const target=process.env.WORKLOG_BUILD_HTML||require('./paths.cjs').applicationPath({source:''});
let source=fs.readFileSync(target,'utf8'),out=source;
for(const [tag,ext,anchor] of [['script','js','<script id="worklog-about-module">'],['style','css','<style id="worklog-about-style">']]){
 const code=fs.readFileSync(require.resolve('../src/worklog-update.'+ext),'utf8');
 assert.ok(!code.includes('</'+tag));
 const start='<'+tag+' id="daymark-update-'+ext+'">',section=start+'\n'+code+'\n</'+tag+'>';
 const count=out.split(start).length-1;
 assert.ok(count<=1&&out.includes(anchor));
 out=count?out.replace(new RegExp(start+'[\\s\\S]*?</'+tag+'>'),()=>section):out.replace(anchor,()=>section+'\n'+anchor);
}
if(process.argv.includes('--check'))assert.ok(source===out,'Run npm run build to update embedded updater');
else fs.writeFileSync(target,out);
