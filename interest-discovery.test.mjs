import test from 'node:test';
import assert from 'node:assert/strict';
import {createInterestDiscovery} from './interest-discovery.mjs';
test('interest extension filters visited, ignored and duplicate topics and rotates generated pool',async()=>{
 let calls=0,messages;
 const discover=createInterestDiscovery({complete:async m=>{calls++;messages=m;return JSON.stringify({items:['考研','教育公平','职业选择','学习心理','社会流动','职业认同','终身学习','教育公平'].map(title=>({title,basedOn:'考研',reason:'从升学选择了解更广的学习与工作问题'}))})}});
 const input={history:[{query:'考研',count:3,lastAt:Date.now()}],ignored:['职业选择'],visited:['学习心理'],privateChat:'不能进入模型'};
 const a=await discover(input);assert.deepEqual(a.items.map(x=>x.title),['教育公平','社会流动','职业认同','终身学习']);
 const b=await discover({...input,offset:2});assert.equal(b.items[0].title,'职业认同');assert.equal(calls,1);assert.ok(!JSON.stringify(messages).includes('不能进入模型'));assert.equal(a.generated,true);
});
test('cold start is explicit, invalid model output never masquerades as personalized results',async()=>{
 let calls=0;const discover=createInterestDiscovery({complete:async()=>{calls++;return '{"items":[{"title":"编造话题","basedOn":"不存在的兴趣","reason":"伪造"}]}'}});
 const cold=await discover({history:[]});assert.equal(cold.generated,false);assert.equal(calls,0);
 await assert.rejects(discover({history:[{query:'考研',lastAt:Date.now()}]}),/暂未找到/);
});
test('simultaneous loads share one generation and cached results expire',async()=>{
 let calls=0,at=Date.now();const discover=createInterestDiscovery({now:()=>at,complete:async()=>{calls++;await new Promise(r=>setTimeout(r,5));return '{"items":[{"title":"教育公平","basedOn":"考研","reason":"了解升学机会的分配"}]}'}});
 const input={history:[{query:'考研',lastAt:at}]};await Promise.all([discover(input),discover(input)]);assert.equal(calls,1);at+=1800001;await discover(input);assert.equal(calls,2);
});
