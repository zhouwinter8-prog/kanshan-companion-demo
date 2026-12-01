(()=>{
 const key='kanshan.search-interests.v1',initialized=key+'.initialized';let batch=0,request=0;
 const read=(name,fallback)=>{try{const value=JSON.parse(localStorage.getItem(name))??fallback;return Array.isArray(fallback)&&!Array.isArray(value)?fallback:value}catch{return fallback}};
 function history(){return read(key,[]).filter(r=>r&&typeof r.query==='string'&&Date.now()-(Number(r.lastAt)||0)<=30*86400000)}
 function record(query,related=[]){
  query=String(query||'').trim().slice(0,160);if(!query)return;
  const rows=history(),old=rows.find(r=>r.query===query);
  const item={query,count:Math.min(100,(old?.count||0)+1),lastAt:Date.now(),related:related.filter(x=>typeof x==='string'&&x.trim()).slice(0,5).map(x=>x.slice(0,160))};
  try{localStorage.setItem(key,JSON.stringify([item,...rows.filter(r=>r.query!==query)].slice(0,30)));localStorage.setItem(initialized,'true')}catch{}
  batch=0;
 }
 function migrate(){
  if(localStorage.getItem(initialized))return;
  const old=[...read('recentTopics',[]),...read('visited',[])].filter(x=>typeof x==='string');
  const unique=[...new Set(old)].slice(0,20);try{localStorage.setItem(key,JSON.stringify(unique.map((query,i)=>({query,count:1,lastAt:Date.now()-i*86400000,related:[]}))));localStorage.setItem(initialized,'true')}catch{}
 }
 async function load(){
  migrate();const box=document.querySelector('#hot');if(!box)return;
  const mine=++request;box.innerHTML='<p class="note" role="status">正在整理适合你的主题…</p>';
  let controls=document.querySelector('#recommendationControls');if(!controls){controls=document.createElement('div');controls.id='recommendationControls';controls.className='recommendation-controls';controls.innerHTML='<button type="button" class="quiet" id="clearRecommendationPreferences">重置推荐偏好</button>';box.after(controls);controls.querySelector('button').onclick=()=>{try{localStorage.setItem(key,'[]');localStorage.setItem(initialized,'true');localStorage.removeItem('ignoredTopics')}catch{}batch=0;window.renderRecommendations?.();load()}}
  const update=document.querySelector('#refreshHot');if(update){update.textContent='换一批';update.onclick=()=>{batch+=3;load()}}
  try{
   const r=await fetch('/api/recommendations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({history:history(),ignored:read('ignoredTopics',[]),offset:batch})});
   if(!r.ok)throw Error();const data=await r.json();if(mine!==request||document.querySelector('#hot')!==box)return;
   box.replaceChildren();
   for(const item of data.items){
    const article=document.createElement('article');article.className='card-hot personalized-card';
    const open=document.createElement('button');open.type='button';open.className='recommendation-open';
    const reason=document.createElement('span');reason.className='hot-meta';reason.textContent=item.reason;
    const title=document.createElement('b');title.textContent=item.title;open.append(reason,title);open.onclick=()=>window.openTopic(item.title);
    const menu=document.createElement('details');menu.className='recommendation-menu';const summary=document.createElement('summary');summary.textContent='···';summary.setAttribute('aria-label',`管理推荐：${item.title}`);const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='recommendation-dismiss';dismiss.textContent='不感兴趣';dismiss.onclick=()=>{const ignored=read('ignoredTopics',[]);try{localStorage.setItem('ignoredTopics',JSON.stringify([...new Set([...ignored,item.title])]))}catch{}window.renderRecommendations?.();load()};menu.append(summary,dismiss);
    article.append(open,menu);box.append(article);
   }
   const note=box.parentElement.querySelector(':scope > .note');if(note)note.textContent=data.notice;
   if(!data.items.length)box.textContent='暂时没有更多推荐，试着搜索一个新主题。';
  }catch{if(mine===request&&document.querySelector('#hot')===box)box.textContent='推荐暂时不可用，请点击“换一批”重试。'}
 }
 window.kanshanRecommendations={record,load};
})();
