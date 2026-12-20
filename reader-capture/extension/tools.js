import {inspectSource} from './lib/source.js';
import {studio,save} from './lib/jobs.js';
import {safeName} from './lib/geometry.js';
const $=id=>document.getElementById(id);
let report=null,running=false;
function tell(message,error=false){
  $('status').textContent=message;$('status').classList.toggle('error',error);
}
function bind(id,fn){
  $(id).onclick=async()=>{
    if(running)return;
    running=true;$('errorDetails').hidden=true;
    const group=[...document.querySelectorAll('.tool:not([hidden]) button,#modes button')];
    group.forEach(e=>e.disabled=true);
    try{await fn()}catch(e){tell(e.message||String(e),true)}
    finally{running=false;group.forEach(e=>e.disabled=false)}
  };
}
async function tab(){
  const [t]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!t?.id||!t.url||!/^https?:|^file:|^blob:/.test(t.url))throw Error('Πάτησε το εικονίδιο ReaderCapture στην καρτέλα του εγγράφου.');
  return t;
}
async function execute(t,action,arg={}){
  const [r]=await chrome.scripting.executeScript({target:{tabId:t.id},func:inspectSource,args:[action,arg]});
  if(!r?.result||r.error||r.result.error)throw Error(r?.result?.error||r?.error?.message||'Δεν έγινε ανάγνωση. Άνοιξε τον σύνδεσμο ή εισήγαγε το PDF από τον δίσκο.');
  return r.result;
}
const messages={pdfMode:'Ανάλυσε την ενεργή καρτέλα για διαθέσιμα PDF.',htmlMode:'Επίλεξε το περιεχόμενο που θα εκτυπωθεί.',captureMode:'Σχεδίασε την πρώτη σελίδα ή χρησιμοποίησε τον εντοπισμό.',studioMode:'Επεξεργασία τοπικά, χωρίς μεταφόρτωση εγγράφων.'};
function choose(mode){
  for(const b of document.querySelectorAll('#modes button'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  for(const p of document.querySelectorAll('.tool'))p.hidden=p.id!==mode;
  $('errorDetails').hidden=true;
  if(mode!=='htmlMode'&&$('htmlScope').value==='picked')tab().then(t=>execute(t,'cancel')).catch(()=>{});
  if(mode!=='captureMode')chrome.storage.session.get('target').then(({target})=>target&&chrome.tabs.sendMessage(target.id,{scope:'readercapture',op:'hide-overlay'})).catch(()=>{});
  tell(messages[mode]);window.scrollTo(0,0);
}
for(const button of document.querySelectorAll('#modes button'))button.onclick=()=>choose(button.dataset.mode);
tell(messages.pdfMode);
function clear(){report=null;$('officialButton').hidden=true;$('report').textContent='';$('sources').replaceChildren();$('nativeOps').hidden=true;$('searchQuery').value=''}
chrome.tabs.onActivated.addListener(clear);
chrome.tabs.onUpdated.addListener((id,changes)=>{if(id===report?.tab.id&&(changes.url||changes.status==='loading'))clear()});
bind('analyse',async()=>{
  clear();const t=await tab();
  let r;
  try{r=await execute(t,'analyse')}catch(e){
    if(!/\.pdf(?:$|[?#])/i.test(t.url))throw e;
    r={links:[],platform:'PDF',query:t.title};
  }
  if(!r.links.length&&/\.pdf(?:$|[?#])/i.test(t.url))r.links.push({id:0,url:t.url,label:t.title});
  report={...r,tab:t};$('searchQuery').value=r.query||t.title||'';
  const lines=[r.platform+' · '+r.links.length+' πιθανές πηγές PDF'];
  if(r.loaded||r.total)lines.push('Πλαίσια σελίδων '+(r.loaded||0)+(r.total?' / '+r.total:'')+(r.preview?' · προεπισκόπηση '+r.preview:''));
  if(r.text||r.svg||r.canvas)lines.push([r.text?'Κείμενο HTML':'',r.svg?'SVG':'',r.canvas?'Καμβάς':''].filter(Boolean).join(' · '));
  $('report').textContent=lines.join('\n');
  $('officialButton').hidden=!r.official;
  if(r.guard){tell(r.guard,true);return}
  for(const item of r.links){
    const row=document.createElement('div'),label=document.createElement('label'),cb=document.createElement('input');
    row.className='src';cb.type='checkbox';cb.id='src'+item.id;cb.checked=item.id===0;
    label.htmlFor=cb.id;label.textContent=(item.id+1)+'. '+item.label;
    row.append(cb,label);
    if(/^https?:/.test(item.url)){const a=document.createElement('a');a.textContent='Άνοιγμα ↗';a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';row.append(a)}
    $('sources').append(row);
  }
  $('nativeOps').hidden=!r.links.length;
  tell(r.links.length?'Έλεγξε τις πηγές. Η μορφή PDF επιβεβαιώνεται κατά τη λήψη.':'Δεν εντοπίστηκε διαθέσιμο αρχείο PDF. Δοκίμασε HTML ή Λήψη.');
});
async function fetchFile(r,link){
  let blob;
  if(link.url&&/^https?:/.test(link.url)){
    try{
      const response=await fetch(link.url,{credentials:'same-origin',signal:AbortSignal.timeout(45000)});
      if(response.status!==200)throw Error();
      const f=await response.blob();
      if(!(await f.slice(0,1024).text()).includes('%PDF-'))throw Error();
      blob=f.slice(0,f.size,'application/pdf');
    }catch{ /* Same-origin viewers may need the page's ordinary fetch context. */ }
  }
  if(!blob){
    if(!r.run)throw Error('Η αυτόματη ανάγνωση απέτυχε. Χρησιμοποίησε τη λήψη του προγράμματος προβολής.');
    const {size,token}=await execute(r.tab,'fetch',{run:r.run,id:link.id});
    try{
      const parts=[];
      for(let start=0;start<size;start+=524288){
        const str=atob(await execute(r.tab,'chunk',{token,start}));
        parts.push(Uint8Array.from(str,c=>c.charCodeAt(0)));
        tell('Ανάγνωση PDF · '+Math.min(100,Math.floor((start+str.length)/size*100))+'%');
      }
      blob=new Blob(parts,{type:'application/pdf'});
    }finally{await execute(r.tab,'release').catch(()=>{})}
  }
  if(!(await blob.slice(-8192).text()).includes('%%EOF'))throw Error('Λείπει το τέλος του PDF. Δοκίμασε την επίσημη λήψη.');
  return {blob,name:safeName((link.label||r.query||'ReaderCapture').replace(/\.pdf$/i,''))+'.pdf'};
}
async function receive(edit){
  const t=await tab(),r=report;
  if(!r||t.id!==r.tab.id||t.url!==r.tab.url)throw Error('Επανάλαβε την ανάλυση στην ενεργή καρτέλα.');
  const selected=r.links.filter(l=>$('src'+l.id)?.checked);
  if(!selected.length||(!edit&&selected.length!==1))throw Error('Επίλεξε ένα PDF για αποθήκευση ή περισσότερα για ένωση.');
  const files=[];
  for(const link of selected){
    if(report!==r)throw Error('Άλλαξε η σελίδα.');
    tell('Έλεγχος PDF '+(files.length+1)+' / '+selected.length+'…');
    files.push(await fetchFile(r,link));
  }
  if(edit)await studio(files);else await save(files[0].blob,files[0].name);
  tell(edit?'Άνοιξε ο επεξεργαστής PDF.':'Το PDF στάλθηκε για αυτούσια αποθήκευση.');
}
bind('nativeSave',()=>receive(false));bind('nativeEdit',()=>receive(true));
bind('openStudio',()=>studio());bind('openRecent',()=>{choose('captureMode');$('openSplitter').disabled=false;$('openSplitter').click()});
bind('officialButton',async()=>{if(!report||report.tab.id!==(await tab()).id)throw Error('Επανάλαβε την ανάλυση.');await execute(report.tab,'official');tell('Το κουμπί λήψης επισημάνθηκε. Καμία αγορά ή λήψη δεν ξεκίνησε.')});
bind('pickHtml',async()=>{await execute(await tab(),'pick');$('htmlScope').value='picked';tell('Δείξε την περιοχή και κάνε κλικ. Με Shift επιλέγεις το εξωτερικό πλαίσιο.')});
chrome.runtime.onMessage.addListener((m)=>{if(m.type==='rc-html-picked'){$('htmlSelection').textContent=m.label;tell('Επιλέχθηκε η περιοχή. Πάτησε Εκτύπωση σε PDF.')}});
bind('printHtml',async()=>{
  const r=await execute(await tab(),'print',{mode:$('htmlScope').value,fit:$('fitHtml').checked});
  tell('Επιλεγμένα τμήματα HTML · '+r.count+'. Στην εκτύπωση διάλεξε Αποθήκευση ως PDF.');
});
for(const [id,url] of Object.entries({scholar:'https://scholar.google.com/scholar?q=',openalex:'https://openalex.org/works?search=',publisher:'https://www.google.com/search?q=filetype%3Apdf+'}))
  bind(id,async()=>{const q=$('searchQuery').value.trim();if(!q)throw Error('Συμπλήρωσε τίτλο, DOI ή κωδικό.');await chrome.tabs.create({url:url+encodeURIComponent(q)})});
