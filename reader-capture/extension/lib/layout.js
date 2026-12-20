export function indices(value,count){
  if(!value.trim())return Array.from({length:count},(_,i)=>i);
  const out=[];
  for(const item of value.split(',')){
    const match=item.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if(!match)throw Error('Χρησιμοποίησε αριθμούς ή εύρη, π.χ. 1-3, 5.');
    const a=Number(match[1]),b=Number(match[2]||a);
    if(Math.min(a,b)<1||Math.max(a,b)>count)throw Error('Επιλογή εκτός ορίων σελίδων.');
    for(let i=a;;i+=a<b?1:-1){
      out.push(i-1);if(out.length>5000)throw Error('Μέγιστο 5000 σελίδες.');
      if(i===b)break;
    }
  }
  return out;
}
export function geometry(page,op){
  // Margins in visible order (top, right, bottom, left), independent of PDF rotation.
  const box=page.getCropBox(),angle=(page.getRotation().angle+op.turn+360)%360;
  const [t,r,b,l]=op.crop.map((_,i)=>op.crop[(i+angle/90)%4]/100);
  if(![t,r,b,l].every(n=>Number.isFinite(n)&&n>=0)||t+b>=.995||l+r>=.995)throw Error('Η περικοπή αφαιρεί όλη τη σελίδα.');
  const w=box.width*(1-l-r),h=box.height*(1-t-b);
  const scale=op.mm?op.mm*72/25.4/(angle%180?w:h):1;
  if(!Number.isFinite(scale)||scale<=0||Math.max(w,h)*scale>14400)throw Error('Οι διαστάσεις ξεπερνούν το όριο PDF.');
  return {x:(box.x+box.width*l)*scale,y:(box.y+box.height*b)*scale,width:w*scale,height:h*scale,scale,angle};
}
export async function combine(docs,items,lib,title){
  if(!items.length)throw Error('Δεν έχεις επιλέξει σελίδες.');
  const result=await lib.PDFDocument.create();
  result.setTitle(title);result.setProducer('ReaderCapture 0.5.0');
  // Copy consecutive source pages in groups to reuse embedded fonts and images.
  for(let i=0;i<items.length;){
    const from=i,source=items[i].src,seen=new Set();
    while(i<items.length&&items[i].src===source&&!seen.has(items[i].index))seen.add(items[i++].index);
    const list=await result.copyPages(docs[source],[...seen]);
    list.forEach((p,k)=>{
      const op=items[from+k];
      if(op.mm||op.turn||op.crop.some(Boolean)){
        const g=geometry(p,op);
        if(g.scale!==1){p.scaleContent(g.scale,g.scale);p.scaleAnnotations(g.scale,g.scale)}
        p.setRotation(lib.degrees(g.angle));
        for(const box of ['Media','Crop','Trim','Bleed','Art'])p['set'+box+'Box'](g.x,g.y,g.width,g.height);
      }
      result.addPage(p);
    });
  }
  return result.save();
}
