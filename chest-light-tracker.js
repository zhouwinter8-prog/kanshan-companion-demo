import {parseGIF,decompressFrames} from './assets/vendor/gifuct-js-2.1.2.js';
const motionCache=new Map();
async function loadMotion(source){
 if(!motionCache.has(source)){
  const job=(async()=>{const r=await fetch(source);if(!r.ok)throw Error('动作素材加载失败');const gif=parseGIF(await r.arrayBuffer());return {width:gif.lsd.width,height:gif.lsd.height,frames:decompressFrames(gif,true).map(({patch,dims,delay,disposalType})=>({patch,dims,delay:Math.max(20,delay||100),disposalType}))}})();
  motionCache.set(source,job);job.catch(()=>motionCache.delete(source));if(motionCache.size>2)motionCache.delete(motionCache.keys().next().value);
 }
 return motionCache.get(source);
}
// Locate the lower white torso, excluding transparent background and black limbs.
export function locateTorso(rgba,width,height){
 const rows=[];let total=0;
 for(let y=0;y<height;y++){
  let count=0,sum=0,left=width,right=-1;
  for(let x=0;x<width;x++){const i=(y*width+x)*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2];if(rgba[i+3]>180&&Math.min(r,g,b)>170&&Math.max(r,g,b)-Math.min(r,g,b)<65){count++;sum+=x;left=Math.min(left,x);right=x;total++}}
  if(count>=Math.max(3,width*.025))rows.push({y,count,x:sum/count,span:right-left+1});
 }
 if(rows.length<8||total>width*height*.65)return null;
 const top=rows[0].y,bottom=rows.at(-1).y,band=rows.filter(r=>r.y>=top+(bottom-top)*.58&&r.y<=top+(bottom-top)*.83);
 const weight=band.reduce((n,r)=>n+r.count,0);if(!weight)return null;
 return {x:band.reduce((n,r)=>n+r.x*r.count,0)/weight/width,y:band.reduce((n,r)=>n+r.y*r.count,0)/weight/height,diameter:band.reduce((n,r)=>n+r.span,0)/band.length*.43/width};
}
export function mapImageAnchor(anchor,image,stage,naturalWidth,naturalHeight){
 const scale=Math.min(image.width/naturalWidth,image.height/naturalHeight),width=naturalWidth*scale,height=naturalHeight*scale;
 // Existing character images use object-fit: contain; centered horizontally, bottom aligned.
 return {x:image.x-stage.x+(image.width-width)/2+anchor.x*width,y:image.y-stage.y+image.height-height+anchor.y*height,size:anchor.diameter*width};
}
export function mountChestLightTracker(){
 const image=document.querySelector('#guideCharacter'),light=document.querySelector('#moodChestLight'),stage=image?.closest('.guide-portrait');if(!image||!light||!stage)return;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const sprite=document.createElement('canvas');sprite.className='guide-fallback guide-motion-canvas';sprite.setAttribute('aria-hidden','true');sprite.hidden=true;stage.append(sprite);const spriteCtx=sprite.getContext('2d');
 const patchCanvas=document.createElement('canvas'),patchCtx=patchCanvas.getContext('2d');
 let frame=0,visible=true,ready=false,motion=null,index=-1,next=0,anchor=null,restore=null,generation=0;
 const animate=()=>{if(frame)cancelAnimationFrame(frame);frame=0;if(!document.hidden&&visible)frame=requestAnimationFrame(tick)};
 function tick(time){
  frame=0;if(document.hidden||!visible)return;
  update(time);
  frame=requestAnimationFrame(tick);
 }
 function update(time=performance.now()){
  if(!image.complete||!image.naturalWidth){light.hidden=true;return}
  const still=image.getAttribute('src')?.includes('breath-kanshan-clear');let box=image.getBoundingClientRect();
  if(still)anchor={x:.52535,y:.59286,diameter:.28};
  else if(ctx&&motion&&spriteCtx&&patchCtx){
   if(index<0||time>=next){
    const previous=motion.frames[index];
    if(previous?.disposalType===2)spriteCtx.clearRect(previous.dims.left,previous.dims.top,previous.dims.width,previous.dims.height);
    else if(previous?.disposalType===3&&restore)spriteCtx.putImageData(restore,0,0);
    index=(index+1)%motion.frames.length;if(!index)spriteCtx.clearRect(0,0,motion.width,motion.height);
    const f=motion.frames[index];restore=f.disposalType===3?spriteCtx.getImageData(0,0,motion.width,motion.height):null;
    patchCanvas.width=f.dims.width;patchCanvas.height=f.dims.height;patchCtx.putImageData(new ImageData(f.patch,f.dims.width,f.dims.height),0,0);spriteCtx.drawImage(patchCanvas,f.dims.left,f.dims.top);
    next=time+f.delay;ctx.clearRect(0,0,96,96);ctx.drawImage(sprite,0,0,96,96);anchor=locateTorso(ctx.getImageData(0,0,96,96).data,96,96);
   }
   sprite.hidden=false;stage.dataset.motionCanvas='true';box=sprite.getBoundingClientRect();
  }else{
   anchor=null;
  }
  if(!anchor||!box.width||!box.height){light.hidden=true;return}
  const mapped=mapImageAnchor(anchor,box,stage.getBoundingClientRect(),image.naturalWidth,image.naturalHeight);
  light.style.left=mapped.x+'px';light.style.top=mapped.y+'px';light.style.width=mapped.size+'px';light.style.height=mapped.size+'px';light.dataset.surface=still?'lens':'motion';light.hidden=false;ready=true;
 }
 async function changeSource(){const token=++generation;motion=null;index=-1;anchor=null;next=0;restore=null;sprite.hidden=true;delete stage.dataset.motionCanvas;light.hidden=true;
  const source=image.getAttribute('src')||'';
  if(/\.gif$/i.test(source)){try{const decoded=await loadMotion(source);if(token!==generation)return;motion=decoded;sprite.width=motion.width;sprite.height=motion.height;update()}catch{if(token===generation)light.hidden=true}}else update();
 }
 const changes=new MutationObserver(changeSource);changes.observe(image,{attributes:true,attributeFilter:['src']});
 const loaded=()=>update();image.addEventListener('load',loaded);document.addEventListener('visibilitychange',animate);
 const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;animate()});observer.observe(stage);
 changeSource();animate();
 return ()=>{generation++;cancelAnimationFrame(frame);changes.disconnect();observer.disconnect();image.removeEventListener('load',loaded);document.removeEventListener('visibilitychange',animate);sprite.remove();delete stage.dataset.motionCanvas;if(ready)light.hidden=true};
}
