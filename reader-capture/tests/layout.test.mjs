import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {indices,geometry,combine} from '../extension/lib/layout.js';
const lib=createRequire(import.meta.url)('pdf-lib');
test('user page ranges include reversed sections and repetitions',()=>{
  assert.deepEqual(indices('3-1, 2, 4',4),[2,1,0,1,3]);
  for(const s of ['0','5','a','1,','4-0'])assert.throws(()=>indices(s,4));
});
test('all four displayed rotations map crop percentages onto PDF boxes',()=>{
  const page={getCropBox:()=>({x:4,y:10,width:200,height:100}),getRotation:()=>({angle:0})};
  for(const [turn,x,y,w,h] of [[0,4,10,200,90],[90,24,10,180,100],[180,4,20,200,90],[270,4,10,180,100]]){
    const g=geometry(page,{turn,crop:[10,0,0,0],mm:0});assert.deepEqual([g.x,g.y,g.width,g.height],[x,y,w,h]);
  }
  assert.throws(()=>geometry(page,{turn:0,crop:[60,0,40,0]}));
});
test('multi-file merge retains page content and exact physical heights',async()=>{
  const a=await lib.PDFDocument.create(),b=await lib.PDFDocument.create();
  a.addPage([200,400]).drawText('FIRST');b.addPage([300,200]).drawText('SECOND');
  const bytes=await combine([a,b],[1,0,1].map((src,i)=>({src,index:0,crop:[1,2,3,4],turn:i===0?90:0,mm:215})),lib,'test');
  const result=await lib.PDFDocument.load(bytes);
  assert.equal(result.getPageCount(),3);
  for(const p of result.getPages()){
    assert.ok(p.node.Contents());
    assert.ok(Math.abs((p.getRotation().angle?p.getWidth():p.getHeight())*25.4/72-215)<.001);
  }
  assert.equal(a.getPage(0).getHeight(),400);
});
