import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createLocalVoice} from '../local-voice.mjs';
const root=new URL('../',import.meta.url);
for(const line of (await readFile(new URL('.env',root),'utf8')).split(/\r?\n/)){const m=line.match(/^([A-Z_]+)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2]}
const voice=createLocalVoice();voice.start();
try{
 const started=Date.now();while(!voice.status().ready&&Date.now()-started<180000){if(voice.status().error)throw Error(voice.status().error);await new Promise(r=>setTimeout(r,1000))}
 if(!voice.status().ready)throw Error('Voice startup timed out');console.log('Local reference voice ready');
 await mkdir(new URL('vendor/voice-reference/previews/',root),{recursive:true});
 for(const [name,text] of [['focus','这轮专注结束了，歇一会儿吧。'],['weather','现在天气晴，出门记得带水。'],['chat','我在这儿，慢慢说就好。']]){
  const at=Date.now(),audio=await voice.synthesize(text);if(audio.subarray(0,4).toString()!=='RIFF')throw Error('Invalid WAV output');
  await writeFile(new URL(`vendor/voice-reference/previews/${name}.wav`,root),audio);
  console.log(JSON.stringify({name,bytes:audio.length,secondsToGenerate:((Date.now()-at)/1000).toFixed(2)}));
 }
}finally{voice.close()}
