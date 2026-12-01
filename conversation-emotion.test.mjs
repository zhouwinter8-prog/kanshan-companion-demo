import test from 'node:test';
import assert from 'node:assert/strict';
import {createConversationEngine,normalizeEstimate} from './conversation-emotion.mjs';
test('companion and opinion conversations keep separate history and retrieval',async()=>{
 const calls=[];let retrievals=0;
 const engine=createConversationEngine({complete:async(messages,options)=>{calls.push({messages,options});return options.json?'{"mood":"neutral","confidence":0.1,"points":[]}':'我在听。'},prepareOpinion:async()=>{retrievals++;return {profile:{name:'测试观点',claim:'测试主张',priorities:[],premises:[],revisionConditions:[]},sources:[],discussion:[]}}});
 const ask=(question,context)=>engine.chat({conversationId:'mode-isolation',question,context});
 await ask('今天工作很累，只想有人听我说',{persona:'companion'});
 assert.equal(retrievals,0);
 calls.length=0;await ask('这个观点的前提是什么',{persona:'opinion',topic:'测试主题',claim:'测试主张'});
 assert.equal(retrievals,1);assert.ok(!JSON.stringify(calls).includes('今天工作很累'));
 calls.length=0;await ask('我刚才说什么了',{persona:'companion'});
 assert.ok(JSON.stringify(calls).includes('今天工作很累'));assert.ok(!JSON.stringify(calls).includes('这个观点的前提是什么'));assert.equal(retrievals,1);
});
test('validates model labels and confidence strictly',()=>{
 for(const value of [{mood:'evil',confidence:1},{mood:'sad',confidence:'1'},{mood:'sad',confidence:2},null])assert.equal(normalizeEstimate(value),null);
 assert.equal(normalizeEstimate({mood:'calm',confidence:.9}).mood,'calm');
});
test('carries real dialogue, holds uncertain color, accepts correction, isolates sessions and expires',async()=>{
 let at=0, estimate={mood:'sad',confidence:.9}, calls=[];
 const engine=createConversationEngine({now:()=>at,complete:async(messages,options)=>{calls.push({messages,options});return options.json?JSON.stringify(estimate):'我在听，不用急着振作。'}});
 const ask=(question,id='session-one')=>engine.chat({conversationId:id,question,context:{sources:'知乎作者说很生气'}});
 assert.equal((await ask('准备很久还是没选上，别追问，只想说说')).emotion.mood,'sad');
 estimate={mood:'angry',confidence:.4};calls=[];
 const second=await ask('嗯，也就这样吧');assert.equal(second.emotion.mood,'sad');assert.equal(second.emotion.applied,false);
 const analysis=calls.find(c=>c.options.json),reply=calls.find(c=>!c.options.json);
 assert.equal(analysis.messages.filter(m=>m.role==='user').length,2);
 assert.ok(!JSON.stringify(analysis.messages).includes('知乎作者'));
 assert.ok(reply.messages[0].content.includes('本轮提问额度为零'));
 estimate={mood:'calm',confidence:.7,correction:true};assert.equal((await ask('不是生气，我现在已经平静了')).emotion.mood,'calm');
 estimate={mood:'angry',confidence:.2};assert.equal((await ask('嗯','session-two')).emotion.mood,null);
 calls=[];await ask('只聊现在');assert.equal(calls.find(c=>c.options.json).messages.length,2);
 at=7*3600000;assert.equal((await ask('你好')).emotion.mood,null);
});
test('failed or invalid inference never guesses an emotion or blocks the reply',async()=>{
 for(const bad of ['not json',JSON.stringify({mood:'angry',confidence:8})]){
  const engine=createConversationEngine({complete:async(m,o)=>o.json?bad:'你好'});
  const r=await engine.chat({conversationId:'session-test',question:'你好'});
  assert.equal(r.answer,'你好');assert.equal(r.emotion.applied,false);assert.equal(r.emotion.mood,null);
 }
});
