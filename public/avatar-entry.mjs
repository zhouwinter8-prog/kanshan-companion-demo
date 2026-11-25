import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AvatarMotion} from './avatar-motion.mjs';
const host=document.getElementById('avatar'),status=document.getElementById('motion-state'),pause=document.getElementById('motion-pause');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let renderer,mixer,motions,current,frame,last=0,active=true,ready=false,motion;
const labels={idle:'待机 · 陪你慢慢聊',nod:'点头 · 嗯，我在听',wave:'挥手 · 你好呀'};
async function init(){
  try{
    renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.4;
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.1,30);camera.position.set(0,1.3,5.0);camera.lookAt(0,1.12,0);
    scene.add(new THREE.HemisphereLight(0xeaf7ff,0x83817c,2.6));const key=new THREE.DirectionalLight(0xffffff,3.3);key.position.set(-3,5,4);scene.add(key);
    const fill=new THREE.DirectionalLight(0xd5edff,1.5);fill.position.set(3,2,-2);scene.add(fill);
    const manifest=await (await fetch('/models/avatar.json')).json();
    const gltf=await new GLTFLoader().loadAsync(manifest.model);const actor=gltf.scene;scene.add(actor);
    const box=new THREE.Box3().setFromObject(actor),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
    const scale=2.2/size.y;actor.scale.setScalar(scale);actor.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);actor.rotation.y=-.08;
    actor.traverse(object=>{if(object.isMesh){object.frustumCulled=false;object.castShadow=true;}});
    mixer=new THREE.AnimationMixer(actor);motions={};for(const name of ['idle','nod','wave']){const clip=gltf.animations.find(x=>x.name===manifest.motions[name]);if(!clip)throw Error('Missing animation '+name);motions[name]=mixer.clipAction(clip);}
    function play(name){const action=motions[name];if(current===action&&name==='idle')return;
      const previous=current;action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);action.setLoop(name==='idle'?THREE.LoopRepeat:THREE.LoopOnce,name==='idle'?Infinity:1);action.clampWhenFinished=name!=='idle';action.play();if(previous&&previous!==action)action.crossFadeFrom(previous,.18,false);current=action;
      host.dataset.motion=name;status.textContent=labels[name];document.querySelectorAll('[data-motion]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.motion===name)));
    }
    motion=new AvatarMotion(play,{automatic:!reduced.matches});mixer.addEventListener('finished',event=>{if(event.action===current)motion.finished();});
    const scrub=document.getElementById('motion-scrub');
    if(scrub)scrub.oninput=()=>{motion.pause(true);current.time=current.getClip().duration*Number(scrub.value);mixer.update(0);pause.textContent='继续动作';pause.setAttribute('aria-pressed','true');status.textContent=labels[motion.state]+' · 定格预览';};
    const speed=document.getElementById('motion-speed');if(speed)speed.onchange=()=>{mixer.timeScale=Number(speed.value);};
    const bonesToggle=document.getElementById('show-bones');if(bonesToggle){const helper=new THREE.SkeletonHelper(actor);helper.visible=false;helper.material.depthTest=false;scene.add(helper);bonesToggle.onchange=()=>{helper.visible=bonesToggle.checked;};}
    const resize=()=>{const width=host.clientWidth,height=host.clientHeight;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();renderer.render(scene,camera);};
    new ResizeObserver(resize).observe(host);host.append(renderer.domElement);renderer.domElement.setAttribute('aria-label','刘看山三维骨骼角色');renderer.domElement.setAttribute('role','img');host.classList.add('model-ready');resize();
    document.getElementById('model-origin').textContent=manifest.label;document.querySelectorAll('[data-motion]').forEach(button=>{button.disabled=false;button.onclick=()=>{if(motion.paused){motion.pause(false);pause.textContent='暂停动作';pause.setAttribute('aria-pressed','false');}motion.run(button.dataset.motion,{manual:true});};});
    pause.disabled=false;pause.onclick=()=>{motion.pause(!motion.paused);pause.textContent=motion.paused?'继续动作':'暂停动作';pause.setAttribute('aria-pressed',String(motion.paused));if(motion.paused)status.textContent='动作已暂停';else{status.textContent=labels[motion.state];motion.run('idle',{manual:true});}};
    const animate=time=>{frame=requestAnimationFrame(animate);if(!active){last=time;return;}const delta=Math.min((time-last)/1000||0,.05);last=time;if(!motion.paused)mixer.update(delta);renderer.render(scene,camera);};frame=requestAnimationFrame(animate);
    ready=true;host.dataset.ready='true';status.textContent=reduced.matches?'已减少动态 · 可手动播放动作':labels.idle;motion.activity('welcome');
    reduced.addEventListener('change',()=>{motion.automatic=!reduced.matches;if(reduced.matches){mixer.stopAllAction();current=null;status.textContent='已减少动态 · 可手动播放动作';}else motion.run('idle');});
  }catch(error){renderer?.dispose();renderer?.domElement.remove();host.classList.remove('model-ready');host.dataset.ready='false';status.textContent='当前无法显示 3D，已保留参考形象';}
}
window.addEventListener('kanshan:activity',event=>{if(ready)motion.activity(event.detail.stage);});
document.addEventListener('visibilitychange',()=>{active=!document.hidden;last=0;});
window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);mixer?.stopAllAction();renderer?.dispose();},{once:true});
init();
