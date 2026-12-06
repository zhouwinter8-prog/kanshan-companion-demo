import {recommend} from './personalized-recommendations.mjs';
import {createInterestDiscovery} from './interest-discovery.mjs';
import {createLocalVoice} from './local-voice.mjs';
import {createOpinionService} from './opinion-dialogue.mjs';
import {createConversationEngine} from './conversation-emotion.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {runZhihuCli} from './zhihu-cli.mjs';
import {fetchZhihu} from './zhihu-http.mjs';
import { createHash } from 'node:crypto';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const hosted = Boolean(process.env.VERCEL);
const zhihuSecret = process.env.ZHIHU_ACCESS_SECRET;
const sampleMode = hosted && !(zhihuSecret && process.env.DEEPSEEK_API_KEY);
const previewSample = sampleMode ? JSON.parse(await readFile(new URL('./mocks/rag-preview.json', import.meta.url), 'utf8')) : {};
const mime = { '.mp3': 'audio/mpeg', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gif': 'image/gif', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
if (!hosted && existsSync(resolve(root, '.env'))) {
  for (const line of (await readFile(resolve(root, '.env'), 'utf8')).split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const localVoice=createLocalVoice();

const cliPath = process.env.ONLINE_SEARCH_CLI_PATH || process.env.ZHIHU_CLI_PATH || '';
const providers = hosted ? (zhihuSecret ? ['zhihu_http'] : []) : (process.env.SEARCH_PROVIDERS || 'zhihu_cli,rss').split(',').map(x => x.trim()).filter(Boolean);
const port = Number(process.env.PORT || 3000);
let hotCache = { at: 0, data: null };
const aiCacheFile = resolve(root, 'ai-cache.json');
const topicCacheFile = resolve(root, 'topic-cache.json');
const opinionCacheFile = resolve(root, 'opinion-cache.json');
const questionMockFile = resolve(root, 'mocks', 'question-mocks.json');
const companionDataFile = resolve(root, 'companion-data.json');
let companionData = { notes: [], pomodoros: [], config: {} };
if (!hosted && existsSync(companionDataFile)) {
  try { companionData = { ...companionData, ...JSON.parse(await readFile(companionDataFile, 'utf8')) }; } catch { /* recover with empty local store */ }
}
async function saveCompanionData() { await writeFile(companionDataFile, JSON.stringify(companionData, null, 2), 'utf8'); }
function userKey(input) { return String(input.userId || input.sessionId || 'guest').slice(0, 120); }
let aiCache = {};
let topicCache = {};
let opinionCache = {};
const topicJobs = new Map();
const branchJobs = new Map();
const opinionJobs = new Map();
if (!hosted && existsSync(aiCacheFile)) {
  try { aiCache = JSON.parse(await readFile(aiCacheFile, 'utf8')); } catch { aiCache = {}; }
}
if (!hosted && existsSync(topicCacheFile)) {
  try { topicCache = JSON.parse(await readFile(topicCacheFile, 'utf8')); } catch { topicCache = {}; }
}
if (!hosted && existsSync(opinionCacheFile)) {
  try { opinionCache = JSON.parse(await readFile(opinionCacheFile, 'utf8')); } catch { opinionCache = {}; }
}
const json = (res, status, data) => {
  if (res.headersSent || res.writableEnded) {
    if (!res.writableEnded) res.end();
    return;
  }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
};
function requestError(error) {
  return { code: error.code || 'UPSTREAM_ERROR', message: error.message || '请求失败', ...(error.action_url ? { action_url: error.action_url } : {}) };
}
async function respondWithProgress(req, res, run) {
  if (req.headers.accept !== 'application/x-ndjson') return json(res, 200, await run());
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform' });
  res.flushHeaders();
  const emit = event => {
    if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(event) + '\n');
  };
  try {
    emit({ type: 'result', data: await run(emit) });
  } catch (error) {
    emit({ type: 'error', error: requestError(error) });
  } finally {
    res.end();
  }
}
function mapItems(data) {
  const rows = data?.Items ?? data?.items ?? data?.results ?? data?.Results;
  if (!Array.isArray(rows)) throw new Error('知乎接口返回中没有结果数组');
  return rows.map((x, i) => ({ id: String(x.Id ?? x.id ?? x.Url ?? x.url ?? i), title: x.Title ?? x.title ?? '未命名来源', url: x.Url ?? x.URL ?? x.url ?? x.link ?? '', excerpt: x.ContentText ?? x.contentText ?? x.Summary ?? x.summary ?? x.description ?? '', author: x.AuthorName ?? x.authorName ?? x.Author ?? x.author ?? x.siteName ?? '', publishedAt: x.CreateTime ?? x.createTime ?? x.PublishedAt ?? x.publishedAt ?? null }));
}
async function zhihu(operation, query, count, timeout = 25000) {
  if (hosted) return mapItems(await fetchZhihu(operation, query, count, zhihuSecret, timeout));
  const args = operation === 'hot'
    ? ['hot', '--limit', String(count)]
    : ['search', operation, '--query', query, '--count', String(count)];
  if (operation === 'global') args.push('--search-db', 'realtime');
  return mapItems(await runZhihuCli(cliPath, args, timeout));
}
function liveZhihu() { return providers.includes(hosted ? 'zhihu_http' : 'zhihu_cli'); }
async function searchWithProgress(provider, query, count, report, timeout) {
  report?.({ type: 'search-start', provider, query, count });
  try {
    const items = await zhihu(provider, query, count, timeout);
    if (report) report({ type: 'search-results', provider, count: items.length, titles: items.map(item => item.title) });
    return items;
  } catch (error) {
    report?.({ type: 'search-failed', provider });
    throw error;
  }
}
async function search(query, count, report) {
  let failure;
  if (liveZhihu()) for (const source of ['zhihu', 'global']) {
    try { return { source, items: await searchWithProgress(source, query, count, report) }; }
    catch (error) { if ([20001, 30001, 30002].includes(Number(error.code))) throw error; failure = error; }
  }
  throw failure || Object.assign(new Error('没有启用可用的搜索来源'), { code: 'AUTH_REQUIRED' });
}
async function hot(limit) {
  if (hotCache.data && Date.now() - hotCache.at < 600000) return { ...hotCache.data, cached: true, fetchedAt: new Date(hotCache.at).toISOString() };
  try { hotCache = { at: Date.now(), data: { source: 'zhihu', items: await zhihu('hot', '', limit) } }; return { ...hotCache.data, cached: false, fetchedAt: new Date(hotCache.at).toISOString() }; }
  catch (e) { if (hotCache.data) return { ...hotCache.data, cached: true, stale: true, fetchedAt: new Date(hotCache.at).toISOString() }; throw e; }
}
async function readBody(req) { let s = ''; for await (const c of req) { s += c; if (s.length > 16384) throw new Error('请求体过大'); } return s ? JSON.parse(s) : {}; }
const completeConversation=async(messages,options={})=>{
 const key=process.env.DEEPSEEK_API_KEY;
 if(!key)throw new Error('未配置 DeepSeek API Key');
 const response=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',signal:AbortSignal.timeout(options.timeout||45000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:'deepseek-chat',messages,temperature:.2,max_tokens:options.maxTokens||700,...(options.json?{response_format:{type:'json_object'}}:{})})});
 const data=await response.json();if(!response.ok)throw new Error('DeepSeek 请求失败（'+response.status+'）');
 const text=data?.choices?.[0]?.message?.content?.trim();if(!text)throw new Error('DeepSeek 返回为空');return text;
};
const prepareOpinion=createOpinionService({complete:completeConversation,search:async(query)=>{try{return {items:await zhihu('zhihu',query,5,12000)};}catch{const key=Object.keys(topicCache).find(k=>query.startsWith(k+' '));return {items:topicCache[key]?.sources||[],cached:true};}}});
const conversationEngine=createConversationEngine({complete:completeConversation,prepareOpinion});
const discoverInterests=createInterestDiscovery({complete:completeConversation});
async function askDeepSeek(input){
 const context=input.context||{};
  const system = context.persona === 'opinion'
    ? '你是刘看山风格的 AI 观点讨论搭子，代表当前选中的“分析视角”，不是任何真实知乎答主或真人数字分身。结合用户问题、当前观点主张、分歧根源和提供的公开讨论样本，帮助解释论据、前提、反方质疑与适用边界。优先依据给定来源；不得编造答主身份、原话、来源、统计比例或真实经历。资料不足时明确说依据有限，区分来源内容与推理。中文回答，简洁、有亲和力，不替用户做人生决定。'
    : context.persona === 'companion'
    ? '你是刘看山，一位温和、自然、有分寸的 AI 陪伴搭子。当前是私人陪伴聊天，围绕用户的生活、心情与近期真实对话回应。先听懂用户想表达的感受，尊重不提问、不建议等偏好，不把日常倾诉转成知识讲解或观点辩论。不虚构共同经历、持久记忆、真人身份或实际办事能力；只依据当前提供的真实对话承接。中文回复，像朋友一样简洁自然。'
    : '你是词条漫游的客观知识助手。结合当前词条、分支和知乎社区讨论上下文回答。明确区分可验证事实与主观观点，不编造来源；回答简洁清楚。';
 return conversationEngine.chat({conversationId:input.conversationId,question:input.question,system,context});
}

function topicKey(name) { return String(name || '').trim().toLocaleLowerCase(); }
async function getTopic(name, report) {
  const key = topicKey(name);
  if (!key) { const e = new Error('请输入词条'); e.code = 'TOPIC_REQUIRED'; throw e; }
  if (Object.hasOwn(previewSample, key)) {
    report?.({ type: 'sample' });
    return { ...previewSample[key], cached: true };
  }
  if (sampleMode) throw Object.assign(new Error('线上预览暂可探索「检索增强生成」，实时生成待配置。'), { code: 'AI_NOT_CONFIGURED' });
  if (topicCache[key]) {
    report?.({ type: 'cache' });
    return { ...topicCache[key], cached: true };
  }
  if (topicJobs.has(key)) {
    report?.({ type: 'shared' });
    return { ...(await topicJobs.get(key)), cached: true };
  }
  const job = generateTopic(name, key, report);
  topicJobs.set(key, job);
  try { return await job; } finally { topicJobs.delete(key); }
}
async function generateTopic(name, key, report) {
  const apiKey = process.env.DEEPSEEK_API_KEY || '';
  if (!apiKey) { const e = new Error('未配置 DeepSeek API Key'); e.code = 'AI_NOT_CONFIGURED'; throw e; }
  let searchResult = { items: [], source: 'unavailable' };
  if (liveZhihu()) {
    try { searchResult = { items: await searchWithProgress('zhihu', name, 8, report), source: 'zhihu' }; }
    catch (error) {
      if([20001,30001,30002].includes(Number(error.code)))throw error;
      const e = new Error(error.code === 20001 || error.code === 'AUTH_INVALID' ? '知乎 CLI 鉴权失败。请先修复 Access Secret；为避免误导，本次没有生成声称基于知乎资料的词条内容。' : `知乎检索失败：${error.message}`);
      e.code = 'ZHIHU_SEARCH_FAILED'; throw e;
    }
  }
  if (!searchResult.items.length) { const e = new Error('知乎暂未检索到可用资料，暂不生成该词条图谱。'); e.code = 'ZHIHU_NO_RESULTS'; throw e; }
  const messages = [
    { role: 'system', content: '你负责根据给定的知乎搜索结果生成严谨的中文词条探索图谱。只返回合法 JSON。按主题和检索材料决定分支数量，范围3到8；不能套固定模板。区分来源事实与推断，不添加搜索结果没有支持的当前事实。观点部分是对搜索样本的分析视角，不得把摘要之外的内容编造成答主原话或统计。' },
    { role: 'user', content: `词条：「${name}」。请基于以下知乎搜索结果生成数据。返回对象格式 {"name":"${name}","tags":["",""],"summary":"约220-350字，清楚介绍词条、背景、影响和理解边界","branches":[{"title":"","description":"","has_opinion":true}],"opinion":{"camps":[{"name":"","claim":"","evidence":"根据哪些材料形成的分析角度"}],"rootCause":"","boundary":""}}。根据事件复杂度决定分支数量，不要凑数；社会争议主题给2-4个中性分析视角，纯知识主题可以返回空阵营。不要捏造样本比例。知乎检索资料JSON：${JSON.stringify(searchResult.items.map(x=>({title:x.title,excerpt:x.excerpt,author:x.author,url:x.url})))}` }
  ];
  report?.({ type: 'model-start' });
  const response = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'deepseek-chat', messages, temperature: 0.2, max_tokens: 3000, response_format: { type: 'json_object' } }) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const e = new Error(payload?.error?.message || `DeepSeek 请求失败（${response.status}）`); e.code = payload?.error?.type || 'DEEPSEEK_ERROR'; throw e; }
  let generated;
  try { generated = JSON.parse(payload?.choices?.[0]?.message?.content || '{}'); } catch { const e = new Error('DeepSeek 生成的词条数据格式无效'); e.code = 'AI_INVALID_JSON'; throw e; }
  const topic = generated;
  if (!topic.name || !Array.isArray(topic.branches) || !topic.opinion) { const e = new Error('词条图谱生成不完整，请重试'); e.code = 'AI_INCOMPLETE'; throw e; }
  const stored = { ...topic, sources: searchResult.items, sourceFetchedAt: new Date().toISOString(), opinion: { ...topic.opinion, camps: (topic.opinion.camps || []).map(c => ({ ...c, samples: [] })) }, generatedAt: new Date().toISOString(), dataMode: 'ai_plus_zhihu' };
  // Topic search results are evidence for the topic, not automatically evidence for any one viewpoint.
  stored.opinion.camps = (stored.opinion.camps || []).map(camp => ({ ...camp, samples: [] }));
  topicCache[key] = stored;
  const { writeFile } = await import('node:fs/promises'); if (!hosted) await writeFile(topicCacheFile, JSON.stringify(topicCache, null, 2), 'utf8');
  return { ...topicCache[key], cached: false };
}
async function answerQuestion(input, report) {
  const question = String(input.question || '').trim();
  if (!question) { const e = new Error('请输入一个问题'); e.code = 'QUESTION_REQUIRED'; throw e; }
  if (existsSync(questionMockFile)) {
    try {
      const mock = JSON.parse(await readFile(questionMockFile, 'utf8'));
      const normalize = value => String(value || '').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
      const hit = (mock.cases || []).find(x => normalize(x.question) === normalize(question));
      if (hit) {
        report?.({ type: 'sample' });
        return { ...hit, cached: true, mock: true, source: 'mock', notice: hit.notice };
      }
    } catch {}
  }
  const apiKey = process.env.DEEPSEEK_API_KEY || '';
  if (!apiKey) { const e = new Error('未配置 DeepSeek API Key'); e.code = 'AI_NOT_CONFIGURED'; throw e; }
  let evidence = { items: [], source: 'unavailable' };
  try { evidence = await search(question, 8, report); } catch (error) { evidence.notice = `知乎检索暂不可用：${error.message}`; }
  const materials = (evidence.items || []).map(x => ({ title: x.title, excerpt: x.excerpt, author: x.author, url: x.url }));
  const relatedTopic = String(question.replace(/^(为什么|为何|怎么|如何|是否|值不值得|值得吗|要不要|该不该|是不是|能不能|可不可以)/, '').replace(/[？?吗呢吧。！!]+$/g, '').trim() || question).slice(0, 40);
  const messages = [
    { role: 'system', content: '你是词条漫游的问题理解与探索助手。请用中文直接回答用户问题，事实、推断和价值判断要区分；如提供了知乎材料，只能把它们作为社区样本，不得编造引用或声称代表全网。材料不足时明确说明，并仍提供审慎的一般性分析。回答控制在300字内。只返回合法JSON，字段为 answer（直接回答）、directions（3条下一步探索方向，每条含title与description）、related_topic（核心关联词条）。' },
    { role: 'user', content: `用户问题：${question}\n知乎检索材料（可能为空）：${JSON.stringify(materials)}` }
  ];
  const cacheKey = createHash('sha256').update(JSON.stringify({ model: 'deepseek-chat', messages })).digest('hex');
  let result = aiCache[cacheKey]?.result;
  report?.({ type: result ? 'model-cache' : 'model-start' });
  if (!result) {
    const response = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'deepseek-chat', messages, temperature: 0.25, max_tokens: 1000, response_format: { type: 'json_object' } }) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { const e = new Error(payload?.error?.message || `DeepSeek 请求失败（${response.status}）`); e.code = payload?.error?.type || 'DEEPSEEK_ERROR'; throw e; }
    try { result = JSON.parse(payload?.choices?.[0]?.message?.content || '{}'); } catch { const e = new Error('AI 回答格式无效，请重试'); e.code = 'AI_INVALID_JSON'; throw e; }
    if (!result.answer || !Array.isArray(result.directions)) { const e = new Error('AI 没有返回可展示的回答'); e.code = 'AI_INCOMPLETE'; throw e; }
    aiCache[cacheKey] = { result, createdAt: new Date().toISOString(), question, context: { type: 'question' } };
    const keys = Object.keys(aiCache); if (keys.length > 200) delete aiCache[keys[0]];
    const { writeFile } = await import('node:fs/promises'); if (!hosted) await writeFile(aiCacheFile, JSON.stringify(aiCache, null, 2), 'utf8');
  }
  return { ...result, related_topic: result.related_topic || relatedTopic, sources: evidence.items || [], source: evidence.source, notice: evidence.notice || '' };
}
async function analyzeMood(input) {
  const text=String(input.text||'').trim().slice(0,6000);
  if(!text){const e=new Error("\u8bf7\u5148\u5199\u4e0b\u4eca\u5929\u7684\u5fc3\u60c5\u3002");e.code='MOOD_TEXT_REQUIRED';throw e;}
  const allowed=new Set(['calm','happy','sad','anxious','angry','neutral']);
  const selected=allowed.has(input.mood)?input.mood:'';
  const apiKey=process.env.DEEPSEEK_API_KEY||'';
  if(apiKey){try{const messages=[{role:'system',content:"你是温和可靠的情绪陪伴助手。根据用户文字判断贴近的情绪，只返回 JSON：{\"mood\":\"calm|happy|sad|anxious|angry|neutral\",\"reply\":\"30到70字的共情、支持或温和建议\"}。不做心理诊断。"},{role:'user',content:'用户选择的情绪：'+(selected||'未选择')+'\n心情记录：'+text}];const response=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({model:'deepseek-chat',messages,temperature:.35,max_tokens:180,response_format:{type:'json_object'}})});const payload=await response.json().catch(()=>({}));if(response.ok){const result=JSON.parse(payload?.choices?.[0]?.message?.content||'{}');return {mood:allowed.has(result.mood)?result.mood:(selected||'neutral'),reply:String(result.reply||"谢谢你把感受写下来，先给自己一点空间，我们可以慢慢整理。").slice(0,400),source:'ai_estimate'};}}catch{}}
  const words={happy:['开心','高兴','快乐','顺利','满足','期待'],anxious:['焦虑','担心','紧张','害怕','压力','不安'],angry:['生气','愤怒','烦躁','讨厌','火大'],sad:['难过','伤心','低落','失望','孤独','委屈'],calm:['平静','放松','安心','舒适']};let mood=selected;if(!mood)for(const candidate of ['anxious','angry','sad','happy','calm'])if(words[candidate].some(word=>text.includes(word))){mood=candidate;break;}mood=mood||'neutral';const replies={happy:'听起来今天有值得开心的事，真好。记住这份轻松，也好好享受它。',calm:'很高兴听到你今天感觉平静。愿你享受这份安宁，按自己的节奏继续前进。',sad:'听起来这段时间不太容易。你可以先不用急着振作，给自己一点休息的空间。',anxious:'我听到了你的担心。先慢慢呼吸，把注意力放到眼前最小的一步，不用一次解决所有事。',angry:'这件事让你不舒服是可以理解的。先给自己一点缓冲，再决定怎么处理。',neutral:'谢谢你把此刻的感受写下来。即使还说不清是什么心情，也可以先照顾自己。'};return {mood,reply:replies[mood],source:'local_fallback'};
}
async function getOpinionSamples(input) {
  const topic = String(input.topic || '').trim();
  const branch = String(input.branch || '').trim();
  const claim = String(input.claim || '').trim();
  const side = input.side === 'different' ? 'different' : 'similar';
  if (!topic || !branch || !claim) { const e = new Error('缺少词条、分支或分析角度'); e.code = 'OPINION_CONTEXT_REQUIRED'; throw e; }
  const cacheKey = createHash('sha256').update(JSON.stringify({ topic, branch, claim, side })).digest('hex');
  if (opinionCache[cacheKey]) return { ...opinionCache[cacheKey], cached: true };
  if (opinionJobs.has(cacheKey)) return { ...(await opinionJobs.get(cacheKey)), cached: true };
  const job = (async () => {
    const query = side === 'similar'
      ? `${topic} ${branch} ${claim}`
      : `${topic} ${branch} ${claim} 质疑 反对 不同观点`;
    const result = await search(query, 6);
    const response = {
      items: result.items,
      side,
      query,
      notice: '按该分析角度构造检索词得到的知乎讨论样本；检索意图不等于答主身份或长期立场，也不代表全体用户。',
      fetchedAt: new Date().toISOString(),
      source: result.source
    };
    opinionCache[cacheKey] = response;
    const keys = Object.keys(opinionCache);
    if (keys.length > 100) delete opinionCache[keys[0]];
    const { writeFile } = await import('node:fs/promises');
    if (!hosted) await writeFile(opinionCacheFile, JSON.stringify(opinionCache, null, 2), 'utf8');
    return { ...response, cached: false };
  })();
  opinionJobs.set(cacheKey, job);
  try { return await job; } finally { opinionJobs.delete(cacheKey); }
}
async function generateBranch(topic, branch, parentPath, report) {
  const path = [topic, ...parentPath, branch];
  const sampleKey = `branch:${topicKey(topic)}:${topicKey(branch)}`;
  if (Object.hasOwn(previewSample, sampleKey)) {
    report?.({ type: 'sample' });
    return { ...previewSample[sampleKey], cached: true };
  }
  if (sampleMode) {
    report?.({ type: 'sample' });
    return { summary: '这是预览样例中的末端节点。实时扩展待配置。', children: [], opinion: { camps: [] }, dataMode: 'preview_sample' };
  }
  // Old branch entries used the root topic's sources; keep them out of this cache lookup.
  const key = `branch:v2:${JSON.stringify(path.map(topicKey))}`;
  if (topicCache[key]) {
    report?.({ type: 'cache' });
    return { ...topicCache[key], cached: true };
  }
  if (branchJobs.has(key)) {
    report?.({ type: 'shared' });
    return { ...(await branchJobs.get(key)), cached: true };
  }
  const job = (async () => {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) throw Object.assign(new Error('未配置 DeepSeek API Key'), { code: 'AI_NOT_CONFIGURED' });
    if (!liveZhihu()) throw Object.assign(new Error('未启用知乎搜索，暂时无法扩展这个节点。'), { code: 'AUTH_REQUIRED' });
    // Keep the query focused on the node and its nearest context, even deep in the graph.
    const terms = [topic, parentPath.at(-1), branch].filter(Boolean);
    const sourceQuery = [...new Map(terms.map(term => [topicKey(term), term])).values()].join(' ');
    const sources = await searchWithProgress('zhihu', sourceQuery, 8, report, 12000);
    if (!sources.length) throw Object.assign(new Error('知乎没有找到这个节点的资料，暂未生成分支内容。'), { code: 'ZHIHU_NO_RESULTS' });
    const example = { summary: '分支简介', children: [{ title: '子方向名称', description: '一句话介绍' }], opinion: { camps: [], rootCause: '', boundary: '' } };
    const messages = [
      { role: 'system', content: `请用中文整理词条下的一个知识分支。只返回一个 JSON 对象，字段示例：${JSON.stringify(example)}。提供 3 至 5 个子方向，每条简介不超过 45 字。资料支持时可以给出 2 至 3 个观点，每个包含 name、claim、evidence；证据不足时 camps 留空。不要虚构数据、引文或来源。` },
      { role: 'user', content: JSON.stringify({ topic, parentPath, branch, sources: sources.map(({ title, excerpt, author, url }) => ({ title, excerpt, author, url })) }) }
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      report?.({ type: attempt ? 'model-retry' : 'model-start' });
      const response = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(18000),
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'deepseek-chat', messages, temperature: 0.2, max_tokens: 2000, response_format: { type: 'json_object' } })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(`DeepSeek 请求失败（${response.status}）`), { code: 'DEEPSEEK_ERROR' });
      let result;
      try { result = JSON.parse(payload?.choices?.[0]?.message?.content || ''); }
      catch { continue; }
      if (typeof result?.summary !== 'string' || !Array.isArray(result.children) || !result.children.length ||
        !result.children.every(child => typeof child?.title === 'string' && child.title.trim())) continue;
      result.opinion ||= { camps: [], rootCause: '', boundary: '' };
      result.sources = sources;
      result.sourceQuery = sourceQuery;
      result.generatedAt = new Date().toISOString();
      result.dataMode = 'ai_plus_zhihu';
      topicCache[key] = result;
      if (!hosted) await writeFile(topicCacheFile, JSON.stringify(topicCache, null, 2), 'utf8');
      return { ...result, cached: false };
    }
    throw Object.assign(new Error('DeepSeek 未返回完整的分支数据，请重试。'), { code: 'BRANCH_INVALID_JSON' });
  })();
  branchJobs.set(key, job); try { return await job; } finally { branchJobs.delete(key); }
}
export async function handleRequest(req, res) {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'GET' && u.pathname === '/vendor/three.module.js') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); return res.end('export * from \"https://cdn.jsdelivr.net/npm/three@0.176.0/build/three.module.js\";'); }
    if (req.method === 'GET' && u.pathname === '/vendor/GLTFLoader.js') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); return res.end('export { GLTFLoader } from \"https://cdn.jsdelivr.net/npm/three@0.176.0/examples/jsm/loaders/GLTFLoader.js\";'); }
    if (req.method === 'GET' && u.pathname === '/vendor/avatar-view.js') { const content = await readFile(resolve(root, 'public/vendor/avatar-view.js')); res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); return res.end(content); }
    if (req.method === 'GET' && u.pathname === '/api/health') return json(res, 200, { ok: true, cliConfigured: Boolean(cliPath), providers });
    if (hosted && (u.pathname === '/api/companion' || u.pathname.startsWith('/api/companion/'))) {
      return json(res, 503, { error: { message: '线上预览不保存个人记录' } });
    }
    if (u.pathname === '/api/companion' && req.method === 'GET') {
      const userId = String(u.searchParams.get('userId') || 'guest').slice(0, 120);
      return json(res, 200, { notes: companionData.notes.filter(x => x.userId === userId), pomodoros: companionData.pomodoros.filter(x => x.userId === userId), config: companionData.config[userId] || { autoNarration: true, waterRemindInterval: 2700, waterRemindSwitch: true, weatherNarrationSwitch: false } });
    }
    if (req.method === 'GET' && u.pathname === '/api/zhihu-oauth/status') {
      const appConfigured = Boolean(process.env.ZHIHU_OAUTH_APP_ID && process.env.ZHIHU_OAUTH_APP_KEY && process.env.ZHIHU_OAUTH_REDIRECT_URI);
      return json(res, 200, { appConfigured, callbackConfigured: Boolean(process.env.ZHIHU_OAUTH_REDIRECT_URI), authorizationEnabled: false, reason: 'OAuth 回调缺少可验证的 state 协议，且项目尚未配置消息权限 API。' });
    }
    if (u.pathname === '/api/companion/notes' && req.method === 'POST') {
      const input = await readBody(req); const userId = userKey(input); const now = Date.now();
      const note = { noteId: input.noteId || `note-${now}-${Math.random().toString(36).slice(2, 8)}`, userId, nodeId: input.nodeId || null, nodeTitle: String(input.nodeTitle || '').slice(0, 200), title: String(input.title || '').slice(0, 200), content: String(input.content || '').slice(0, 12000), kind: String(input.kind || 'note').slice(0, 30), mood: String(input.mood || '').slice(0, 30), moodReply: String(input.moodReply || '').slice(0, 500), createTs: Number(input.createTs || now), updateTs: now, isMemo: Boolean(input.isMemo), memoDeadline: input.memoDeadline ? Number(input.memoDeadline) : null };
      if (!note.content.trim()) return json(res, 400, { error: { code: 'NOTE_REQUIRED', message: '请填写札记内容' } });
      const index = companionData.notes.findIndex(x => x.noteId === note.noteId && x.userId === userId);
      if (index >= 0) companionData.notes[index] = note; else companionData.notes.unshift(note);
      await saveCompanionData(); return json(res, 200, { note });
    }
    if (u.pathname.startsWith('/api/companion/notes/') && req.method === 'DELETE') {
      const input = await readBody(req); const userId = userKey(input); const id = decodeURIComponent(u.pathname.split('/').at(-1));
      companionData.notes = companionData.notes.filter(x => !(x.noteId === id && x.userId === userId)); await saveCompanionData(); return json(res, 200, { ok: true });
    }
    if (u.pathname === '/api/companion/pomodoro' && req.method === 'POST') {
      const input = await readBody(req); const userId = userKey(input); const record = { recordId: `pom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, userId, nodeId: input.nodeId || null, nodeTitle: String(input.nodeTitle || '').slice(0, 200), duration: Math.max(60, Math.min(4 * 3600, Number(input.duration) || 1500)), startTs: Number(input.startTs) || Date.now(), endTs: Number(input.endTs) || Date.now(), remark: String(input.remark || '').slice(0, 1000) };
      companionData.pomodoros.unshift(record); await saveCompanionData(); return json(res, 200, { record });
    }
    if (u.pathname === '/api/companion/config' && req.method === 'POST') {
      const input = await readBody(req); const userId = userKey(input); const current = companionData.config[userId] || {};
      const requestedInterval = Number(input.waterRemindInterval);
      companionData.config[userId] = { ...current, autoNarration: input.autoNarration !== false, waterRemindInterval: Number.isFinite(requestedInterval) ? Math.max(300, Math.min(28800, Math.round(requestedInterval))) : (current.waterRemindInterval || 2700), waterRemindSwitch: input.waterRemindSwitch !== false, weatherNarrationSwitch: input.weatherNarrationSwitch !== false };
      await saveCompanionData(); return json(res, 200, { config: companionData.config[userId] });
    }
    if (req.method === 'POST' && u.pathname === '/api/mood/analyze') return json(res, 200, await analyzeMood(await readBody(req)));
    if (req.method === 'POST' && u.pathname === '/api/question') {
      const input = await readBody(req);
      return await respondWithProgress(req, res, report => answerQuestion(input, report));
    }
    if (req.method === 'GET' && u.pathname === '/api/topic') {
      return await respondWithProgress(req, res, report => getTopic(u.searchParams.get('q'), report));
    }
    if (req.method === 'POST' && u.pathname === '/api/branch') {
      const input = await readBody(req); const topic = String(input.topic || '').trim(); const branch = String(input.branch || '').trim();
      if (!topic || !branch) return json(res, 400, { error: { code: 'BRANCH_REQUIRED', message: 'Missing topic or branch' } });
      const parentPath = Array.isArray(input.parentPath) ? input.parentPath.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean) : [];
      return await respondWithProgress(req, res, report => generateBranch(topic, branch, parentPath, report));
    }
    if (req.method === 'POST' && u.pathname === '/api/opinion-samples') {
      return json(res, 200, await getOpinionSamples(await readBody(req)));
    }
    if ((req.method === 'GET' && u.pathname === '/api/search') || (req.method === 'POST' && u.pathname === '/api/search')) {
      const body = req.method === 'POST' ? await readBody(req) : {};
      const q = String(body.query ?? u.searchParams.get('q') ?? '').trim(); if (!q) return json(res, 400, { error: { code: 'QUERY_REQUIRED', message: '请提供搜索词 query' } });
      const count = Math.min(10, Math.max(1, Number(body.count ?? u.searchParams.get('count') ?? 5)));
      return json(res, 200, await search(q, count));
    }
    if (req.method === 'POST' && u.pathname === '/api/discovery') return json(res,200,await discoverInterests(await readBody(req)));
    if (req.method === 'POST' && u.pathname === '/api/recommendations') {const body=await readBody(req);return json(res,200,recommend({history:body.history,ignored:body.ignored,offset:body.offset,topics:sampleMode ? previewSample : topicCache}));}
    if (req.method === 'GET' && u.pathname === '/api/hot') return json(res, 200, await hot(Math.min(30, Math.max(1, Number(u.searchParams.get('limit') || 20)))));
    if (req.method === 'GET' && u.pathname === '/api/voice/status') return json(res,200,localVoice.status());
    if (req.method === 'POST' && u.pathname === '/api/voice/synthesize') {
      const audio=await localVoice.synthesize((await readBody(req)).text);
      res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':audio.length,'Cache-Control':'no-store'});return res.end(audio);
    }
    if (req.method === 'POST' && u.pathname === '/api/opinion-role') {const body=await readBody(req);return json(res, 200, conversationEngine.inspect(body)||await prepareOpinion(body.context||{}));}
    if (req.method === 'POST' && u.pathname === '/api/ask') return json(res, 200, await askDeepSeek(await readBody(req)));
    if (!hosted && req.method === 'GET') {
      const target = resolve(root, `.${decodeURIComponent(u.pathname)}`); if (target !== root && !target.startsWith(root + sep)) return json(res, 403, { error: { message: 'Forbidden' } });
      const file = ['/', '/explore', '/pomodoro'].includes(u.pathname) ? resolve(root, 'index.html') : target;
      try {
        const content = await readFile(file);
        res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
        return res.end(content);
      } catch {
        return json(res, 404, { error: { message: 'Not found' } });
      }
    }
    return json(res, 404, { error: { message: 'Not found' } });
  } catch (e) {
    if (res.headersSent || res.writableEnded) {
      if (!res.writableEnded) res.end();
      return;
    }
    const status = [30001,30002].includes(Number(e.code)) ? 429 : ['QUESTION_REQUIRED', 'TOPIC_REQUIRED', 'BRANCH_REQUIRED'].includes(e.code) ? 400 : Number(e.code)===20001 || ['AUTH_REQUIRED', 'AUTH_INVALID', 'CLI_NOT_CONFIGURED', 'AI_NOT_CONFIGURED'].includes(e.code) ? 503 : 502;
    return json(res, status, { error: requestError(e) });
  }
}

if (!hosted && resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  localVoice.start();
  process.once('exit', () => localVoice.close());
  process.once('SIGINT', () => { localVoice.close(); process.exit(0); });
  createServer(handleRequest).listen(port, '127.0.0.1', () => console.log(`Knowledge Roamer listening on http://127.0.0.1:${port}`));
}
