// Bundle the installed, pinned packages. All executable code stays inside the extension.
import {createRequire} from 'node:module';
import {readFileSync as read, writeFileSync as write, mkdirSync, cpSync, existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
const req=createRequire(import.meta.url), output='extension/vendor/';
mkdirSync(output+'licenses',{recursive:true});
const ids=new Map(), factories=[];
function visit(path){
  if(ids.has(path))return ids.get(path);
  const id=ids.size;
  ids.set(path,id);
  const source=read(path,'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm,'');
  const js=path.endsWith('.json')?'module.exports='+source:source.replace(/\brequire\((['"])([^'"]+)\1\)/g,(_,quote,spec)=>{
    const dest=createRequire(path).resolve(spec);
    return 'load('+visit(dest)+')';
  });
  factories[id]='(module,exports,load)=>{\n'+js+'\n}';
  return id;
}
visit(req.resolve('pdf-lib'));
write(output+'pdf-lib.js','/* pdf-lib and dependencies, see licenses/ */\n(()=>{const factories=['+factories.join(',\n')+'],cache={}; function load(i){if(!cache[i]){const m=cache[i]={exports:{}};factories[i](m,m.exports,load)}return cache[i].exports}globalThis.PDFLib=load(0)})();\n');
const roots={};
for(const name of ['pdf-lib','tslib','pako','@pdf-lib/upng','@pdf-lib/standard-fonts','pdfjs-dist','tesseract.js','tesseract.js-core']){
  let dir=dirname(req.resolve(name));
  while(!existsSync(join(dir,'package.json'))||JSON.parse(read(join(dir,'package.json'))).name!==name){
    if(dir===dirname(dir))throw Error(name);
    dir=dirname(dir);
  }
  roots[name]=dir;
  for(const file of ['LICENSE','LICENSE.txt','LICENSE.md'])if(existsSync(join(dir,file)))cpSync(join(dir,file),output+'licenses/'+name.replace('/','-')+'.txt');
}
function copy(name,items){
  for(const item of items)cpSync(join(roots[name],item),output+item.split('/').pop(),{recursive:true});
}
copy('pdfjs-dist',['build/pdf.min.mjs','build/pdf.worker.min.mjs','cmaps','standard_fonts','wasm','iccs']);
copy('tesseract.js',['dist/worker.min.js','dist/tesseract.min.js','dist/worker.min.js.LICENSE.txt','dist/tesseract.min.js.LICENSE.txt']);
copy('tesseract.js-core',['tesseract-core-lstm.js','tesseract-core-lstm.wasm']);
console.log('Packaged PDF, preview and local OCR engines.');

import {createHash} from 'node:crypto';
const models={
  eng:'7D4322BD2A7749724879683FC3912CB542F19906C83BCC1A52132556427170B2',
  ell:'4FBA8A0B461038D51F1C20D043D4F2AC38C4E778F1B90830847F7BD8FA3BA726',
  chi_sim:'A5FCB6F0DB1E1D6D8522F39DB4E848F05984669172E584E8D76B6B3141E1F730'
};
const modelBase='https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/';
for(const [lang,hash] of Object.entries(models)){
  const file=lang+'.traineddata';
  let data;
  if(existsSync(output+file))data=read(output+file);
  else{
    const response=await fetch(modelBase+file);
    if(!response.ok)throw Error('Model '+file+' HTTP '+response.status);
    data=new Uint8Array(await response.arrayBuffer());
  }
  if(createHash('sha256').update(data).digest('hex').toUpperCase()!==hash)throw Error('Unexpected OCR data '+file);
  write(output+file,data);
}
write(output+'licenses/models.txt','Tesseract tessdata_fast eng, ell, chi_sim. Apache 2.0 (see tesseract.js-core.txt). Source: '+modelBase+'\n');
