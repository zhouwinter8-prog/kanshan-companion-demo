import test from 'node:test';
import assert from 'node:assert/strict';
import {runZhihuCli} from './zhihu-cli.mjs';
test('nonzero CLI exit preserves quota and rate errors instead of generic command failure',async()=>{
 for(const [Code,Message,text] of [[30002,'quota exceeded','当日额度已用完'],[30001,'rate limit exceeded','过于频繁'],[20001,'unauthorized','鉴权失败']]){
  const run=async()=>{throw Object.assign(new Error('Command failed: private-path and query'),{code:4,stdout:JSON.stringify({Code,Message,Data:null})})};
  await assert.rejects(runZhihuCli('cli',['search'],10,run),e=>e.code===Code&&e.message.includes(text)&&!e.message.includes('private-path'));
 }
});
test('CLI success unwraps data and transport failures do not expose command text',async()=>{
 assert.deepEqual(await runZhihuCli('cli',[],10,async()=>({stdout:'{"Code":0,"Data":{"Items":[]}}'})),{Items:[]});
 await assert.rejects(runZhihuCli('cli',[],10,async()=>{throw Object.assign(new Error('secret command'),{killed:true})}),e=>e.code==='CLI_TIMEOUT'&&!e.message.includes('secret'));
});
