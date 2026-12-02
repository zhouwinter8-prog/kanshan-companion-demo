import test from 'node:test';
import assert from 'node:assert/strict';
import {locateTorso,mapImageAnchor} from './chest-light-tracker.js';
import {readFile} from 'node:fs/promises';
import {parseGIF,decompressFrames} from './assets/vendor/gifuct-js-2.1.2.js';
test('real nod animation frames produce different belly anchors',async()=>{
 const gif=parseGIF(await readFile(new URL('./assets/kanshan/kanshan-sway.gif',import.meta.url)));
 const frames=decompressFrames(gif,true),anchors=[frames[0],frames[20]].map(f=>{assert.equal(f.dims.width,320);assert.equal(f.dims.height,320);return locateTorso(f.patch,320,320)});
 assert.ok(anchors.every(Boolean));assert.ok(Math.abs(anchors[0].x-anchors[1].x)>.04);assert.ok(Math.abs(anchors[0].y-anchors[1].y)>.04);
});
function pose(dx,dy){const w=96,a=new Uint8ClampedArray(w*w*4);for(let y=15+dy;y<70+dy;y++)for(let x=28+dx;x<62+dx;x++){const i=(y*w+x)*4;a.set([230,232,240,255],i)}return a}
test('torso tracking follows pose displacement instead of a fixed percentage',()=>{
 const a=locateTorso(pose(0,0),96,96),b=locateTorso(pose(-12,10),96,96);
 assert.ok(Math.abs((b.x-a.x)*96+12)<.01);assert.ok(Math.abs((b.y-a.y)*96-10)<.01);assert.equal(a.diameter,b.diameter);
 assert.equal(locateTorso(new Uint8ClampedArray(96*96*4),96,96),null);
});
test('contain mapping accounts for source aspect, image offset, vertical motion and resizing',()=>{
 const anchor={x:.5,y:.6,diameter:.25},stage={x:20,y:100};
 const a=mapImageAnchor(anchor,{x:26,y:97,width:240,height:216},stage,320,320);
 assert.deepEqual(a,{x:126,y:126.6,size:54});
 const b=mapImageAnchor(anchor,{x:20,y:100,width:100,height:114},stage,320,320);
 assert.deepEqual(b,{x:50,y:74,size:25});
 const portrait=mapImageAnchor(anchor,{x:20,y:100,width:240,height:216},stage,1104,1425);
 assert.ok(Math.abs(portrait.x-120)<.01);assert.ok(Math.abs(portrait.y-129.6)<.01);assert.ok(portrait.size<54);
});
