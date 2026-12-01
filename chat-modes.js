(()=>{
 const state=window.roamState,panel=document.querySelector('#panel');
 const head=panel.querySelector('.phead'),context=document.querySelector('#context'),chat=document.querySelector('#chat'),suggestions=document.querySelector('#suggestions'),input=document.querySelector('#chatInput');
 const saved=new Map();let active=null;
 const modes=document.createElement('div');modes.className='chat-mode-switch';modes.setAttribute('role','group');modes.setAttribute('aria-label','选择聊天方式');
 modes.innerHTML='<button type="button" data-chat-mode="companion" aria-pressed="false">私人陪伴</button><button type="button" data-chat-mode="opinion" aria-pressed="false">聊观点</button>';
 head.after(modes);
 const status=document.createElement('div');status.className='chat-mode-status';status.setAttribute('role','status');modes.after(status);
 function available(){if(!state.chatBusy)return true;status.textContent='看山正在回复，回复完成后就可以切换。';return false}
 function capture(){if(active)saved.set(active,{context:state.chatContext,nodes:[head,context,chat,suggestions].map(n=>[...n.childNodes]),draft:input.value})}
 function paint(mode){active=mode;panel.dataset.chatMode=mode;modes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.chatMode===mode)));status.textContent='';input.placeholder=mode==='companion'?'想说什么都可以，慢慢来…':'说说你的看法，或追问依据…';input.setAttribute('aria-label',mode==='companion'?'给看山的私人陪伴消息':'观点讨论消息');panel.classList.add('open')}
 function close(){panel.classList.remove('open')}
 function initCompanion(){
  state.chatContext={persona:'companion'};
  head.innerHTML='<button type="button" class="close" id="panelClose" aria-label="关闭聊天">×</button><div class="companion-chat-heading"><b>刘看山 · 私人陪伴</b><small>今天过得怎么样？我在听。</small></div>';
  context.textContent='聊生活、心情，也聊那些还没想清楚的事。';
  chat.innerHTML='<div class="opinion-welcome"><img src="/assets/kanshan/kanshan-listen.gif" alt="刘看山"><div><b>不用想好话题，也可以来找我</b><p>想吐槽、想分享，或只是想有人陪一会儿，都可以。</p></div></div>';
  suggestions.replaceChildren();for(const text of ['今天有点累，想说说','有件开心的事想分享','先听我说，不用给建议']){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>{input.value=text;input.focus()};suggestions.append(b)}
  head.querySelector('.close').onclick=close;input.value='';
 }
 function chooseOpinion(){
  state.chatContext={persona:'knowledge',topic:state.topic||''};
  head.innerHTML='<button type="button" class="close" id="panelClose" aria-label="关闭聊天">×</button><div class="companion-chat-heading"><b>刘看山 · 聊观点</b><small>从一个主题，找到不同的思考视角。</small></div>';
  context.textContent='先选择一个观点角色，再开始讨论。';chat.innerHTML='<div class="chat-mode-empty"><b>你想聊哪个话题？</b><p>搜索感兴趣的词条，在「社区观点切面」选择角色，再点「和这个观点聊聊」。</p><button type="button" class="primary" data-find-opinion>去探索观点 →</button></div>';
  suggestions.replaceChildren();input.value='';head.querySelector('.close').onclick=close;chat.querySelector('button').onclick=()=>{close();window.home?.();document.querySelector('#query')?.focus()};
 }
 function open(mode='companion'){
  if(!available())return;if(active===mode&&state.chatContext?.persona===(mode==='companion'?'companion':'opinion')){paint(mode);input.focus();return}
  capture();const previous=saved.get(mode);if(previous){[head,context,chat,suggestions].forEach((n,i)=>n.replaceChildren(...previous.nodes[i]));state.chatContext=previous.context;input.value=previous.draft}else if(mode==='companion')initCompanion();else chooseOpinion();
  paint(mode);const ready=mode==='companion'||state.chatContext?.persona==='opinion';document.querySelector('#chatForm').hidden=!ready;suggestions.hidden=!ready;if(ready)input.focus();
  if(mode==='opinion'&&state.chatContext?.persona==='opinion')window.loadOpinionRole?.(state.chatContext);
 }
 modes.onclick=e=>{const mode=e.target.closest('[data-chat-mode]')?.dataset.chatMode;if(mode)open(mode)};
 const originalOpinion=window.openOpinionChat;
 window.openOpinionChat=function(){if(!available())return;capture();originalOpinion();paint('opinion');document.querySelector('#chatForm').hidden=false;suggestions.hidden=false};
 document.querySelector('#guideAsk').textContent='陪我聊聊';document.querySelector('#guideAsk').onclick=()=>open('companion');
 window.kanshanChat={open};
})();
