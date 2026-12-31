// Deterministic local reconstruction. The mask selects pixels to replace.
// An expanding front estimates structure, then matched neighboring patches
// restore local detail without changing unselected pixels. No network calls.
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
    onProgress(72+Math.round(7*(pass+1)/rounds));
  }
  // A bounded, deterministic patch search restores high-frequency detail that
  // the smooth reconstruction loses. Match nearby source patches to the filled
  // structure and to real pixels at the selection boundary.
  // Cap synthesis work for huge selections; encourage smaller precise masks.
  if(count <= 400000 && localN <= 3000000) {
    const stride=5,radius=4,searchMargin=96;
    const sx0=Math.max(0,left-searchMargin),sy0=Math.max(0,top-searchMargin),
      sx1=Math.min(width-1,right+searchMargin),sy1=Math.min(height-1,bottom+searchMargin);
    const iw=sx1-sx0+2,ih=sy1-sy0+2,integral=new Uint32Array(iw*ih);
    for(let y=1;y<ih;y++){
      let row=0;
      for(let x=1;x<iw;x++){row+=mask[(sy0+y-1)*width+sx0+x-1]?1:0;integral[y*iw+x]=integral[(y-1)*iw+x]+row}
    }
    function cleanPatch(x,y,r){
      if(x-r<sx0||y-r<sy0||x+r>sx1||y+r>sy1)return false;
      const x0=x-r-sx0,y0=y-r-sy0,x1=x+r-sx0+1,y1=y+r-sy0+1;
      return integral[y1*iw+x1]-integral[y0*iw+x1]-integral[y1*iw+x0]+integral[y0*iw+x0]===0;
    }
    const residuals=new Float32Array(localN*3),weights=new Float32Array(localN);
    const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
    let rows=0,totalRows=Math.ceil(h/stride);
    for(let cy=top;cy<=bottom;cy+=stride){
      for(let cx=left;cx<=right;cx+=stride){
        let intersects=false;
        for(let y=Math.max(top,cy-radius);y<=Math.min(bottom,cy+radius)&&!intersects;y++)
          for(let x=Math.max(left,cx-radius);x<=Math.min(right,cx+radius);x++)
            if(mask[y*width+x]){intersects=true;break}
        if(!intersects)continue;
        let best=Infinity,bx=-1,by=-1;
        for(const dist of [7,12,20,32,52,80])for(const [dx,dy] of directions){
          const x=cx+dx*dist,y=cy+dy*dist;if(!cleanPatch(x,y,radius+2))continue;
          let error=0,total=0;
          for(let oy=-radius;oy<=radius;oy+=2)for(let ox=-radius;ox<=radius;ox+=2){
            const tx=cx+ox,ty=cy+oy;if(tx<0||ty<0||tx>=width||ty>=height)continue;
            const tp=(ty*width+tx)*4,sp=((y+oy)*width+x+ox)*4;
            const weight=mask[tp/4]?0.6:2.6;
            for(let c=0;c<3;c++){const d=out[tp+c]-pixels[sp+c];error+=weight*d*d}
            total+=weight;
          }
          const score=error/Math.max(total,1)+dist*.15;
          if(score<best){best=score;bx=x;by=y}
        }
        if(bx<0||best>1900)continue;
        // Extract only the high-frequency component of the donor patch so
        // its low-frequency brightness never replaces the reconstructed tone.
        for(let oy=-radius;oy<=radius;oy++)for(let ox=-radius;ox<=radius;ox++){
          const tx=cx+ox,ty=cy+oy;if(tx<left||tx>right||ty<top||ty>bottom||!mask[ty*width+tx])continue;
          const p=((by+oy)*width+bx+ox)*4;
          if(pixels[p+3]<250)continue;
          const i=(ty-top)*w+tx-left,weight=(radius+1-Math.abs(ox))*(radius+1-Math.abs(oy));
          for(let c=0;c<3;c++){
            let mean=0;
            for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)mean+=pixels[p+(dy*width+dx)*4+c];
            const detail=Math.max(-36,Math.min(36,pixels[p+c]-mean/25));
            residuals[i*3+c]+=detail*weight;
          }
          weights[i]+=weight;
        }
      }
      if(++rows%8===0)onProgress(80+Math.round(18*rows/totalRows));
    }
    for(let j=0;j<tail;j++){
      const i=queue[j];if(!weights[i])continue;
      const p=global(i)*4,edge=Math.min(1,distances[i]/3);
      for(let c=0;c<3;c++)out[p+c]+=residuals[i*3+c]/weights[i]*edge*0.88;
    }
  }
  onProgress(100);return out;
}
