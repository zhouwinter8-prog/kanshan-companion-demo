import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createModelConfig,publicModelConfig,workbenchCatalog,KSTATION_BASE_URL} from './model-config.mjs';
import {chat,endpoint} from './llm.mjs';
import {extractAtoms} from './memory-agent.mjs';

test('DeepSeek is the default; data-platform and workbench credentials cannot configure it',()=>{
  const missing=createModelConfig({ZHIHU_ACCESS_SECRET:'data-secret',KSTATION_ACCESS_TOKEN:'workbench-secret',LLM_API_KEY:'other-secret'});
  assert.equal(missing.provider,'deepseek');assert.equal(missing.baseUrl,'https://api.deepseek.com');assert.equal(missing.model,'deepseek-flash');assert.equal(missing.apiKey,'');assert.equal(publicModelConfig(missing).configured,false);
  const ready=createModelConfig({DEEPSEEK_API_KEY:'test-ds-key'});assert.equal(publicModelConfig(ready).configured,true);assert.equal(publicModelConfig(ready).label,'DeepSeek API');assert.doesNotMatch(JSON.stringify(publicModelConfig(ready)),/test-ds-key/);
  assert.throws(()=>createModelConfig({DEEPSEEK_BASE_URL:'https://evil.test'}));
});

test('DeepSeek chat and transplanted Memory Agent use the same API configuration',async()=>{
  const requests=[];const server=createServer(async(req,res)=>{
    let text='';for await(const chunk of req)text+=chunk;const input=JSON.parse(text);requests.push(input);
    assert.equal(req.url,'/chat/completions');assert.equal(req.headers.authorization,'Bearer test-ds-key');assert.equal(req.headers['x-org-code'],undefined);assert.equal(input.model,'deepseek-flash');
    const content=input.messages[0].content.includes('独立 Memory Agent')?'{"facts":[{"evidence":"我喜欢雨声。","kind":"preference","tags":["雨声"]}]}':'[[gentle]]\n我在。';
    res.writeHead(200,{'Content-Type':'text/event-stream'});res.end('data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  });server.listen(0,'127.0.0.1');await once(server,'listening');
  const config=createModelConfig({DEEPSEEK_API_KEY:'test-ds-key',DEEPSEEK_BASE_URL:`http://127.0.0.1:${server.address().port}`});
  try{let answer='';for await(const part of chat({...config,messages:[{role:'user',content:'你好'}]}))answer+=part.text||'';assert.match(answer,/我在/);assert.equal((await extractAtoms('我喜欢雨声。',config))[0].kind,'preference');assert.equal(requests.length,2);}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('explicit workbench configuration never reuses Zhihu data or legacy model credentials',()=>{
  const c=createModelConfig({LLM_PROVIDER:'kstation',LLM_API_KEY:'legacy-secret',ZHIHU_ACCESS_SECRET:'data-platform-secret'});
  assert.equal(c.provider,'kstation');assert.equal(c.baseUrl,KSTATION_BASE_URL);assert.equal(c.apiKey,'');assert.equal(publicModelConfig(c).configured,false);
  const auth=createModelConfig({LLM_PROVIDER:'kstation',KSTATION_ACCESS_TOKEN:'Bearer workbench-secret',KSTATION_ORG_CODE:'test-org'});assert.equal(auth.apiKey,'workbench-secret');assert.equal(auth.orgCode,'test-org');assert.doesNotMatch(JSON.stringify(publicModelConfig(auth)),/workbench-secret|test-org/);
  assert.equal(endpoint(KSTATION_BASE_URL+'/chat/completions'),KSTATION_BASE_URL+'/chat/completions');
  assert.throws(()=>createModelConfig({LLM_PROVIDER:'kstation',KSTATION_BASE_URL:'https://evil.test/api'}));
  assert.throws(()=>createModelConfig({LLM_PROVIDER:'kstation',KSTATION_ACCESS_TOKEN:'a\r\nb'}));
});
test('workbench catalog, streamed chat and memory extraction use the same official protocol and server credential',async()=>{
  const requests=[];
  const server=createServer(async(req,res)=>{
    let raw='';for await(const chunk of req)raw+=chunk;
    assert.equal(req.headers.authorization,'Bearer test-workbench-token');assert.equal(req.headers['x-org-code'],'test-org');
    requests.push({url:req.url,body:raw?JSON.parse(raw):null});
    if(req.method==='GET'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:0,data:{categories:[{type:'chat',default_model:'zh-hackathon-model-1',models:[{name:'zh-hackathon-model-1',params:{max_tokens:8000}}]}]}}));return;}
    const memory=raw.includes('独立 Memory Agent');
    const content=memory?JSON.stringify({facts:[{kind:'preference',evidence:'我喜欢雨声。',tags:['雨声']}]}):'[[gentle]]\n你好。';
    res.writeHead(200,{'Content-Type':'text/event-stream'});res.end('data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  });server.listen(0,'127.0.0.1');await once(server,'listening');
  const config=createModelConfig({LLM_PROVIDER:'kstation',KSTATION_BASE_URL:`http://127.0.0.1:${server.address().port}/api/web/llm/v2`,KSTATION_ACCESS_TOKEN:'test-workbench-token',KSTATION_ORG_CODE:'test-org'});
  try{
    const catalog=await workbenchCatalog(config);assert.equal(catalog.selectedAvailable,true);assert.equal(requests[0].url,'/api/web/llm/v2/zhihu_model_catalog');
    let answer='';for await(const part of chat({...config,messages:[{role:'user',content:'你好'}]}))answer+=part.text||'';assert.match(answer,/你好/);
    const facts=await extractAtoms('我喜欢雨声。',config);assert.equal(facts[0].evidence,'我喜欢雨声。');
    for(const request of requests.slice(1)){assert.equal(request.url,'/api/web/llm/v2/chat/completions');assert.equal(request.body.model,'zh-hackathon-model-1');assert.equal(request.body.stream,true);assert.doesNotMatch(JSON.stringify(request.body),/test-workbench-token/);}
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('workbench auth and catalog failures do not expose upstream credential-bearing bodies',async()=>{
  const c=createModelConfig({LLM_PROVIDER:'kstation',KSTATION_ACCESS_TOKEN:'server-secret'});
  await assert.rejects(workbenchCatalog(c,{fetchImpl:async()=>new Response('server-secret',{status:401})}),/授权无效或已过期/);
  await assert.rejects(workbenchCatalog(c,{fetchImpl:async()=>Response.json({code:0,data:{categories:[]}})}),/未返回可用聊天模型/);
});
