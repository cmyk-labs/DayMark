const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'../../..'),file=process.env.WORKLOG_BUILD_HTML?path.resolve(root,process.env.WORKLOG_BUILD_HTML):require('./paths.cjs').applicationPath({source:''});const before=fs.readFileSync(file,'utf8');let html=before;
const engine=fs.readFileSync(path.join(root,'test/stable/src/worklog-monthly.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'test/stable/src/worklog-sync.js'),'utf8');const controller=fs.readFileSync(path.join(root,'test/stable/src/worklog-monthly-controller.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'test/stable/src/worklog-sync-controller.js'),'utf8');
const block='<!-- MONTHLY_ENGINE_START --><script>\n'+engine+'\n</script><!-- MONTHLY_ENGINE_END -->';
if(html.includes('<!-- MONTHLY_ENGINE_START -->'))html=html.replace(/<!-- MONTHLY_ENGINE_START -->[\s\S]*?<!-- MONTHLY_ENGINE_END -->/,()=>block);else html=html.replace('</script><script>(async function(){','</script>'+block+'<script>(async function(){');
const assistant=fs.readFileSync(path.join(root,'test/stable/src/worklog-assistant.js'),'utf8');
const css=fs.readFileSync(path.join(root,'test/stable/src/worklog-assistant.css'),'utf8');
const style='<style id="assistant-css">\n'+css+'\n</style>';
html=html.includes('<style id="assistant-css">')?html.replace(/<style id="assistant-css">[\s\S]*?<\/style>/,()=>style):html.replace('</head>',()=>style+'\n</head>');
const integration='/* MONTHLY_CONTROLLER_START */\n'+controller+'\n'+assistant+'\n/* MONTHLY_CONTROLLER_END */';
if(html.includes('/* MONTHLY_CONTROLLER_START */'))html=html.replace(/\/\* MONTHLY_CONTROLLER_START \*\/[\s\S]*?\/\* MONTHLY_CONTROLLER_END \*\//,()=>integration);else html=html.replace('await bootFiles();',()=>integration+'\nawait bootFiles();');
if(process.argv.includes('--check')){assert.equal(html,before,'Monthly/sync module differs from source; run build-monthly.cjs');console.log('Monthly/sync module matches embedded source.');}
else{fs.writeFileSync(file,html);console.log('Embedded monthly engine and controller; single HTML has no runtime imports.');}
