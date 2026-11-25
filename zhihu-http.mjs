export const ZHIHU_SEARCH_URL='https://developer.zhihu.com/api/v1/content/zhihu_search';
export class ZhihuApiError extends Error{constructor(code,message){super(message);this.name='ZhihuApiError';this.code=code;}}
const errors={10001:'知乎搜索参数无效，请检查关键词、数量和排序条件',20001:'知乎数据授权无效或已过期，请更新 Access Secret',30001:'知乎搜索触发频率限制，请稍后再试',90001:'知乎搜索服务暂不可用，请稍后再试'};
export function normalizeSortBy(value){
  if(value===undefined||value==='')return undefined;
  if(typeof value!=='string'||value.length>120)throw new ZhihuApiError(10001,errors[10001]);
  const parts=value.trim().split(':');
  if(parts.length>3||!['CommentCount','VoteUpCount','EditTime','CreateTime'].includes(parts[0]))throw new ZhihuApiError(10001,errors[10001]);
  const direction=(parts[1]||'desc').toLowerCase();if(!['asc','desc','none'].includes(direction))throw new ZhihuApiError(10001,errors[10001]);
  let range='';if(parts[2]!==undefined&&parts[2]!==''){
    const match=parts[2].match(/^\((\d*),(\d*)\)$/);
    if(!match||(match[1]&&match[2]&&BigInt(match[1])>BigInt(match[2])))throw new ZhihuApiError(10001,errors[10001]);
    range=':'+parts[2];
  }return parts[0]+':'+direction+range;
}
export async function searchZhihu({query,count=5,sortBy},{signal,fetchImpl=fetch,accessSecret=process.env.ZHIHU_ACCESS_SECRET,now=()=>Date.now()}={}){
  if(typeof query!=='string'||!query.trim()||query.trim().length>200||!Number.isInteger(count))throw new ZhihuApiError(10001,errors[10001]);
  const secret=String(accessSecret||'').trim().replace(/^Bearer\s+/i,'');
  if(!secret||/[\r\n]/.test(secret))throw new ZhihuApiError(20001,'未配置知乎数据 Access Secret，请设置本项目服务端 ZHIHU_ACCESS_SECRET');
  const url=new URL(ZHIHU_SEARCH_URL);url.searchParams.set('Query',query.trim());url.searchParams.set('Count',String(count<=0?10:Math.min(count,10)));
  const sort=normalizeSortBy(sortBy);if(sort)url.searchParams.set('SortBy',sort);
  const deadline=AbortSignal.timeout(20000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  let response;
  try{response=await fetchImpl(url,{method:'GET',redirect:'error',signal:combined,headers:{Authorization:`Bearer ${secret}`,'X-Request-Timestamp':String(Math.floor(now()/1000)),'Content-Type':'application/json'}});}
  catch{if(signal?.aborted)throw signal.reason||Error('知乎检索已取消');throw new ZhihuApiError(90001,deadline.aborted?'知乎搜索请求超时，请稍后再试':'无法连接知乎搜索服务，请检查网络');}
  if(!response.ok){const code=[401,403].includes(response.status)?20001:response.status===429?30001:90001;throw new ZhihuApiError(code,errors[code]);}
  let payload;
  try{const raw=await response.text();if(raw.length>4*1024*1024)throw Error();payload=JSON.parse(raw);}catch{if(signal?.aborted)throw signal.reason||Error('知乎检索已取消');throw new ZhihuApiError(90001,'知乎搜索返回格式异常');}
  if(payload.Code!==0)throw new ZhihuApiError(Object.hasOwn(errors,payload.Code)?payload.Code:90001,errors[payload.Code]||errors[90001]);
  if(!Array.isArray(payload.Data?.Items))throw new ZhihuApiError(90001,'知乎搜索返回格式异常');
  return payload;
}
