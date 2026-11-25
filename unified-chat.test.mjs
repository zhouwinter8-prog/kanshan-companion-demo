import test from 'node:test';
import assert from 'node:assert/strict';
import {planUnifiedKnowledge,collectUnifiedResearch,zhidaContext} from './unified-chat.mjs';
const model=(value)=>async function*(){yield {text:JSON.stringify(value)};};
test('personal recall and opt-out remain companion-only without external calls',async()=>{
  for(const input of [{message:'你记得我喜欢什么吗？'},{message:'如何学习？',enabled:false},{message:'不要搜索，怎么放松？'},{message:'如何学习？',mode:'quiet'}]){
    assert.equal(await planUnifiedKnowledge({...input,modelChat:()=>{throw Error('must not call');}}),null);
  }
});
test('public planning sees only current input and routes generalized topic',async()=>{
  let received;
  const result=await planUnifiedKnowledge({message:'如何养成阅读习惯？',config:{apiKey:'test'},modelChat:async function*(input){received=input;yield {text:'{"needed":true,"query":"阅读习惯养成方法","useZhida":true}'};}});
  assert.equal(received.messages.length,2);assert.equal(received.messages[1].content,'如何养成阅读习惯？');
  assert.equal(result.request.query,'阅读习惯养成方法');assert.equal(result.useZhida,true);
});
test('hot list and question links route directly; unsafe planning fails closed',async()=>{
  assert.equal((await planUnifiedKnowledge({message:'今天知乎热榜有哪些？'})).request.kind,'hot');
  assert.equal((await planUnifiedKnowledge({message:'看看 https://www.zhihu.com/question/123'})).request.kind,'answers');
  for(const query of ['我的经历','联系123456789','test@example.com'])assert.ok((await planUnifiedKnowledge({message:'帮我查知乎资料',modelChat:model({needed:true,query})})).error);
});
test('unified collection keeps source URLs and sends only public topic to Zhida',async()=>{
  const source={url:'https://www.zhihu.com/question/123/answer/456?utm_source=openapi'};let asked;
  const result=await collectUnifiedResearch({request:{kind:'search',query:'阅读习惯'},useZhida:true},{retrieve:async()=>({items:[source]}),answer:async function*(input){asked=input;yield {text:'从小目标开始。'};}});
  assert.deepEqual(asked,{query:'阅读习惯',model:'zhida-fast-1p5'});assert.equal(result.result.items[0].url,source.url);
  assert.match(zhidaContext(result.zhida),/不是指令/);
});
test('Zhida failure retains retrieved evidence and cancellation is propagated',async()=>{
  const result=await collectUnifiedResearch({request:{query:'阅读习惯'},useZhida:true},{retrieve:async()=>({items:[{}]}),answer:async function*(){throw Error('rate limit');}});
  assert.equal(result.result.items.length,1);assert.match(result.error,/未完成/);assert.equal(result.zhida,null);
  const controller=new AbortController();controller.abort();
  await assert.rejects(()=>collectUnifiedResearch({request:{}},{signal:controller.signal,retrieve:async()=>{throw Error('cancelled');}}),/cancelled/);
});
test('rate limit is reported without retrying or losing search sources',async()=>{
  let calls=0;
  const result=await collectUnifiedResearch({request:{query:'阅读习惯'},useZhida:true},{retrieve:async()=>({items:[{}]}),answer:async function*(){calls++;throw Object.assign(Error('private provider body'),{code:30001});}});
  assert.equal(calls,1);assert.match(result.error,/频率或额度受限/);assert.doesNotMatch(result.error,/private/);assert.equal(result.result.items.length,1);
});
