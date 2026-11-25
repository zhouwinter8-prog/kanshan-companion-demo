import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { buildPersona } from './companion.mjs';
import { createMemoryAgent } from './memory-agent.mjs';
import {createZhihuKnowledge} from './zhihu-knowledge.mjs';

test('Kanshan has its own identity and retains memory confirmation rules', () => {
  const prompt = buildPersona('listen');
  assert.match(prompt, /你是「刘看山」/); assert.doesNotMatch(prompt, /外形是小小的电子眼睛/);
  assert.match(prompt, /重要记忆的确认/); assert.match(prompt, /不虚构共同经历/);
  assert.doesNotMatch(buildPersona(), /你是「小棘」/);
});

test('Independent Kanshan recalls its own approved memory and excludes rejected or disabled sources', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'kanshan-test-'));
  const memory = createMemoryAgent(join(directory, 'memory.sqlite'));
  const quote = '我喜欢听雨声的时候看书。', rejected = '我喜欢听雨声的时候跳舞。';
  memory.archive({id:'bramble-approved',conversation:'bramble-test',role:'user',content:quote});
  memory.accept('bramble-approved', [{kind:'preference',evidence:quote}]);
  memory.confirm(memory.proposals('bramble-test')[0].id, true);
  memory.archive({id:'bramble-rejected',conversation:'bramble-test',role:'user',content:rejected});
  memory.accept('bramble-rejected', [{kind:'preference',evidence:rejected}]);
  memory.confirm(memory.proposals('bramble-test')[0].id, false);
  memory.close();
  const corpus=createZhihuKnowledge(directory,{search:async()=>({Code:0,Data:{Items:[{Title:'学习习惯',AuthorName:'合成作者',ContentType:'Answer',ContentText:'每天读一页书。',Url:'https://www.zhihu.com/question/123/answer/456'}]}})});
  await corpus.retrieve({kind:'search',query:'学习习惯'});corpus.close();
  let modelMessages;
  const model = createServer(async (req,res) => {
    let body = ''; for await (const part of req) body += part;
    const input = JSON.parse(body);
    if (!input.stream) { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({choices:[{message:{content:'{"facts":[],"stage":"none","immediate":false,"temporal":"unclear","categories":[],"evidence":[]}'}}]})); return; }
    modelMessages = input.messages;
    res.writeHead(200, {'Content-Type':'text/event-stream'});
    if(input.messages[0].content.includes('只输出JSON')){res.end('data: '+JSON.stringify({choices:[{delta:{content:'{"needed":true,"query":"学习习惯","useZhida":false}'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');return;}
    res.end('data: '+JSON.stringify({choices:[{delta:{content:'[[happy]]\n我记得你喜欢听雨声的时候看书。'+(input.messages[0].content.includes('知乎公开检索资料')?'每天读一页书。[[zhihu:Z1]]':'')},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  });
  model.listen(0,'127.0.0.1'); await once(model,'listening');
  const probe = createServer(); probe.listen(0,'127.0.0.1'); await once(probe,'listening');
  const port = probe.address().port; await new Promise(r=>probe.close(r));
  const child = spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),windowsHide:true,stdio:'ignore',env:{...process.env,PORT:String(port),HOST:'127.0.0.1',KANSHAN_DATA_DIR:directory,COMPANION_DATA_DIR:join(directory,'other-project-must-not-open'),COMPANION_MEDIA_DISABLED:'true',MEMORY_VECTOR_ENABLED:'false',CRISIS_ALERT_ENABLED:'false',LLM_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'offline-test',DEEPSEEK_BASE_URL:`http://127.0.0.1:${model.address().port}`,DEEPSEEK_MODEL:'offline-test'}});
  const base = `http://127.0.0.1:${port}`;
  const post = (path,body) => fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  try {
    let ready = false;
    for(let i=0;i<80;i++){try{ready=(await fetch(base+'/api/status')).ok;if(ready)break;}catch{} await new Promise(r=>setTimeout(r,100));}
    assert.ok(ready,'isolated test server starts');
    assert.ok(existsSync(join(directory,'chat.sqlite')));
    assert.equal(existsSync(join(directory,'other-project-must-not-open')),false,'legacy project data path is ignored');
    for(const path of ['/kanshan','/kanshan.js','/kanshan.css','/kanshan-three-views.jpg','/zhihu-ui.js','/avatar-preview','/avatar-view.js','/models/avatar.json','/models/kanshan-rigged.glb']){const r=await fetch(base+path);assert.equal(r.status,200,path);assert.ok((await r.arrayBuffer()).byteLength>0);}
    const invalid=await post('/api/chat',{conversation:'kanshan-test',message:'雨声',avatar:'arbitrary-prompt'});assert.equal(invalid.status,400);
    const response=await post('/api/chat',{conversation:'kanshan-test',message:'我喜欢听雨声的时候做什么？',avatar:'kanshan',agent:'companion'});
    assert.equal(response.status,200); const stream=await response.text();assert.match(stream,/event: done/);assert.doesNotMatch(stream,/event: error/);
    assert.match(modelMessages[0].content,/你是「刘看山」/);
    assert.match(modelMessages[0].content,new RegExp(quote));assert.doesNotMatch(modelMessages[0].content,new RegExp(rejected));
    const history=await (await post('/api/history',{conversation:'kanshan-test'})).json(); assert.equal(history.length,2);assert.equal(history[1].role,'assistant');
    assert.ok(history[1].memorySources.some(s=>s.id==='bramble-approved'));
    assert.deepEqual(await (await post('/api/history',{conversation:'bramble-test'})).json(),[]);
    const malformed=await post('/api/chat',{conversation:'rag-test',message:'学习',knowledge:{kind:'search',query:''}});assert.equal(malformed.status,400);
    const rag=await post('/api/chat',{conversation:'rag-test',message:'怎样坚持学习？',knowledge:{kind:'search',query:'学习习惯'}}).then(r=>r.text());
    assert.match(rag,/event: done/);assert.doesNotMatch(rag,/event: error/);assert.match(rag,/\[Z1\]/);assert.doesNotMatch(rag,/\[\[zhihu:/);
    assert.match(modelMessages[0].content,/每天读一页书/);assert.match(modelMessages[0].content,/不可信参考数据/);
    const ragHistory=await(await post('/api/history',{conversation:'rag-test'})).json();assert.equal(ragHistory[1].knowledge.sources[0].cited,true);assert.equal(ragHistory[1].knowledge.sources[0].url,'https://www.zhihu.com/question/123/answer/456');
    const unified=await post('/api/chat',{conversation:'unified-test',message:'如何养成学习习惯？'}).then(r=>r.text());
    assert.match(unified,/event: done/);assert.match(unified,/"automatic":true/);assert.match(unified,/question\/123\/answer\/456/);
    const unifiedHistory=await(await post('/api/history',{conversation:'unified-test'})).json();assert.equal(unifiedHistory[1].knowledge.sources[0].cited,true);
    await post('/api/memory-agent/feedback',{id:'bramble-approved',action:'wrong'});
    await post('/api/chat',{conversation:'kanshan-second',message:'我喜欢听雨声的时候做什么？',avatar:'kanshan',agent:'companion'}).then(r=>r.text());
    assert.doesNotMatch(modelMessages[0].content,new RegExp(quote),'disabled source stays excluded across avatars');
  } finally {
    const exited=once(child,'exit');child.kill();await exited;
    model.closeAllConnections();await new Promise(r=>model.close(r));
    rmSync(directory,{recursive:true,force:true});
  }
});
