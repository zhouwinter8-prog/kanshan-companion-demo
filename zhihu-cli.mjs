import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const execute=promisify(execFile);
const messages={
 20001:'知乎鉴权失败，请检查开放平台 Access Secret。',
 30001:'知乎接口请求过于频繁，请稍后再试。',
 30002:'知乎接口的当日额度已用完，请在额度恢复后再试，或前往开放平台查看额度。已有缓存仍可浏览，私人陪伴聊天仍可使用。'
};
export function unwrapCli(stdout){
 let p;try{p=JSON.parse(stdout)}catch{const e=new Error('知乎 CLI 返回格式异常，请稍后重试。');e.code='CLI_INVALID_RESPONSE';throw e}
 if(p?.ok===false||(p?.Code!==undefined&&Number(p.Code)!==0)){
  const code=p?.error?.code||p?.Code||'CLI_ERROR';
  const e=new Error(messages[code]||p?.error?.message||p?.Message||'知乎 CLI 请求失败');e.code=code;e.action_url=p?.error?.action_url;throw e;
 }
 return p?.Data??p?.data??p;
}
export async function runZhihuCli(path,args,timeout=25000,run=execute){
 if(!path){const e=new Error('未配置 ONLINE_SEARCH_CLI_PATH');e.code='CLI_NOT_CONFIGURED';throw e}
 let stdout;
 try{({stdout}=await run(path,args,{encoding:'utf8',timeout,maxBuffer:8*1024*1024,windowsHide:true}))}
 catch(error){
  // CLI business errors exit nonzero but still return their structured envelope on stdout.
  if(error.stdout?.trim())return unwrapCli(error.stdout);
  const e=new Error(error.killed?'知乎检索超时，请稍后再试。':error.code==='ENOENT'?'未找到知乎 CLI，请检查安装路径。':'知乎连接失败，请检查网络后重试。');e.code=error.killed?'CLI_TIMEOUT':'CLI_CONNECTION_FAILED';throw e;
 }
 return unwrapCli(stdout);
}
