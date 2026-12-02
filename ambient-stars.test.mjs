import test from 'node:test';
import assert from 'node:assert/strict';
import {stepStarOffset} from './ambient-stars.js';
test('cursor pushes nearby stars away and creates depth-dependent parallax',()=>{
 const near={x:520,y:400,radius:1};const p=stepStarOffset(near,{active:true,x:500,y:400},1000,800);
 assert.ok(p.x>520);assert.ok(p.near>.8);
 const far={x:50,y:50,radius:.5},front={...far,radius:1.5},mouse={active:true,x:900,y:700};
 const a=stepStarOffset(far,mouse,1000,800),b=stepStarOffset(front,mouse,1000,800);assert.equal(a.near,0);assert.ok(b.x-50>a.x-50);
});
test('leaving restores the star position, with finite values at exact cursor overlap',()=>{
 const star={x:500,y:400,radius:1.2};for(let i=0;i<20;i++)stepStarOffset(star,{active:true,x:500,y:400},1000,800);
 assert.ok(Number.isFinite(star.dx)&&star.dx>0);for(let i=0;i<120;i++)stepStarOffset(star,{active:false},1000,800);
 assert.ok(Math.abs(star.dx)<.001&&Math.abs(star.dy)<.001);
});
