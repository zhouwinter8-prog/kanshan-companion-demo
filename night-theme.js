(()=>{
 const app=document.querySelector('#app');
 function refine(){
  const hero=app.querySelector('.home-welcome');if(!hero||hero.dataset.nightReady)return;hero.dataset.nightReady='true';
  hero.querySelector('h1').innerHTML='与看山一起，<br>探索<span>不同的观点。</span>';
  hero.querySelector('.home-eyebrow').textContent='KANSHAN / 知识与陪伴的探索空间';
  hero.querySelector('.home-copy p').textContent='从一个好奇开始，连接知识、倾听不同声音。也留一点时间，和看山聊聊自己。';
  const art=document.createElement('div');art.className='ks-night-orbit';art.setAttribute('aria-hidden','true');
  let dots='';for(let i=0;i<270;i++){const y=1-2*(i+.5)/270,r=Math.sqrt(1-y*y),a=i*2.399963,x=r*Math.cos(a),z=r*Math.sin(a);dots+=`<circle cx="${100+x*61}" cy="${80+y*61}" r="${z>0?1.1:.65}" fill="#a2e4ff" opacity="${.3+(z+1)*.3}"/>`}
  art.innerHTML=`<svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg">${dots}<ellipse cx="100" cy="80" rx="92" ry="19" transform="rotate(-24 100 80)" fill="none" stroke="#83bfdf" stroke-width=".7" opacity=".8"/></svg>`;
  hero.append(art);
 }
 refine();new MutationObserver(refine).observe(app,{childList:true,subtree:true});
})();
