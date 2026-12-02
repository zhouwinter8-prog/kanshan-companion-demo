(()=>{
 document.documentElement.dataset.type='software';
 const brand=document.querySelector('.brand-name');if(brand)brand.textContent='词条漫游';
 const mark=document.querySelector('.brandmark');if(mark){const icon=document.createElement('img');icon.src='/assets/brand/zhihu-hd.png';icon.alt='知乎';icon.width=32;icon.height=32;mark.replaceChildren(icon)}
 const en=document.querySelector('.brand small');if(en)en.textContent='KNOWLEDGE EXPLORER';
 const header=document.querySelector('.topbar');
 const nav=document.createElement('nav');nav.className='ks-nav';nav.setAttribute('aria-label','主导航');
 nav.innerHTML='<button type="button" data-ks-nav="explore">探索词条</button><button type="button" data-ks-nav="notes">我的札记</button><button type="button" data-ks-nav="chat">和看山聊聊</button>';
 header.append(nav);
 nav.addEventListener('click',e=>{const action=e.target.closest('[data-ks-nav]')?.dataset.ksNav;if(action==='explore'){window.home?.();document.querySelector('#query')?.focus()}if(action==='notes')window.companionShowTab?.('notes');if(action==='chat')document.querySelector('#guideAsk')?.click()});
 const skip=document.createElement('a');skip.className='ks-skip';skip.href='#app';skip.textContent='跳到探索内容';document.body.prepend(skip);document.querySelector('#app')?.setAttribute('tabindex','-1');
 document.querySelectorAll('[data-comp-tab]').forEach(b=>{b.textContent={guide:'看山',notes:'札记',rhythm:'专注'}[b.dataset.compTab]||b.textContent});
 const tools=document.querySelector('.guide-quick-tools');if(tools){const details=document.createElement('details');details.className='ks-tools';details.innerHTML='<summary>陪伴小工具</summary>';tools.before(details);details.append(tools)}
 function refine(){
  document.title=window.roamState?.topic?window.roamState.topic+" · 看山知识漫游":"看山 · 知识漫游";
  const discoveryTitle=document.querySelector('.home-discover .home-section-head h2');if(discoveryTitle&&discoveryTitle.textContent!=='发现新方向')discoveryTitle.textContent='发现新方向';
  const home=document.querySelector('.home');
  if(home&&!home.querySelector('.home-personalized')){
   const discover=home.querySelector('.home-discover'),head=discover?.querySelector('.hot-head'),hot=discover?.querySelector('#hot');
   if(head&&hot){const section=document.createElement('section');section.className='home-personalized';section.setAttribute('aria-labelledby','personalizedTitle');const title=document.createElement('h2');title.id='personalizedTitle';title.textContent='今日推荐';head.querySelector('b').replaceWith(title);section.append(head,hot);const controls=discover.querySelector('#recommendationControls'),note=discover.querySelector(':scope > .note:not(#discoveryNotice)');if(controls)section.append(controls);if(note)section.append(note);home.querySelector('.home-columns').before(section)}
  }
  const hero=document.querySelector('.home-copy');if(hero&&!hero.dataset.refined){hero.dataset.refined='true';hero.querySelector('h1').textContent='和看山，聊出不同视角';hero.querySelector('p').textContent='从一个词条开始，探索知乎讨论，找到不同观点，再和刘看山聊一聊。';hero.querySelector('.home-eyebrow').textContent='知乎里的知识，也可以聊着探索';document.querySelector('#query')?.setAttribute('aria-label','想探索的词条');document.querySelector('#query')?.setAttribute('placeholder','你想了解什么？例如：人工智能、考研');}
  document.querySelectorAll('.card-entry,.card-hot:not(.personalized-card),.branch[onclick]').forEach(card=>{if(card.dataset.keyboardReady)return;card.dataset.keyboardReady='true';card.tabIndex=0;card.setAttribute('role','button');card.addEventListener('keydown',e=>{if(e.target!==card)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}})});
 }
 refine();new MutationObserver(refine).observe(document.querySelector('#app'),{childList:true,subtree:true});
})();
