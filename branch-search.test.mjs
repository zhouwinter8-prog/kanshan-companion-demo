import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';

test('graph nodes retrieve and cite their own evidence and cache it by path', async t => {
  // Start the hosted handler with fake credentials and intercept every upstream request.
  const realFetch = globalThis.fetch;
  const searchQueries = [];
  const modelInputs = [];
  const item = query => ({ Title: `资料：${query}`, Url: 'https://zhuanlan.zhihu.com/p/' + encodeURIComponent(query), ContentText: `摘要：${query}` });
  const env = { VERCEL: '1', ZHIHU_ACCESS_SECRET: 'test-zhihu', DEEPSEEK_API_KEY: 'test-deepseek' };
  const oldEnv = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    globalThis.fetch = realFetch;
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    if (url.href === 'https://api.deepseek.com/chat/completions') {
      const userMessage = JSON.parse(init.body).messages.at(-1).content;
      const isBranch = userMessage.startsWith('{');
      modelInputs.push(isBranch ? JSON.parse(userMessage) : userMessage);
      const result = isBranch
        ? { summary: '节点摘要', children: [{ title: '噪声处理' }] }
        : { name: '太空望远镜', branches: [{ title: '图像校准' }, { title: '光谱观测' }], opinion: { camps: [] } };
      return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
    }
    assert.equal(url.origin + url.pathname, 'https://developer.zhihu.com/api/v1/content/zhihu_search');
    assert.equal(url.searchParams.get('Count'), '8');
    const query = url.searchParams.get('Query');
    searchQueries.push(query);
    if (query.endsWith('请求失败')) return Response.json({ Code: 30002 }, { status: 429 });
    return Response.json({ Data: { Items: query.endsWith('没有资料') ? [] : [item(query)] } });
  };
  const { handleRequest } = await import('./server.js');
  const server = createServer(handleRequest).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const topic = '太空望远镜';
  const explore = async (branch, parentPath) => {
    const response = await realFetch(`${base}/api/branch`, {
      method: 'POST', headers: { Accept: 'application/x-ndjson', 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, branch, parentPath })
    });
    assert.match(response.headers.get('content-type'), /application\/x-ndjson/);
    return (await response.text()).trim().split('\n').map(JSON.parse);
  };

  const root = await (await realFetch(`${base}/api/topic?q=${encodeURIComponent(topic)}`)).json();
  assert.equal(root.sources[0].url, item(topic).Url);
  for (const [branch, parentPath] of [['图像校准', undefined], ['光谱观测', []], ['噪声处理', ['图像校准']], ['噪声处理', ['光谱观测']]]) {
    const query = [topic, ...(parentPath || []), branch].join(' ');
    const events = await explore(branch, parentPath);
    assert.deepEqual(events.map(event => event.type), ['search-start', 'search-results', 'model-start', 'result']);
    assert.equal(events[0].query, query);
    assert.deepEqual(events[1].titles, [item(query).Title]);
    const { data } = events.at(-1);
    assert.equal(data.sourceQuery, query);
    assert.deepEqual(data.sources.map(source => source.url), [item(query).Url]);
    assert.deepEqual(modelInputs.at(-1).sources, [{ title: item(query).Title, url: item(query).Url, excerpt: item(query).ContentText, author: '' }]);
  }
  const revisit = await explore('噪声处理', ['图像校准']);
  assert.deepEqual(revisit.map(event => event.type), ['cache', 'result']);
  assert.equal(revisit.at(-1).data.sources[0].url, item('太空望远镜 图像校准 噪声处理').Url);
  assert.equal(searchQueries.length, 5);
  assert.equal(modelInputs.length, 5);

  const empty = await explore('没有资料', []);
  assert.deepEqual(empty.map(event => event.type), ['search-start', 'search-results', 'error']);
  assert.equal(empty[1].count, 0);
  assert.equal(empty.at(-1).error.code, 'ZHIHU_NO_RESULTS');
  const failed = await explore('请求失败', []);
  assert.deepEqual(failed.map(event => event.type), ['search-start', 'search-failed', 'error']);
  assert.equal(failed.at(-1).error.code, 30002);
  assert.equal(modelInputs.length, 5);
});
