"""Bind supplied Kanshan mesh locally; preserve original mesh and embedded textures."""
import json, struct, hashlib
from pathlib import Path
from io import BytesIO
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix,diags

root=Path(__file__).resolve().parents[1]
source=root/'assets/source/kanshan-original.glb'
raw=source.read_bytes();json_length=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+json_length]);binary=bytearray(raw[28+json_length:])
original_binary_length=len(binary)
def read_accessor(index):
 a=doc['accessors'][index];view=doc['bufferViews'][a['bufferView']]
 return np.frombuffer(binary,dtype={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']],count=a['count']*{'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']],offset=view.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1).copy()
def append_accessor(data,kind,component=5126):
 while len(binary)%4:binary.append(0)
 data=np.asarray(data,dtype={5126:'<f4',5123:'<u2'}[component]);offset=len(binary);binary.extend(data.tobytes())
 view=len(doc['bufferViews']);doc['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':data.nbytes})
 accessor={'bufferView':view,'componentType':component,'count':len(data),'type':kind}
 if kind=='SCALAR':accessor.update(min=[float(data.min())],max=[float(data.max())])
 doc['accessors'].append(accessor);return len(doc['accessors'])-1

primitive=doc['meshes'][0]['primitives'][0];vertices=read_accessor(primitive['attributes']['POSITION']);uv=read_accessor(primitive['attributes']['TEXCOORD_0']);x,y,z=vertices.T
image_view=doc['bufferViews'][doc['images'][0]['bufferView']];start=image_view.get('byteOffset',0)
texture=np.array(Image.open(BytesIO(binary[start:start+image_view['byteLength']])).convert('RGB'))
colors=texture[np.clip((uv[:,1]*texture.shape[0]).astype(int),0,texture.shape[0]-1),np.clip((uv[:,0]*texture.shape[1]).astype(int),0,texture.shape[1]-1)]
dark=np.max(colors,axis=1)<115

nodes=doc['nodes'];joints=[];positions={};bone_ids={}
def bone(name,parent,world):
 index=len(nodes);local=np.asarray(world)-np.asarray(positions.get(parent,[0,0,0]));nodes.append({'name':name,'translation':local.tolist()});positions[name]=world;bone_ids[name]=index;joints.append(index)
 if parent:nodes[bone_ids[parent]].setdefault('children',[]).append(index)
 return index
hips=bone('Hips',None,[0,-.035,0]);nodes[0].setdefault('children',[]).append(hips)
bone('Spine','Hips',[0,-.004,0]);bone('Head','Spine',[0,.025,0])
for side,sign in [('Left',-1),('Right',1)]:
 bone(side+'Ear','Head',[sign*.017,.045,-.009])
 bone(side+'Arm','Spine',[sign*.028,.007,-.004])
 bone(side+'ForeArm',side+'Arm',[sign*.035,-.011,-.004])
 bone(side+'Hand',side+'ForeArm',[sign*.036,-.024,-.002])
 bone(side+'Leg','Hips',[sign*.011,-.036,0])
 bone(side+'Foot',side+'Leg',[sign*.011,-.054,.005])
names=list(positions);index={name:i for i,name in enumerate(names)}
def smooth(a,b,value):
 t=np.clip((value-a)/(b-a),0,1);return t*t*(3-2*t)
weights=np.zeros((len(vertices),len(joints)),dtype=np.float64)
head=smooth(.008,.031,y);spine=smooth(-.035,-.003,y)*(1-head)
weights[:,index['Head']]=head;weights[:,index['Spine']]=spine;weights[:,index['Hips']]=1-head-spine
for side,sign in [('Left',-1),('Right',1)]:
 # Ears blend continuously into the head; tips are fully controlled by their own bone.
 ear=smooth(.043,.055,y)*smooth(.004,.012,x*sign)
 weights*=1-ear[:,None];weights[:,index[side+'Ear']]+=ear
 # Black arms sit outside the torso; retain a soft shoulder attachment instead of tearing.
 arm=(dark&(x*sign>.024)&(y<.014)&(y>-.034)).astype(float)*(1-smooth(.000,.011,y))
 fore=1-smooth(-.015,-.007,y);hand=1-smooth(-.026,-.021,y)
 weights*=1-arm[:,None];weights[:,index[side+'Arm']]+=arm*(1-fore);weights[:,index[side+'ForeArm']]+=arm*fore*(1-hand);weights[:,index[side+'Hand']]+=arm*fore*hand
 leg=(y<-.033).astype(float)*smooth(.001,.006,x*sign)*(1-smooth(-.040,-.032,y))
 foot=1-smooth(-.056,-.049,y)
 weights*=1-leg[:,None];weights[:,index[side+'Leg']]+=leg*(1-foot);weights[:,index[side+'Foot']]+=leg*foot
# UV seams can duplicate one position with different texture samples. Weld only for
# weight solving, then diffuse across the actual triangle graph to avoid jagged skinning.
welded,inverse=np.unique(np.round(vertices,6),axis=0,return_inverse=True)
triangles=inverse[read_accessor(primitive['indices']).reshape(-1,3)]
edges=np.concatenate([triangles[:,[0,1]],triangles[:,[1,2]],triangles[:,[2,0]]]);edges=np.concatenate([edges,edges[:,::-1]])
graph=coo_matrix((np.ones(len(edges)),(edges[:,0],edges[:,1])),shape=(len(welded),len(welded))).tocsr();graph.data[:]=1
averaging=diags(1/np.maximum(np.asarray(graph.sum(axis=1)).ravel(),1))@graph
counts=np.bincount(inverse);solved=np.zeros((len(welded),len(joints)))
for col in range(len(joints)):solved[:,col]=np.bincount(inverse,weights=weights[:,col])/counts
for _ in range(45):solved=.45*solved+.55*(averaging@solved)
weights=solved[inverse];weights/=weights.sum(axis=1,keepdims=True)
top=np.argsort(weights,axis=1)[:,-4:][:,::-1];selected=np.take_along_axis(weights,top,axis=1);selected/=selected.sum(axis=1,keepdims=True)
primitive['attributes']['JOINTS_0']=append_accessor(top,'VEC4',5123);primitive['attributes']['WEIGHTS_0']=append_accessor(selected,'VEC4')
inverse=[]
for name in names:
 matrix=np.eye(4);matrix[:3,3]=-np.asarray(positions[name]);inverse.append(matrix.T.reshape(-1))
inverse_accessor=append_accessor(inverse,'MAT4')
doc['skins']=[{'name':'KanshanBodyAndEarRig','skeleton':hips,'joints':joints,'inverseBindMatrices':inverse_accessor}];nodes[1]['skin']=0
def rotation_track(name,times,angles,axis):
 quaternions=np.zeros((len(angles),4));quaternions[:,axis]=np.sin(np.array(angles)/2);quaternions[:,3]=np.cos(np.array(angles)/2)
 return name,append_accessor(np.array(times).reshape(-1,1),'SCALAR'),append_accessor(quaternions,'VEC4')
def clip(name,tracks):
 channels=[];samplers=[]
 for target,times,values in tracks:
  channels.append({'sampler':len(samplers),'target':{'node':bone_ids[target],'path':'rotation'}});samplers.append({'input':times,'output':values,'interpolation':'LINEAR'})
 return {'name':name,'channels':channels,'samplers':samplers}
doc['animations']=[
 clip('idle',[rotation_track('Spine',[0,1,2,3,4],[0,.009,0,-.009,0],2),rotation_track('LeftEar',[0,1,2,3,4],[0,-.045,0,.025,0],2),rotation_track('RightEar',[0,1,2,3,4],[0,.025,0,-.045,0],2)]),
 clip('nod',[rotation_track('Head',[0,.3,.65,1,1.35,1.8],[0,.15,-.025,.105,0,0],0),rotation_track('LeftEar',[0,.25,.5,.8,1.1,1.5,1.8],[0,-.035,.055,-.025,.035,0,0],0),rotation_track('RightEar',[0,.25,.5,.8,1.1,1.5,1.8],[0,-.035,.055,-.025,.035,0,0],0)]),
 clip('wave',[rotation_track('RightArm',[0,.5,.8,1.1,1.4,1.7,2,2.5],[0,.95,1.05,.92,1.05,.92,.95,0],2),rotation_track('RightForeArm',[0,.5,1,1.5,2,2.5],[0,.55,.4,.65,.5,0],2),rotation_track('RightHand',[0,.6,.85,1.1,1.35,1.6,1.85,2.5],[0,.2,-.2,.2,-.2,.2,-.2,0],2),rotation_track('Head',[0,.5,1.5,2.5],[0,-.045,-.045,0],2),rotation_track('LeftEar',[0,.5,1,1.5,2,2.5],[0,-.035,.02,-.02,.015,0],2),rotation_track('RightEar',[0,.5,1,1.5,2,2.5],[0,.035,-.02,.02,-.015,0],2)])
]
doc.setdefault('extras',{}).update({'rigSource':'Local manual skeleton and spatial/color-based skinning of user-supplied mesh','sourceSha256':hashlib.sha256(raw).hexdigest(),'earBones':['LeftEar','RightEar'],'motionNames':['idle','nod','wave']})
assert binary[:original_binary_length]==raw[28+json_length:],'Original mesh and texture buffers changed'
doc['buffers'][0]['byteLength']=len(binary)
encoded=json.dumps(doc,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4);binary+=b'\0'*((-len(binary))%4)
output=struct.pack('<III',0x46546c67,2,28+len(encoded)+len(binary))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(binary),0x004e4942)+binary
target=root/'public/models/kanshan-rigged.glb';target.write_bytes(output)
(root/'public/models/avatar.json').write_text(json.dumps({'model':'/models/kanshan-rigged.glb','source':'user-model-local-rig','label':'你的模型 · 身体与双耳绑骨','motions':{'idle':'idle','nod':'nod','wave':'wave'}},ensure_ascii=False,indent=2),encoding='utf-8')
report={'model':target.name,'bones':names,'vertices':len(vertices),'bytes':len(output),'earWeightedVertices':{side:int(np.sum(weights[:,index[side+'Ear']]>.05)) for side in ['Left','Right']},'originalBuffersPreserved':True,'clips':['idle','nod','wave']}
report_path=root/'vendor/rig-inspect/rig-report.json';report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report,ensure_ascii=False))
