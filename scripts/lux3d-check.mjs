import {readFileSync} from 'node:fs';
import {createLux3dClient} from '@manycore/aholo-sdk-lux3d';
import {homedir} from 'node:os';
import {join} from 'node:path';
const apiKey=process.env.LUX3D_CN_API_KEY||readFileSync(join(homedir(),'.lux3d','cn_api_key'),'utf8').trim();
const client=createLux3dClient({apiKey,region:'cn',timeoutMs:20000});
try { const data=await client.tasks.list({page:1,pageSize:1}); console.log(JSON.stringify({configured:!!apiKey,connection:'ok',keys:Object.keys(data),total:data.total,items:data.items?.map(x=>({taskId:String(x.taskId),status:x.status}))})); } catch(e){console.log(JSON.stringify({connection:'failed',type:e.name,status:e.status,code:e.code}));process.exitCode=1;}
