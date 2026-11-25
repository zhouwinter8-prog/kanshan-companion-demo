import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {globalSearch,hotList,questionAnswers,recommendQuestions,searchKnowledge,listKnowledgeBases,readQuota,zhidaAnswer} from './zhihu-platform.mjs';
import {createZhihuKnowledge,normalizeItems} from './zhihu-knowledge.mjs';

test('public read API adapters use only the documented endpoints and bounded parameters',async()=>{
 const requests=[],options={accessSecret:'test',fetchImpl:async(url,input)=>{requests.push({url,input});assert.equal(url.origin,'https://developer.zhihu.com');assert.equal(input.headers.Authorization,'Bearer test');assert.match(input.headers['X-Request-Timestamp'],/^\d{10}$/);assert.equal(input.redirect,'error');return Response.json({Code:0,Data:{Items:[]}});}};
 await globalSearch({query:'AI',count:2},options);await hotList({},options);await recommendQuestions({query:'AI'},options);await questionAnswers({questionUrl:'https://www.zhihu.com/question/123?utm_source=x'},options);await listKnowledgeBases({},options);await readQuota({},options);
 assert.equal(requests[0].url.searchParams.get('Count'),'2');assert.equal(requests[2].url.searchParams.get('Query'),'AI');assert.equal(requests[3].url.searchParams.get('QuestionUrl'),'https://www.zhihu.com/question/123');assert.equal(requests[3].url.searchParams.get('Offset'),'0');
 assert.equal(requests[4].url.pathname,'/api/v1/knowledge/bases');assert.ok(requests[5].url.searchParams.get('APIIDs').includes('knowledge'));
});
test('RAG IDs stay exact strings and chunk ordering and absent origin links are preserved',async()=>{
 let sent;await searchKnowledge({query:'退款',knowledgeBaseIds:['7526139256098382426']},{accessSecret:'test',fetchImpl:async(_,input)=>{sent=JSON.parse(input.body);return Response.json({Code:0,Data:{Items:[]}});}});
 assert.equal(sent.KnowledgeBaseIDs[0],'7526139256098382426');assert.equal(sent.RecallScopes,undefined);
 assert.throws(()=>searchKnowledge({query:'退款',knowledgeBaseIds:[7526139256098382426]}));
 const items=normalizeItems({Code:0,Data:{Items:[{DocName:'规则文件',RecallContentID:'123',Content:['第一块','第二块']}]}},'knowledge','退款',Date.now());assert.equal(items[0].title,'规则文件');assert.deepEqual(items[0].chunks,['第一块','第二块']);assert.equal(items[0].url,null);
 const external=normalizeItems({Code:0,Data:{Items:[{Title:'官网',Url:'https://example.org/doc?utm_source=zhihu',ContentText:'公开说明'}]}},'global','说明',Date.now());assert.equal(external.length,1);assert.match(external[0].url,/utm_source/);
});
test('explicit private knowledge results never enter shared corpus or persistent query cache',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'kanshan-private-rag-'));let calls=0;const store=createZhihuKnowledge(dir,{knowledge:async()=>{calls++;return {Code:0,Data:{Items:[{DocName:'私有规则',RecallContentID:'1',Content:['私有退款细节']}]}};}});
 try{await store.retrieve({kind:'knowledge',query:'退款',knowledgeBaseIds:['123']});await store.retrieve({kind:'knowledge',query:'退款',knowledgeBaseIds:['123']});assert.equal(calls,2);assert.equal(store.status().documents,0);assert.equal((await store.retrieve({kind:'local',query:'退款'})).items.length,0);}finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
test('Zhida streams only final answer, sends three supported fields and rejects incomplete results',async()=>{
 let body;const options={accessSecret:'test',fetchImpl:async(url,input)=>{assert.equal(url.pathname,'/v1/chat/completions');body=JSON.parse(input.body);return new Response('data: {"choices":[{"delta":{"reasoning_content":"hidden"}}]}\n\ndata: {"choices":[{"delta":{"content":"答案"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});}};
 let answer='';for await(const part of zhidaAnswer({query:'解释 RAG'},options))answer+=part.text;assert.equal(answer,'答案');assert.deepEqual(Object.keys(body).sort(),['messages','model','stream']);assert.deepEqual(body.messages,[{role:'user',content:'解释 RAG'}]);
 await assert.rejects(async()=>{for await(const _ of zhidaAnswer({query:'问题'},{accessSecret:'test',fetchImpl:async()=>new Response('data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}})})){};},/未取得完整结果/);
});
