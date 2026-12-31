const $=id=>document.getElementById(id);
const image=$('imageCanvas'), original=$('originalCanvas'), mask=$('maskCanvas');
const imageCtx=image.getContext('2d',{willReadFrequently:true}), originalCtx=original.getContext('2d'), maskCtx=mask.getContext('2d',{willReadFrequently:true});
const stage=$('stage'), scroll=$('imageScroll'), wrap=$('imageWrap'), cursor=$('brushCursor');
const input=$('fileInput'), size=$('brushSize');
const MAX_BYTES=25*1024*1024,MAX_PIXELS=16000000;
let width=0,height=0,filename='',history=[],redo=[],stroke=null,mode='brush',selected=0,zoom=1,worker=null,busy=false,result=false,hasEdit=false,loadingToken=0;
let rectPreview=null, sourceVersion=0, comparePosition=50, previewMode="compare", comparePointer=null;
const editable=()=>width>0&&!busy&&!result;
function status(message='',error=false){$('status').textContent=message;$('status').classList.toggle('error',error)}
function setVisible(id,visible){$(id).hidden=!visible}
function controls(){
  const ready=width>0, editing=editable();
  for(const id of ['brushTool','eraseTool','rectTool'])$(id).disabled=!editing;
  size.disabled=!editing||mode==='rect';$('edgeMargin').disabled=!editing;$('undo').disabled=!editing||history.length===0;$('redo').disabled=!editing||redo.length===0;$('clearMask').disabled=!editing||selected===0;
  $('remove').disabled=!editing||selected===0;
  for(const id of ['openFile','chooseFile','sample'])$(id).disabled=busy;
  for(const id of ['zoomOut','zoomIn','zoomReset'])$(id).disabled=!ready||busy;
  $('download').disabled=!hasEdit||busy||!result;$('format').disabled=!hasEdit||busy||!result;
  setVisible('qualityField',hasEdit&&result&&$('format').value!=='image/png');
  for(const id of ['continueEdit','previewModes'])setVisible(id,result);
  setVisible('restart',hasEdit&&!busy);setVisible('selectionPanel',!result);setVisible('retouchPanel',!result);
  setVisible('maskCanvas',editing);
  renderPreview();
  setVisible('processingOverlay',busy);
  $('resultState').textContent=result?'Ready to save':hasEdit?'Editing again':'Awaiting edit';
  $('selectionCount').textContent=selected?((selected/(width*height))*100).toFixed(1)+'% selected':'No selection';
  $('stageHint').textContent=!ready?'Your image will appear here':busy?'Processing locally…':result?(previewMode==='compare'?'Drag the handle to compare':previewMode==='original'?'Original image':'Retouched image'):mode==='rect'?'Drag to select an area':mode==='erase'?'Erase unwanted selection':'Brush over the unwanted mark';
  $('zoomReset').textContent=zoom===1?'Fit':Math.round(zoom*100)+'%';
}
function fit(){
  if(!width)return;
  const pad=innerWidth<=760?28:48;const sw=Math.max(40,stage.clientWidth-pad),sh=Math.max(40,stage.clientHeight-pad);
  const factor=Math.min(sw/width,sh/height,1)*zoom;
  wrap.style.width=Math.round(width*factor)+'px';wrap.style.height=Math.round(height*factor)+'px';
  scroll.classList.toggle('is-zoomed',zoom>1);
}
function resetSelection(){history=[];redo=[];selected=0;stroke=null;maskCtx.clearRect(0,0,width,height);removeRect();controls()}
function init(source,w,h,name){
  width=w;height=h;filename=name;sourceVersion++;hasEdit=false;result=false;comparePosition=50;previewMode='compare';zoom=1;history=[];redo=[];selected=0;mode='brush';stroke=null;
  for(const canvas of [image,original,mask]){canvas.width=w;canvas.height=h;}
  imageCtx.drawImage(source,0,0,w,h);originalCtx.drawImage(source,0,0,w,h);
  $('fileName').textContent=name;$('fileMeta').textContent=w+' × '+h+' px';setVisible('emptyState',false);setVisible('imageScroll',true);setTool('brush');
  resetSelection();fit();status('Image opened. Select the area you want to remove.');controls();
}
function loadElement(file){
  return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('This image could not be decoded.'))};img.src=url;});
}
async function openImage(file){
  if(!file||busy)return;
  if(!/^(image\/(png|jpeg|webp))$/.test(file.type)&&!(/\.(png|jpe?g|webp)$/i.test(file.name)&&!file.type)){status('Please choose a JPG, PNG or WebP image.',true);return}
  if(file.size>MAX_BYTES){status('Image exceeds 25 MB. Please choose a smaller file.',true);return}
  const id=++loadingToken;status('Opening image…');
  try{const img=await loadElement(file);if(id!==loadingToken)return;let w=img.naturalWidth,h=img.naturalHeight;if(w*h>MAX_PIXELS||w>8192||h>8192)throw new Error('Image is too large. Choose an image up to 16 megapixels and 8,192 px per side.');init(img,w,h,file.name)}
  catch(error){if(id===loadingToken)status(error.message,true)}
}
function selectFile(){input.value='';input.click()}
$('openFile').onclick=selectFile;$('chooseFile').onclick=selectFile;input.addEventListener('change',()=>openImage(input.files[0]));
for(const type of ['dragover','dragenter'])stage.addEventListener(type,e=>{e.preventDefault();if(!busy)stage.classList.add('dragging')});
stage.addEventListener('dragleave',e=>{if(!stage.contains(e.relatedTarget))stage.classList.remove('dragging')});
stage.addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('dragging');if(e.dataTransfer.files.length)openImage(e.dataTransfer.files[0]);});
document.addEventListener('paste',e=>{if(busy||e.target?.matches('input,textarea,select'))return;const file=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));if(file){e.preventDefault();openImage(file)}});
// A deliberately authored sample: a geometric studio still life, with an added test mark.
$('sample').onclick=()=>{
  loadingToken++;
  const c=document.createElement('canvas');c.width=960;c.height=640;const ctx=c.getContext('2d');
  const wall=ctx.createLinearGradient(0,0,960,640);wall.addColorStop(0,'#d7dec9');wall.addColorStop(.62,'#b8c4af');wall.addColorStop(1,'#9aa995');ctx.fillStyle=wall;ctx.fillRect(0,0,960,640);
  ctx.fillStyle='#e4d4b9';ctx.fillRect(0,483,960,157);
  const grain=ctx.getImageData(0,0,960,640);let seed=17;for(let i=0;i<grain.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const g=((seed>>>24)-128)*.035;for(let j=0;j<3;j++)grain.data[i+j]+=g}ctx.putImageData(grain,0,0);
  ctx.save();ctx.shadowColor='#38443755';ctx.shadowBlur=25;ctx.shadowOffsetY=15;ctx.fillStyle='#ebdec5';ctx.beginPath();ctx.ellipse(309,493,154,23,0,0,Math.PI*2);ctx.fill();ctx.restore();
  const vase=ctx.createLinearGradient(166,0,410,0);vase.addColorStop(0,'#e4b091');vase.addColorStop(.45,'#c77e61');vase.addColorStop(1,'#8c493e');ctx.fillStyle=vase;ctx.beginPath();ctx.moveTo(261,214);ctx.bezierCurveTo(270,270,219,285,197,339);ctx.bezierCurveTo(153,450,224,500,309,500);ctx.bezierCurveTo(402,500,450,422,407,339);ctx.bezierCurveTo(385,290,335,262,344,214);ctx.closePath();ctx.fill();ctx.fillStyle='#865247';ctx.beginPath();ctx.ellipse(302,215,42,8,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#566849';ctx.lineWidth=5;for(const [x,y]of [[247,66],[341,84],[396,119],[202,131]]){ctx.beginPath();ctx.moveTo(302,216);ctx.quadraticCurveTo(x,148,x,y);ctx.stroke();ctx.fillStyle='#788965';ctx.beginPath();ctx.ellipse(x,y,21,47,(x-302)/110,0,Math.PI*2);ctx.fill();}
  ctx.font='700 30px system-ui';ctx.fillStyle='#ffffffc9';ctx.textAlign='center';ctx.fillText('SAMPLE MARK',703,397);
  init(c,960,640,'Clearframe sample.png');status('Sample opened. Brush over SAMPLE MARK to try retouching.');
};
function setTool(tool){mode=tool;for(const id of ['brush','erase','rect']){const el=$(id+'Tool');el.classList.toggle('active',id===tool);el.setAttribute('aria-pressed',String(id===tool))}cursor.hidden=true;controls()}
$('brushTool').onclick=()=>setTool('brush');$('eraseTool').onclick=()=>setTool('erase');$('rectTool').onclick=()=>setTool('rect');
size.oninput=()=>$('sizeValue').textContent=size.value+' px';
function point(e){const r=mask.getBoundingClientRect();return{x:Math.max(0,Math.min(width-1,(e.clientX-r.left)*width/r.width)),y:Math.max(0,Math.min(height-1,(e.clientY-r.top)*height/r.height))}}
function drawSegment(s,a,b){maskCtx.save();maskCtx.globalCompositeOperation=s.mode==='erase'?'destination-out':'source-over';maskCtx.strokeStyle='#ee654b';maskCtx.fillStyle='#ee654b';maskCtx.lineWidth=s.size;maskCtx.lineCap='round';maskCtx.lineJoin='round';maskCtx.beginPath();if(a.x===b.x&&a.y===b.y){maskCtx.arc(a.x,a.y,s.size/2,0,Math.PI*2);maskCtx.fill()}else{maskCtx.moveTo(a.x,a.y);maskCtx.lineTo(b.x,b.y);maskCtx.stroke()}maskCtx.restore()}
function drawStroke(s){if(s.mode==='rect'){const a=s.points[0],b=s.points[1]||a;maskCtx.fillStyle='#ee654b';maskCtx.fillRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(1,Math.abs(a.x-b.x)),Math.max(1,Math.abs(a.y-b.y)))}else{drawSegment(s,s.points[0],s.points[0]);for(let i=1;i<s.points.length;i++)drawSegment(s,s.points[i-1],s.points[i])}}
mask.style.opacity='.53';
function removeRect(){rectPreview?.remove();rectPreview=null}
function previewRect(a,b){if(!rectPreview){rectPreview=document.createElement('div');rectPreview.className='rectangle-preview';wrap.append(rectPreview)}rectPreview.style.cssText='position:absolute;pointer-events:none;border:1px dashed white;background:#ee654b66;left:'+Math.min(a.x,b.x)/width*100+'%;top:'+Math.min(a.y,b.y)/height*100+'%;width:'+Math.abs(a.x-b.x)/width*100+'%;height:'+Math.abs(a.y-b.y)/height*100+'%';}
function updateSelection(){const rgba=maskCtx.getImageData(0,0,width,height).data;let n=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>25)n++;selected=n;controls()}
function redraw(){maskCtx.clearRect(0,0,width,height);for(const s of history)drawStroke(s);updateSelection()}
function showCursor(e){if(!editable()||mode==='rect'||e.pointerType==='touch'){cursor.hidden=true;return}const r=mask.getBoundingClientRect(),p=point(e),px=Number(size.value)*r.width/width;cursor.style.width=px+'px';cursor.style.height=px+'px';cursor.style.left=p.x/width*100+'%';cursor.style.top=p.y/height*100+'%';cursor.hidden=false}
mask.addEventListener('pointerdown',e=>{if(!editable()||e.button!==0||stroke)return;e.preventDefault();mask.setPointerCapture(e.pointerId);const p=point(e);stroke={mode,size:Number(size.value),points:[p],pointer:e.pointerId};if(mode!=='rect')drawSegment(stroke,p,p);else previewRect(p,p);showCursor(e)});
mask.addEventListener('pointermove',e=>{showCursor(e);if(!stroke||stroke.pointer!==e.pointerId)return;const p=point(e);if(stroke.mode==='rect'){stroke.points[1]=p;previewRect(stroke.points[0],p)}else{const a=stroke.points.at(-1);stroke.points.push(p);drawSegment(stroke,a,p)}});
function endStroke(e){if(!stroke||stroke.pointer!==e.pointerId)return;if(stroke.mode==='rect'){if(e.type==='pointerup')stroke.points[1]=point(e);removeRect();drawStroke(stroke)}history.push(stroke);redo=[];stroke=null;if(mask.hasPointerCapture(e.pointerId))mask.releasePointerCapture(e.pointerId);updateSelection();status(selected?'Selection ready. Choose Remove selection to retouch.':'Selection cleared.')}
mask.addEventListener('pointerup',endStroke);mask.addEventListener('pointercancel',endStroke);mask.addEventListener('pointerleave',()=>cursor.hidden=true);
$('undo').onclick=()=>{if(history.length){redo.push(history.pop());redraw()}};
$('redo').onclick=()=>{if(redo.length){history.push(redo.pop());redraw()}};
$('clearMask').onclick=()=>{resetSelection();status('Selection cleared.')};
$('zoomOut').onclick=()=>{zoom=Math.max(.5,zoom/1.25);fit();controls()};
$('zoomIn').onclick=()=>{zoom=Math.min(4,zoom*1.25);fit();controls()};
$('zoomReset').onclick=()=>{zoom=1;fit();controls()};
new ResizeObserver(fit).observe(stage);
function endProcessing(){worker?.terminate();worker=null;busy=false;controls()}
$('cancel').onclick=()=>{endProcessing();status('Retouch cancelled. Your selection is still available.')};
$('remove').onclick=()=>{
 if(!editable()||!selected)return;
 if(selected>1800000||selected/(width*height)>.55){status('Select a smaller area. Large regions are difficult to reconstruct.',true);return}
 const pix=imageCtx.getImageData(0,0,width,height).data,selection=maskCtx.getImageData(0,0,width,height).data,bin=new Uint8Array(width*height);
 for(let i=0;i<bin.length;i++)bin[i]=selection[i*4+3]>25?1:0;
 busy=true;cursor.hidden=true;$('progress').value=0;$('progressText').textContent='Retouching image…';status('');controls();
 const version=sourceVersion;
 let minX=width,maxX=-1;for(let i=0;i<bin.length;i++){if(bin[i]){const x=i%width;minX=Math.min(minX,x);maxX=Math.max(maxX,x);}}
 const initialCompare=Math.max(10,Math.min(90,Math.round((minX+maxX)/2/width*100)));
 try{worker=new Worker(new URL('./worker.mjs?v=2.3.0',import.meta.url),{type:'module'});worker.onmessage=({data})=>{
   if(version!==sourceVersion||!busy)return;
   if(data.type==='progress'){$('progress').value=data.value;$('progressText').textContent='Retouching image… '+Math.round(data.value)+'%';return}
   if(data.type==='error'){endProcessing();status(data.message,true);return}
   if(data.type==='done'){imageCtx.putImageData(new ImageData(new Uint8ClampedArray(data.pixels),width,height),0,0);result=true;hasEdit=true;resetSelection();endProcessing();comparePosition=initialCompare;previewMode='compare';renderPreview();status('Retouch complete. Compare the result and download a new copy.');}
 };worker.onerror=()=>{endProcessing();status('Processing failed. Try a smaller selection.',true)};worker.postMessage({pixels:pix.buffer,mask:bin.buffer,width,height,margin:Number($('edgeMargin').value)},[pix.buffer,bin.buffer]);}
 catch(e){endProcessing();status('Unable to start image processing. Use a modern browser and try again.',true)}
};
function renderPreview(){
 const comparing=result&&previewMode==='compare';
 setVisible('originalCanvas',result&&previewMode!=='processed');
 original.style.clipPath=previewMode==='original'?'none':'inset(0 '+(100-comparePosition)+'% 0 0)';
 setVisible('compareControls',comparing);setVisible('compareLine',comparing);
 setVisible('beforeLabel',result&&previewMode!=='processed'&&(!comparing||comparePosition>9));
 setVisible('afterLabel',result&&previewMode!=='original'&&(!comparing||comparePosition<91));
 $('compareLine').style.left=comparePosition+'%';
 $('compareValue').textContent=comparePosition+'%';
 $('compareHandle').setAttribute('aria-valuenow',String(comparePosition));
 $('compareHandle').setAttribute('aria-valuetext',comparePosition+'% original');
 $('compareLeft').disabled=comparePosition<=0;$('compareRight').disabled=comparePosition>=100;
 for(const [id,name] of [['viewOriginal','original'],['viewCompare','compare'],['viewProcessed','processed']])$(id).setAttribute('aria-pressed',String(previewMode===name));
}
function setComparison(value){comparePosition=Math.max(0,Math.min(100,Math.round(value)));renderPreview()}
function setPreview(mode){if(!result)return;previewMode=mode;controls()}
$('viewOriginal').onclick=()=>setPreview('original');
$('viewCompare').onclick=()=>setPreview('compare');
$('viewProcessed').onclick=()=>setPreview('processed');
$('compareLeft').onclick=()=>setComparison(comparePosition-10);
$('compareRight').onclick=()=>setComparison(comparePosition+10);
const handle=$('compareHandle');
function compareFromPointer(e){const r=wrap.getBoundingClientRect();setComparison((e.clientX-r.left)/r.width*100)}
handle.addEventListener('pointerdown',e=>{if(e.button!==0||!result)return;e.preventDefault();handle.focus();comparePointer=e.pointerId;handle.setPointerCapture(e.pointerId);compareFromPointer(e)});
handle.addEventListener('pointermove',e=>{if(e.pointerId===comparePointer)compareFromPointer(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,e=>{if(e.pointerId===comparePointer)comparePointer=null});
handle.addEventListener('keydown',e=>{const moves={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5};if(e.key in moves){e.preventDefault();setComparison(comparePosition+moves[e.key])}else if(e.key==='Home'||e.key==='End'){e.preventDefault();setComparison(e.key==='Home'?0:100)}});
$('continueEdit').onclick=()=>{result=false;resetSelection();controls();status('Select another area to retouch.');};
$('restart').onclick=()=>{if(busy)return;imageCtx.clearRect(0,0,width,height);imageCtx.drawImage(original,0,0);result=false;hasEdit=false;resetSelection();controls();status('Original restored.')};
$('format').onchange=controls;$('quality').oninput=()=>$('qualityValue').textContent=$('quality').value+'%';
$('download').onclick=()=>{
 if(!result||busy)return;const format=$('format').value,quality=Number($('quality').value)/100,ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[format];
 let output=image;
 if(format==='image/jpeg'){output=document.createElement('canvas');output.width=width;output.height=height;const ctx=output.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(image,0,0)}
 output.toBlob(blob=>{if(!blob){status('Unable to export this image.',true);return}if(blob.type!==format){status('This browser does not support the selected format. Choose PNG instead.',true);return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename.replace(/\.[^.]+$/,'')+'-retouched.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Image exported as '+ext.toUpperCase()+'.')},format,quality)
};
document.addEventListener('keydown',e=>{if(!editable()||e.target?.matches('input,select,textarea'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();return}if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.key.toLowerCase()==='b')setTool('brush');if(e.key.toLowerCase()==='e')setTool('erase');if(e.key==='['||e.key===']'){size.value=String(Math.max(5,Math.min(180,Number(size.value)+(e.key===']'?5:-5))));size.dispatchEvent(new Event('input'))}});
controls();
