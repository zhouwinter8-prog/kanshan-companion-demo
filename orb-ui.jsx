import React,{useState,useRef,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {ThinkingOrb,scaleCounts,scaleRadii} from 'thinking-orbs';
import {MODE_FRAMES,resolvePreset,paintFrame} from 'thinking-orbs/engine';

// A React island for waiting indicators; the existing page owns requests and replies.
const roots=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const selector='#pending,.loading-mark,.role-loading,.ks-night-orbit';
function heroState(){
 if(document.querySelector('#pending'))return window.roamState?.chatContext?.persona==='opinion'?'solving':'working';
 if(document.querySelector('.role-loading,.loading-mark,#recommendations [role=status],#hot [role=status]'))return 'searching';
 return 'breathing';
}
function HeroOrb({state,paused}){
 const [hover,setHover]=useState(false),ref=useRef(null),mode=hover&&state==='breathing'?'shaping':state;
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas.getContext('2d');if(!ctx)return;
  const size=176,dpr=Math.min(devicePixelRatio||1,2),scale=size/64,preset=resolvePreset(mode,64),backdrop=resolvePreset('connecting',64);
  const opts=scaleRadii(scaleCounts(preset.opts,2.5),.75),backOpts=scaleRadii(scaleCounts(backdrop.opts,2.2),.7);
  canvas.width=Math.round(size*dpr);canvas.height=Math.round(size*dpr);
  let raf=0,visible=true;
  const draw=t=>{raf=0;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.setTransform(dpr*scale,0,0,dpr*scale,0,0);const clock=paused?.6:t/1000;ctx.globalAlpha=.48;paintFrame(ctx,MODE_FRAMES[backdrop.mode](64,clock*.16,backOpts),true,{r:130,g:200,b:245});ctx.globalAlpha=1;paintFrame(ctx,MODE_FRAMES[preset.mode](64,clock*preset.speed*.8,opts),true,{r:162,g:228,b:255});if(!paused&&visible)raf=requestAnimationFrame(draw)};
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cancelAnimationFrame(raf);if(visible)raf=requestAnimationFrame(draw)});observer.observe(canvas);draw(performance.now());
  return ()=>{cancelAnimationFrame(raf);observer.disconnect()};
 },[mode,paused]);
 return <canvas ref={ref} className="hero-orb-canvas" data-engine="thinking-orbs" data-state={mode} width={176} height={176} onPointerEnter={()=>setHover(true)} onPointerLeave={()=>setHover(false)}/>;
}
function mount(host){
 if(roots.has(host))return;
 const isChat=host.id==='pending',isPage=host.classList.contains('loading-mark'),isHero=host.classList.contains('ks-night-orbit');
 const state=isHero?heroState():isChat?(window.roamState?.chatContext?.persona==='opinion'?'solving':'working'):'searching';
 const size=isChat||isPage||isHero?64:20;
 const label=host.textContent.trim()||(isChat?'看山正在思考…':'正在整理知识线索…');
 const slot=document.createElement('span');slot.className='thinking-orb-slot';slot.setAttribute('aria-hidden','true');
 slot.style.width=(isHero?176:size)+'px';slot.style.height=(isHero?176:size)+'px';
 const text=document.createElement('span');text.className='thinking-orb-label';text.textContent=label;
 host.replaceChildren(slot,...(isPage||isHero?[]:[text]));if(!isHero){host.classList.add('orb-awaiting');host.setAttribute('role','status');host.setAttribute('aria-label',label)}
 const root=createRoot(slot);roots.set(host,{root,slot,state,size,isPage,isHero});render(host);
 if(isChat)host.parentElement.scrollTop=host.parentElement.scrollHeight;
}
function render(host){const item=roots.get(host);if(!item)return;const paused=document.hidden||reduced.matches;host.dataset.orbState=item.state;item.root.render(item.isHero?<HeroOrb state={item.state} paused={paused}/>:<ThinkingOrb state={item.state} size={item.size} theme="dark" paused={paused}/>)}
function release(host){
 const item=roots.get(host);if(!item)return;roots.delete(host);item.root.unmount();host.classList.remove('orb-awaiting');host.removeAttribute('role');host.removeAttribute('aria-label');
}
function scan(){
 for(const [host,item] of roots)if(!host.isConnected||!host.matches(selector)||item.slot.parentElement!==host)release(host);
 document.querySelectorAll(selector).forEach(mount);
 for(const [host,item] of roots)if(item.isHero){const state=heroState();if(state!==item.state){item.state=state;render(host)}}
}
const observer=new MutationObserver(scan);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['id','class']});
const pause=()=>{for(const host of roots.keys())render(host)};
document.addEventListener('visibilitychange',pause);reduced.addEventListener('change',pause);
window.kanshanOrb={finish:release};scan();
