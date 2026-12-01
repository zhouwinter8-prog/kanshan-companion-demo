import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
import {createLocalVoice} from './local-voice.mjs';
function player(fetcher){
 const requests=[];let paused=0;
 class AudioMock{pause(){paused++}play(){queueMicrotask(()=>this.onended?.());return Promise.resolve()}}
 const context=vm.createContext({window:{},document:{querySelector:()=>null,addEventListener(){}},Audio:AudioMock,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},AbortController,fetch:async(url,options)=>{requests.push(JSON.parse(options.body).text);return fetcher?fetcher(url,options):{ok:true,blob:async()=>({})}}});
 vm.runInContext(fs.readFileSync(new URL('./kanshan-speech.js',import.meta.url),'utf8'),context);
 return {api:context.window.kanshanSpeech,requests,paused:()=>paused};
}
test('unified voice splits long text and omits citation markers and URLs',async()=>{
 const p=player();assert.equal(await p.api.speak('这是聊天内容[Z1]。https://www.zhihu.com/question/1\n'+'长'.repeat(310)),true);
 assert.ok(p.requests.length>=3);assert.ok(p.requests.every(s=>s.length<=140));assert.ok(!p.requests.join('').includes('[Z1]'));assert.ok(!p.requests.join('').includes('https:'));
});
test('voice failure keeps text usable and never switches to system synthesis',async()=>{
 const p=player(async()=>({ok:false,json:async()=>({error:{message:'模型未就绪'}})}));assert.equal(await p.api.speak('测试语句'),false);
});
test('a newer utterance cancels an in-flight older utterance',async()=>{
 let first=true;
 const p=player(async(url,o)=>{
  if(first){first=false;return new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(Object.assign(Error('cancel'),{name:'AbortError'}))))}
  return {ok:true,blob:async()=>({})};
 });
 const old=p.api.speak('第一句');const next=p.api.speak('第二句');assert.equal(await old,false);assert.equal(await next,true);
});
test('local model rejects invalid inputs before attempting inference',async()=>{
 const voice=createLocalVoice();for(const t of ['',null,'字'.repeat(181)])await assert.rejects(voice.synthesize(t),/1–180/);
});
