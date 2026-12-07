// Export the existing inline brand mark; no business access or browser startup.
const fs=require('node:fs'),path=require('node:path');
const P=require('./paths.cjs'),{connectTestBrowser}=require('./test-browser.cjs');
(async()=>{
 const match=P.readApplication().match(/<span class="brand-mark"><svg\b[^>]*>([\s\S]*?)<\/svg><\/span>/);
 if(!match)throw Error('Inline brand mark not found');
 const out=path.join(P.projectRoot,'assets');fs.mkdirSync(out,{recursive:true});
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 32 32" role="img" aria-labelledby="logoTitle">\n<title id="logoTitle">DayMark</title>\n'+match[1]+'\n</svg>\n';
 const browser=await connectTestBrowser();
 try{
  const page=await browser.newPage({viewport:{width:512,height:512},deviceScaleFactor:1});
  await page.route(/^https?:/,r=>r.abort());
  await page.setContent('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>html,body{margin:0;width:512px;height:512px;background:transparent}svg{display:block;width:512px;height:512px}</style></head><body>'+svg+'</body></html>');
  const png=await page.screenshot({omitBackground:true});
  if(png.readUInt32BE(16)!==512||png.readUInt32BE(20)!==512)throw Error('Unexpected PNG dimensions');
  fs.writeFileSync(path.join(out,'logo.svg'),svg);fs.writeFileSync(path.join(out,'logo-512.png'),png);
  console.log('Exported assets/logo.svg and assets/logo-512.png from the inline mark (512×512, transparent corners).');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
