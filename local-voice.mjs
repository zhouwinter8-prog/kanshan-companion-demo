import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
export function createLocalVoice(){
 const path=x=>fileURLToPath(new URL(x,import.meta.url));
 let child,ready=false,loading=false,error='',buffer='',startupTimer;
 const jobs=new Map(),cache=new Map();
 const configured=()=>!!process.env.KANSHAN_VOICE_PYTHON&&existsSync(process.env.KANSHAN_VOICE_PYTHON)&&existsSync(path('./models/cosyvoice/CosyVoice-300M/llm.pt'))&&existsSync(path('./vendor/voice-reference/reference.wav'));
 const status=()=>({configured:configured(),ready,loading,error,local:true,voice:'看山参考音色'});
 function fail(message){ready=loading=false;error=message;clearTimeout(startupTimer);for(const j of jobs.values()){clearTimeout(j.timer);j.reject(Error(message))}jobs.clear()}
 function start(){
  if(child||!configured())return;loading=true;error='';buffer='';
  child=spawn(process.env.KANSHAN_VOICE_PYTHON,['-u',path('./scripts/reference-voice-worker.py')],{cwd:path('./'),windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,HF_HUB_OFFLINE:'1',HF_DATASETS_OFFLINE:'1',PYTHONUTF8:'1',HF_HUB_DISABLE_TELEMETRY:'1'}});
  startupTimer=setTimeout(()=>{fail('本地音色模型加载超时');child?.kill()},180000);
  child.stdin.on('error',()=>{});child.stderr.on('data',()=>{});child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk=>{buffer+=chunk;let pos;while((pos=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,pos);buffer=buffer.slice(pos+1);let e;try{e=JSON.parse(line)}catch{continue}
   if(e.type==='ready'){ready=true;loading=false;clearTimeout(startupTimer);continue}
   if(e.type==='error'&&!e.id){fail('本地音色模型加载失败，请检查运行环境');continue}
   const job=jobs.get(e.id);if(!job)continue;jobs.delete(e.id);clearTimeout(job.timer);
   if(e.type==='audio'){const audio=Buffer.from(e.audio,'base64');if(audio.subarray(0,4).toString()!=='RIFF'||audio.length>8*1024*1024){job.reject(Error('合成音频过长'));continue}cache.set(job.key,audio);if(cache.size>16)cache.delete(cache.keys().next().value);job.resolve(audio)}else job.reject(Error('本地音频合成失败，请重试'));
  }});
  child.on('error',()=>fail('无法启动本地音色服务'));child.on('close',()=>{child=null;fail('本地音色服务已停止')});
 }
 async function synthesize(text){
  if(typeof text!=='string'||!text.trim()||text.length>180)throw Error('语音文本应为 1–180 字');
  text=text.trim();if(!ready)throw Error(loading?'看山音色正在加载，请稍候':'看山音色尚未就绪');
  const key=createHash('sha256').update(text).digest('hex');if(cache.has(key))return cache.get(key);
  if(jobs.size>=2)throw Error('看山正在说话，请稍候');
  return new Promise((resolve,reject)=>{const id=randomUUID();const timer=setTimeout(()=>{jobs.delete(id);reject(Error('本地语音合成超时'))},90000);jobs.set(id,{resolve,reject,timer,key});child.stdin.write(JSON.stringify({type:'synthesize',id,text})+'\n')});
 }
 return {start,status,synthesize,close(){child?.kill()}};
}
