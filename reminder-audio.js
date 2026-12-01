// Local original recording. Do not fall back to a different synthetic voice.
(()=>{
 const audio=new Audio('/assets/audio/water-reminder.mp3');
 audio.preload='auto';
 let settle=null;
 function finish(ok){if(settle){const resolve=settle;settle=null;resolve(ok);}}
 audio.addEventListener('ended',()=>finish(true));
 audio.addEventListener('error',()=>finish(false));
 window.kanshanWaterAudio={
  play(){
   window.kanshanSpeech?.stop();
   audio.pause();finish(false);audio.currentTime=0;
   return new Promise(resolve=>{
    settle=resolve;
    try{Promise.resolve(audio.play()).catch(()=>finish(false));}catch{finish(false);}
   });
  }
 };
})();
