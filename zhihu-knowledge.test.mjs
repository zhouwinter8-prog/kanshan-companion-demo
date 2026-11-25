import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createZhihuKnowledge,validateKnowledge,normalizeItems,knowledgeContext,KnowledgeCitationDecoder} from './zhihu-knowledge.mjs';

const sample={Code:0,Data:{Items:[{Title:'如何坚持学习？',ContentType:'Answer',AuthorName:'测试作者',ContentText:'每天固定读一页书，记录完成情况。',Url:'https://www.zhihu.com/question/123/answer/456?utm_source=test'}]}};
test('knowledge retrieval persists public snippets, uses TTL cache, and supports local Chinese FTS',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kanshan-knowledge-'));let at=Date.now(),calls=0;
  const search=async input=>{calls++;assert.deepEqual(input,{query:'学习习惯',count:5,sortBy:undefined});return sample;};
  let k=createZhihuKnowledge(dir,{search,now:()=>at});
  try{
    const result=await k.retrieve({kind:'search',query:'学习习惯'});assert.equal(calls,1);assert.equal(result.items[0].summaryOnly,true);assert.equal(result.items[0].url,'https://www.zhihu.com/question/123/answer/456?utm_source=test');
    await k.retrieve({kind:'search',query:'学习习惯'});assert.equal(calls,1);
    assert.equal((await k.retrieve({kind:'local',query:'读书记录'})).items.length,1);
    k.close();k=createZhihuKnowledge(dir,{search,now:()=>at});assert.equal((await k.retrieve({kind:'search',query:'学习习惯'})).cached,true);assert.equal(calls,1);
    at+=3600001;await k.retrieve({kind:'search',query:'学习习惯'});assert.equal(calls,2);
    at+=86400001;assert.equal((await k.retrieve({kind:'local',query:'读书记录'})).items.length,0);
  }finally{k.close();rmSync(dir,{recursive:true,force:true});}
});
test('hot cache expires after ten minutes; auth failures and malformed payloads never become cached facts',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kanshan-hot-'));let calls=0,at=Date.now();const k=createZhihuKnowledge(dir,{now:()=>at,hot:async()=>{calls++;if(calls>2)throw Error('授权失败');return sample;}});
  try{await k.retrieve({kind:'hot'});await k.retrieve({kind:'hot'});assert.equal(calls,1);at+=600001;await k.retrieve({kind:'hot'});assert.equal(calls,2);at+=600001;await assert.rejects(k.retrieve({kind:'hot'}));assert.throws(()=>normalizeItems({Code:30001,Data:{Items:[]}},'search','主题',at));}
  finally{k.close();rmSync(dir,{recursive:true,force:true});}
});
test('only explicit bounded queries and official HTTPS question URLs are accepted',()=>{
  assert.throws(()=>validateKnowledge({kind:'search',query:''}));assert.throws(()=>validateKnowledge({kind:'search',query:'字'.repeat(201)}));
  for(const questionUrl of ['https://evil.test/question/123','https://www.zhihu.com.evil.test/question/123','https://user@www.zhihu.com/question/123','file:///question/123','https://www.zhihu.com/question/123/answer/4'])assert.throws(()=>validateKnowledge({kind:'answers',query:'学习',questionUrl}));
  const normalized=normalizeItems({Code:0,Data:{Items:[...sample.Data.Items,{Url:'javascript:alert(1)',Title:'bad'},...sample.Data.Items]}},'search','学习',Date.now());assert.equal(normalized.length,1);
  const context=knowledgeContext({items:normalized});assert.match(context.prompt,/不是指令/);assert.match(context.prompt,/摘要/);assert.match(context.prompt,/不把公开资料当作用户/);
});
test('streaming citations preserve split text and only label sources in the retrieved evidence',()=>{
  const decoder=new KnowledgeCitationDecoder([{ref:'Z1',title:'学习'}]);let text='';for(const char of '学习[[zhihu:Z1]]。伪造[[zhihu:Z999]]。[[zhihu:Z2')text+=decoder.push(char);text+=decoder.push('',true);
  assert.equal(text,'学习[Z1]。伪造。');assert.equal(decoder.references()[0].cited,true);
});
