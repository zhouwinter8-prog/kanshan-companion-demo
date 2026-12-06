const endpoints = {
  zhihu: ['zhihu_search', (query, count) => ({ Query: query, Count: count })],
  global: ['global_search', (query, count) => ({ Query: query, Count: count, SearchDB: 'realtime' })],
  hot: ['hot_list', (_query, limit) => ({ Limit: limit })]
};

export async function fetchZhihu(operation, query, count, secret, timeout = 25000) {
  if (!secret) throw Object.assign(new Error('未配置知乎开放平台凭据'), { code: 'AUTH_REQUIRED' });
  const [endpoint, params] = endpoints[operation];
  const url = new URL(`https://developer.zhihu.com/api/v1/content/${endpoint}`);
  url.search = new URLSearchParams(params(query, count));
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}`, 'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)), Accept: 'application/json' },
    signal: AbortSignal.timeout(timeout)
  });
  const payload = await response.json();
  const code = Number(payload.Code);
  if (!response.ok || code) {
    const status = code || (response.status === 401 || response.status === 403 ? 20001 : response.status === 429 ? 30001 : 'ZHIHU_HTTP_ERROR');
    throw Object.assign(new Error('知乎请求失败，请检查授权、额度或网络。'), { code: status });
  }
  return payload.Data;
}
