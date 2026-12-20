import {createServer} from 'node:http';
import {readFile,mkdir,cp,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.cwd()]}));
const root=path.resolve('.'),output=path.join(root,'test-output');await mkdir(output,{recursive:true});
const server=createServer(async(req,res)=>{try{const file=path.resolve(root,'demo','.'+(req.url==='/'?'/viewer.html':req.url));if(!file.startsWith(path.join(root,'demo')+path.sep))throw new Error();res.setHeader('Content-Type','text/html; charset=utf-8');res.end(await readFile(file));}catch{res.statusCode=404;res.end('not found');}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
const temp=await mkdtemp(path.join(tmpdir(),'readercapture-test-')),ext=path.join(temp,'extension');await cp(path.join(root,'extension'),ext,{recursive:true});
// Test-only host access substitutes for a physical toolbar gesture. Production uses activeTab.
const manifest=JSON.parse(await readFile(path.join(ext,'manifest.json'),'utf8'));manifest.host_permissions=['<all_urls>'];await writeFile(path.join(ext,'manifest.json'),JSON.stringify(manifest));
let context;const errors=[];
try{
 context=await chromium.launchPersistentContext(path.join(temp,'profile'),{executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,ignoreDefaultArgs:['--disable-extensions'],viewport:{width:1180,height:760},deviceScaleFactor:1,args:['--disable-gpu','--force-color-profile=srgb','--enable-unsafe-extension-debugging',`--load-extension=${ext}`,'--no-sandbox']});
 if(!context.serviceWorkers().length){const cdp=await context.browser().newBrowserCDPSession();await cdp.send('Extensions.loadUnpacked',{path:ext}).catch(e=>console.log(e.message));}
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:30000});const id=new URL(worker.url()).host;
 const viewer=await context.newPage();await viewer.goto(`http://127.0.0.1:${port}/viewer.html`);
 // The painted child is absolute, with no toolbar class/role. Its transparent
 // fixed parent fills the window: the 0.2 name/position filter missed this case.
 await viewer.evaluate(()=>{const wrapper=document.createElement('div');wrapper.dataset.testObstruction='';Object.assign(wrapper.style,{position:'fixed',inset:'0',zIndex:'100',pointerEvents:'none'});const e=document.createElement('div');Object.assign(e.style,{position:'absolute',left:'0',right:'0',top:'360px',height:'34px',background:'#00ff00'});e.textContent='Persistent controls';wrapper.append(e);document.body.append(wrapper);});
 await viewer.evaluate(()=>{const e=document.createElement('div');e.dataset.testObstruction='';Object.assign(e.style,{position:'absolute',left:'0',right:'0',height:'26px',background:'#ff00ff',pointerEvents:'none',zIndex:'101'});const place=()=>e.style.top=(scrollY+520)+'px';place();document.addEventListener('scroll',place);document.body.append(e);});
 const panel=await context.newPage();panel.on('pageerror',e=>errors.push(e.message));await panel.goto(`chrome-extension://${id}/panel.html`);
 await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await chrome.storage.session.set({target:{id:tab.id,windowId:tab.windowId,url:tab.url,title:tab.title}});},viewer.url());
 await viewer.bringToFront();await panel.waitForFunction(()=>!document.getElementById('capture').disabled);
 async function click(id){await panel.evaluate(id=>document.getElementById(id).click(),id);}
 async function fill(id,value){await panel.evaluate(id=>{for(let p=document.getElementById(id).parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;},id);await panel.locator('#'+id).fill(value);}
 async function settled(){await panel.waitForFunction(()=>!document.getElementById('capture').disabled,{}, {timeout:60000});const error=await panel.locator('#errorText').textContent();assert.equal(await panel.locator('#errorDetails').isVisible(),false,error);}
 await panel.evaluate(()=>document.querySelector('[data-mode="captureMode"]').click());await fill('wait','100');await click('draw');await settled();
 const initial=await viewer.locator('.page').first().boundingBox();await viewer.mouse.move(initial.x,initial.y);await viewer.mouse.down();await viewer.mouse.move(initial.x+initial.width,748);await viewer.waitForTimeout(500);
 assert.ok(await viewer.evaluate(()=>scrollY)>0,'dragging at the edge scrolls');
 let visible=await viewer.locator('.page').first().boundingBox();if(visible.y+visible.height>730){await viewer.mouse.wheel(0,300);await viewer.waitForTimeout(150);visible=await viewer.locator('.page').first().boundingBox();}
 await viewer.mouse.move(visible.x+visible.width,visible.y+visible.height);await viewer.mouse.up();await panel.waitForFunction(()=>Number(document.getElementById('height').value)>900);
 await fill('width','660');await fill('height','940');await fill('gap','16');await click('applyGeometry');await settled();await viewer.bringToFront();
 await click('measureGap');await settled();await viewer.bringToFront();await viewer.mouse.move(500,500);await viewer.mouse.wheel(0,700);await viewer.waitForTimeout(200);console.log('After wheel:',await viewer.evaluate(()=>({scroll:scrollY,height:document.scrollingElement.scrollHeight,client:document.scrollingElement.clientHeight}))); 
 const second=await viewer.locator('.page').nth(1).boundingBox();if(second.y<80||second.y>700){await viewer.mouse.move(500,500);await viewer.mouse.wheel(0,second.y-170);await viewer.waitForTimeout(200);}
 const next=await viewer.locator('.page').nth(1).boundingBox();
 const pointInfo=await viewer.evaluate(p=>{const h=document.querySelector('[data-readercapture]'),s=h?.shadowRoot,e=document.elementFromPoint(p.x,p.y),inner=s?.elementFromPoint(p.x,p.y),frame=s?.querySelector('.frame');return {scroll:scrollY,point:p,element:e?.tagName,inner:inner?.className,help:s?.querySelector('.tools p')?.textContent,frame:frame?.getBoundingClientRect().toJSON()};},{x:next.x+5,y:next.y});
 await viewer.mouse.click(next.x+5,next.y);await viewer.waitForTimeout(150);console.log('Visual spacing:',await panel.locator('#spacing').textContent(),'diagnostics:',JSON.stringify(pointInfo),'status:',await panel.locator('#status').textContent());
 assert.match(await panel.locator('#spacing').textContent(),/964/);
 // Actual Chrome zoom should not invalidate the calibrated rectangle.
 await worker.evaluate(async url=>{const [t]=await chrome.tabs.query({url});await chrome.tabs.setZoom(t.id,.8);},viewer.url());await viewer.waitForTimeout(250);
 const selection=await worker.evaluate(async url=>{const [t]=await chrome.tabs.query({url});return chrome.tabs.sendMessage(t.id,{scope:'readercapture',op:'selection'});},viewer.url());assert.equal(Math.round(selection.data.rect.width),660);assert.equal(Math.round(selection.data.rect.height),940);
 await worker.evaluate(async url=>{const [t]=await chrome.tabs.query({url});await chrome.tabs.setZoom(t.id,1);},viewer.url());await viewer.waitForTimeout(250);
 assert.equal(await panel.locator('#captureMethod').inputValue(),'pages');assert.equal(await panel.locator('#walkSpeed').inputValue(),'fast');await fill('walkCount','3');await fill('walkStep','140');await viewer.bringToFront();
 // Reproduce the reported failure before the first screenshot: an initially
 // moving toolbar, while unrelated content keeps extending the document below.
 await viewer.evaluate(()=>{
   const tail=document.createElement('div');tail.style.height='0px';document.body.append(tail);let height=0;
   window.rcTailTimer=setInterval(()=>tail.style.height=(++height)+'px',10);
   const bar=document.querySelector('[data-test-obstruction]').firstElementChild;let y=360;
   const timer=setInterval(()=>bar.style.top=(y+=1.5)+'px',10);
   setTimeout(()=>{clearInterval(timer);bar.style.top='360px';},650);
 });
 const initialScroll=await viewer.evaluate(()=>{window.testScrollPositions=[];document.addEventListener('scroll',()=>window.testScrollPositions.push(scrollY));return scrollY;});
 const popupEvent=context.waitForEvent('page',{timeout:65000});await click('scanStart');await settled();const popup=await popupEvent;await popup.waitForURL(/splitter\.html/);popup.on('pageerror',e=>errors.push(e.message));await popup.locator('#scanInfo').filter({hasText:'660 × 2820'}).waitFor({timeout:60000});await settled();
 const metadata=await popup.evaluate(async()=>{const {getScan}=await import('./lib/scan-store.js');return getScan(new URL(location.href).searchParams.get('scan'));});assert.equal(metadata.status,'complete');assert.equal(metadata.savedHeight,2820);assert.equal(metadata.width,660);assert.equal(metadata.pages.length,3);assert.deepEqual(metadata.cuts,[0,940,1880,2820]);
 await viewer.evaluate(()=>clearInterval(window.rcTailTimer));assert.ok(metadata.performance.retries>=1,'discovery must retry rather than failing before its first capture');assert.ok(metadata.performance.carefulFallbacks>=1,'persistent initial motion triggers temporary careful capture');
 const positions=[initialScroll,...await viewer.evaluate(()=>window.testScrollPositions)];assert.ok(positions.slice(1,-1).every((y,i)=>Math.abs(y-positions[i])<=1401),'fast travel respects the 10× step bound before returning to the reading position');
 assert.equal(metadata.performance.mode,'fast');assert.ok(metadata.tiles.some(t=>t.height>0));
 // Export a page from the stored strip and compare with a clean browser-rendered page.
 const actual=await popup.evaluate(async()=>{const {getScan,getTile}=await import('./lib/scan-store.js'),{renderScanRegion}=await import('./lib/split.js');const scan=await getScan(new URL(location.href).searchParams.get('scan'));const result=await renderScanRegion(scan,{top:0,bottom:940},getTile,{type:'image/png'});return Array.from(new Uint8Array(await result.blob.arrayBuffer()));});await writeFile(path.join(output,'strip-page1.png'),Buffer.from(actual));
 await worker.evaluate(async url=>{const [t]=await chrome.tabs.query({url});await chrome.tabs.sendMessage(t.id,{scope:'readercapture',op:'hide-overlay'});},viewer.url());await viewer.addStyleTag({content:'header,[data-test-obstruction],[data-readercapture]{visibility:hidden!important}'});await viewer.locator('.page').first().screenshot({path:path.join(output,'reference-page1.png')});
 const {loadImage,createCanvas}=require(require.resolve('@napi-rs/canvas',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.cwd()]}));
 const a=await loadImage(Buffer.from(actual)),b=await loadImage(await readFile(path.join(output,'reference-page1.png')));assert.equal(a.width,b.width);assert.equal(a.height,b.height);const c=createCanvas(a.width,a.height),ctx=c.getContext('2d');ctx.drawImage(a,0,0);const pixelsA=Buffer.from(ctx.getImageData(0,0,a.width,a.height).data);ctx.clearRect(0,0,a.width,a.height);ctx.drawImage(b,0,0);const pixelsB=Buffer.from(ctx.getImageData(0,0,b.width,b.height).data);assert.ok(pixelsA.equals(pixelsB),'captured page matches reference pixels, including areas behind toolbars');
 const line=popup.locator('.cut').first();await line.scrollIntoViewIfNeeded();const lineBox=await line.boundingBox();await popup.mouse.move(lineBox.x+30,lineBox.y+10);await popup.mouse.down();await popup.mouse.move(lineBox.x+30,lineBox.y+22);await popup.mouse.up();await popup.waitForTimeout(100);assert.match(await popup.locator('.cut').first().textContent(),/952/);
 await popup.locator('#regular').click();await popup.locator('.cut').first().scrollIntoViewIfNeeded();await popup.locator('.cut').first().dblclick();assert.equal(await popup.locator('.cut').count(),1);await popup.locator('#regular').click();
 const before=await viewer.evaluate(()=>scrollY);await popup.locator('#pageHeight').fill('940');await popup.locator('#pageGap').fill('0');await popup.locator('#regular').click();assert.match(await popup.locator('#pageCount').textContent(),/3 σελίδες/);
 const pdfEvent=popup.waitForEvent('download',{timeout:45000});await popup.locator('#exportPdf').click();const pdf=await pdfEvent;await pdf.saveAs(path.join(output,'split-export.pdf'));assert.equal(await viewer.evaluate(()=>scrollY),before,'export does not scroll source tab');
 const pngEvent=popup.waitForEvent('download',{timeout:45000});await popup.locator('#exportPng').click();const png=await pngEvent;await png.saveAs(path.join(output,'long.png'));const pngBytes=await readFile(path.join(output,'long.png'));assert.equal(pngBytes.readUInt32BE(16),660);assert.equal(pngBytes.readUInt32BE(20),2820);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,retries:metadata.performance.retries,carefulFallbacks:metadata.performance.carefulFallbacks,checks:['real pointer drawing','edge scrolling','visual spacing','Chrome zoom','initial discovery instability recovery','continuously growing document height','temporary careful fallback','unnamed fixed-wrapper toolbar exclusion','incremental page discovery and capture','exact page boundaries without gaps','popup splitter','pixel equality','PDF export without source scrolling','single PNG export'],pageErrors:errors},null,2));
}finally{await context?.close();await new Promise(r=>server.close(r));await rm(temp,{recursive:true,force:true});}
