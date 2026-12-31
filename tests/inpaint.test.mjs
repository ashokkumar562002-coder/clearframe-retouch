import test from 'node:test';
import assert from 'node:assert/strict';
import {inpaint} from '../assets/inpaint.mjs';
function fixture(w=120,h=80){const clean=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;clean[i]=70+x;clean[i+1]=96+y;clean[i+2]=144;clean[i+3]=255;}return clean;}
test('selected mark on a smooth background improves and unchanged pixels are exact',()=>{const w=120,h=80,clean=fixture(w,h),mark=clean.slice(),mask=new Uint8Array(w*h);for(let y=36;y<44;y++)for(let x=30;x<91;x++){const i=y*w+x;mask[i]=1;mark[i*4]=255;mark[i*4+1]=255;mark[i*4+2]=255;}const out=inpaint(mark,mask,w,h);let before=0,after=0;for(let i=0;i<w*h;i++)for(let k=0;k<4;k++){const j=i*4+k;if(!mask[i])assert.equal(out[j],mark[j]);else{before+=Math.abs(mark[j]-clean[j]);after+=Math.abs(out[j]-clean[j]);}}assert.ok(after<before*.12,'reconstructed mask should be substantially closer to clean pixels');assert.equal(out.length,mark.length)});
test('empty selection returns exact copy',()=>assert.deepEqual(inpaint(fixture(),new Uint8Array(120*80),120,80),fixture()));
test('whole image selection rejected',()=>assert.throws(()=>inpaint(fixture(),new Uint8Array(120*80).fill(1),120,80),/unselected/));
test('preserves alpha outside mask and handles edge selection',()=>{const w=120,h=80,source=fixture(),mask=new Uint8Array(w*h);for(let y=0;y<20;y++)for(let x=0;x<10;x++){mask[y*w+x]=1;source[(y*w+x)*4+3]=0;}const out=inpaint(source,mask,w,h);assert.equal(out[3],255);assert.equal(out[(w*h-1)*4+3],255)});
test('progress ends at 100',()=>{const w=120,h=80,mask=new Uint8Array(w*h);mask[30*w+30]=1;let last;inpaint(fixture(),mask,w,h,n=>last=n);assert.equal(last,100)});
