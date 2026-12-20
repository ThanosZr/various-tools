import {createServer} from 'node:http';
import {mkdtemp,cp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright'),lib=require('pdf-lib');
const docs=[];
for(const word of ['FIRST VECTOR TEXT','SECOND VECTOR TEXT']){
  const doc=await lib.PDFDocument.create(),page=doc.addPage([420,600]);
  page.drawText(word,{x:65,y:370,size:20});page.drawRectangle({x:65,y:240,width:100,height:75,color:lib.rgb(.1,.4,.7)});
  docs.push(Buffer.from(await doc.save()));
}
const tmp=await mkdtemp(path.join(tmpdir(),'rc-05-')),ext=path.join(tmp,'extension');
await cp('extension',ext,{recursive:true});await mkdir('test-output',{recursive:true});
const manifest=JSON.parse(await readFile(path.join(ext,'manifest.json'),'utf8'));
manifest.host_permissions=['http://127.0.0.1/*'];
await writeFile(path.join(ext,'manifest.json'),JSON.stringify(manifest));
const server=createServer((req,res)=>{
  if(req.url.startsWith('/file')){res.setHeader('content-type','application/pdf');res.end(docs[Number(req.url.at(-1))]);return}
  res.setHeader('Content-Type','text/html;charset=utf-8');
  res.end('<!doctype html><title>Fixture</title><style>body{background:#eee}.outer_page{width:580px;height:690px;margin:12px 0 0 90px;background:white}aside{background:white;position:absolute;top:5px;left:70%;height:680px;width:25%}</style><aside class="page">RELATED ONLY</aside><main><div class="outer_page">CHAPTER ONE searchable content<br><a type="application/pdf" href="/file0">Paper A</a><a type="application/pdf" href="/file1">Paper B</a></div><div class="outer_page">CHAPTER TWO</div></main>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let ctx,studio,panel,viewer;const errors=[];
try{
  ctx=await chromium.launchPersistentContext(path.join(tmp,'profile'),{headless:true,executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging'],viewport:{width:1250,height:850}});
  ctx.setDefaultTimeout(9500);
  const cdp=await ctx.browser().newBrowserCDPSession(),{id}=await cdp.send('Extensions.loadUnpacked',{path:ext});
  ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)}));
  viewer=await ctx.newPage();await viewer.goto('http://127.0.0.1:'+server.address().port+'/');
  panel=await ctx.newPage();await panel.goto('chrome-extension://'+id+'/panel.html');await viewer.bringToFront();
  const click=async selector=>{
    await panel.waitForFunction(s=>!document.querySelector(s)?.disabled,selector);
    await panel.evaluate(s=>document.querySelector(s).click(),selector);
    await panel.waitForFunction(s=>!document.querySelector(s)?.disabled,selector);
  };
  await click('#connect');await click('#analyse');
  assert.equal(await panel.locator('.src').count(),2);
  console.log('PASS two extensionless PDF sources');
  await panel.evaluate(()=>document.querySelector('#src1').checked=true);
  const open=ctx.waitForEvent('page');await click('#nativeEdit');studio=await open;
  await studio.waitForFunction(()=>document.querySelector('#count')?.textContent==='2'&&document.querySelector('#size')?.textContent);
  await studio.getByText('297 mm',{exact:true}).click();
  await studio.waitForFunction(()=>document.querySelector('#size').textContent.includes('297 mm'));
  const box=await studio.locator('#sheet').boundingBox();
  await studio.mouse.move(box.x+box.width*.05,box.y+box.height*.06);await studio.mouse.down();
  await studio.mouse.move(box.x+box.width*.94,box.y+box.height*.93);await studio.mouse.up();await studio.click('#crop');
  await studio.click('#down');await studio.click('#undo');await studio.click('#redo');
  await studio.waitForFunction(()=>document.querySelector('#c0').value>0);
  await studio.screenshot({path:'test-output/studio.png'});
  const future=studio.waitForEvent('download');await studio.click('#export');const file=await future;
  const bytes=await readFile(await file.path());await writeFile('test-output/combined.pdf',bytes);
  const check=await lib.PDFDocument.load(bytes);
  assert.equal(check.getPageCount(),2);
  for(const p of check.getPages())assert.ok(Math.abs(p.getHeight()*25.4/72-297)<.01);
  async function extract(data){
    return studio.evaluate(async b64=>{
      const pdfjs=await import('./vendor/pdf.min.mjs');
      const doc=await pdfjs.getDocument({data:Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),isEvalSupported:false}).promise;
      const out=[];
      for(let i=1;i<=doc.numPages;i++)out.push((await(await doc.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '));
      return out;
    },data.toString('base64'));
  }
  assert.deepEqual(await extract(bytes),['SECOND VECTOR TEXT','FIRST VECTOR TEXT']);
  console.log('PASS two PDFs, reordered, 297 mm, drag crop, undo/redo, searchable text');
  studio.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,200))});
  await studio.click('summary');await studio.selectOption('#lang','ell+eng');
  const ocrDone=studio.waitForEvent('download',{timeout:45000});await studio.click('#ocr');
  const recognized=await extract(await readFile(await (await ocrDone).path()));
  console.log('OCR output',recognized);
  assert.match(recognized.join(' ').replaceAll(' ',''),/VECTOR/i);
  console.log('PASS offline OCR to searchable PDF');
  await viewer.bringToFront();await click('[data-mode=htmlMode]');
  await panel.evaluate(async()=>{const [t]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.scripting.executeScript({target:{tabId:t.id},func:()=>{window.print=()=>{document.body.dataset.printed='true'}}})});
  await click('#printHtml');await viewer.waitForFunction(()=>document.body.dataset.printed);
  const printed=await viewer.pdf({format:'A4',printBackground:true});
  await writeFile('test-output/html.pdf',printed);
  const htmlPages=await extract(printed);assert.equal(htmlPages.length,2);const printedText=htmlPages.join(' ');
  assert.match(printedText,/CHAPTER ONE/);assert.match(printedText,/CHAPTER TWO/);assert.doesNotMatch(printedText,/RELATED ONLY/);
  await viewer.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  assert.equal(await viewer.locator('style[media=print]').count(),0);
  console.log('PASS HTML print and cleanup without sidebar');
  await click('#pickHtml');await viewer.mouse.click(180,240);
  await panel.waitForFunction(()=>document.querySelector('#htmlSelection').textContent.includes('DIV'));
  await click('#printHtml');await viewer.waitForFunction(()=>!!document.querySelector('style[media=print]'));
  const partial=(await extract(await viewer.pdf({format:'A4'}))).join(' ');
  assert.match(partial,/CHAPTER ONE/);assert.doesNotMatch(partial,/CHAPTER TWO/);
  await viewer.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  console.log('PASS click-selected region');
  await click('[data-mode=captureMode]');await click('#detect');
  assert.match(await panel.locator('#bounds').textContent(),/580 × 690/);
  await viewer.evaluate(()=>document.body.insertAdjacentHTML('afterbegin','<div>本文档共88页，可试读前3页 请完成滑动验证后继续阅读</div>'));
  await click('[data-mode=pdfMode]');await click('#analyse');
  assert.match(await panel.locator('#status').textContent(),/επαλήθευση/);
  assert.equal(await panel.locator('.src').count(),0);
  await click('[data-mode=captureMode]');await click('#detect');assert.match(await panel.locator('#errorText').textContent(),/VERIFICATION/);
  console.log('PASS sidebar excluded, verification guard');
  await viewer.goto(viewer.url());
  await viewer.evaluate(async()=>{
    const blob=await(await fetch('/file0')).blob(),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='doc.pdf';a.textContent='BLOB';document.querySelector('main').replaceChildren(a);
  });
  await click('[data-mode=pdfMode]');await click('#analyse');
  const down=panel.waitForEvent('download');await click('#nativeSave');
  assert.deepEqual(await readFile(await (await down).path()),docs[0]);
  console.log('PASS original PDF blob byte for byte');
  await viewer.evaluate(()=>{
    document.querySelector('main').innerHTML='<iframe title="Viewer" src="/viewer.html?file=%2Ffile1"></iframe><button>下载此文档</button>';
  });
  await click('#analyse');
  assert.match(await panel.locator('#sources').textContent(),/PDF.js/);
  assert.equal(await panel.locator('#officialButton').isVisible(),true);await click('#officialButton');
  assert.equal(await viewer.evaluate(()=>document.querySelector('button').getAnimations().length),1);
  console.log('PASS PDF.js file and official control discovery');
  assert.deepEqual(errors,[]);
} catch(e){
  for(const p of [studio,panel])if(p)console.log(await p.locator('#status').textContent().catch(()=>'?'));
  throw e;
}finally{await ctx?.close();server.close();await rm(tmp,{recursive:true,force:true,maxRetries:3})}
