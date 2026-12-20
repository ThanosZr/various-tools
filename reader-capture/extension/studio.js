import * as pdfjs from './vendor/pdf.min.mjs';
import {indices,geometry,combine} from './lib/layout.js';
import {safeName} from './lib/geometry.js';
import {save,take} from './lib/jobs.js';
const $=id=>document.getElementById(id),lib=globalThis.PDFLib;
const asset=name=>new URL('vendor/'+name,location.href).href;
pdfjs.GlobalWorkerOptions.workerSrc=asset('pdf.worker.min.mjs');
const docs=[],views=[],names=[],past=[],future=[];
let items=[],pos=0,epoch=0,drag=null,working=false,stop=false,renderTask,dirty=false;
const current=()=>items[pos],fields=[0,1,2,3].map(i=>$('c'+i));
const clean=()=>[0,0,0,0],fmt=x=>Number(x.toFixed(1));
function info(msg,error=false){$('status').textContent=msg;$('status').classList.toggle('error',error)}
function failure(e){info(e.message||String(e),true)}
function snapshot(){return {pos,items:structuredClone(items)}}
function change(mutator){
  if(working||!items.length)return;
  const before=snapshot();
  try{
    mutator();
    if(!items.length||items.length>5000)throw Error('Κράτησε από 1 έως 5000 σελίδες.');
    past.push(before);if(past.length>30)past.shift();future.length=0;dirty=true;
    pos=Math.max(0,Math.min(pos,items.length-1));update();
  }catch(e){({pos,items}=before);failure(e)}
}
function reverse(from,to){
  if(!from.length||working)return;
  to.push(snapshot());({pos,items}=from.pop());dirty=true;update();
}
function group(){
  const scope=$('scope').value;
  const ix=scope==='one'?[pos]:indices(scope==='range'?$('range').value:'',items.length).filter(i=>scope==='odd'?i%2===0:scope==='even'?i%2===1:true);
  if(!ix.length||(scope==='range'&&!$('range').value.trim()))throw Error('Διάλεξε σελίδες.');
  return ix;
}
function apply(op){
  change(()=>{for(const i of new Set(group())){
    const item=items[i];op(item);geometry(docs[item.src].getPage(item.index),item);
  }});
}
async function busy(fn){
  if(working)return;
  working=true;stop=false;
  document.querySelectorAll('button,input,select').forEach(e=>e.disabled=e.id!=='stop');
  try{await fn()}catch(e){failure(e)}
  finally{working=false;$('stop').hidden=true;document.querySelectorAll('button,input,select').forEach(e=>e.disabled=false);controls()}
}
function controls(){
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
  $('prev').disabled=$('up').disabled=pos<=0;
  $('next').disabled=$('down').disabled=pos>=items.length-1;
  $('export').disabled=$('ocr').disabled=!items.length;
}
async function add(files){
  if(!files.length)return;
  await busy(async()=>{
    const staged=[];
    try{
      for(const {blob,name} of files){
        info('Άνοιγμα · '+name);
        const data=new Uint8Array(await blob.arrayBuffer());
        const doc=await lib.PDFDocument.load(data,{updateMetadata:false});
        const view=await pdfjs.getDocument({data:data.slice(),isEvalSupported:false,cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),wasmUrl:asset('wasm/'),iccUrl:asset('iccs/')}).promise;
        if(!doc.getPageCount()||view.numPages!==doc.getPageCount())throw Error('Ασυμφωνία πλήθους σελίδων.');
        staged.push({doc,view,name});
      }
    }catch(e){
      for(const s of staged)await s.view.destroy();
      throw Error(/encrypt|password/i.test(e.message)?'Κλειδωμένο PDF. Άνοιξε ένα διαθέσιμο αρχείο χωρίς κωδικό.':'Αδυναμία ανάγνωσης PDF · '+e.message);
    }
    if(items.length){past.push(snapshot());future.length=0;dirty=true}
    else $('name').value=staged[0].name.replace(/\.pdf$/i,'');
    if(staged.length>1)dirty=true;
    pos=items.length;
    for(const {doc,view,name} of staged){
      const src=docs.length;docs.push(doc);views.push(view);names.push(name);
      for(let index=0;index<doc.getPageCount();index++)items.push({src,index,crop:clean(),mm:0,turn:0});
    }
    update();
  });
}
function move(src,dst){
  if(!items[src]||!items[dst]||src===dst)return;
  change(()=>{items.splice(dst,0,items.splice(src,1)[0]);pos=dst});
}
function update(){
  $('empty').hidden=!!items.length;$('sheet').hidden=!items.length;$('count').textContent=items.length;
  $('list').replaceChildren(...items.map((it,i)=>{
    const b=document.createElement('button');b.draggable=true;b.className=i===pos?'active':'';
    b.textContent=(i+1)+' · σελ. '+(it.index+1)+(it.mm?' · '+it.mm+' mm':'')+(it.crop.some(Boolean)?' ✂':'');
    const small=document.createElement('small');small.textContent=names[it.src];b.append(small);
    b.title=names[it.src];b.onclick=()=>go(i);
    b.ondragstart=e=>e.dataTransfer.setData('text/rc-index',String(i));
    b.ondragover=e=>e.preventDefault();
    b.ondrop=e=>{const s=e.dataTransfer.getData('text/rc-index');if(s!==''){e.preventDefault();e.stopPropagation();move(Number(s),i)}};
    return b;
  }));
  document.querySelector('#list .active')?.scrollIntoView({block:'nearest'});
  controls();const it=current();if(!it)return;
  $('height').value=it.mm||'';fields.forEach((f,i)=>f.value=it.crop[i]);
  $('pos').textContent=(pos+1)+' / '+items.length;
  preview().catch(failure);
}
function go(i){if(items[i]&&!working){pos=i;update()}}
function paint(crop){
  const [t,r,b,l]=crop,box=$('cropRect');
  box.hidden=!crop.some(Boolean);box.style.inset=t+'% '+r+'% '+b+'% '+l+'%';
}
async function preview(){
  const it=current();if(!it)return;
  const n=++epoch;renderTask?.cancel();
  const p=await views[it.src].getPage(it.index+1);if(n!==epoch)return;
  const geo=geometry(docs[it.src].getPage(it.index),it);
  const rotate=geo.angle,v=p.getViewport({scale:1,rotation:rotate}),area=$('area');
  const fit=(area.clientWidth-48)/v.width,zoom=$('zoom').value;
  const scale=Math.max(.04,zoom==='fit'?Math.min(fit,(area.clientHeight-48)/v.height):zoom==='width'?fit:Number(zoom));
  const vp=p.getViewport({scale:scale*Math.min(2,devicePixelRatio,4096/(Math.max(v.width,v.height)*scale)),rotation:rotate});
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
  canvas.style.width=Math.round(v.width*scale)+'px';canvas.style.height=Math.round(v.height*scale)+'px';canvas.id='canvas';
  renderTask=p.render({canvasContext:canvas.getContext('2d'),viewport:vp});
  try{await renderTask.promise}catch(e){if(e.name==='RenderingCancelledException')return;throw e}
  if(n!==epoch)return;
  $('canvas').replaceWith(canvas);paint(it.crop);
  const dims=rotate%180?[geo.height,geo.width]:[geo.width,geo.height];
  $('size').textContent=dims.map(x=>fmt(x*25.4/72)).join(' × ')+' mm';
  const content=await p.getTextContent();
  if(n===epoch&&!working)info((content.items.some(x=>x.str?.trim())?'Υπάρχει επίπεδο κειμένου':'Δεν ανιχνεύθηκε κείμενο')+' · '+names[it.src]+' · '+$('size').textContent);
}
function draw(e){
  const r=$('sheet').getBoundingClientRect();
  return [Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)),Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100))];
}
$('sheet').onpointerdown=e=>{if(working||e.button!==0)return;drag=draw(e);$('sheet').setPointerCapture(e.pointerId)};
$('sheet').onpointermove=e=>{
  if(!drag)return;
  const [x,y]=draw(e),[a,b]=drag;
  if(Math.abs(x-a)<1||Math.abs(y-b)<1)return;
  const crop=[Math.min(y,b),100-Math.max(x,a),100-Math.max(y,b),Math.min(x,a)].map(fmt);
  fields.forEach((f,i)=>f.value=crop[i]);paint(crop);
  info('Προεπισκόπηση περικοπής · πάτησε Εφαρμογή για την επιλεγμένη ομάδα.');
};
$('sheet').onpointercancel=$('sheet').onpointerup=()=>{drag=null};
fields.forEach(f=>f.oninput=()=>paint(fields.map(e=>Number(e.value))));
$('scope').onchange=()=>{$('range').hidden=$('scope').value!=='range'};
$('crop').onclick=()=>apply(it=>it.crop=fields.map(f=>Number(f.value)));
$('resetCrop').onclick=()=>apply(it=>it.crop=clean());
$('applyHeight').onclick=()=>apply(it=>{
  const v=Number($('height').value);
  if($('height').value!==''&&(v<5||v>3000))throw Error('Ύψος από 5 έως 3000 mm.');
  it.mm=v;
});
for(const button of document.querySelectorAll('[data-mm]'))button.onclick=()=>{$('height').value=button.dataset.mm;$('applyHeight').click()};
$('turn').onclick=()=>apply(it=>{it.turn=(it.turn+90)%360;it.crop.unshift(it.crop.pop())});
$('keep').onclick=()=>change(()=>{items=group().map(i=>structuredClone(items[i]));pos=0});
$('remove').onclick=()=>change(()=>{const remove=new Set(group());items=items.filter((it,i)=>!remove.has(i))});
$('duplicate').onclick=()=>change(()=>{const selected=group();items.splice(Math.max(...selected)+1,0,...selected.map(i=>structuredClone(items[i])))});
$('undo').onclick=()=>reverse(past,future);$('redo').onclick=()=>reverse(future,past);
$('up').onclick=()=>move(pos,pos-1);$('down').onclick=()=>move(pos,pos+1);
$('next').onclick=()=>go(pos+1);$('prev').onclick=()=>go(pos-1);
$('zoom').onchange=()=>preview().catch(failure);
let resize;window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>preview().catch(failure),180)};
$('empty').onclick=$('add').onclick=()=>$('files').click();
function openFiles(list){return add(Array.from(list,blob=>({blob,name:blob.name})))}
$('files').onchange=e=>{openFiles(e.target.files);e.target.value=''};
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();openFiles(e.dataTransfer.files)};
document.onkeydown=e=>{
  if(working||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
  else if(e.key==='ArrowRight')go(pos+1);else if(e.key==='ArrowLeft')go(pos-1);
};
const title=()=>safeName($('name').value.replace(/\.pdf$/i,''));
$('export').onclick=()=>busy(async()=>{
  info('Δημιουργία PDF…');
  const bytes=await combine(docs,items,lib,title());
  await save(new Blob([bytes],{type:'application/pdf'}),title()+'.pdf');
  dirty=false;info('PDF · '+items.length+' σελίδες · '+(bytes.length<1048576?Math.ceil(bytes.length/1024)+' KB':fmt(bytes.length/1048576)+' MB'));
});
$('stop').onclick=()=>{stop=true;info('Διακοπή μετά την τρέχουσα σελίδα…')};
$('ocr').onclick=()=>busy(async()=>{
  const selected=group();$('stop').hidden=false;let worker;
  info('Προετοιμασία αναγνώρισης κειμένου…');
  try{
    if(!globalThis.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=asset('tesseract.min.js');s.onload=ok;s.onerror=no;document.head.append(s)});
    worker=await Tesseract.createWorker($('lang').value,1,{workerPath:asset('worker.min.js'),workerBlobURL:false,corePath:asset('tesseract-core-lstm.js'),langPath:asset('').replace(/\/$/,''),gzip:false,cacheMethod:'none',errorHandler:e=>console.warn(e)});
    const dst=await lib.PDFDocument.create();
    for(const [j,i] of selected.entries()){
      if(stop)return;
      info('Αναγνώριση κειμένου · '+(j+1)+' / '+selected.length);
      const data=await combine(docs,[items[i]],lib,title());
      const pdf=await pdfjs.getDocument({data,isEvalSupported:false,cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),wasmUrl:asset('wasm/')}).promise;
      const p=await pdf.getPage(1),base=p.getViewport({scale:1});
      const vp=p.getViewport({scale:Math.min(3,3600/Math.max(base.width,base.height))});
      const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
      await p.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;
      const result=await worker.recognize(canvas,{}, {pdf:true,text:true});
      await pdf.destroy();canvas.width=canvas.height=1;
      const [copy]=await dst.copyPages(await lib.PDFDocument.load(result.data.pdf),[0]);
      copy.scale(base.width/copy.getWidth(),base.height/copy.getHeight());dst.addPage(copy);
    }
    if(!stop){await save(new Blob([await dst.save()],{type:'application/pdf'}),title()+'-OCR.pdf');info('Ολοκληρώθηκε το OCR. Έλεγξε το κείμενο πριν το χρησιμοποιήσεις.')}
  }catch(e){throw Error('Το OCR δεν ολοκληρώθηκε. Έλεγξε ότι υπάρχουν τα τοπικά αρχεία γλωσσών. '+(e.message||e))}
  finally{await worker?.terminate();if(stop)info('Το OCR διακόπηκε.')}
});
window.onbeforeunload=e=>{if(dirty||working){e.preventDefault();e.returnValue=true}};
controls();
if(location.hash){
  const key=location.hash.slice(1);history.replaceState(null,'',location.pathname);
  take(key).then(files=>{if(!files?.length)throw Error('Η προηγούμενη μεταφορά έχει λήξει.');return add(files)}).catch(failure);
}
