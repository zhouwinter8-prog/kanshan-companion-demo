import {ZhihuApiError} from './zhihu-http.mjs';
import {decodeSSE} from './llm.mjs';
const origin='https://developer.zhihu.com';
const messages={10001:'知乎接口参数无效',20001:'知乎数据授权失效或无权访问目标资源',30001:'知乎接口频率或额度受限，请稍后再试',40004:'知识库不存在',40005:'文件仍在处理中',40006:'文件解析失败',50002:'知识库检索暂不可用',90001:'知乎接口暂不可用'};
function query(value){if(typeof value!=='string'||!value.trim()||value.trim().length>200)throw new ZhihuApiError(10001,'请输入 1–200 字的公开检索主题');return value.trim();}
function integer(value,min,max){if(!Number.isInteger(value)||value<min||value>max)throw new ZhihuApiError(10001,messages[10001]);return value;}
function baseIds(values=[]){if(!Array.isArray(values)||values.length>10||values.some(id=>typeof id!=='string'||!/^\d{1,30}$/.test(id)))throw new ZhihuApiError(10001,'知识库 ID 必须使用十进制字符串');return values;}
export async function platformRequest(path,{params,body,signal,fetchImpl=fetch,accessSecret=process.env.ZHIHU_ACCESS_SECRET,stream=false,model}={}){
  if(!['/api/v1/content/global_search','/api/v1/content/hot_list','/api/v1/content/question_answers','/api/v1/user/question_recommendations','/api/v1/quota','/api/v1/knowledge/bases','/api/v1/knowledge/search','/v1/chat/completions'].includes(path))throw new ZhihuApiError(10001,'不支持的知乎接口');
  const secret=String(accessSecret||'').trim().replace(/^Bearer\s+/i,'');if(!secret||/[\r\n]/.test(secret))throw new ZhihuApiError(20001,'请配置本项目服务端 ZHIHU_ACCESS_SECRET');
  const url=new URL(path,origin);for(const [name,value]of Object.entries(params||{}))if(value!==undefined)url.searchParams.set(name,String(value));
  const deadline=AbortSignal.timeout(stream?90000:20000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  let response;
  try{response=await fetchImpl(url,{method:body?'POST':'GET',redirect:'error',signal:combined,headers:{Authorization:`Bearer ${secret}`,'X-Request-Timestamp':String(Math.floor(Date.now()/1000)),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});}
  catch{if(signal?.aborted)throw signal.reason||Error('已取消');throw new ZhihuApiError(90001,'知乎接口连接失败或超时');}
  if(!response.ok){const code=response.status===429?30001:[401,403].includes(response.status)?20001:90001;throw new ZhihuApiError(code,messages[code]);}
  if(stream){if(!response.headers.get('content-type')?.includes('text/event-stream'))throw new ZhihuApiError(90001,'知乎直答未返回流式结果，请检查模型权限');return response;}
  let payload;try{payload=await response.json();}catch{throw new ZhihuApiError(90001,'知乎接口返回格式异常');}
  if(payload.Code!==0){const code=Object.hasOwn(messages,payload.Code)?payload.Code:90001;throw new ZhihuApiError(code,messages[code]);}return payload;
}
export const hotList=(_,options)=>platformRequest('/api/v1/content/hot_list',{...options,params:{Limit:8}});
export const globalSearch=({query:term,count=5},options)=>platformRequest('/api/v1/content/global_search',{...options,params:{Query:query(term),Count:integer(count,1,20),SearchDB:'all'}});
export function questionAnswers({questionUrl},options){const url=new URL(questionUrl);if(url.protocol!=='https:'||url.hostname!=='www.zhihu.com'||url.username||url.password||url.port||!/^\/question\/\d+\/?$/.test(url.pathname))throw new ZhihuApiError(10001,'需要知乎问题链接');return platformRequest('/api/v1/content/question_answers',{...options,params:{QuestionUrl:url.origin+url.pathname,Offset:0,Limit:5}});}
export const recommendQuestions=({query:term},options)=>platformRequest('/api/v1/user/question_recommendations',{...options,params:{Query:query(term),Count:5}});
export const listKnowledgeBases=(_,options)=>platformRequest('/api/v1/knowledge/bases',{...options,params:{Scope:'all'}});
export function searchKnowledge({query:term,knowledgeBaseIds=[],scope='public',count=5},options){const ids=baseIds(knowledgeBaseIds);if(!['public','personal','subscription'].includes(scope))throw new ZhihuApiError(10001,'无效知识库范围');return platformRequest('/api/v1/knowledge/search',{...options,body:{Query:query(term),...(ids.length?{KnowledgeBaseIDs:ids}:{RecallScopes:[scope]}),Limit:integer(count,1,10)}});}
export const readQuota=(_,options)=>platformRequest('/api/v1/quota',{...options,params:{APIIDs:'global_search,zhihu_search,hot_list,question_discovery,zhida_openai,knowledge'}});
export async function* zhidaAnswer({query:term,model='zhida-fast-1p5',context=''},options={}){
  if(!['zhida-fast-1p5','zhida-thinking-1p5'].includes(model))throw new ZhihuApiError(10001,'请选择快速回答或深度思考');
  const topic=query(term);const content=context?String(context).slice(0,10000)+'\n【本轮任务】\n'+topic:topic;
  const response=await platformRequest('/v1/chat/completions',{...options,stream:true,body:{model,messages:[{role:'user',content}],stream:true}});
  let finish=false;for await(const part of decodeSSE(response.body)){if(part.text)yield {text:part.text};if(part.finish==='stop'||part.finish==='length')finish=true;}
  if(!finish)throw new ZhihuApiError(90001,'知乎直答中途结束，未取得完整结果');
}
