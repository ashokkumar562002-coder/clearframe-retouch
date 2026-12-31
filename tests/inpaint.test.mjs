import test from 'node:test';
import assert from 'node:assert/strict';
import {inpaint,expandMask} from '../assets/inpaint.mjs';
function fixture(w=120,h=80){const clean=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;clean[i]=70+x;clean[i+1]=96+y;clean[i+2]=144;clean[i+3]=255;}return clean;}
test('selected mark on a smooth background improves and unchanged pixels are exact',()=>{const w=120,h=80,clean=fixture(w,h),mark=clean.slice(),mask=new Uint8Array(w*h);for(let y=36;y<44;y++)for(let x=30;x<91;x++){const i=y*w+x;mask[i]=1;mark[i*4]=255;mark[i*4+1]=255;mark[i*4+2]=255;}const out=inpaint(mark,mask,w,h);let before=0,after=0;for(let i=0;i<w*h;i++)for(let k=0;k<4;k++){const j=i*4+k;if(!mask[i])assert.equal(out[j],mark[j]);else{before+=Math.abs(mark[j]-clean[j]);after+=Math.abs(out[j]-clean[j]);}}assert.ok(after<before*.12,'reconstructed mask should be substantially closer to clean pixels');assert.equal(out.length,mark.length)});
test('empty selection returns exact copy',()=>assert.deepEqual(inpaint(fixture(),new Uint8Array(120*80),120,80),fixture()));
test('whole image selection rejected',()=>assert.throws(()=>inpaint(fixture(),new Uint8Array(120*80).fill(1),120,80),/unselected/));
test('preserves alpha outside mask and handles edge selection',()=>{const w=120,h=80,source=fixture(),mask=new Uint8Array(w*h);for(let y=0;y<20;y++)for(let x=0;x<10;x++){mask[y*w+x]=1;source[(y*w+x)*4+3]=0;}const out=inpaint(source,mask,w,h);assert.equal(out[3],255);assert.equal(out[(w*h-1)*4+3],255)});
test('progress ends at 100',()=>{const w=120,h=80,mask=new Uint8Array(w*h);mask[30*w+30]=1;let last;inpaint(fixture(),mask,w,h,n=>last=n);assert.equal(last,100)});

test('textured neighborhood restores detail while preserving all unselected pixels',()=>{
const w=100,h=96,clean=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;const tone=125+11*Math.sin(x*1.6)+8*Math.cos(y*1.3);clean.set([tone,tone+12,tone+22,255],i*4);}
const marked=clean.slice();for(let y=45;y<55;y++)for(let x=25;x<75;x++){const i=y*w+x;mask[i]=1;marked.set([248,248,248,255],i*4);}
const result=inpaint(marked,mask,w,h);let detail=0,refDetail=0;for(let i=0;i<mask.length;i++){if(!mask[i])assert.deepEqual(result.slice(i*4,i*4+4),marked.slice(i*4,i*4+4));else if(mask[i-1]){detail+=Math.abs(result[i*4]-result[(i-1)*4]);refDetail+=Math.abs(clean[i*4]-clean[(i-1)*4]);}}assert.ok(detail>refDetail*.24,'restored texture should contain nontrivial local detail');
});

test('a selected mark crossing a high-contrast boundary preserves the edge',()=>{
  const w=160,h=100,clean=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const t=x<80?35:215;clean.set([t,t,t,255],(y*w+x)*4);
  }
  const marked=clean.slice();
  for(let y=42;y<58;y++)for(let x=44;x<116;x++){
    const i=y*w+x;mask[i]=1;marked.set([250,250,250,255],i*4);
  }
  const out=inpaint(marked,mask,w,h);
  let error=0;for(let i=0;i<mask.length;i++){
    if(mask[i])error+=Math.abs(out[i*4]-clean[i*4]);
    else assert.equal(out[i*4],clean[i*4]);
  }
  assert.ok(error/(72*16)<6,'crossing edge should not smear across the selection');
});

test('edge cleanup catches the watermark halo while preserving pixels outside the expanded mask',()=>{
  const w=120,h=80,clean=fixture(w,h),mark=clean.slice(),mask=new Uint8Array(w*h);
  for(let y=29;y<=40;y++)for(let x=29;x<=80;x++){
    const i=y*w+x;if(y>=30&&y<=39&&x>=30&&x<=79)mask[i]=1;
    for(let c=0;c<3;c++)mark[i*4+c]=mask[i]?250:Math.round(clean[i*4+c]*.65+250*.35);
  }
  const expanded=expandMask(mask,w,h,2),out=inpaint(mark,expanded,w,h);
  assert.equal(expanded[27*w+28],0);assert.equal(expanded[28*w+28],1);
  let error=0,n=0;
  for(let i=0;i<mask.length;i++)for(let c=0;c<4;c++){
    if(!expanded[i])assert.equal(out[i*4+c],mark[i*4+c]);
    else {error+=Math.abs(out[i*4+c]-clean[i*4+c]);n++}
  }
  assert.ok(error/n<4);
  assert.deepEqual(expandMask(mask,w,h,0),mask);
});

test('coherent pattern matching restores repeated tile structure through a wide mark',()=>{
  const w=288,h=204,clean=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const row=Math.floor(y/17)%2,u=(x+row*12)%24,v=y%17;
    const grout=u<2||v<2;
    const grain=((u*17+v*31)%19)-9;
    const tone=grout?45:138+grain;
    clean.set([tone,tone+20,tone+36,255],(y*w+x)*4);
  }
  const marked=clean.slice();
  for(let y=78;y<126;y++)for(let x=102;x<186;x++){
    const i=y*w+x;mask[i]=1;
    for(let c=0;c<3;c++)marked[i*4+c]=Math.round(clean[i*4+c]*.25+255*.75);
  }
  const result=inpaint(marked,mask,w,h);let error=0,n=0;
  for(let i=0;i<mask.length;i++)for(let c=0;c<4;c++){
    if(!mask[i])assert.equal(result[i*4+c],marked[i*4+c]);
    else if(c<3){error+=Math.abs(result[i*4+c]-clean[i*4+c]);n++;}
  }
  assert.ok(error/n<4,'matching repeated background should preserve tile and grout detail');
});
