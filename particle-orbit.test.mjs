import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceParticle} from './particle-orbit.js';
test('nearby cursor repels particles, including an exact overlap',()=>{
 for(const [x,y] of [[105,100],[100,100]]){const p={x,y,vx:0,vy:0,seed:0};advanceParticle(p,{x,y},{active:true,x:100,y:100});assert.ok(p.x>x);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y))}
 const far={x:200,y:200,vx:0,vy:0};advanceParticle(far,{x:200,y:200},{active:true,x:100,y:100});assert.equal(far.x,200);
});
test('dispersed particles settle back to their target when the cursor leaves',()=>{
 const p={x:125,y:80,vx:3,vy:-2},target={x:100,y:100};
 for(let i=0;i<220;i++)advanceParticle(p,target,{active:false});
 assert.ok(Math.hypot(p.x-100,p.y-100)<.001);assert.ok(Math.hypot(p.vx,p.vy)<.001);
});
