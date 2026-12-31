// Deterministic local reconstruction. The mask selects pixels to replace.
// The expanding front estimates each unknown pixel from already-known neighbors,
// then a short relaxation pass reduces seams. No external model or network calls.
export function inpaint(pixels, mask, width, height, onProgress = () => {}) {
  const n = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || pixels.length !== n * 4 || mask.length !== n) throw new Error('Invalid image data.');
  let count = 0, left = width, top = height, right = -1, bottom = -1;
  for (let i = 0; i < n; i++) if (mask[i]) { count++; const x=i%width,y=(i/width)|0; left=Math.min(left,x); right=Math.max(right,x); top=Math.min(top,y); bottom=Math.max(bottom,y); }
  if (!count) return new Uint8ClampedArray(pixels);
  if (count === n) throw new Error('Leave some unselected image area for reconstruction.');
  if (count > 1800000 || count / n > .55) throw new Error('Select a smaller area for better reconstruction (less than 55% of the image and 1.8 million pixels).');
  const out = new Uint8ClampedArray(pixels);
  // Use a bounded area for the mask front and relaxation.
  left=Math.max(0,left-4); top=Math.max(0,top-4); right=Math.min(width-1,right+4); bottom=Math.min(height-1,bottom+4);
  const w=right-left+1,h=bottom-top+1,localN=w*h;
  const state=new Uint8Array(localN), queue=new Int32Array(count), distances=new Uint16Array(localN);
  const global=i=>(top+Math.floor(i/w))*width+left+i%w;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[(top+y)*width+left+x])state[y*w+x]=1;
  let head=0,tail=0;
  function push(i,d){if(state[i]!==1)return;state[i]=2;distances[i]=d;queue[tail++]=i;}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;if(state[i]!==1)continue;
    if((x>0&&state[i-1]===0)||(x<w-1&&state[i+1]===0)||(y>0&&state[i-w]===0)||(y<h-1&&state[i+w]===0))push(i,1);
  }
  const offsets=[];
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const dist=dx*dx+dy*dy;if(dist>0&&dist<=16)offsets.push([dx,dy,1/(dist**.85)]);}
  onProgress(5);
  while(head<tail){
    const i=queue[head++],x=i%w,y=(i/w)|0,d=distances[i],p=global(i)*4;
    let r=0,g=0,b=0,a=0,total=0;
    // Prefer original surrounding pixels to synthesized neighbors.
    for(const [dx,dy,base] of offsets){
      const nx=x+dx,ny=y+dy;if(nx<0||nx>=w||ny<0||ny>=h)continue;
      const k=ny*w+nx;if(state[k]!==0)continue;
      const weight=base/(1+.16*distances[k]),q=global(k)*4;
      r+=out[q]*weight;g+=out[q+1]*weight;b+=out[q+2]*weight;a+=out[q+3]*weight;total+=weight;
    }
    if(total){out[p]=r/total;out[p+1]=g/total;out[p+2]=b/total;out[p+3]=a/total;}
    state[i]=0;
    if(x>0)push(i-1,d+1);if(x<w-1)push(i+1,d+1);if(y>0)push(i-w,d+1);if(y<h-1)push(i+w,d+1);
    if(head%8192===0)onProgress(5+Math.round(66*head/count));
  }
  if(head!==count)throw new Error('Could not reconstruct the selected area.');
  // Relax seams using known boundaries while preserving every unselected pixel.
  const rounds=count>800000?3:count>250000?5:10;
  for(let pass=0;pass<rounds;pass++){
    for(let j=0;j<tail;j++){
      const i=queue[pass%2?tail-1-j:j],x=i%w,y=(i/w)|0,p=global(i)*4;
      const neighbors=[];if(x>0)neighbors.push(p-4);if(x<w-1)neighbors.push(p+4);if(y>0)neighbors.push(p-width*4);if(y<h-1)neighbors.push(p+width*4);
      for(let c=0;c<4;c++){let sum=0;for(const q of neighbors)sum+=out[q+c];out[p+c]=out[p+c]*.37+sum/neighbors.length*.63;}
    }
    onProgress(72+Math.round(27*(pass+1)/rounds));
  }
  onProgress(100);return out;
}
