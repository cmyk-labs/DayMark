// Maintenance-only layout selection and stable reads; never writes business data.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {LAYOUTS}=require('../src/worklog-monthly.js');
const projectRoot=path.resolve(__dirname,'../../..');
function resolveDataDirectory({root=projectRoot,override=process.env.WORKLOG_DATA_DIR}={}){
 if(override)return path.resolve(override);
 const found=['daymark-data','工作记录系统'].map(n=>path.join(root,n)).filter(p=>fs.existsSync(p));
 if(found.length!==1)throw Error('Missing or ambiguous data roots; specify one verified WORKLOG_DATA_DIR');
 return found[0];
}
function detectLayout(dir){
 const stat=fs.lstatSync(dir);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Expected a real data directory');
 const found=Object.values(LAYOUTS).filter(l=>fs.existsSync(path.join(dir,l.manifest)));
 if(found.length!==1)throw Error('Missing or ambiguous storage manifests');
 const layout=found[0],other=Object.values(LAYOUTS).find(l=>l.id!==layout.id);
 for(const key of ['months','objects','history','inbox','receipts']){
  if(fs.existsSync(path.join(dir,other[key])))throw Error('Opposite-layout entry: '+other[key]);
  const entry=path.join(dir,layout[key]);if(fs.existsSync(entry)){const s=fs.lstatSync(entry);if(!s.isDirectory()||s.isSymbolicLink())throw Error('Invalid protocol directory: '+layout[key]);}
 }
 return layout;
}
function readFileInside(dir,relative){
 const parts=relative.split('/');if(parts.some(p=>!p||p==='.'||p==='..'||/[\\:]/.test(p)))throw Error('Unsafe storage path');
 let file=dir;for(const p of parts){file=path.join(file,p);if(fs.lstatSync(file).isSymbolicLink())throw Error('Symbolic storage entries are unsupported');}
 return fs.readFileSync(file);
}
function openStorage(options={}){
 const dir=resolveDataDirectory(options),layout=detectLayout(dir),bytes=readFileInside(dir,layout.manifest),text=bytes.toString('utf8'),manifest=JSON.parse(text);
 if(manifest.format!==2||typeof manifest.datasetId!=='string'||manifest.metadata?.datasetId!==manifest.datasetId||!Number.isInteger(manifest.revision))throw Error('Invalid manifest identity or revision');
 function readReference(ref,kind){
  if(!ref||typeof ref.path!=='string'||!/^[a-f0-9]{64}$/.test(ref.sha256||''))throw Error('Invalid reference');
  const parts=ref.path.split('/'),name=parts.at(-1);if(!/^[a-zA-Z0-9_.-]+\.json$/.test(name)||name.startsWith('.'))throw Error('Unsafe reference');
  const valid=kind==='months'?parts.length===3&&parts[0]===layout.months&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(parts[1]):kind==='objects'&&parts.length===2&&parts[0]===layout.objects;
  if(!valid)throw Error('Reference does not belong to the active layout');
  const raw=readFileInside(dir,ref.path);if(crypto.createHash('sha256').update(raw).digest('hex')!==ref.sha256)throw Error('Reference checksum mismatch: '+ref.path);
  return JSON.parse(raw.toString('utf8'));
 }
 function assertStable(){if(resolveDataDirectory(options)!==dir||detectLayout(dir).id!==layout.id||!readFileInside(dir,layout.manifest).equals(bytes))throw Error('Manifest or layout changed during publication; reread and retry');}
 return Object.freeze({dir,layout,text,manifest,readReference,assertStable});
}
module.exports={resolveDataDirectory,detectLayout,openStorage};
