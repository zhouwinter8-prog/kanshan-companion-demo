import test from 'node:test';import assert from 'node:assert/strict';
import {recommend,normalizeInterests} from './personalized-recommendations.mjs';
const now=Date.UTC(2026,11,1),topics={
 人工智能:{name:'人工智能',tags:['技术'],branches:[{title:'大模型训练'},{title:'模型评测'},{title:'智能体应用'},{title:'推理优化'}]},
 考研:{name:'考研',tags:['教育'],branches:[{title:'院校选择'},{title:'复习规划'},{title:'在职备考'}]}
};
test('personal recommendations follow the current user search, not a global list',()=>{
 const a=recommend({topics,history:[{query:'人工智能',lastAt:now,count:3}],now});
 const b=recommend({topics,history:[{query:'考研',lastAt:now,count:3}],now});
 assert.equal(a.items.filter(x=>x.basedOn==='人工智能').length,3);assert.equal(b.items.filter(x=>x.basedOn==='考研').length,3);
 assert.ok(a.items.some(x=>!x.basedOn));assert.ok(a.items.every(x=>x.title!=='人工智能'));
});
test('repeat interest and recency affect ranking, expired history is excluded',()=>{
 const r=recommend({topics,history:[{query:'人工智能',lastAt:now,count:8},{query:'考研',lastAt:now-20*86400000,count:1}],now});
 assert.equal(r.items[0].basedOn,'人工智能');
 assert.equal(normalizeInterests([{query:'过期',lastAt:now-40*86400000}],now).length,0);
});
test('ignored results stay hidden and another batch changes recommendations',()=>{
 const args={topics,history:[{query:'人工智能',lastAt:now,count:1}],now};
 const first=recommend(args),next=recommend({...args,offset:3});assert.notDeepEqual(first.items.map(x=>x.title),next.items.map(x=>x.title));
 const blocked=first.items[0].title;assert.ok(recommend({...args,ignored:[blocked]}).items.every(x=>x.title!==blocked));
});
test('cold start is honest, independent users do not inherit each other interests',()=>{
 const cold=recommend({topics,now});assert.equal(cold.personalized,false);assert.ok(cold.notice.includes('先搜索'));
 assert.ok(cold.items.every(x=>!x.basedOn));
});
