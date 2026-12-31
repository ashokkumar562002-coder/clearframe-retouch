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
  // When the surroundings reveal a repeatable pattern, reconstruct it from a
  // coherent unmasked region instead of blurring or inventing its structure.
  if(count>=36 && count<=300000 && (right-left+1)*(bottom-top+1)<=420000){
    onProgress(2);
    const donor=findCoherentDonor(pixels,mask,width,height,{left,top,right,bottom});
    if(donor){
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const i=y*width+x;if(!mask[i])continue;
        const src=((y+donor.dy)*width+x+donor.dx)*4;
        for(let c=0;c<3;c++)out[i*4+c]=pixels[src+c]+donor.bias[c];
        out[i*4+3]=pixels[src+3];
      }
      onProgress(100);return out;
    }
  }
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
  // Recover lines and boundaries that cross the mask. Opposite clean samples
  // along a coherent direction give a much stronger structural estimate than
  // averaging across an edge. Limit the search and reject ambiguous pairs.
  if(count <= 400000) {
    const axes=[[1,0],[0,1],[1,1],[1,-1]];
    for(let j=0;j<tail;j++){
      const i=queue[j],p=global(i),x=p%width,y=(p/width)|0;
      if(pixels[p*4+3]<250)continue;
      let best=Infinity,second=Infinity,choice=null;
      for(const [dx,dy] of axes){
        let a=0,b=0,pa=-1,pb=-1;
        for(let k=1;k<=96;k++){
          const xx=x-dx*k,yy=y-dy*k;
          if(xx<0||xx>=width||yy<0||yy>=height)break;
          const q=yy*width+xx;if(!mask[q]){a=k;pa=q*4;break}
        }
        for(let k=1;k<=96;k++){
          const xx=x+dx*k,yy=y+dy*k;
          if(xx<0||xx>=width||yy<0||yy>=height)break;
          const q=yy*width+xx;if(!mask[q]){b=k;pb=q*4;break}
        }
        if(pa<0||pb<0||pixels[pa+3]<250||pixels[pb+3]<250)continue;
        let diff=0;
        for(let c=0;c<3;c++)diff+=(pixels[pa+c]-pixels[pb+c])**2;
        const agreement=Math.sqrt(diff/3);
        const score=agreement+(a+b)*.09*Math.hypot(dx,dy);
        if(score<best){second=best;best=score;choice={pa,pb,a,b,agreement}}
        else second=Math.min(second,score);
      }
      if(!choice||!Number.isFinite(second)||choice.agreement>22||second-best<7)continue;
      const {pa,pb,a,b}=choice,t=a/(a+b);
      let delta=0;const color=[];
      for(let c=0;c<3;c++){color[c]=pixels[pa+c]*(1-t)+pixels[pb+c]*t;delta+=(color[c]-out[p*4+c])**2}
      // A subtle gradient needs no correction. Strong directional evidence
      // restores contrast; blend only when the opposing samples really agree.
      const contrast=Math.sqrt(delta/3);
      const confidence=Math.min(1,(second-best-7)/22)*Math.min(1,Math.max(0,contrast-9)/20)*Math.max(0,1-choice.agreement/25);
      for(let c=0;c<3;c++)out[p*4+c]=out[p*4+c]*(1-confidence)+color[c]*confidence;
    }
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


// Expand the user's selection by a small, explicitly chosen pixel margin.
// Separable sliding windows keep this linear even on large originals.
export function expandMask(mask,width,height,radius=0){
  const r=Math.min(12,Math.max(0,Math.round(Number(radius)||0)));
  if(!r)return mask;
  const horizontal=new Uint8Array(mask.length),expanded=new Uint8Array(mask.length);
  for(let y=0;y<height;y++){
    const row=y*width;let sum=0;
    for(let x=0;x<=Math.min(r,width-1);x++)sum+=mask[row+x]?1:0;
    for(let x=0;x<width;x++){
      horizontal[row+x]=sum>0?1:0;
      if(x-r>=0)sum-=mask[row+x-r]?1:0;
      if(x+r+1<width)sum+=mask[row+x+r+1]?1:0;
    }
  }
  for(let x=0;x<width;x++){
    let sum=0;
    for(let y=0;y<=Math.min(r,height-1);y++)sum+=horizontal[y*width+x];
    for(let y=0;y<height;y++){
      expanded[y*width+x]=sum>0?1:0;
      if(y-r>=0)sum-=horizontal[(y-r)*width+x];
      if(y+r+1<height)sum+=horizontal[(y+r+1)*width+x];
    }
  }
  return expanded;
}


// A bounded regional exemplar search. A donor is accepted only if the same
// translation explains the visible neighborhood on multiple sides. Independent
// validation on a denser set prevents a sparse search from selecting a bad
// match, and disjoint donor bounds prevent copying any part of the mark.
function findCoherentDonor(pixels,mask,w,h,box){
  const {left,top,right,bottom}=box,margin=10;
  const l=Math.max(0,left-margin),t=Math.max(0,top-margin),r=Math.min(w-1,right+margin),b=Math.min(h-1,bottom+margin);
  const points=[],step=Math.max(1,Math.floor(Math.sqrt(((r-l+1)*(b-t+1))/1800)));
  let localDetail=0,edges=0;
  for(let y=t;y<=b;y+=step)for(let x=l;x<=r;x+=step){
    const i=y*w+x,p=i*4;if(mask[i]||pixels[p+3]<250)continue;
    points.push({x,y,p});
    if(x+1<w&&!mask[i+1]){for(let c=0;c<3;c++)localDetail+=Math.abs(pixels[p+c]-pixels[p+4+c]);edges+=3;}
    if(y+1<h&&!mask[i+w]){for(let c=0;c<3;c++)localDetail+=Math.abs(pixels[p+c]-pixels[p+w*4+c]);edges+=3;}
  }
  if(points.length<48||!edges||localDetail/edges<3)return null;
  // Stratify to keep every part of the context represented.
  const sample=(n)=>Array.from({length:Math.min(n,points.length)},(_,i)=>points[Math.floor(i*points.length/Math.min(n,points.length))]);
  const coarse=sample(100),fine=sample(720),best=[];
  const range=Math.min(320,Math.max(96,right-left+24,bottom-top+24));
  const minX=Math.max(-range,-left),maxX=Math.min(range,w-1-right),minY=Math.max(-range,-top),maxY=Math.min(range,h-1-bottom);
  function admissible(dx,dy){
    return dx>=minX&&dx<=maxX&&dy>=minY&&dy<=maxY&&
      (right+dx<left||left+dx>right||bottom+dy<top||top+dy>bottom);
  }
  function score(dx,dy,pts){
    const delta=(dy*w+dx)*4;
    let sum=[0,0,0],sq=0,valid=0;
    for(const {p,x,y} of pts){
      if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
      const q=p+delta;if(mask[q/4]||pixels[q+3]<250)continue;valid++;
      for(let c=0;c<3;c++){const d=pixels[p+c]-pixels[q+c];sum[c]+=d;sq+=d*d;}
    }
    if(valid<pts.length*.78)return null;
    const bias=sum.map(v=>Math.max(-12,Math.min(12,v/valid)));
    let mse=sq;for(let c=0;c<3;c++)mse+=bias[c]*bias[c]*valid-2*sum[c]*bias[c];
    return {dx,dy,bias,error:Math.sqrt(Math.max(0,mse)/(valid*3))};
  }
  function consider(dx,dy){
    if(!admissible(dx,dy))return;
    const result=score(dx,dy,coarse);if(!result)return;
    const value=result.error+Math.hypot(dx,dy)*.002;
    if(best.length>=12&&value>=best[best.length-1].value)return;
    best.push({...result,value});best.sort((a,b)=>a.value-b.value);if(best.length>12)best.pop();
  }
  for(let dy=minY;dy<=maxY;dy+=4)for(let dx=minX;dx<=maxX;dx+=4)consider(dx,dy);
  // Strongly aligned motifs can have single-pixel periods; sample the
  // complete horizontal and vertical axes, not just the coarse grid.
  for(let dx=minX;dx<=maxX;dx++)consider(dx,0);
  for(let dy=minY;dy<=maxY;dy++)consider(0,dy);
  // Dense search nearby also finds narrow repeating motifs.
  for(let dy=Math.max(minY,-48);dy<=Math.min(maxY,48);dy++)for(let dx=Math.max(minX,-48);dx<=Math.min(maxX,48);dx++)consider(dx,dy);
  let winner=null;
  const visited=new Set();
  for(const c of best)for(let dy=c.dy-4;dy<=c.dy+4;dy++)for(let dx=c.dx-4;dx<=c.dx+4;dx++){
    if(!admissible(dx,dy))continue;const key=dx+','+dy;if(visited.has(key))continue;visited.add(key);
    const result=score(dx,dy,fine);if(!result)continue;
    if(!winner||result.error+Math.hypot(dx,dy)*.002<winner.error+Math.hypot(winner.dx,winner.dy)*.002)winner=result;
  }
  if(!winner||winner.error>Math.min(7,localDetail/edges*.50))return null;
  // A good mean error is not enough if one side is poorly matched.
  const delta=(winner.dy*w+winner.dx)*4;let bad=0,valid=0;
  for(const {p,x,y} of fine){if(x+winner.dx<0||x+winner.dx>=w||y+winner.dy<0||y+winner.dy>=h||mask[(p+delta)/4]||pixels[p+delta+3]<250)continue;valid++;let e=0;for(let c=0;c<3;c++)e+=Math.abs(pixels[p+c]-pixels[p+delta+c]-winner.bias[c]);if(e/3>13)bad++;}
  if(bad>valid*.06)return null;
  // Reject a donor with transparent pixels in the actual replacement.
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){const i=y*w+x;if(mask[i]&&(pixels[i*4+3]<250||pixels[(i*4)+delta+3]<250))return null;}
  return winner;
}
