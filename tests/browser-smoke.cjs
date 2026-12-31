const {chromium}=require(process.env.CLEARFRAME_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');const path=require('node:path');
(async()=>{const base=process.env.CLEARFRAME_URL||'http://127.0.0.1:4173';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const artifacts=path.resolve('artifacts');await fs.mkdir(artifacts,{recursive:true});
 const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.screenshot({path:path.join(artifacts,'desktop.png'),fullPage:true});assert.equal(await page.locator('#remove').isDisabled(),true);
 await page.getByRole('button',{name:/Try the sample image/}).click();await page.waitForFunction(()=>!document.getElementById('imageScroll').hidden);
 assert.equal(await page.locator('#imageCanvas').evaluate(c=>c.width),960);
 const b=await page.locator('#maskCanvas').boundingBox();assert.ok(b);const px=(x)=>b.x+x/960*b.width,py=(y)=>b.y+y/640*b.height;
 await page.locator('#rectTool').click();await page.mouse.move(px(560),py(365));await page.mouse.down();await page.mouse.move(px(845),py(408),{steps:12});await page.mouse.up();
 assert.equal(await page.locator('#remove').isEnabled(),true);await page.screenshot({path:path.join(artifacts,'selection.png'),fullPage:true});
 await page.locator('#undo').click();assert.equal(await page.locator('#remove').isDisabled(),true);await page.locator('#redo').click();assert.equal(await page.locator('#remove').isEnabled(),true);
 await page.locator('#remove').click();await page.locator('#download').waitFor({state:'visible'});await page.waitForFunction(()=>!document.getElementById('download').disabled,{timeout:20000});
 assert.equal(await page.locator('#resultState').innerText(),'Ready to save');
 await page.screenshot({path:path.join(artifacts,'result.png'),fullPage:true});
 const handle=page.locator('#compareHandle');assert.equal(await handle.isVisible(),true);
 const initial=Number(await handle.getAttribute('aria-valuenow'));await page.locator('#compareLeft').click();assert.equal(Number(await handle.getAttribute('aria-valuenow')),Math.max(0,initial-10));
 await page.locator('#compareRight').click();assert.equal(Number(await handle.getAttribute('aria-valuenow')),initial);
 const hb=await handle.boundingBox(),wb=await page.locator('#imageWrap').boundingBox();await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.down();await page.mouse.move(wb.x+wb.width*.3,hb.y+hb.height/2,{steps:10});await page.mouse.up();assert.ok(Math.abs(Number(await handle.getAttribute('aria-valuenow'))-30)<=1);
 await handle.focus();await page.keyboard.press('ArrowRight');assert.ok(Math.abs(Number(await handle.getAttribute('aria-valuenow'))-35)<=1);
 await page.locator('#viewOriginal').click();assert.equal(await page.locator('#originalCanvas').isVisible(),true);assert.equal(await handle.isVisible(),false);
 await page.locator('#viewProcessed').click();assert.equal(await page.locator('#originalCanvas').isVisible(),false);
 await page.locator('#viewCompare').click();assert.equal(await handle.isVisible(),true);
 await page.screenshot({path:path.join(artifacts,'comparison.png'),fullPage:true});
 for(const [type,ext] of [['image/png','png'],['image/jpeg','jpg'],['image/webp','webp']]){await page.locator('#format').selectOption(type);const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);assert.ok(d.suggestedFilename().endsWith('.'+ext));const f=path.join(artifacts,'test.'+ext);await d.saveAs(f);assert.ok((await fs.stat(f)).size>500)}
 await page.locator('#continueEdit').click();assert.equal(await page.locator('#remove').isDisabled(),true);await page.locator('#restart').click();assert.equal(await page.locator('#download').isDisabled(),true);
 const img=await page.evaluate(()=>{let c=document.createElement('canvas');c.width=240;c.height=160;let ctx=c.getContext('2d');ctx.fillStyle='#a0b2ab';ctx.fillRect(0,0,240,160);ctx.fillStyle='#fff';ctx.fillRect(70,60,90,14);return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#fileInput').setInputFiles({name:'upload.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')});await page.waitForFunction(()=>document.getElementById('fileName').textContent==='upload.png');
 await page.locator('#fileInput').setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('bad')});assert.match(await page.locator('#status').innerText(),/Please choose/);
 if(process.env.CLEARFRAME_PHOTO){
 await page.locator('#fileInput').setInputFiles(process.env.CLEARFRAME_PHOTO);await page.waitForFunction(()=>document.getElementById('fileName').textContent==='photo-marked.png');
 await page.locator('#rectTool').click();const box=await page.locator('#maskCanvas').boundingBox();await page.mouse.move(box.x+18/512*box.width,box.y+298/600*box.height);await page.mouse.down();await page.mouse.move(box.x+153/512*box.width,box.y+321/600*box.height,{steps:10});await page.mouse.up();
 await page.locator('#remove').click();await page.waitForFunction(()=>!document.getElementById('download').disabled);
 const checks=await page.evaluate(()=>{const a=document.getElementById('originalCanvas'),b=document.getElementById('imageCanvas');const p=a.getContext('2d').getImageData(90,310,1,1).data,q=b.getContext('2d').getImageData(90,310,1,1).data;return {width:b.width,height:b.height,changed:p.some((v,i)=>v!==q[i])}});assert.deepEqual(checks,{width:512,height:600,changed:true});
 await page.locator('#viewProcessed').click();await page.screenshot({path:path.join(artifacts,'photo-result.png'),fullPage:true});
 }
 // End-to-end test of a repeated texture under a translucent mark.
 const pattern=await page.evaluate(()=>{
   const w=288,h=204,c=document.createElement('canvas');c.width=w;c.height=h;
   const ctx=c.getContext('2d'),img=ctx.createImageData(w,h);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const row=Math.floor(y/17)%2,u=(x+row*12)%24,v=y%17;
     const tone=u<2||v<2?45:138+((u*17+v*31)%19)-9;
     const i=(y*w+x)*4;
     img.data.set([tone,tone+20,tone+36,255],i);
     if(x>=102&&x<186&&y>=78&&y<126)for(let k=0;k<3;k++)img.data[i+k]=Math.round(img.data[i+k]*.25+255*.75);
   }
   ctx.putImageData(img,0,0);return c.toDataURL('image/png').split(',')[1];
 });
 await page.locator('#fileInput').setInputFiles({name:'pattern-marked.png',mimeType:'image/png',buffer:Buffer.from(pattern,'base64')});
 await page.waitForFunction(()=>document.getElementById('fileName').textContent==='pattern-marked.png');
 const tileBox=await page.locator('#maskCanvas').boundingBox();
 await page.locator('#rectTool').click();await page.mouse.move(tileBox.x+100/288*tileBox.width,tileBox.y+76/204*tileBox.height);await page.mouse.down();await page.mouse.move(tileBox.x+188/288*tileBox.width,tileBox.y+128/204*tileBox.height,{steps:10});await page.mouse.up();
 await page.locator('#remove').click();await page.waitForFunction(()=>!document.getElementById('download').disabled);
 const tileError=await page.evaluate(()=>{
   const data=document.getElementById('imageCanvas').getContext('2d').getImageData(0,0,288,204).data;
   let e=0,n=0;for(let y=78;y<126;y++)for(let x=102;x<186;x++){
     const u=(x+(Math.floor(y/17)%2)*12)%24,v=y%17,tone=u<2||v<2?45:138+((u*17+v*31)%19)-9;
     const i=(y*288+x)*4;for(let c=0;c<3;c++){e+=Math.abs(data[i+c]-(tone+[0,20,36][c]));n++;}
   }return e/n;
 });assert.ok(tileError<4,'real browser tile reconstruction error '+tileError);
 await page.locator('#viewProcessed').click();await page.screenshot({path:path.join(artifacts,'pattern-result.png'),fullPage:true});
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});mobile.on('pageerror',e=>errors.push(e.message));await mobile.goto(base);await mobile.screenshot({path:path.join(artifacts,'mobile.png'),fullPage:true});assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await mobile.locator('#sample').click();await mobile.waitForFunction(()=>document.getElementById('imageCanvas').width===960);assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await mobile.screenshot({path:path.join(artifacts,'mobile-edit.png'),fullPage:true});
 await mobile.locator('#rectTool').click();const mbox=await mobile.locator('#maskCanvas').boundingBox();await mobile.mouse.move(mbox.x+560/960*mbox.width,mbox.y+365/640*mbox.height);await mobile.mouse.down();await mobile.mouse.move(mbox.x+845/960*mbox.width,mbox.y+408/640*mbox.height,{steps:8});await mobile.mouse.up();await mobile.locator('#remove').click();await mobile.waitForFunction(()=>!document.getElementById('download').disabled);await mobile.locator('#viewCompare').click();
 assert.equal(await mobile.locator('#compareHandle').isVisible(),true);await mobile.locator('#compareRight').click();assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await mobile.screenshot({path:path.join(artifacts,'mobile-result.png'),fullPage:true});
 await page.setViewportSize({width:320,height:700});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);await browser.close();console.log('Browser smoke: upload, sample, selection, undo/redo, processing, three download formats, reset, input validation, mobile width, no JS errors — passed.');})().catch(e=>{console.error(e);process.exit(1)});
