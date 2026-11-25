import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
globalThis.ProgressEvent??=class ProgressEvent extends Event{constructor(type,init={}){super(type);Object.assign(this,init);}};
function glb(path){const buffer=readFileSync(new URL(path,import.meta.url));return {buffer,doc:JSON.parse(buffer.subarray(20,20+buffer.readUInt32LE(12)).toString())};}
test('supplied avatar retains embedded textures and has independent weighted ear bones',async()=>{
 const {buffer,doc}=glb('public/models/kanshan-rigged.glb');assert.equal(doc.skins.length,1);assert.equal(doc.skins[0].joints.length,15);assert.equal(doc.images.length,2);assert.ok(doc.images.every(x=>x.bufferView!==undefined&&!x.uri));
 const names=doc.skins[0].joints.map(i=>doc.nodes[i].name);assert.ok(names.includes('LeftEar'));assert.ok(names.includes('RightEar'));
 assert.deepEqual(doc.animations.map(x=>x.name),['idle','nod','wave']);for(const clip of doc.animations){for(const name of ['LeftEar','RightEar'])assert.ok(clip.channels.some(x=>doc.nodes[x.target.node].name===name),name+' animates in '+clip.name);}
 // Omit material decoding in Node; geometry, original skin buffers and animations stay unchanged.
 const clone=structuredClone(doc);for(const mesh of clone.meshes)for(const p of mesh.primitives)delete p.material;delete clone.materials;delete clone.images;delete clone.textures;
 const binary=buffer.subarray(28+buffer.readUInt32LE(12));clone.buffers=[{byteLength:binary.length,uri:'data:application/octet-stream;base64,'+binary.toString('base64')}];
 const data=await new GLTFLoader().parseAsync(JSON.stringify(clone),'');let mesh;data.scene.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});assert.ok(mesh);
 const weights=mesh.geometry.getAttribute('skinWeight'),indices=mesh.geometry.getAttribute('skinIndex');let earVertex=-1,earCount=0;
 for(let i=0;i<weights.count;i++){let sum=0;for(let j=0;j<4;j++){sum+=weights.getComponent(i,j);if(mesh.skeleton.bones[indices.getComponent(i,j)].name==='LeftEar'&&weights.getComponent(i,j)>.5){earVertex=i;earCount++;}}assert.ok(Math.abs(sum-1)<1e-5);}
 assert.ok(earCount>100);data.scene.updateMatrixWorld(true);mesh.skeleton.update();const p=new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'),earVertex),rest=mesh.applyBoneTransform(earVertex,p.clone());
 const ear=data.scene.getObjectByName('LeftEar');ear.rotation.z=.15;data.scene.updateMatrixWorld(true);mesh.skeleton.update();assert.ok(mesh.applyBoneTransform(earVertex,p.clone()).distanceTo(rest)>.0002,'ear bone actually moves ear vertices');ear.rotation.z=0;
 const mixer=new THREE.AnimationMixer(data.scene);mixer.clipAction(data.animations.find(x=>x.name==='nod')).play();mixer.update(.3);assert.ok(data.scene.getObjectByName('Head').rotation.x>.1);assert.notEqual(ear.rotation.x,0);mixer.stopAllAction();
 const hand=data.scene.getObjectByName('RightHand');data.scene.updateMatrixWorld(true);const before=hand.getWorldPosition(new THREE.Vector3());mixer.clipAction(data.animations.find(x=>x.name==='wave')).play();mixer.update(.8);data.scene.updateMatrixWorld(true);assert.ok(hand.getWorldPosition(new THREE.Vector3()).y>before.y+.01);
});
