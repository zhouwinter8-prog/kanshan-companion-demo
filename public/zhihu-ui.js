const make=(tag,text,className)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(className)el.className=className;return el;};
function safeUrl(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}}
function link(title,url){if(!safeUrl(url))return make('strong',title);const a=make('a',title);a.href=safeUrl(url);a.target='_blank';a.rel='noopener noreferrer';return a;}
export function renderZhihuSources(host,research){
  host.querySelector('.zhihu-provenance')?.remove();if(!research)return;
  const bubble=host.querySelector('.bubble');
  if(bubble){
    const text=bubble.textContent,fragment=document.createDocumentFragment();let offset=0;
    for(const match of text.matchAll(/\[(Z\d+)\]/g)){
      fragment.append(document.createTextNode(text.slice(offset,match.index)));
      const source=research.sources?.find(item=>item.ref===match[1]);
      fragment.append(source&&safeUrl(source.url)?link(match[0]+' ↗',source.url):document.createTextNode(match[0]));offset=match.index+match[0].length;
    }
    fragment.append(document.createTextNode(text.slice(offset)));bubble.replaceChildren(fragment);
  }
  const panel=make('details','','zhihu-provenance');panel.open=true;
  const count=research.sources?.length||0;
  panel.append(make('summary',research.status==='unavailable'?'知乎检索暂未完成':research.status==='skipped'?'本轮先照顾眼前的安全':count?`知乎原文链接 · ${count} 条${research.zhidaUsed?' · 已参考直答':''}`:'知乎暂未找到相关资料'));
  if(research.error)panel.append(make('p',research.error));
  if(count){panel.append(make('small','以下是检索摘要；标注 [Z] 的来源被正文引用。社区观点需结合原文判断。'));
    for(const source of research.sources){const card=make('article','','zhihu-source');card.append(link(`[${source.ref}] ${source.title}`,source.url));
      card.append(make('small',[source.author,source.kind==='hot'?'热榜议题':source.kind==='knowledge'?'知识库片段':source.kind==='global'?'全网摘要':'公开摘要',source.cited?'正文引用':'检索参考'].filter(Boolean).join(' · ')));
      if(source.text)card.append(make('p',source.text.slice(0,140)));
      if(safeUrl(source.url))card.append(link('阅读原文 ↗',source.url));
      panel.append(card);}
    if(research.retrievedAt)panel.append(make('small','检索于 '+new Date(research.retrievedAt).toLocaleString('zh-CN')+(research.cached?' · 使用有效缓存':'')));
  }host.append(panel);
}
export function initZhihuKnowledge({api,draft,notify}){
  let selected=null;const $=id=>document.getElementById(id);
  function select(input){selected=input;$('knowledge-choice').hidden=!input;$('knowledge-choice-label').textContent=input?`本轮参考知乎：${input.query||'当前热榜'}`:'';}
  $('knowledge-remove').onclick=()=>select(null);
  function use(input){select(input);draft(input.kind==='answers'?`帮我梳理这个问题下的不同观点：${input.query}`:`请结合知乎资料聊聊：${input.query||'现在的热点'}`);notify('已选定公开检索主题，发送聊天时会参考这些资料。');}
  async function show(input){
    const controls=$('zhihu-panel').querySelectorAll('button');controls.forEach(b=>b.disabled=true);$('zhihu-status').textContent='正在查找知乎资料…';
    try{
      const result=await (input.kind==='hot'?api('/api/zhihu/hot'):api('/api/zhihu/search','POST',input));
      $('zhihu-results').replaceChildren();
      $('zhihu-status').textContent=result.items.length?`${result.items.length} 条资料 · ${result.cached?'有效缓存':'刚刚检索'}`:result.emptyReason||'没有找到资料，可换一个主题。';
      if(result.items.length){const useAll=make('button',input.kind==='hot'?'和看山聊热榜':'用这些资料和看山聊');useAll.type='button';useAll.onclick=()=>use(input);$('zhihu-results').append(useAll);}
      for(const item of result.items){const card=make('article','','zhihu-source');card.append(link(item.title,item.url));if(item.author)card.append(make('small',item.author));if(item.text)card.append(make('p',item.text.slice(0,180)));
        if(/^https:\/\/www\.zhihu\.com\/question\/\d+\/?(?:\?.*)?$/.test(item.url)){const discuss=make('button','聊这个问题');discuss.type='button';discuss.onclick=()=>use({kind:'answers',questionUrl:item.url,query:item.title.slice(0,200)});card.append(discuss);}
        $('zhihu-results').append(card);}
    }catch(error){$('zhihu-status').textContent=error.message;}
    finally{controls.forEach(b=>b.disabled=false);}
  }
  $('zhihu-form').onsubmit=e=>{e.preventDefault();const query=$('zhihu-query').value.trim(),kind=$('zhihu-local').checked?'local':$('zhihu-source').value;const base=$('zhihu-base').value;if(query)void show({kind,query,sortBy:$('zhihu-sort')?.value||undefined,...(kind==='knowledge'?{scope:'public',knowledgeBaseIds:base?[base]:[]}:{})});};
  $('zhihu-hot').onclick=()=>void show({kind:'hot',query:''});
  $('zhihu-load-bases').onclick=async()=>{const b=$('zhihu-load-bases');b.disabled=true;try{const data=await api('/api/zhihu/bases');$('zhihu-base').replaceChildren();const first=make('option','公开知识库');first.value='';$('zhihu-base').append(first);for(const item of data.Items||[]){if(typeof item.KnowledgeBaseID!=='string')continue;const option=make('option',item.Name);option.value=item.KnowledgeBaseID;$('zhihu-base').append(option);}$('zhihu-status').textContent='知识库目录已加载，请选择要检索的库。';}catch(e){$('zhihu-status').textContent=e.message;}finally{b.disabled=false;}};
  $('zhihu-quota').onclick=async()=>{try{const data=await api('/api/zhihu/quota');$('quota-results').replaceChildren();for(const item of data){$('quota-results').append(make('p',`${item.APIName}：剩余 ${item.RemainingQuota} / ${item.TotalQuota}`));}}catch(e){$('quota-results').textContent=e.message;}};
  return {selection:()=>selected?{...selected}:null};
}
