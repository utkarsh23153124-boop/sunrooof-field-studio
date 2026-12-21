import test from 'node:test';
import assert from 'node:assert/strict';
import {wallsFor,geometry,exportDxf,along} from '../model.js';
import {straightJoin,joinWalls,openingSymbols,withSymbols} from '../openings.js';
import {decodeDraft} from '../survey-storage.js';
const part=(length,angle)=>({type:'wall',angle,length,rise:0});
const fixture=()=>[part(3372,90),part(2726,0),part(3372,270),part(1985,180),{...part(741,180),derived:true},
 {type:'feature',kind:'Door',wall:3,span:1970,run:0,anchorEnd:'end',anchorDistance:15},
 {type:'feature',kind:'Window',wall:4,span:604,run:36,anchorEnd:'start',anchorDistance:36},
 {type:'survey',site:'',confirmed:'old',slab:3092,marks:[{x:1,y:2,label:'Keep'}]}];
const walls=a=>wallsFor(a.filter(x=>x.type==='wall'));
test('one straight face preserves both references, marks and undo snapshot',()=>{
 const a=fixture(),before=structuredClone(a),next=joinWalls(a,straightJoin(a,walls(a)));
 assert.deepEqual(a,before);
 assert.equal(walls(next).length,4);
 assert.equal(next[3].length,2726);
 assert.deepEqual(next[3].parts,[1985,741]);
 assert.equal(next[4].anchorDistance,756);
 assert.equal(next[5].anchorDistance,2021);
 assert.deepEqual(next.at(-1).marks,a.at(-1).marks);
 assert.equal(next.at(-1).confirmed,undefined);
 for(const i of [4,5])assert.deepEqual(along(walls(next)[3],next[i].run),along(walls(a)[a[i+1].wall],a[i+1].run));
 decodeDraft(JSON.stringify({actions:next,history:[a]}));
});
test('preserve deliberate corners, sight checks, complex references and curve endpoints',()=>{
 for(const change of [a=>a[3].angle=179.9,a=>a[3].rise=12,a=>a[3].approximate=true,a=>a[7].checks=[{}],a=>a[5].tapeReading={},a=>a[7].connections=[{}],a=>a[7].approved={},a=>a[6].kind='Beam']){
  const a=fixture();change(a);assert.equal(straightJoin(a,walls(a)),undefined);
 }
});
for(const sign of [1,-1])for(const swing of ['start','end','double','startOut','doubleOut','plain','sliding']){
 test('separate window and door graphics '+sign+' '+swing,()=>{
 const ss=[part(4000,0),part(3500,90*sign),part(4000,180),part(3500,-90*sign)];
 const f=[{kind:'Door',wall:0,run:100,span:900,swing},{kind:'Window',wall:1,run:500,span:1500}];
 const scene=geometry(ss,f,3300),paths=openingSymbols(scene.walls,scene.notes);
 assert.equal(paths.filter(p=>p.layer==='Window').length,6);
 const arcs=paths.filter(p=>p.bulge);
 assert.equal(arcs.length,swing.startsWith('double')?2:['plain','sliding'].includes(swing)?0:1);
 for(const p of arcs)assert.equal(p.points[0].y,(swing.endsWith('Out')?-1:1)*sign*(swing.startsWith('double')?450:900));
 const dx=exportDxf(scene);assert.match(dx,/Field_Door/);assert.match(dx,/Field_Window/);
 assert.equal(withSymbols(withSymbols(scene)).paths.length,scene.paths.length+paths.length);
 assert.ok(!scene.paths.some(p=>p.symbol));
 });
}
