import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {addFeature,repeatFeature,wallsFor,outletIssue,validateOutlets,ductFrame,outletBox,sprinklerMark} from '../model.js';
import {roomFile,openRoomFile} from '../handoff.js';
const walls=wallsFor(rectangleWalls(6000,5000));
const common={type:'feature',wall:0,side:1,run:0,span:2400,gap:500,width:300,drop:350,positionSource:'measured offsets'};
const outlet={face:'bottom',offset:700,fromEnd:true,across:50,length:800,depth:200,drop:100,checked:true};
const duct={...common,kind:'Duct',section:'rect',outlets:[outlet]};
const head={level:2800,offset:180,branch:1,station:1200,fromEnd:false,checked:true,facing:1,type:'sidewall'};
for(const host of [duct,...['Beam','FirePipe'].map(kind=>({...common,kind,sprinklers:[head]}))]){
  test('Repeat '+host.kind+' copies its dimensions without inventing checked fixtures',()=>{
    const original=structuredClone(host);
    addFeature(walls,[],host);
    for(const across of [false,true]){
      const copies=repeatFeature(walls,[host],host,across?[500,500]:[500],across);
      for(const f of copies){
        assert.equal(f.outlets,undefined);
        assert.equal(f.sprinklers,undefined);
        assert.equal(f.width,host.width);
        assert.equal(f.drop,host.drop);
      }
    }
    assert.deepEqual(host,original);
  });
}
test('Outlet bottom must stay above floor even when drop exactly equals duct height',()=>{
  const issue=drop=>outletIssue(walls,[duct],3200,duct,{...outlet,drop});
  assert.match(issue(2850),/floor/);
  assert.match(issue(2851),/floor/);
  assert.equal(issue(2849),'');
});
test('Underside resizing respects the two measured offsets including a far-end anchor',()=>{
  const validate=changes=>validateOutlets(walls,{...duct,outlets:[{...outlet,...changes}]});
  validate({length:1700,depth:250});
  assert.throws(()=>validate({length:1701}),/duct end/);
  assert.throws(()=>validate({depth:251}),/side gap/);
});
test('Fixtures keep their measured ends, side and fractional gaps on all four walls after reload',()=>{
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b);
  const world=[
    (x,y)=>[x,y],(x,y)=>[6000-y,x],(x,y)=>[6000-x,5000-y],(x,y)=>[y,5000-x],
  ];
  for(const [wall,toWorld] of world.entries())for(const fromEnd of [true,false]){
    const run=135.5,gap=450.25;
    const outlets=['a','bottom','b'].map(face=>({...outlet,face,fromEnd,offset:212.75,
      ...(face==='bottom'?{}:{across:null,drop:0})}));
    const first={...duct,wall,run,gap,outlets};
    const second={...common,wall,run,gap:1800.5,kind:'Beam',sprinklers:[{...head,station:412.25,fromEnd}]};
    const file=roomFile('Test',[...rectangleWalls(6000,5000),first,second]);
    const [savedDuct,savedBeam]=openRoomFile(file).actions.slice(-2);
    const frame=ductFrame(walls,savedDuct);
    for(const o of savedDuct.outlets){
      const point=outletBox(frame,o).points[0];
      const [x,y]=toWorld(run+(fromEnd?1387.25:212.75),gap+({a:-200,bottom:50,b:300})[o.face]);
      near(point.x,x);near(point.y,y);
    }
    const mark=sprinklerMark(walls,savedBeam,savedBeam.sprinklers[0]);
    const [x,y]=toWorld(run+(fromEnd?1987.75:412.25),2280.5);
    near(mark.p.x,x);near(mark.p.y,y);
  }
});
