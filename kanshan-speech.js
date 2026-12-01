(()=>{
 let revision=0,controller=null,player=null,objectUrl=null,settlePlayback=null;
 function setState(value,message){document.documentElement?.setAttribute('data-voice-state',value);const label=document.querySelector('#localVoiceStatus');if(label&&message)label.textContent=message}
 function stop(){setState('idle');revision++;settlePlayback?.();settlePlayback=null;controller?.abort();controller=null;if(player){player.pause();player=null}if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}}
 function chunks(text){
  text=String(text||'').replace(/\[Z\d+\]/g,'').replace(/https?:\/\/\S+/g,'').replace(/[*#`]/g,'').slice(0,1800);
  const parts=[];let current='';
  for(const sentence of text.match(/[^。！？!?\n]+[。！？!?\n]?/g)||[]){
   if(current.length+sentence.length>140){if(current)parts.push(current);current=''}
   let remaining=sentence;while(remaining.length>140){parts.push(remaining.slice(0,140));remaining=remaining.slice(140)}current+=remaining;
  }if(current.trim())parts.push(current);return parts;
 }
 async function speak(text){
  stop();const mine=revision;setState('loading','正在本机生成语音…');
  try{
   for(const part of chunks(text)){
    if(mine!==revision)return false;controller=new AbortController();
    const r=await fetch('/api/voice/synthesize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:part}),signal:controller.signal});
    if(!r.ok){const d=await r.json();throw Error(d.error?.message||'看山语音暂不可用')}
    const blob=await r.blob();if(mine!==revision)return false;objectUrl=URL.createObjectURL(blob);player=new Audio(objectUrl);setState('playing','看山正在说话…');
    await new Promise((resolve,reject)=>{settlePlayback=resolve;player.onended=()=>{settlePlayback=null;resolve()};player.onerror=()=>reject(Error('音频播放失败'));player.play().catch(reject)});
    if(mine!==revision)return false;URL.revokeObjectURL(objectUrl);objectUrl=null;player=null;
   }setState('idle','本地参考音色 · 播放完成');return true;
  }catch(e){if(e.name!=='AbortError'&&mine===revision){setState('error',e.name==='NotAllowedError'?'浏览器尚未允许播放，请先点击试听音色。':e.message);}return false;}
 }
 window.kanshanSpeech={speak,stop};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 const parent=document.querySelector('.guide-quick-tools');
 if(parent){
  const label=document.createElement('p');label.id='localVoiceStatus';label.className='weather-summary';label.setAttribute('role','status');label.textContent='正在检查本地音色…';
  const button=document.createElement('button');button.type='button';button.className='cp-secondary';button.id='previewKanshanVoice';button.textContent='试听看山统一音色';
  button.onclick=async()=>{button.disabled=true;label.textContent='正在本机合成试听…';const ok=await speak('这轮专注结束了，歇一会儿吧。');button.disabled=false;if(ok)label.textContent='本地参考音色 · 试听完成'};
  const cancel=document.createElement('button');cancel.type='button';cancel.className='cp-secondary';cancel.textContent='停止语音';cancel.onclick=stop;
  parent.append(button,cancel,label);
  fetch('/api/voice/status').then(r=>r.json()).then(s=>{label.textContent=s.ready?'本地参考音色已就绪':s.loading?'本地音色正在加载…':'本地音色尚未就绪'}).catch(()=>{label.textContent='本地语音暂不可用'});
 }
})();
