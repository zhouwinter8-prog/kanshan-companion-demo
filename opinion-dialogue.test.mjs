import test from 'node:test';import assert from 'node:assert/strict';
import {createOpinionService,normalizeSources,parseOpinionReply} from './opinion-dialogue.mjs';
import {createConversationEngine} from './conversation-emotion.mjs';
test('only real HTTPS Zhihu URLs survive, source cache uses public role context',async()=>{
 assert.equal(normalizeSources([{url:'javascript:alert(1)'},{url:'https://zhihu.com.evil.test/x'},{url:'https://www.zhihu.com/a?utm_source=demo',title:'真实来源'},{url:'https://www.zhihu.com/a?utm_source=demo'}]).length,1);
 const queries=[];const prepare=createOpinionService({search:async q=>{queries.push(q);return {items:[{url:'https://www.zhihu.com/question/123',title:'原文',excerpt:'样本摘要'}]}},complete:async()=>JSON.stringify({priorities:['稳定性'],premises:['时间有限'],counterargument:'集中投入也有价值',revisionConditions:['条件改变']})});
 const context={topic:'考研',claim:'优先在职准备',stance:'稳健派',privateChat:'个人秘密'};
 const first=await prepare(context);assert.equal(first.sources[0].ref,'Z1');assert.equal(first.profile.claim,context.claim);assert.equal(first.sources.length,1);
 await prepare(context);assert.equal(queries.length,2);assert.ok(queries.every(q=>!q.includes('个人秘密')));
});
test('records require actual user quotes; invented refs and links cannot render',()=>{
 const bundle={sources:[{ref:'Z1'}]};
 const r=parseOpinionReply(JSON.stringify({answer:'依据[Z1]，伪引用[Z99] https://evil.test',points:[{kind:'objection',issue:'用户有反例',quote:'但我没时间'},{kind:'constraint',issue:'杜撰',quote:'我有十万元'}]}),bundle,[],'但我没时间',2);
 assert.equal(r.discussion.length,1);assert.equal(r.discussion[0].turn,2);assert.ok(!r.answer.includes('Z99'));assert.ok(!r.answer.includes('https://'));
});
test('opinion conversation carries objections across turns and isolates roles',async()=>{
 const prompts=[];const bundle={profile:{name:'稳健派'},sources:[]};let question='但我没时间';
 const engine=createConversationEngine({prepareOpinion:async()=>bundle,complete:async(messages,options)=>{
  if(options.maxTokens===500)return JSON.stringify({mood:'neutral',confidence:.2,points:[{kind:'constraint',issue:'时间限制',quote:question}]});
  prompts.push(messages);return '这个时间限制确实需要重新权衡。';
 }});
 const context={persona:'opinion',topic:'考研',claim:'在职准备'};
 const first=await engine.chat({conversationId:'opinion-test',question,context});assert.equal(first.opinion.discussion.length,1);assert.equal(engine.inspect({conversationId:'opinion-test',context}).discussion.length,1);
 question='那你如何回应这个条件？';const second=await engine.chat({conversationId:'opinion-test',question,context});assert.equal(second.opinion.discussion.length,2);assert.ok(prompts[1][0].content.includes('时间限制'));
 const other=await engine.chat({conversationId:'opinion-test',question:'换个观点',context:{...context,claim:'全职准备'}});assert.equal(other.opinion.discussion.length,0);
 const reset=await engine.chat({conversationId:'opinion-test',question:'只聊现在',context});assert.equal(reset.opinion.discussion.length,0);
});
test('invalid metadata does not block natural language opinion replies',async()=>{
 const engine=createConversationEngine({prepareOpinion:async()=>({profile:{},sources:[]}),complete:async(messages,options)=>options.json?'invalid JSON':'需要可核查的证据。'});
 const result=await engine.chat({conversationId:'repair-test',question:'什么证据？',context:{persona:'opinion',topic:'测试',claim:'测试立场'}});
 assert.equal(result.answer,'需要可核查的证据。');assert.deepEqual(result.opinion.discussion,[]);
});
test('simultaneous role requests share retrieval and label cached evidence',async()=>{
 let count=0;
 const prepare=createOpinionService({search:async()=>{count++;return {items:[{url:'https://www.zhihu.com/question/123',title:'缓存来源'}],cached:true}},complete:async()=>'{"priorities":[]}'});
 const context={topic:'考研',claim:'在职准备'};
 const [a,b]=await Promise.all([prepare(context),prepare(context)]);
 assert.equal(count,2);assert.equal(a,b);assert.equal(a.sources.length,1);assert.ok(a.notice.includes('实时检索暂不可用'));
});
