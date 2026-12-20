// Runs in the extension's isolated world, only after an action in the panel.
export async function inspectSource(action,arg={}){
  const key='__rcSource050',state=globalThis[key]??={};
  const platform=/(^|\.)doc88\.com$/i.test(location.hostname)?'Doc88':/(^|\.)scribd\.com$/i.test(location.hostname)?'Scribd':document.querySelector('.pdfViewer,.pdf-viewer')?'PDF.js':location.hostname;
  const sidebar='aside,nav,footer,[role="complementary"],[role="navigation"],.sidebar,.side-bar,.related,.recommend,.recommendations,.related-docs,.right-box,.doc-recommend,.right_content,[data-readercapture]';
  const pageSel='[data-page-number],[data-page-no],[data-page-index],.pdf-page,.page,.document-page,.document_page,.outer_page,.inner_page,.page-view,.page_view,.pagebox,.pf,[id^="pageContainer"],[id^="outer_page_"],[id^="page_"]';
  const visible=e=>{
    if(!e||!e.isConnected||e.closest('[hidden],[inert],[aria-hidden=true]'))return false;
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'&&s.opacity!=='0';
  };
  const clean=e=>visible(e)&&!e.closest(sidebar);
  const pages=()=>{
    const sized=e=>clean(e)&&e.offsetWidth>=160&&e.offsetHeight>=150;
    const list=[...document.querySelectorAll(pageSel+',.reader-page,.reader_page,.page-wrap,.page-container')].filter(sized);
    const set=new Set(list);
    const result=list.filter(e=>{
      for(let p=e.parentElement;p;p=p.parentElement)if(set.has(p)&&p.offsetHeight<1.6*e.offsetHeight)return false;
      return ![...e.querySelectorAll(pageSel)].some(p=>sized(p)&&p.offsetHeight*1.6<e.offsetHeight);
    });
    if(result.length)return result;
    return [...document.querySelectorAll('canvas')].filter(sized).map(e=>{
      const p=e.parentElement;
      return p&&p!==document.body&&p.offsetHeight<=e.offsetHeight*1.25&&p.offsetWidth<=e.offsetWidth*1.25?p:e;
    }).filter((e,i,a)=>a.indexOf(e)===i);
  };
  const guard=()=>{
    const hint=(document.body?.innerText||'').slice(0,12000);
    if(/请完成滑动验证|完成验证后继续阅读|请拖动滑块|verify you are human|complete the captcha/i.test(hint)||
      [...document.querySelectorAll('[id*=captcha i],[class*=captcha i],iframe[src*=captcha i]')].some(e=>clean(e)&&e.offsetHeight>45&&e.offsetWidth>150))
      return 'Ολοκλήρωσε την επαλήθευση στον ιστότοπο και πάτησε ξανά Ανάλυση.';
    if(/可试读前\s*\d+\s*页|开通\s*VIP\s*后可阅读|unlock (?:the )?full (?:document|access)|subscribe to (?:continue|read)|download to read (?:the )?full/i.test(hint))
      return 'Η προβολή είναι περιορισμένη. Χρησιμοποίησε τις διαθέσιμες επιλογές ανάγνωσης και λήψης του ιστοτόπου.';
    return '';
  };
  if(action==='official'){
    const button=state.official;
    if(!visible(button)||state.href!==location.href)return {error:'Δεν βρέθηκε ενεργό κουμπί. Ανάλυσε ξανά τη σελίδα.'};
    button.scrollIntoView({block:'center',behavior:'smooth'});
    button.animate([{outline:'4px solid #078878'},{outline:'4px solid #e09520'},{outline:'4px solid #078878'}],{duration:900,iterations:4});
    return true;
  }
  if(action==='release'){delete state.bytes;return true}
  if(action==='chunk'){
    if(!state.bytes||state.token!==arg.token)throw Error('Άλλαξε η λήψη.');
    const data=state.bytes.subarray(arg.start,arg.start+524288);
    let s='';for(let i=0;i<data.length;i+=16384)s+=String.fromCharCode(...data.subarray(i,i+16384));
    return btoa(s);
  }
  if(action==='fetch'){
    const link=state.links?.[arg.id];
    if(!link||state.run!==arg.run||state.href!==location.href)throw Error('Η σελίδα άλλαξε. Επανάλαβε την ανάλυση.');
    if(guard())throw Error(guard());
    const res=await fetch(link.url,{credentials:'same-origin',signal:AbortSignal.timeout(60000)});
    if(!res.ok||res.status===206)throw Error('Δεν δόθηκε πλήρες αρχείο PDF ('+res.status+').');
    if(+res.headers.get('Content-Length')>160*1024*1024)throw Error('Μεγάλο αρχείο. Άνοιξε τον σύνδεσμο και αποθήκευσέ το απευθείας.');
    const bytes=new Uint8Array(await res.arrayBuffer());
    if(!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-'))throw Error('Ο σύνδεσμος δεν επέστρεψε PDF. Άνοιξέ τον για έλεγχο.');
    if(bytes.length>160*1024*1024)throw Error('Πάνω από 160 MB. Χρησιμοποίησε άμεση αποθήκευση.');
    state.bytes=bytes;state.token=crypto.randomUUID();
    return {size:bytes.length,token:state.token};
  }
  if(action==='pick'){
    if(guard())return {error:guard()};
    state.cancel?.();
    const box=document.createElement('div'),chip=document.createElement('span');
    box.setAttribute('data-readercapture','picker');
    box.style.cssText='all:initial;position:fixed;pointer-events:none;z-index:2147483647;outline:3px solid #087f75;background:rgba(13,148,136,.1)';
    chip.style.cssText='position:fixed;padding:7px 10px;background:#075952;color:#fff;font:14px system-ui;border-radius:6px;max-width:85vw;';
    box.append(chip);document.documentElement.append(box);
    let active;
    const move=e=>{
      let el=e.target;if(!(el instanceof Element)||!clean(el))return;
      while(el.parentElement&&el!==document.body&&(el.offsetWidth<150||el.offsetHeight<45))el=el.parentElement;
      if(e.shiftKey&&el.parentElement&&el.parentElement!==document.documentElement)el=el.parentElement;
      if(!clean(el)||el===document.documentElement)return;
      active=el;
      const r=el.getBoundingClientRect();
      Object.assign(box.style,{top:r.top+'px',left:r.left+'px',width:r.width+'px',height:r.height+'px'});
      chip.style.top=Math.max(2,Math.min(innerHeight-48,r.top-36))+'px';chip.style.left=Math.max(2,Math.min(innerWidth-300,r.left))+'px';
      chip.textContent=el.tagName+' · '+Math.round(r.width)+' × '+Math.round(r.height)+'   Shift για γονικό στοιχείο · Esc';
    };
    const close=()=>{box.remove();for(const [name,fn] of events)window.removeEventListener(name,fn,true);state.cancel=null};
    const choose=e=>{e.preventDefault();e.stopImmediatePropagation();move(e);if(!active||!clean(e.target))return;state.selected=active;close();chrome.runtime.sendMessage({type:'rc-html-picked',label:active.tagName+' · '+active.offsetWidth+' × '+active.offsetHeight}).catch(()=>{})};
    const events=[['mousemove',move],['click',choose],['keydown',e=>{if(e.key==='Escape')close()}]];
    state.cancel=close;for(const [name,fn] of events)window.addEventListener(name,fn,true);
    return {ok:true};
  }
  if(action==='cancel'){state.cancel?.();return true}
  if(action==='print'){
    if(guard())return {error:guard()};
    state.cancel?.();state.cleanup?.();
    let nodes=arg.mode==='picked'?[state.selected].filter(clean):arg.mode==='all'?[document.body]:pages();
    const fit=arg.fit&&arg.mode==='pages'&&nodes.length>0;
    if(arg.mode==='pages'&&!nodes.length)nodes=[...document.querySelectorAll('main,article,[role=main],.pdfViewer,.document_viewer,#pageContainer')].filter(clean).slice(0,1);
    if(!nodes.length)return {error:'Επίλεξε πρώτα ένα τμήμα του εγγράφου.'};
    const route=new Set(),keep=new Set(nodes),omit=new Set();
    for(const node of nodes)for(let p=node.parentElement;p;p=p.parentElement)route.add(p);
    for(const p of route)if(p!==document.documentElement)for(const e of p.children)if(!route.has(e)&&!keep.has(e)&&!['LINK','STYLE','SCRIPT'].includes(e.tagName))omit.add(e);
    const attr='data-rc-'+crypto.randomUUID().slice(0,8),style=document.createElement('style');
    for(const e of omit)e.setAttribute(attr,'omit');
    for(const e of route)e.setAttribute(attr,'route');
    for(const e of keep)e.setAttribute(attr,'doc');
    style.media='print';
    style.textContent='@page{size:auto;margin:9mm} ['+attr+'=omit],[data-readercapture]{display:none!important} ['+attr+'=route]{position:static!important;display:block!important;transform:none!important;overflow:visible!important;width:auto!important;margin:0!important;padding:0!important;height:auto!important;max-height:none!important} ['+attr+'=doc]{position:relative!important;inset:auto!important;margin:0 auto!important;box-shadow:none!important;} '+(nodes.length>1?'['+attr+'=doc]{break-before:page} ['+attr+'=doc]:first-child{break-before:auto}':'');
    if(fit){
      const width=190*96/25.4,height=275*96/25.4;
      const ratio=Math.min(1,...nodes.map(e=>Math.min(width/e.offsetWidth,height/e.offsetHeight)));
      style.textContent+=' @page{size:A4 portrait} ['+attr+'=doc]{zoom:'+ratio+'!important;break-inside:avoid;transform:none!important}';
    }
    document.head.append(style);
    let timer;
    function cleanup(){style.remove();for(const e of [...route,...keep,...omit])e.removeAttribute(attr);window.removeEventListener('afterprint',cleanup);clearTimeout(timer);state.cleanup=null}
    state.cleanup=cleanup;
    window.addEventListener('afterprint',cleanup,{once:true});timer=setTimeout(cleanup,180000);
    setTimeout(()=>{try{window.print()}catch{cleanup()}},80);
    return {count:nodes.length};
  }
  state.cancel?.();
  const links=[],seen=new Set(),run=crypto.randomUUID();
  function add(raw,label,rank=0){
    if(!raw||links.length>=200)return;
    try{
      const url=new URL(raw,document.baseURI);
      if(!['https:','http:','blob:','data:'].includes(url.protocol)||url.username||url.password)return;
      if(url.protocol==='data:'&&!/^data:application\/pdf[;,]/i.test(raw))return;
      if(url.protocol==='blob:'&&url.origin!==location.origin)return;
      url.hash='';
      if(seen.has(url.href))return;
      seen.add(url.href);links.push({url:url.href,label:String(label||'PDF').trim().slice(0,90),rank});
    }catch{}
  }
  if(document.contentType==='application/pdf'||/\.pdf$/i.test(location.pathname))add(location.href,document.title,10);
  for(const meta of document.querySelectorAll('link[type="application/pdf"][href],meta[name="citation_pdf_url"][content]'))add(meta.href||meta.content,'PDF έκδοσης',8);
  for(const e of document.querySelectorAll('embed[src],object[data],iframe[src],a[href]')){
    if(!clean(e))continue;
    const url=e.href||e.data||e.src,label=(e.textContent||e.title||e.getAttribute('aria-label')||'').trim();
    const native=e.tagName!=='A',isPDF=/\.pdf(?:$|[?#])|^data:application\/pdf/i.test(url)||e.type==='application/pdf';
    if(native&&e.tagName==='IFRAME'){
      try{
        const frame=new URL(url,location.href);
        const file=frame.searchParams.get('file');
        if(file&&/viewer\.html$/i.test(frame.pathname)){
          const pdf=new URL(file,frame);if(pdf.origin===location.origin||pdf.origin===frame.origin)add(pdf.href,'PDF.js · αρχείο προβολής',10);
        }
      }catch{}
    }
    if(isPDF||(native&&(/^blob:/.test(url)||e.tagName!=='IFRAME'||/pdf/i.test(url+' '+label)))||
      (!native&&(e.hasAttribute('download')||/\bpdf\b|download document|λήψη (?:pdf|αρχείου)|下载此文档/i.test(label))&&url&&!/^#/.test(e.getAttribute('href'))))
      add(url,label||'Ενσωματωμένο PDF',native?9:isPDF?6:2);
  }
  // Resource names are limited to actual PDF documents already referenced by this viewer.
  if(!guard()&&document.querySelector('canvas,.pdfViewer,.document_viewer'))
    for(const r of performance.getEntriesByType('resource'))if(['fetch','xmlhttprequest'].includes(r.initiatorType)&&(/\.pdf(?:$|[?#])/i.test(r.name)||r.contentType==='application/pdf')&&new URL(r.name).origin===location.origin)add(r.name,'PDF της προβολής',7);
  links.sort((a,b)=>b.rank-a.rank);
  const official=[...document.querySelectorAll('button,a,[role=button],#download,.download')].find(e=>visible(e)&&/^(download( (document|pdf|file))?|λήψη|下载(此文档|文档)?|αποθήκευση pdf)$/i.test((e.innerText||e.getAttribute('aria-label')||e.title||'').trim()));
  Object.assign(state,{links,run,href:location.href,official});
  const loaded=pages(),root=loaded[0]||document.querySelector('article,main,[role=main]')||document.body;
  const hint=(document.body?.innerText||'').slice(0,6000);
  const total=hint.match(/(?:共\s*|\/\s*)(\d{1,5})\s*页/)?.[1]||document.querySelector('[aria-label="Total pages"],#numPages')?.textContent?.match(/\d+/)?.[0];
  const preview=hint.match(/可试读前\s*(\d+)\s*页/)?.[1];
  const query=document.querySelector('meta[name="citation_doi"],meta[name="citation_isbn"]')?.content||document.querySelector('h1')?.innerText||document.title;
  return {run,platform,official:!!official,query:query?.trim().slice(0,200),total,preview,loaded:loaded.length,guard:guard(),
    canvas:root?.tagName==='CANVAS'||!!root?.querySelector('canvas'),svg:!!root?.querySelector('svg'),text:(root?.innerText||'').trim().length>20,
    links:links.map(({url,label,rank},id)=>({id,label,rank,url:url.startsWith('data:')?'':url}))};
}
