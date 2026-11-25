import { initMemoryConfirmations } from './memory-confirm-ui.js';
import { renderMemorySources } from './memory-source-ui.js';
import { renderSafety, updateSafetyNotification } from './safety-ui.js';
import { initZhihuKnowledge, renderZhihuSources } from './zhihu-ui.js';

const $ = id => document.getElementById(id);
const storageKey = 'kanshan-standalone-conversation';
let conversation = localStorage.getItem(storageKey) || crypto.randomUUID();
localStorage.setItem(storageKey, conversation);
let controller = null, connected = false, loading = false, mode = 'listen', confirmations;
const zhihu = initZhihuKnowledge({api,draft,notify:notice});
const labels = { gentle:'我在这里', listening:'嗯，我在听', happy:'为你开心', curious:'想听你接着说', concerned:'认真接住你的感受', sleepy:'不着急，慢慢来', thinking:'让我想一想…' };
function expression(value) {
  const state = Object.hasOwn(labels, value) ? value : 'gentle';
  $('avatar').dataset.expression = state; $('avatar-state').textContent = labels[state];
  window.dispatchEvent(new CustomEvent('kanshan:expression', { detail:{ expression:state } }));
}
function notice(text, error = false) { $('notice').textContent = text; $('notice').dataset.error = String(error); }
function activity(stage){window.dispatchEvent(new CustomEvent('kanshan:activity',{detail:{stage}}));}
function controls() {
  $('send').disabled = !connected || !!controller || loading;
  $('stop').hidden = !controller; $('new-chat').disabled = !!controller || loading; $('auto-knowledge').disabled=!!controller||loading;
  document.querySelectorAll('[data-mode]').forEach(b => b.disabled = !!controller || loading);
}
async function api(url, method = 'GET', input) {
  const r = await fetch(url, { method, headers:{'Content-Type':'application/json'}, ...(input === undefined ? {} : {body:JSON.stringify(input)}) });
  const result = await r.json(); if (!r.ok) throw Error(result.error || '请求失败'); return result;
}
function draft(text) { $('message').value = text; $('message').focus(); }
function sources(host, items) { renderMemorySources(host, items, { api, draft, notify:notice }); }
function bubble(role, text) {
  const host = document.createElement('article'); host.className = 'message ' + role;
  const who = document.createElement('div'); who.className = 'who'; who.textContent = role === 'user' ? '你' : '刘看山';
  const content = document.createElement('div'); content.className = 'bubble'; content.textContent = text;
  host.append(who, content); $('messages').append(host); return {host,content};
}
function scroll() { $('messages').scrollTop = $('messages').scrollHeight; }
async function loadHistory() {
  loading = true; controls();
  try {
    const rows = await api('/api/history', 'POST', {conversation});
    $('messages').replaceChildren();
    if (!rows.length) bubble('assistant', '你好，我是刘看山。\n\n你可以从今天的一件小事开始，也可以带着一个小问题来。');
    for (const row of rows) { const view = bubble(row.role, row.content); sources(view.host, row.memorySources); renderZhihuSources(view.host,row.knowledge); if (row.safety) renderSafety(view.host, row.safety, {draft}); }
    scroll();
  } finally { loading = false; controls(); }
}
async function loadSaved() {
  const items = await api('/api/memories'); $('saved-memories').replaceChildren();
  if (!items.length) $('saved-memories').textContent = '还没有手动保存的记忆。';
  for (const item of items) {
    const host = document.createElement('div'); host.className = 'saved-item';
    const text = document.createElement('p'); text.textContent = item.content;
    const button = document.createElement('button'); button.type = 'button'; button.textContent = '删除';
    button.onclick = async () => {
      if (!confirm('删除这条手动记忆？刘看山会停止使用它；原始聊天仍保留。')) return;
      button.disabled = true;
      try { await api('/api/memories/' + encodeURIComponent(item.id), 'DELETE'); await loadSaved(); notice('已删除手动记忆，原始聊天仍保留。'); }
      catch (e) { notice(e.message, true); button.disabled = false; }
    };
    host.append(text, button); $('saved-memories').append(host);
  }
}
async function send() {
  const message = $('message').value.trim(); if (!message || controller || loading || !connected) return;
  if (Array.from(message).length > 1000) return notice('单次输入最多 1,000 个字符。', true);
  controller = new AbortController(); controls(); expression('thinking'); activity('received'); $('message').value = '';
  bubble('user', message); const reply = bubble('assistant', ''); scroll();
  let answer = '', done = false;
  notice('刘看山正在回应…');
  try {
    const r = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal, body:JSON.stringify({conversation,message,mode,avatar:'kanshan',knowledge:zhihu.selection(),autoKnowledge:$('auto-knowledge').checked}) });
    if (!r.ok) throw Error((await r.json()).error || '请求失败');
    const reader = r.body.getReader(), decoder = new TextDecoder(); let buffer = '';
    function consume(block) {
      const lines = block.split('\n'), type = lines.find(l => l.startsWith('event:'))?.slice(6).trim();
      const value = lines.filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n'); if (!value) return;
      const data = JSON.parse(value);
      if (type === 'error') throw Error(data.error);
      if (type === 'expression') expression(data.expression);
      if (type === 'safety') renderSafety(reply.host, data, {draft});
      if (type === 'safety-notification') updateSafetyNotification(reply.host, data);
      if (type === 'knowledge-state') notice(data.status==='planning'?'正在理解你的问题…':data.useZhida?'正在检索知乎，并参考直答组织观点…':'正在查找知乎原文…');
      if (type === 'knowledge') { renderZhihuSources(reply.host,data); notice(data.status==='unavailable'?'知乎检索暂未完成，正在组织回复…':'资料已就绪，刘看山正在回应…'); }
      if (type === 'delta') { answer += data.text; reply.content.textContent = answer; scroll(); }
      if (type === 'done') { done = true; expression(data.expression); activity('done'); sources(reply.host, data.memorySources); renderZhihuSources(reply.host,data.knowledge); notice(data.memorySaved ? '这条记忆已保存，刘看山之后可以参考。' : data.truncated ? '已达到本轮回复长度上限，可以继续追问。' : data.knowledge?.sources?.length?'对话与原文链接已保存 · 点击来源阅读知乎全文':'对话已保存 · 记忆保存在本项目'); }
    }
    while (true) {
      const chunk = await reader.read(); buffer += decoder.decode(chunk.value || new Uint8Array(), {stream:!chunk.done});
      let end; while ((end = buffer.indexOf('\n\n')) >= 0) { const block = buffer.slice(0,end); buffer = buffer.slice(end+2); consume(block); }
      if (chunk.done) break;
    }
    if (!done) throw Error('连接中断；已接收的原话可能已归档，请检查后重试。');
    await loadSaved();
  } catch (e) {
    const text = e.name === 'AbortError' ? '已停止；服务端已接收的原话可能已归档。' : e.message;
    if (!answer) reply.content.textContent = text; reply.host.classList.add('failed'); notice(text, true); expression('gentle'); activity('error');
  } finally { controller = null; controls(); void confirmations?.refresh(); $('message').focus(); scroll(); }
}
$('chat-form').onsubmit = e => { e.preventDefault(); void send(); };
$('message').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void send(); } };
$('stop').onclick = () => controller?.abort();
document.querySelectorAll('[data-mode]').forEach(button => { button.onclick = () => { mode = button.dataset.mode; document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed',String(b === button))); }; });
$('new-chat').onclick = async () => {
  if (controller || loading) return;
  conversation = crypto.randomUUID(); localStorage.setItem(storageKey, conversation);
  // Reinitialize on navigation so the confirmation poller binds to the new conversation.
  location.reload();
};
$('search-form').onsubmit = async e => {
  e.preventDefault(); const query = $('memory-query').value.trim(); if (!query) return;
  const button = e.currentTarget.querySelector('button'); button.disabled = true;
  try {
    const result = await api('/api/memory-agent/search', 'POST', {query});
    const found = Array.isArray(result) ? result : result.results || result.matches || [];
    $('search-results').replaceChildren();
    if (!found.length) $('search-results').textContent = '没有找到相关记录。';
    for (const row of found) { const p = document.createElement('p'); p.className = 'saved-item'; p.textContent = row.content || row.quote || ''; $('search-results').append(p); }
  } catch (e) { notice(e.message, true); } finally { button.disabled = false; }
};
$('memory-form').onsubmit = async e => {
  e.preventDefault(); const button = e.currentTarget.querySelector('button'); button.disabled = true;
  try { await api('/api/memories', 'POST', {content:$('memory-text').value}); $('memory-text').value = ''; await loadSaved(); notice('记忆已保存，刘看山之后可以参考。'); }
  catch (e) { notice(e.message, true); } finally { button.disabled = false; }
};
window.addEventListener('pagehide', () => controller?.abort(), {once:true});
try {
  const status = await api('/api/status'); connected = true;
  $('connection').textContent = status.configured ? `${status.modelService?.label||'模型服务'} · 独立记忆库` : `${status.modelService?.label||'模型服务'} · 待授权`;
  await loadHistory(); await loadSaved(); confirmations = initMemoryConfirmations({api,conversation});
  if (!status.configured) notice(status.modelService?.credentialRequired||'请先配置 DeepSeek API Key。');
} catch (e) { connected = false; notice('连接失败：' + e.message + '。请刷新页面重试。', true); }
controls();
