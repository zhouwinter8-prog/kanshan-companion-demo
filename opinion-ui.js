(()=>{
 const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const safeUrl=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&(u.hostname==='zhihu.com'||u.hostname.endsWith('.zhihu.com'))?u.href:null}catch{return null}};
 function sourcesHtml(sources){return `<details class="opinion-evidence"><summary>知乎原始来源 · ${sources.length} 条</summary>${sources.map(s=>safeUrl(s.url)?`<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">[${escape(s.ref)}] ${escape(s.title||'查看知乎原文')}</a>`:'').join('')}</details>`}
 window.showOpinionMeta=function(bundle){
  const context=document.querySelector('#context'),p=bundle.profile;if(!context||!p)return;
  const selected=context.querySelector('[data-role-tab][aria-selected="true"]')?.dataset.roleTab||'overview';
  let meta=context.querySelector('.opinion-role-meta');if(!meta){meta=document.createElement('div');meta.className='opinion-role-meta';context.append(meta)}
  const list=(name,items)=>items?.length?`<p><b>${name}</b> ${items.map(escape).join('；')}</p>`:'';
  meta.innerHTML=`<details><summary>观点角色档案 · ${escape(p.name)}</summary><p><b>核心主张</b> ${escape(p.claim)}</p>${list('重视什么',p.priorities)}${list('成立条件',p.premises)}<p><b>最强反方理由</b> ${escape(p.counterargument)}</p>${list('改变判断的条件',p.revisionConditions)}<small>${escape(p.origin)}</small></details>${sourcesHtml(bundle.sources||[])}<small>${escape(bundle.notice)}</small>`;
  let ledger=document.querySelector('#opinionDiscussion');if(!ledger){ledger=document.createElement('details');ledger.id='opinionDiscussion';context.append(ledger)}
  const labels={objection:'反例 / 异议',constraint:'适用条件',question:'待回答问题'};
  ledger.innerHTML=`<summary>多轮分歧记录 · ${(bundle.discussion||[]).length} 条</summary>`+(bundle.discussion?.length?bundle.discussion.map(r=>`<article><b>${labels[r.kind]||'讨论点'} · 第 ${Number(r.turn)} 轮</b><p>${escape(r.issue)}</p><blockquote>你说：“${escape(r.quote)}”</blockquote><small>${escape(r.status)} · AI 归纳，可在对话中纠正</small></article>`).join(''):'<p>提出反例、条件或疑问后，这里会保留讨论线索。</p>');
  let tabs=context.querySelector('.role-tabs');if(!tabs){tabs=document.createElement('div');tabs.className='role-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','观点资料');context.prepend(tabs)}
  tabs.innerHTML=['overview','profile','sources','discussion'].map((id,i)=>`<button type="button" role="tab" id="role-tab-${id}" data-role-tab="${id}" aria-controls="${id==='discussion'?'opinionDiscussion':'role-pane-'+id}" aria-selected="false" tabindex="-1">${['对话','角色档案',`来源 ${bundle.sources?.length||0}`,`分歧 ${bundle.discussion?.length||0}`][i]}</button>`).join('');
  let overview=context.querySelector('#role-pane-overview');if(!overview){for(const node of [...context.childNodes])if(node!==tabs&&node!==meta&&node!==ledger)node.remove();overview=document.createElement('div');overview.id='role-pane-overview';overview.setAttribute('role','tabpanel');overview.setAttribute('aria-labelledby','role-tab-overview');context.insertBefore(overview,meta)}overview.textContent=p.claim;
  const profile=meta.querySelector('details'),sources=meta.querySelector('.opinion-evidence');
  for(const [id,node] of [['profile',profile],['sources',sources],['discussion',ledger]]){node.id=id==='discussion'?'opinionDiscussion':'role-pane-'+id;node.setAttribute('role','tabpanel');node.setAttribute('aria-labelledby','role-tab-'+id);node.open=true;node.tabIndex=0}
  const select=id=>{tabs.querySelectorAll('button').forEach(b=>{const active=b.dataset.roleTab===id;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1});overview.hidden=id!=='overview';profile.hidden=id!=='profile';sources.hidden=id!=='sources';ledger.hidden=id!=='discussion';meta.querySelector(':scope > small').hidden=id!=='sources'};
  tabs.onclick=e=>{const button=e.target.closest('[data-role-tab]');if(button)select(button.dataset.roleTab)};
  tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const buttons=[...tabs.querySelectorAll('button')],i=buttons.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;select(buttons[next].dataset.roleTab);buttons[next].focus()};select(selected);
 };
 window.showOpinionReply=function(node,data){
  const bundle=data.opinion,byRef=new Map(bundle.sources.map(s=>[s.ref,s]));
  node.innerHTML=escape(data.answer).replace(/\[(Z\d+)\]/g,(all,id)=>{const s=byRef.get(id);return s&&safeUrl(s.url)?`<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer" title="${escape(s.title)}">[${id}]</a>`:''})+sourcesHtml(bundle.sources);
  window.showOpinionMeta(bundle);
 };
 window.loadOpinionRole=async function(context){
  const box=document.querySelector('#context');const hint=document.createElement('small');hint.className='role-loading';hint.textContent='正在检索正反论据并整理角色档案…';box.append(hint);
  try{const r=await fetch('/api/opinion-role',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({context,conversationId:window.roamState?.session})});const d=await r.json();if(!r.ok)throw Error(d.error?.message||'角色资料暂不可用');if(window.roamState?.chatContext===context)window.showOpinionMeta(d)}catch(e){if(window.roamState?.chatContext===context){hint.classList.remove('role-loading');hint.textContent=e.message}}finally{if(hint.textContent.startsWith('正在'))hint.remove()}
 };
})();
