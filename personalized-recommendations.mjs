const starters=['生成式AI','考研','人工智能对齐','美伊关系'];
const clean=x=>typeof x==='string'?x.trim().slice(0,160):'';
export function normalizeInterests(rows,now=Date.now()){
 const seen=new Set();return (Array.isArray(rows)?rows:[]).slice(0,40).flatMap(r=>{
  const query=clean(r?.query),id=query.toLocaleLowerCase();if(!query||seen.has(id))return [];seen.add(id);
  const at=Math.min(now,Number(r.lastAt)||now);if(now-at>30*86400000)return [];
  return [{query,count:Math.min(100,Math.max(1,Number(r.count)||1)),lastAt:at,related:(Array.isArray(r.related)?r.related:[]).map(clean).filter(Boolean).slice(0,5)}];
 });
}
export function recommend({history=[],ignored=[],topics={},offset=0,now=Date.now()}={}){
 const interests=normalizeInterests(history,now).sort((a,b)=>weight(b)-weight(a));
 function weight(r){return (1+Math.log2(r.count+1))*Math.pow(.5,(now-r.lastAt)/604800000)}
 const blocked=new Set((Array.isArray(ignored)?ignored:[]).map(x=>clean(x).toLocaleLowerCase()));
 const searched=new Set(interests.map(x=>x.query.toLocaleLowerCase())),pool=new Map();
 function add(title,interest,bonus=1){
  title=clean(title);const key=title.toLocaleLowerCase();if(!title||blocked.has(key)||searched.has(key)||title.includes('\ufffd'))return;
  const score=weight(interest)*bonus;
  if((pool.get(key)?.score||0)<score)pool.set(key,{title,reason:`因为你搜索过「${interest.query}」`,basedOn:interest.query,score});
 }
 for(const interest of interests){
  const topic=topics[interest.query.toLocaleLowerCase()]||Object.values(topics).find(t=>t?.name?.toLocaleLowerCase()===interest.query.toLocaleLowerCase());
  for(const branch of topic?.branches||[])add(branch.title,interest,1.2);
  for(const source of topic?.sources||[])add(source.title,interest,.95);
  for(const related of interest.related)add(related,interest,1);
  // Shared tags provide a second route when a searched topic is related to another cached topic.
  const tags=new Set(topic?.tags||[]);
  for(const t of Object.values(topics))if(t?.name&&(t.tags||[]).some(tag=>tags.has(tag)))add(t.name,interest,.85);
 }
 const candidates=[...pool.values()].sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title));
 const shift=Math.max(0,Math.floor(Number(offset)||0))%Math.max(1,candidates.length);
 const rotated=[...candidates.slice(shift),...candidates.slice(0,shift)];
 const chosen=rotated.slice(0,3),used=new Set(chosen.map(x=>x.title.toLocaleLowerCase()));
 const discovery=[...Object.values(topics).map(t=>t?.name),...starters].map(clean).filter(t=>t&&!used.has(t.toLocaleLowerCase())&&!blocked.has(t.toLocaleLowerCase())&&!searched.has(t.toLocaleLowerCase()));
 const needed=4-chosen.length;
 for(const title of [...new Set(discovery)].slice(shift%Math.max(1,discovery.length)).concat(discovery).filter((t,i,a)=>a.indexOf(t)===i).slice(0,needed))chosen.push({title,reason:interests.length?'换个方向看看':'探索起点',basedOn:null});
 return {personalized:chosen.some(x=>x.basedOn),interestCount:interests.length,items:chosen.map(({score,...x})=>x),notice:interests.length?'根据近 30 天的搜索推荐，保留少量新方向。':'先搜索一个词条，推荐会随你的探索更新。'};
}
