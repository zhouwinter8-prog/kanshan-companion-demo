export const KSTATION_BASE_URL='https://xiaohuanxiong.com/api/web/llm/v2';
export const KSTATION_CATALOG_PATH='/zhihu_model_catalog';

export function createModelConfig(env=process.env){
  const provider=env.LLM_PROVIDER||'deepseek';
  if(!['deepseek','kstation','openai-compatible'].includes(provider))throw Error('不支持的模型提供方');
  if(provider==='deepseek'){
    const url=new URL((env.DEEPSEEK_BASE_URL||'https://api.deepseek.com').replace(/\/+$/,'').replace(/\/chat\/completions$/,''));
    const loopback=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
    if(url.username||url.password||url.search||url.hash||(!loopback&&(url.protocol!=='https:'||url.hostname!=='api.deepseek.com'||url.port))||!['https:','http:'].includes(url.protocol))throw Error('DeepSeek 地址必须使用官方 HTTPS 服务或本机测试服务');
    const apiKey=(env.DEEPSEEK_API_KEY||'').trim();if(/[\r\n]/.test(apiKey))throw Error('DeepSeek 凭据格式无效');
    return {provider,baseUrl:url.href.replace(/\/+$/,''),apiKey,model:(env.DEEPSEEK_MODEL||'deepseek-flash').trim(),orgCode:''};
  }
  if(provider==='openai-compatible')return {provider,baseUrl:env.LLM_BASE_URL||'',apiKey:env.LLM_API_KEY||'',model:env.LLM_MODEL||'',orgCode:''};
  const url=new URL((env.KSTATION_BASE_URL||KSTATION_BASE_URL).replace(/\/+$/,'').replace(/\/chat\/completions$/,''));
  const loopback=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if(url.username||url.password||url.search||url.hash||(!loopback&&(url.protocol!=='https:'||url.hostname!=='xiaohuanxiong.com'||url.port))||!['https:','http:'].includes(url.protocol))throw Error('看山工作台地址必须使用官方 HTTPS 服务或本机测试服务');
  const token=(env.KSTATION_ACCESS_TOKEN||'').trim().replace(/^Bearer\s+/i,'');
  const orgCode=(env.KSTATION_ORG_CODE||'').trim();
  if(/[\r\n]/.test(token+orgCode))throw Error('工作台凭据格式无效');
  return {provider,baseUrl:url.href.replace(/\/+$/,''),apiKey:token,model:(env.KSTATION_MODEL||'zh-hackathon-model-1').trim(),orgCode};
}
export function publicModelConfig(config){
  return {provider:config.provider,label:config.provider==='deepseek'?'DeepSeek API':config.provider==='kstation'?'看山工作台':'自定义模型服务',configured:!!(config.apiKey&&config.baseUrl&&config.model),model:config.model,credentialRequired:config.provider==='deepseek'?'请在刘看山项目中配置 DEEPSEEK_API_KEY；知乎 Access Secret 不能代替':config.provider==='kstation'?'需要看山工作台独立授权凭据；知乎数据 Access Secret 不能代替':'需要配置模型 API Key'};
}
export function modelHeaders(config){
  return {Authorization:`Bearer ${config.apiKey}`,'Content-Type':'application/json',...(config.provider==='kstation'&&config.orgCode?{'X-Org-Code':config.orgCode}:{})};
}
export async function workbenchCatalog(config,{fetchImpl=fetch,signal}={}){
  if(config.provider!=='kstation')throw Error('当前未选择看山工作台');
  if(!config.apiKey)throw Error('缺少看山工作台授权凭据，请配置 KSTATION_ACCESS_TOKEN');
  const response=await fetchImpl(config.baseUrl+KSTATION_CATALOG_PATH,{redirect:'error',headers:modelHeaders(config),signal:signal||AbortSignal.timeout(15000)});
  if(!response.ok)throw Error(response.status===401?'看山工作台授权无效或已过期，请重新授权':response.status===403?'当前工作台账号没有模型访问权限':`工作台模型目录请求失败（HTTP ${response.status}）`);
  const payload=await response.json();
  const category=payload?.code===0&&payload?.data?.categories?.find(category=>category.type==='chat');
  const models=Array.isArray(category?.models)?category.models.filter(model=>typeof model.name==='string'&&model.name.trim()).map(model=>({name:model.name,description:typeof model.description==='string'?model.description:'',maxTokens:Number(model.params?.max_tokens)||undefined})):[];
  if(!models.length)throw Error('工作台未返回可用聊天模型');
  return {defaultModel:models.some(model=>model.name===category.default_model)?category.default_model:models[0].name,models,selectedAvailable:models.some(model=>model.name===config.model)};
}
