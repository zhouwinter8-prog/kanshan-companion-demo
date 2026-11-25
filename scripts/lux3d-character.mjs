import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {createLux3dClient} from '@manycore/aholo-sdk-lux3d';
import {createAssetClient} from '@manycore/aholo-sdk-asset';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {join} from 'node:path';
const folder=new URL('../vendor/lux3d/',import.meta.url),stateFile=new URL('task.private.json',folder);
mkdirSync(folder,{recursive:true});
const apiKey=process.env.LUX3D_CN_API_KEY||readFileSync(join(homedir(),'.lux3d','cn_api_key'),'utf8').trim();
const client=createLux3dClient({apiKey,region:'cn',timeoutMs:60000});
let state=existsSync(stateFile)?JSON.parse(readFileSync(stateFile,'utf8')):{region:'cn',createdAt:new Date().toISOString()};
const save=()=>writeFileSync(stateFile,JSON.stringify(state,null,2));
const mode=process.argv[2];
try{
  if(mode==='upload'){
    if(state.images)throw Error('Images already uploaded');
    const assets=createAssetClient({apiKey,region:'cn',timeoutMs:60000});state.images=[];
    for(const name of ['front','side','back']){const result=await assets.uploadFile(fileURLToPath(new URL(name+'.png',folder)));state.images.push(result.url);save();}
    console.log(JSON.stringify({uploaded:state.images.length}));
  }else if(mode==='generate'){
    if(state.generate)throw Error('Generation already reserved; poll existing task instead');
    state.generate={submission:'reserved'};save();
    if(state.images?.length!==3)throw Error('Upload reference images first');
    const taskId=await client.imgTo3d.create({imgs:state.images,version:'G1',faceCount:30000,outputFormat:['glb'],enablePbr:true});
    state.generate={taskId:String(taskId),submission:'accepted'};save();console.log(JSON.stringify(state.generate));
  }else if(mode==='poll'){
    const stage=process.argv[3]||'generate',task=state[stage];if(!task?.taskId)throw Error('No task ID');
    const result=await client.tasks.retrieve(task.taskId);task.result=result;save();
    console.log(JSON.stringify({stage,taskId:task.taskId,status:result.status,outputs:result.outputs.map(x=>({type:x.type,hasContent:!!x.content})),errors:result.status===4?result.outputs:undefined}));
  }else if(mode==='rig'){
    if(state.rig)throw Error('Rigging already reserved; poll existing task instead');
    const modelUrl=state.generate?.result?.outputs.find(x=>x.content?.startsWith('https:'))?.content;
    if(state.generate?.result?.status!==3||!modelUrl)throw Error('Generated GLB not ready');
    state.rig={submission:'reserved'};save();const taskId=await client.humanoidAutoRig.create({modelUrl});
    state.rig={taskId:String(taskId),submission:'accepted'};save();console.log(JSON.stringify(state.rig));
  }else if(mode==='download'){
    const stage=process.argv[3]||'rig';const result=state[stage]?.result;
    if(result?.status!==3)throw Error('Model not ready');
    const url=result.outputs.find(x=>x.content?.startsWith('https:'))?.content;
    if(!url)throw Error('No output URL');
    const response=await fetch(url,{signal:AbortSignal.timeout(90000)});if(!response.ok)throw Error('Download failed');
    const bytes=new Uint8Array(await response.arrayBuffer());if(new DataView(bytes.buffer).getUint32(0,true)!==0x46546c67)throw Error('Output is not GLB');
    const path=stage==='rig'?new URL('../public/models/kanshan-rig.glb',new URL('../',folder)):new URL('kanshan-generated.glb',folder);
    mkdirSync(new URL('.',path),{recursive:true});writeFileSync(path,bytes);console.log(JSON.stringify({stage,bytes:bytes.length,path:path.pathname}));
  }else throw Error('Use generate, poll, rig or download');
}catch(e){state.lastError={type:e.name,code:e.cmdCode||e.bizCode||e.code,status:e.status};if(e.name==='BusinessError'&&state[mode])state[mode].submission='rejected';save();console.error(JSON.stringify({...state.lastError,message:String(e.message||'').replaceAll(apiKey,'[redacted]').slice(0,250)}));process.exitCode=1;}
