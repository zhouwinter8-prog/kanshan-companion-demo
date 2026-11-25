import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mkdirSync,writeFileSync} from 'node:fs';
// Exporter uses FileReader for binary buffers; no image or canvas emulation needed.
globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}};
const scene=new THREE.Scene(),root=new THREE.Group();root.name='Kanshan';scene.add(root);
const bones=[];
function bone(name,parent,position){const b=new THREE.Bone();b.name=name;b.position.set(...position);parent.add(b);bones.push(b);return b;}
const hips=bone('Hips',root,[0,.51,0]),spine=bone('Spine',hips,[0,.54,0]),head=bone('Head',spine,[0,.57,0]);
const arms={};
for(const [side,x]of [['Left',-.54],['Right',.54]]){
 const upper=bone(side+'Arm',spine,[x,.20,0]);const fore=bone(side+'ForeArm',upper,[x<0?-.08:.08,-.32,0]);
 const hand=bone(side+'Hand',fore,[0,-.25,.02]);arms[side]={upper,fore,hand};
 bone(side+'Leg',hips,[x<0?-.21:.21,-.26,0]);
}
root.updateMatrixWorld(true);const skeleton=new THREE.Skeleton(bones);skeleton.calculateInverses();
const white=new THREE.MeshStandardMaterial({color:0xfafafa,roughness:.62}),black=new THREE.MeshStandardMaterial({color:0x171b20,roughness:.38});
function skin(name,geometry,material,bindBone,body=false){
 const indices=[],weights=[],position=geometry.getAttribute('position');
 for(let i=0;i<position.count;i++){
   if(body){const y=position.getY(i),blend=THREE.MathUtils.clamp((y-1.25)/.5,0,1);indices.push(bones.indexOf(spine),bones.indexOf(head),0,0);weights.push(1-blend,blend,0,0);}
   else{indices.push(bones.indexOf(bindBone),0,0,0);weights.push(1,0,0,0);}
 }
 geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
 const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;root.add(mesh);mesh.bind(skeleton,new THREE.Matrix4());mesh.frustumCulled=false;return mesh;
}
function oval(name,center,scale,material,b){const g=new THREE.SphereGeometry(1,28,20);g.scale(...scale);g.translate(...center);return skin(name,g,material,b);}
const profile=[[0,.43],[.27,.44],[.43,.49],[.51,.62],[.53,.83],[.51,1.12],[.47,1.46],[.43,1.76],[.36,1.90],[.22,1.94],[0,1.94]];
const body=new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),48);body.scale(1,1,.84);skin('WhiteBody',body,white,spine,true);
// Rounded pointed ears, anchored in the same head skeleton as the nose and eyes.
for(const x of [-.29,.29]){const ear=new THREE.SphereGeometry(1,24,20);ear.scale(.145,.34,.14);ear.rotateZ(x<0?-.18:.18);ear.translate(x,1.91,0);skin(x<0?'LeftEar':'RightEar',ear,white,head);}
oval('Nose',[0,1.66,.44],[.235,.215,.23],black,head);
oval('EyeLeft',[-.335,1.69,.292],[.033,.045,.034],black,head);oval('EyeRight',[.335,1.69,.292],[.033,.045,.034],black,head);
oval('Tail',[0,.77,-.44],[.19,.19,.21],white,hips);
for(const [side,sign]of [['Left',-1],['Right',1]]){
 const b=arms[side];oval(side+'UpperArm',[sign*.58,1.09,0],[.075,.22,.075],black,b.upper);
 oval(side+'LowerArm',[sign*.63,.82,.01],[.07,.19,.07],black,b.fore);
 oval(side+'Palm',[sign*.63,.65,.045],[.085,.11,.07],black,b.hand);
 for(let j=0;j<3;j++)oval(side+'Finger'+j,[sign*(.58+j*.045),.59,.07],[.025,.065,.03],black,b.hand);
 const leg=bones.find(b=>b.name===side+'Leg');oval(side+'LowerLeg',[sign*.21,.31,0],[.075,.23,.08],black,leg);
 oval(side+'Foot',[sign*.21,.105,.065],[.13,.105,.175],black,leg);
}
const rotations=(name,times,angles,axis='z')=>new THREE.QuaternionKeyframeTrack(name+'.quaternion',times,angles.flatMap(angle=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(axis==='x'?1:0,0,axis==='z'?1:0),angle).toArray()));
const clips=[
 new THREE.AnimationClip('idle',4,[rotations('Spine',[0,1,2,3,4],[0,.012,0,-.012,0]),rotations('Head',[0,2,4],[0,.018,0],'x')]),
 new THREE.AnimationClip('nod',1.8,[rotations('Head',[0,.3,.6,.9,1.2,1.5,1.8],[0,.20,0,.14,0,.07,0],'x')]),
 new THREE.AnimationClip('wave',2.5,[rotations('RightArm',[0,.5,.8,1.1,1.4,1.7,2,2.5],[0,2.15,2.35,2.05,2.35,2.05,2.15,0]),rotations('RightForeArm',[0,.5,1,1.5,2,2.5],[0,.4,.1,.45,.2,0]),rotations('RightHand',[0,.6,.85,1.1,1.35,1.6,1.85,2.5],[0,.25,-.25,.25,-.25,.25,-.25,0])])
];
root.userData={provenance:'Locally authored skeletal prototype based on supplied Kanshan reference; not Lux3D output',motions:['idle','nod','wave']};
const output=await new GLTFExporter().parseAsync(scene,{binary:true,animations:clips,onlyVisible:true});
const target=new URL('../public/models/',import.meta.url);mkdirSync(target,{recursive:true});writeFileSync(new URL('kanshan-local.glb',target),new Uint8Array(output));
writeFileSync(new URL('avatar.json',target),JSON.stringify({model:'/models/kanshan-local.glb',source:'local-prototype',label:'本地骨骼原型',motions:{idle:'idle',nod:'nod',wave:'wave'}},null,2));
console.log(JSON.stringify({bytes:output.byteLength,bones:bones.length,clips:clips.map(x=>x.name)}));
