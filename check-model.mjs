import {createModelConfig,publicModelConfig} from './model-config.mjs';
import {chat} from './llm.mjs';
const config=createModelConfig(),status=publicModelConfig(config);
if(!status.configured){console.log(JSON.stringify({ok:false,service:status,error:status.credentialRequired}));process.exitCode=1;}
else{
  try{let length=0,finished=false;for await(const part of chat({...config,messages:[{role:'user',content:'请只回复：连接成功'}],thinking:'disabled',maxTokens:32,signal:AbortSignal.timeout(30000)})){length+=(part.text||'').length;if(part.finish)finished=true;}if(!length||!finished)throw Error('模型回复不完整');console.log(JSON.stringify({ok:true,provider:status.label,model:config.model,characters:length}));}
  catch(error){console.log(JSON.stringify({ok:false,provider:status.label,error:error.message}));process.exitCode=1;}
}
