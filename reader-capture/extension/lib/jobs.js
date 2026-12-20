// Pass buffers via IndexedDB instead of putting document data in URLs or messages.
async function transfer(write,key,value){
  const db=await new Promise((ok,no)=>{
    const req=indexedDB.open('rc-transfer',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('jobs');
    req.onerror=()=>no(req.error);req.onsuccess=()=>ok(req.result);
  });
  return new Promise((ok,no)=>{
    const tx=db.transaction('jobs','readwrite'),jobs=tx.objectStore('jobs');
    const req=write?jobs.put(value,key):jobs.get(key);
    if(!write)jobs.delete(key);
    const cursor=jobs.openKeyCursor(IDBKeyRange.upperBound(String(Date.now()-3600000)));
    cursor.onsuccess=()=>{const c=cursor.result;if(c){jobs.delete(c.key);c.continue()}};
    tx.oncomplete=()=>{db.close();ok(req.result)};
    tx.onabort=()=>{db.close();no(tx.error)};
  });
}
export async function studio(files=[]){
  let hash='';
  if(files.length){
    const key=Date.now()+'-'+crypto.randomUUID();
    await transfer(true,key,files);hash='#'+key;
  }
  return chrome.tabs.create({url:chrome.runtime.getURL('studio.html')+hash});
}
export const take=key=>transfer(false,key);
export async function save(blob,name){
  const url=URL.createObjectURL(blob);
  try{await chrome.downloads.download({url,filename:name,saveAs:true})}
  finally{setTimeout(()=>URL.revokeObjectURL(url),120000)}
}
