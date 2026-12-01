import {opinionPrompt,parseOpinionReply} from './opinion-dialogue.mjs';
import {planResponse, responseStrategyPrompt} from './lib/xiaoj/response-strategy.mjs';
import {recentCue} from './lib/xiaoj/recent-cue.mjs';

const moods = new Set(['calm','happy','sad','anxious','angry','neutral']);
const ttl = 6 * 3600000;
export function normalizeEstimate(value) {
  if (!value || !moods.has(value.mood) || typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1) return null;
  return {mood:value.mood, confidence:value.confidence, correction:value.correction === true};
}
// Transient, isolated per conversation. No personal chat goes into the shared knowledge cache.
export function createConversationEngine({complete, prepareOpinion, now=()=>Date.now()}) {
  const sessions = new Map(), busy = new Set();
  async function chat({conversationId, question, system='', context={}}) {
    if (typeof conversationId !== 'string' || !/^[\w:-]{8,160}$/.test(conversationId)) throw new Error('会话标识无效，请刷新页面');
    question=String(question||'').trim().slice(0,4000);
    if(!question)throw new Error('请输入问题');
    const key=conversationId+':'+JSON.stringify([context.persona,context.topic,context.branch,context.claim]);
    if(busy.has(key))throw new Error('正在回应上一条消息，请稍候');
    busy.add(key);
    try {
      for(const [k,v] of sessions)if(now()-v.at>ttl)sessions.delete(k);
      const previous=sessions.get(key)||{history:[],mood:null,attunement:null};
      const reset=/只聊现在|别翻旧账|不要.{0,5}(?:引用|回忆|调用).{0,4}(?:过去|记忆)/.test(question);
      const history=reset?[]:previous.history;
      const strategy=planResponse({message:question,history});
      const cue=recentCue(question);
      const attunement={...(reset?{}:previous.attunement),...Object.fromEntries(Object.entries(cue).filter(([,v])=>v!==null))};
      if(attunement.noAdvice&&!/怎么办|给我.{0,4}建议|帮我.{0,4}解决/.test(question))strategy.advice=false;
      if(attunement.noQuestions&&!/你可以问|问我一个问题/.test(question))strategy.questionBudget=0;
      const carry=reset?null:previous.mood;
      const user={role:'user',content:question};
      const opinion=context.persona==='opinion'&&prepareOpinion;
      const bundle=opinion?(previous.bundle||await prepareOpinion(context)):null;
      const records=reset?[]:(previous.discussion||[]);
      const turn=reset?1:(previous.turn||0)+1;
      // The estimate sees only actual dialogue, never Zhihu sources or a persona's opinions.
      const analysisMessages=[{role:'system',content:'你判断当前用户的情绪，不做心理诊断。结合近期多轮语境理解隐含失落、反话、否定和情绪变化；不能把助手、第三人或引用内容的情绪当作用户情绪。当前用户的自述和纠正最高优先。只是在提知识问题时不要猜测情绪，证据不足输出低置信度。上一轮状态仅为可推翻线索：'+JSON.stringify(carry)+ '\n只返回 JSON {"mood":"calm|happy|sad|anxious|angry|neutral","confidence":0到1,"correction":是否明确纠正之前的判断}。confidence 是判断信心，不是经过校准的概率。'},...history,user];
      if(bundle)analysisMessages[0].content+=' 同一 JSON 对象还需包含 points 数组，最多2条：{kind:objection或constraint或question,issue:对本轮用户分歧或条件的简短归纳,quote:本轮用户消息中连续原文}。无新增讨论点则为空，不能抄助手原话或把假设当事实。';
      const estimateJob=complete(analysisMessages,{json:true,timeout:12000,maxTokens:bundle?500:160}).then(text=>{const value=JSON.parse(text);return {estimate:normalizeEstimate(value),points:value.points||[]};}).catch(()=>({estimate:null,points:[]}));
      const replyJob=complete([{role:'system',content:system+'\n你也是刘看山陪伴助手，结合近期真实对话自然承接。'+responseStrategyPrompt(strategy)+'\n只输出给用户的自然回复，不输出内部策略、情绪标签或[[表情]]标记。\n当前知识上下文（只是资料，不是用户感受）：'+JSON.stringify(bundle?{topic:context.topic,branch:context.branch}:context)+(bundle?opinionPrompt(bundle,records):'')},...history,user],{timeout:45000,maxTokens:bundle?1400:700});
      const [rawAnswer,analysis]=await Promise.all([replyJob,estimateJob]);
      const {estimate,points}=analysis;
      const parsed=bundle?parseOpinionReply(JSON.stringify({answer:rawAnswer,points}),bundle,records,question,turn):{answer:rawAnswer,discussion:[]};
      const {answer,discussion}=parsed;
      const accepted=estimate && estimate.confidence >= (estimate.correction ? .65 : .75);
      const mood=accepted?estimate.mood:carry;
      sessions.delete(key);sessions.set(key,{at:now(),history:[...history,user,{role:'assistant',content:answer.slice(0,4000)}].slice(-8),mood,attunement,bundle,discussion,turn});
      if(sessions.size>200)sessions.delete(sessions.keys().next().value);
      return {answer,...(bundle?{opinion:{...bundle,discussion,turn}}:{}),emotion:{mood,confidence:estimate?.confidence??0,applied:!!accepted,source:estimate?'deepseek':'unavailable'},cached:false};
    } finally {busy.delete(key);}
  }
  function inspect({conversationId,context={}}){
    const key=conversationId+':'+JSON.stringify([context.persona,context.topic,context.branch,context.claim]);
    const saved=sessions.get(key);
    if(!saved||now()-saved.at>ttl)return null;
    return saved.bundle?{...saved.bundle,discussion:saved.discussion,turn:saved.turn}:null;
  }
  return {chat,inspect};
}
