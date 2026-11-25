import test from 'node:test';
import assert from 'node:assert/strict';
import {searchZhihu,normalizeSortBy,ZHIHU_SEARCH_URL} from './zhihu-http.mjs';

test('direct HTTP search sends encoded query, bounded count, seconds timestamp and server-only Bearer',async()=>{
  let calls=0;
  const result=await searchZhihu({query:'怎么理解 RAG & 检索？',count:20,sortBy:'VoteUpCount:DESC:(10,100)'},{accessSecret:'test-secret',now:()=>1710000000123,fetchImpl:async(url,options)=>{
    calls++;assert.equal(url.origin+url.pathname,ZHIHU_SEARCH_URL);assert.equal(url.searchParams.get('Query'),'怎么理解 RAG & 检索？');assert.equal(url.searchParams.get('Count'),'10');assert.equal(url.searchParams.get('SortBy'),'VoteUpCount:desc:(10,100)');
    assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer test-secret');assert.equal(options.headers['X-Request-Timestamp'],'1710000000');assert.equal(options.headers['Content-Type'],'application/json');assert.doesNotMatch(url.href,/test-secret/);
    return Response.json({Code:0,Data:{Items:[],HasMore:false,EmptyReason:'没有匹配内容'}});
  }});assert.equal(calls,1);assert.equal(result.Data.EmptyReason,'没有匹配内容');
});
test('sort normalization preserves field case rules, defaults and inclusive integer bounds',()=>{
  assert.equal(normalizeSortBy('VoteUpCount'),'VoteUpCount:desc');assert.equal(normalizeSortBy('CommentCount:none:(10,)'),'CommentCount:none:(10,)');assert.equal(normalizeSortBy('EditTime::(,1710000000)'),'EditTime:desc:(,1710000000)');
  for(const value of ['voteupcount:desc','VoteUpCount:bad','VoteUpCount:asc:(100,10)','CreateTime:desc:(-1,3)','EditTime:desc:(1.5,3)','CommentCount:none:(1,3):extra'])assert.throws(()=>normalizeSortBy(value));
});
test('business errors preserve their code, hide raw upstream messages and never retry',async()=>{
  for(const code of [10001,20001,30001,90001]){
    let calls=0;await assert.rejects(searchZhihu({query:'公开主题'},{accessSecret:'test-secret',fetchImpl:async()=>{calls++;return Response.json({Code:code,Message:'echo test-secret',Data:null});}}),error=>error.code===code&&!error.message.includes('test-secret'));assert.equal(calls,1);
  }
  await assert.rejects(searchZhihu({query:'主题'},{accessSecret:'test-secret',fetchImpl:async()=>new Response('test-secret',{status:429})}),error=>error.code===30001&&!error.message.includes('test-secret'));
});
test('missing auth, empty query and cancellation do not issue extra or fallback requests',async()=>{
  const fail=async()=>{throw Error('should never run');};
  await assert.rejects(searchZhihu({query:'主题'},{accessSecret:'',fetchImpl:fail}),error=>error.code===20001);
  await assert.rejects(searchZhihu({query:'  '},{accessSecret:'test',fetchImpl:fail}),error=>error.code===10001);
  const controller=new AbortController();controller.abort(new Error('cancelled'));
  await assert.rejects(searchZhihu({query:'主题'},{accessSecret:'test',signal:controller.signal,fetchImpl:async(_,options)=>{options.signal.throwIfAborted();}}),/cancelled/);
  let count;await searchZhihu({query:'主题',count:0},{accessSecret:'test',fetchImpl:async url=>{count=url.searchParams.get('Count');return Response.json({Code:0,Data:{Items:[]}});}});assert.equal(count,'10');
});
