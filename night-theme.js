import {mountChestLightTracker} from './chest-light-tracker.js';
import {mountAmbientStars} from './ambient-stars.js';
(()=>{
 mountAmbientStars();
 mountChestLightTracker();
 const app=document.querySelector('#app');
 function refine(){
  const hero=app.querySelector('.home-welcome');if(!hero||hero.dataset.nightReady)return;hero.dataset.nightReady='true';
  hero.querySelector('h1').innerHTML='与看山一起，<br>探索<span>不同的观点。</span>';
  hero.querySelector('.home-eyebrow').textContent='KANSHAN / 知识与陪伴的探索空间';
  hero.querySelector('.home-copy p').textContent='从一个好奇开始，连接知识、倾听不同声音。也留一点时间，和看山聊聊自己。';
  const art=document.createElement('div');art.className='ks-night-orbit';art.setAttribute('aria-hidden','true');
  art.title='移入切换形态；动效也会随看山的工作状态变化';
  hero.append(art);
 }
 refine();new MutationObserver(refine).observe(app,{childList:true,subtree:true});
})();
