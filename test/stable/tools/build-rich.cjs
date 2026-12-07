const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../../..'),target=process.env.WORKLOG_BUILD_HTML?path.resolve(root,process.env.WORKLOG_BUILD_HTML):require('./paths.cjs').applicationPath({source:''});
const before=fs.readFileSync(target,'utf8');let html=before;
const js=fs.readFileSync(path.join(root,'test/stable/src/worklog-rich.js'),'utf8');
const css=fs.readFileSync(path.join(root,'test/stable/src/worklog-rich.css'),'utf8');
const script='<script id="worklog-rich-module">\n'+js+'\n</script>';
if(html.includes('<script id="worklog-rich-module">'))html=html.replace(/<script id="worklog-rich-module">[\s\S]*?<\/script>/,()=>script);
else html=html.replace("<script>(function(root){",()=>script+'\n<script>(function(root){');
const style='<style id="worklog-rich-styles">\n'+css+'\n</style>';
if(html.includes('<style id="worklog-rich-styles">'))html=html.replace(/<style id="worklog-rich-styles">[\s\S]*?<\/style>/,()=>style);
else html=html.replace('</head>',()=>style+'</head>');
if(process.argv.includes('--check')){assert.equal(html,before,'Rich module differs from source; run build-rich.cjs');console.log('Rich module matches embedded source.');}
else{fs.writeFileSync(target,html,'utf8');console.log('Built standalone rich-text module and styles.');}
