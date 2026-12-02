export function stepStarOffset(star,pointer,width,height,dt=1){
 const depth=.3+star.radius*.5;
 let x=0,y=0,near=0;
 if(pointer.active){
  x=(pointer.x/width-.5)*18*depth;y=(pointer.y/height-.5)*14*depth;
  const dx=star.x+x-pointer.x,dy=star.y+y-pointer.y,distance=Math.hypot(dx,dy);
  near=Math.max(0,1-distance/130);
  if(near){const force=near*near*38*depth;x+=(distance>.01?dx/distance:1)*force;y+=(distance>.01?dy/distance:0)*force}
 }
 const ease=1-Math.pow(.83,Math.min(3,Math.max(0,dt)));
 star.dx=(star.dx||0)+(x-(star.dx||0))*ease;star.dy=(star.dy||0)+(y-(star.dy||0))*ease;
 return {x:star.x+star.dx,y:star.y+star.dy,near};
}
export function mountAmbientStars(){
 if(document.querySelector('.ambient-stars'))return;
 const canvas=document.createElement('canvas');canvas.className='ambient-stars';canvas.setAttribute('aria-hidden','true');document.body.prepend(canvas);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(pointer: fine)'),pointer={active:false,x:0,y:0};let width=0,height=0,stars=[],frame=0,last=0;
 function draw(time){
  frame=0;if(document.hidden)return;
  if(time-last>28||reduced.matches){
   const dt=last?Math.min(3,(time-last)/33.33):1;last=time;ctx.clearRect(0,0,width,height);
   if(pointer.active&&!reduced.matches){const glow=ctx.createRadialGradient(pointer.x,pointer.y,0,pointer.x,pointer.y,145);glow.addColorStop(0,'rgba(96,180,244,.055)');glow.addColorStop(1,'rgba(96,180,244,0)');ctx.fillStyle=glow;ctx.fillRect(pointer.x-145,pointer.y-145,290,290)}
   for(const s of stars){const p=reduced.matches?{x:s.x,y:s.y,near:0}:stepStarOffset(s,pointer,width,height,dt),pulse=reduced.matches?1:.72+.28*Math.sin(time*.0004+s.phase),alpha=Math.min(.95,s.alpha*pulse+p.near*.3),radius=s.radius*(1+p.near*.35);
    if(s.radius>1||p.near>.3){const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius*5);glow.addColorStop(0,`rgba(129,204,248,${alpha*.3})`);glow.addColorStop(1,'rgba(129,204,248,0)');ctx.fillStyle=glow;ctx.fillRect(p.x-radius*5,p.y-radius*5,radius*10,radius*10)}
    ctx.beginPath();ctx.fillStyle=`rgba(${s.warm?'208,226,249':'148,208,249'},${alpha})`;ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fill();
   }
  }
  if(!reduced.matches)frame=requestAnimationFrame(draw);
 }
 function start(){cancelAnimationFrame(frame);frame=0;last=0;if(!document.hidden)frame=requestAnimationFrame(draw)}
 function resize(){
  width=innerWidth;height=innerHeight;const dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  const count=Math.min(400,Math.max(70,Math.round(width*height/3300)));let seed=74329;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  stars=Array.from({length:count},()=>({x:random()*width,y:random()*height,radius:.4+Math.pow(random(),3)*1.2,phase:random()*Math.PI*2,alpha:.22+random()*.55,warm:random()>.6}));canvas.dataset.starCount=String(count);start();
 }
 function move(event){if(reduced.matches||!fine.matches||event.pointerType==='touch')return;pointer.active=true;pointer.x=event.clientX;pointer.y=event.clientY;canvas.dataset.interacting='true'}
 function leave(){pointer.active=false;canvas.dataset.interacting='false'}
 function pointerOut(event){if(!event.relatedTarget)leave()}
 function visibility(){if(document.hidden)leave();start()}
 function preference(){leave();start()}
 addEventListener('pointermove',move,{passive:true});addEventListener('pointerout',pointerOut,{passive:true});addEventListener('blur',leave);addEventListener('resize',resize);document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',preference);resize();
 return ()=>{cancelAnimationFrame(frame);removeEventListener('pointermove',move);removeEventListener('pointerout',pointerOut);removeEventListener('blur',leave);removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',preference);canvas.remove()};
}
