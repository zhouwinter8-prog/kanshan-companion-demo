(() => {
  const format = 'application/x-ndjson';
  const providerName = provider => provider === 'global' ? '知乎开放平台全网搜索' : '知乎站内搜索';
  const statuses = {
    'search-start': '正在请求检索结果…',
    'search-results': '已收到检索结果',
    'search-failed': '检索未完成',
    'model-start': '正在生成…',
    'model-retry': '正在重试生成…',
    'model-cache': '已找到缓存',
    'cache': '已找到缓存',
    'shared': '正在等待同一请求…',
    'sample': '已载入预览样例'
  };
  const descriptions = {
    'search-start': event => `${providerName(event.provider)}：「${event.query}」，最多 ${event.count} 条`,
    'search-results': event => `${providerName(event.provider)}返回 ${event.count} 条`,
    'search-failed': event => `${providerName(event.provider)}未能完成`,
    'model-start': () => 'DeepSeek 正在整理内容',
    'model-retry': () => 'DeepSeek 正在重试生成',
    'model-cache': () => '复用已生成的回答',
    'cache': () => '命中缓存，本次没有发起检索或生成',
    'shared': () => '同一请求正在处理，本次共用它的结果',
    'sample': () => '使用预览样例，本次没有发起检索'
  };

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function addStep(list, event) {
    const description = descriptions[event.type]?.(event);
    if (!description) return;
    const step = element('li');
    step.append(element('span', description));
    if (event.type === 'search-results' && event.titles?.length) {
      const titles = element('ul', '', 'exploration-progress-titles');
      for (const title of event.titles) titles.append(element('li', title));
      step.append(titles);
    }
    list.append(step);
  }

  async function request(url, init) {
    const host = document.querySelector('[data-exploration-progress]');
    const status = element('p', '正在连接服务…', 'exploration-progress-status');
    status.setAttribute('role', 'status');
    const list = element('ol', '', 'exploration-progress-steps');
    host?.replaceChildren(status, list);
    const events = [];
    const headers = new Headers(init?.headers);
    headers.set('Accept', format);
    try {
      const response = await fetch(url, { ...init, headers });
      if (!response.headers?.get('content-type')?.includes(format)) {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || '探索失败，请重试。');
        return { data, events };
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = '';
      try {
        while (true) {
          const { value, done } = await reader.read();
          pending += decoder.decode(value, { stream: !done });
          const lines = pending.split('\n');
          pending = done ? '' : lines.pop();
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line);
            if (event.type === 'result') return { data: event.data, events };
            if (event.type === 'error') throw new Error(event.error?.message || '探索失败，请重试。');
            if (!Object.hasOwn(statuses, event.type)) continue;
            events.push(event);
            status.textContent = statuses[event.type];
            addStep(list, event);
          }
          if (done) break;
        }
      } finally {
        reader.releaseLock();
      }
      throw new Error('连接中断，请重试。');
    } catch (error) {
      error.explorationEvents = events;
      throw error;
    }
  }

  function history(events) {
    const target = document.querySelector('[data-exploration-history]');
    if (!target || !events?.length) return;
    const details = element('details', '', 'exploration-history');
    const list = element('ol', '', 'exploration-progress-steps');
    for (const event of events) addStep(list, event);
    details.append(element('summary', '查看本次检索过程'), list);
    target.replaceChildren(details);
  }

  window.ExplorationProgress = { request, history };
})();
