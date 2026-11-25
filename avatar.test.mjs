import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AvatarMotion} from './public/avatar-motion.mjs';
test('chat motion transitions return to idle, manual control works with reduced motion and pause',()=>{
 const calls=[],motion=new AvatarMotion(name=>calls.push(name));
 motion.activity('welcome');motion.finished();motion.activity('received');motion.finished();motion.activity('done');motion.activity('error');
 assert.deepEqual(calls,['wave','idle','nod','idle','nod','idle']);
 motion.automatic=false;motion.activity('done');assert.equal(calls.length,6);motion.run('wave',{manual:true});assert.equal(calls.at(-1),'wave');
 motion.pause(true);motion.activity('done');motion.run('nod',{manual:true});assert.equal(calls.length,7);motion.pause(false);motion.run('nod',{manual:true});assert.equal(calls.at(-1),'nod');
});
test('delivered GLB has real weighted skins; nod deforms head and wave lifts the hand',async()=>{
 const bytes=readFileSync(new URL('public/models/kanshan-local.glb',import.meta.url));
 const data=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 assert.deepEqual(data.animations.map(x=>x.name),['idle','nod','wave']);
 let count=0;data.scene.traverse(object=>{if(object.isSkinnedMesh){count++;assert.equal(object.skeleton.bones.length,11);const weights=object.geometry.getAttribute('skinWeight');for(let i=0;i<weights.count;i++)assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-5);}});assert.ok(count>10);
 const mixer=new THREE.AnimationMixer(data.scene),head=data.scene.getObjectByName('Head'),hand=data.scene.getObjectByName('RightHand');
 mixer.clipAction(data.animations.find(x=>x.name==='nod')).play();mixer.update(.3);assert.ok(head.rotation.x>.15);mixer.stopAllAction();
 data.scene.updateMatrixWorld(true);const before=hand.getWorldPosition(new THREE.Vector3());mixer.clipAction(data.animations.find(x=>x.name==='wave')).play();mixer.update(.8);data.scene.updateMatrixWorld(true);const after=hand.getWorldPosition(new THREE.Vector3());assert.ok(after.y>before.y+.5,'wave lifts actual hand skeleton');
 const nose=data.scene.getObjectByName('Nose'),vertex=new THREE.Vector3().fromBufferAttribute(nose.geometry.getAttribute('position'),0);mixer.stopAllAction();data.scene.updateMatrixWorld(true);nose.skeleton.update();const rest=nose.applyBoneTransform(0,vertex.clone());mixer.clipAction(data.animations.find(x=>x.name==='nod')).reset().play();mixer.update(.3);data.scene.updateMatrixWorld(true);nose.skeleton.update();assert.ok(nose.applyBoneTransform(0,vertex.clone()).distanceTo(rest)>.01,'head nod changes skinned vertex');
});
