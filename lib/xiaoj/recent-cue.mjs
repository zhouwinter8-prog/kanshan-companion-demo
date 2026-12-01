// Reused from 小棘 emotional-continuity.mjs; bounded short-term cues only.
export function recentCue(message,acoustic=null){
 const text=String(message);
 let cue=null;
 const thirdParty=/(?:他|她|朋友).{0,5}(?:难过|焦虑|开心|高兴|害怕)/.test(text);
 if(!thirdParty&&/不(?:再)?难过|没有.{0,3}(?:难过|焦虑)/.test(text))cue={emotion:'neutral',uncertainty:.3,source:'text'};
 else if(!thirdParty&&!/(?:不|没|并不|没有)(?:很|太|那么)?(?:开心|高兴|轻松)/.test(text)&&/(?:我|今天|现在|终于).{0,8}(?:开心|高兴|轻松|好多了)|好消息/.test(text))cue={emotion:'positive',uncertainty:.25,source:'text'};
 else if(!thirdParty&&/难过|委屈|焦虑|害怕|心累|失落|不开心|不高兴/.test(text))cue={emotion:'distress',uncertainty:.55,source:'text'};
 if(!cue&&acoustic?.tags?.length)cue={emotion:'uncertain',uncertainty:.85,source:'acoustic'};
 return {cue,noAdvice:/别.{0,3}(?:建议|分析|讲道理)|不要.{0,3}(?:建议|分析)|只想.{0,4}(?:倾诉|说说|陪)/.test(text)?true:/给我.{0,3}(?:建议|办法)|帮我.{0,3}(?:解决|分析)|怎么办/.test(text)?false:null,
 noQuestions:/别.{0,3}(?:问|追问)|不要.{0,3}(?:问|追问)|不想回答/.test(text)?true:/你可以问|问我一个问题/.test(text)?false:null};
}
