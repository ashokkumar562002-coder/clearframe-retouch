import {inpaint,expandMask} from './inpaint.mjs?v=2.2.0';
self.onmessage = ({data}) => {
  try {
    const pixels = new Uint8ClampedArray(data.pixels);
    const result = inpaint(pixels,expandMask(new Uint8Array(data.mask),data.width,data.height,data.margin),data.width,data.height,value=>self.postMessage({type:'progress',value}));
    self.postMessage({type:'done',pixels:result.buffer},[result.buffer]);
  } catch(error) { self.postMessage({type:'error',message:error.message || 'Unable to retouch image.'}); }
};
