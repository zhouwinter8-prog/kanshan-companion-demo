// Original Canvas 2D implementation: cursor repulsion plus a damped return spring.
export function advanceParticle(p,target,pointer,dt=1){
 dt=Math.max(0,Math.min(2,dt));
 let fx=(target.x-p.x)*.025,fy=(target.y-p.y)*.025;
 if(pointer.active){const dx=p.x-pointer.x,dy=p.y-pointer.y,d=Math.hypot(dx,dy),radius=43;
  if(d<radius){const strength=Math.pow(1-d/radius,2)*2.8,angle=p.seed??0;fx+=(d>.001?dx/d:Math.cos(angle))*strength;fy+=(d>.001?dy/d:Math.sin(angle))*strength}
 }
 const damping=Math.pow(.88,dt);p.vx=(p.vx+fx*dt)*damping;p.vy=(p.vy+fy*dt)*damping;p.x+=p.vx*dt;p.y+=p.vy*dt;return p;
}
export function mountParticleOrbit(host){
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');host.append(canvas);
 const ctx=canvas.getContext('2d');if(!ctx)return ()=>canvas.remove();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),pointer={active:false,x:0,y:0};
 let width=220,height=184,frame=0,last=0,angle=0,visible=true,disposed=false;
 const particles=Array.from({length:370},(_,i)=>{const y=1-2*(i+.5)/370,r=Math.sqrt(1-y*y),a=i*2.399963;return {sx:r*Math.cos(a),sy:y,sz:r*Math.sin(a),x:width/2+r*Math.cos(a)*59,y:height/2+y*59,vx:0,vy:0,seed:a}});
 function canAnimate(){return !disposed&&!document.hidden&&visible&&host.isConnected&&host.getBoundingClientRect().width>0}
 function draw(time){
  frame=0;if(!canAnimate())return;
  const dt=last?Math.min(2,(time-last)/16.667):1;last=time;if(!reduced.matches)angle+=.0025*dt;
  ctx.clearRect(0,0,width,height);
  const cx=width/2,cy=height/2,c=Math.cos(angle),s=Math.sin(angle),scale=Math.min(width/220,height/184);
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-.4);ctx.strokeStyle='rgba(135,206,240,.27)';ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(0,0,96*scale,21*scale,0,0,Math.PI*2);ctx.stroke();ctx.restore();
  for(const p of particles){
   const z=p.sz*c-p.sx*s,x=p.sx*c+p.sz*s,depth=1+z*.12,target={x:cx+x*59*scale*depth,y:cy+p.sy*59*scale*depth},oldX=p.x,oldY=p.y;
   if(reduced.matches){p.x=target.x;p.y=target.y;p.vx=p.vy=0}else advanceParticle(p,target,pointer,dt);
   const speed=Math.hypot(p.vx,p.vy),alpha=.3+(z+1)*.28;
   if(speed>.35){ctx.strokeStyle=`rgba(150,225,255,${Math.min(.4,speed*.05)})`;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(oldX-p.vx*2,oldY-p.vy*2);ctx.lineTo(p.x,p.y);ctx.stroke()}
   ctx.fillStyle=`rgba(164,228,255,${alpha})`;ctx.beginPath();ctx.arc(p.x,p.y,(z>0?1.15:.7)*scale,0,Math.PI*2);ctx.fill();
  }
  if(!reduced.matches)frame=requestAnimationFrame(draw);
 }
 function schedule(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;if(canAnimate())frame=requestAnimationFrame(draw)}
 function resize(){const rect=host.getBoundingClientRect();if(!rect.width||!rect.height){schedule();return}width=rect.width;height=rect.height;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);schedule()}
 function move(e){if(reduced.matches)return;const r=host.getBoundingClientRect();pointer.active=true;pointer.x=e.clientX-r.left;pointer.y=e.clientY-r.top}
 function leave(){pointer.active=false}
 const intersection=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;schedule()});intersection.observe(host);
 const observer=new ResizeObserver(resize);observer.observe(host);
 host.addEventListener('pointermove',move);host.addEventListener('pointerleave',leave);host.addEventListener('pointercancel',leave);
 document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',schedule);resize();
 return ()=>{disposed=true;cancelAnimationFrame(frame);intersection.disconnect();observer.disconnect();host.removeEventListener('pointermove',move);host.removeEventListener('pointerleave',leave);host.removeEventListener('pointercancel',leave);document.removeEventListener('visibilitychange',schedule);reduced.removeEventListener('change',schedule);canvas.remove()};
}
