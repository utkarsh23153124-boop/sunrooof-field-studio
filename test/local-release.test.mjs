import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,rm,readFile,writeFile,mkdir,utimes} from 'node:fs/promises';
import {syncHealth,syncSummary} from '../sync-health.js';
import {observeResponse} from '../server/monitor.js';
import {backup} from '../ops/maintenance.mjs';
import {backupHealth} from '../ops/backup-health.mjs';
import {EditHistory,recordCheckpoint,writeEdit} from '../edit-history.js';
import {parseLength,formatLength,tapeDigits,units,toBottomMm,toFirstEdgeMm} from '../measurements.js';
import {applyHeight,storedHeight,reconcileHeightEdit,keepFixtureCentre} from '../object-measurements.js';

test('all field units round-trip including Hindi and fractional tape readings',()=>{
  for(const unit of Object.keys(units))for(const text of ['0','६ इंच','3 ft 2 1/4 in','−0.42 m','5100.9 mm']){
    const exact=parseLength(text);
    const decoded=parseLength(formatLength(exact,unit,tapeDigits(unit)),unit);
    assert.ok(Math.abs(decoded-exact)<.001);
  }
  assert.throws(()=>parseLength('2 ft 5/0 in'));
});

test('switching pipe reference preserves first edge and removes stale underside',()=>{
  for(const from of ['slab','beam','floor'])for(const gap of [0,40,152.4]){
    const mm=toBottomMm('ACPipe',from,gap,120);
    const pipe=applyHeight({kind:'ACPipe',underside:2500,roomLevel:'full'},{from,mm});
    assert.equal(pipe.drop,from==='slab'?mm:null);
    assert.equal(pipe.underside,undefined);
    assert.equal(pipe.roomLevel,undefined);
    assert.ok(Math.abs(toFirstEdgeMm(pipe.kind,from,storedHeight(pipe).mm,120)-gap)<.00001);
  }
});

test('editing beam height keeps its original reference and only replaces a changed measurement',()=>{
  const before={kind:'Beam',underside:2040,localSlab:2800,slabArea:'a',heightReading:{from:'floor',mm:2040}};
  const next={kind:'Beam',underside:2300};
  reconcileHeightEdit(next,before);
  assert.deepEqual(storedHeight(next),{from:'floor',mm:2300});
  assert.equal(next.localSlab,2800);
  assert.equal(next.slabArea,'a');
  const measured=applyHeight(next,{from:'slab',mm:250});
  assert.equal(measured.underside,null);
  assert.equal(measured.drop,250);
  assert.deepEqual(storedHeight({drop:0,underside:2800}),{from:'slab',mm:0});
  assert.equal(storedHeight(null),null);
});

test('round fixture edits hold the centre on unchanged axes',()=>{
  const old={kind:'Fan',wall:1,side:1,run:1300,gap:720,width:1000};
  const next={...old,gap:850,width:940};
  keepFixtureCentre(next,old);
  assert.equal(next.run,1330);
  assert.equal(next.gap,850);
  const moved={...old,wall:2,width:1020};
  keepFixtureCentre(moved,old);
  assert.equal(moved.run,1300);
});

test('a save retry adds no duplicate undo and a real measurement change invalidates design undo',()=>{
  const survey=new EditHistory(),design=new EditHistory();
  design.push('draft');
  const before={actions:[{width:50}]};
  assert.equal(recordCheckpoint(survey,design,before,[{width:50}]),false);
  assert.equal(design.past.length,1);
  assert.equal(recordCheckpoint(survey,design,before,[{width:75}]),true);
  assert.equal(design.past.length,0);
  assert.equal(survey.past.length,1);
});

test('storage quota retry preserves actions and review, unrelated storage errors propagate',()=>{
  const survey=new EditHistory(),design=new EditHistory();
  const data={actions:[{width:151.5}],post:{review:true}};
  const attempts=[];
  const saved=writeEdit(survey,design,data,JSON.stringify,raw=>{
    attempts.push(raw);
    if(attempts.length===1)throw new DOMException('full','QuotaExceededError');
  });
  assert.ok(JSON.parse(attempts[0]).timeline);
  assert.equal(saved,attempts[1]);
  assert.deepEqual(JSON.parse(saved),data);
  let writes=0;
  assert.throws(()=>writeEdit(survey,design,data,JSON.stringify,()=>{writes++;throw Error('lost access');}),/lost access/);
  assert.equal(writes,1);
});

test('sync counters isolate tabs and never report identifiers, room data or errors',async()=>{
  let time=0;
  const health=syncHealth(()=>time);
  health.queue(true);time=4100;health.queue(true);
  const response={id:'private-id'};
  assert.equal(await health.save(async()=>response),response);
  assert.equal(await health.save(async()=>null),null);
  await assert.rejects(health.save(async()=>{time+=71;throw Error('private-data');}),/private-data/);
  for(const state of ['attempt','pending','attempt','sent'])health.file('private-id',state);
  assert.deepEqual(health.report(),{saved:1,failed:1,conflicts:1,retries:1,uploaded:1,lastMs:71,waitingSeconds:4});
  assert.doesNotMatch(JSON.stringify(health.report()),/private/);
  assert.match(syncSummary(health.report(),true),/फ़ाइलें भेजीं 1/);
  assert.match(syncSummary(health.report(),false),/Upload retries 1/);
  health.queue(false);assert.equal(health.report().waitingSeconds,0);
  assert.equal(syncHealth().report().conflicts,0);
});

test('API monitor records one terminal event, including early disconnects, without request details',()=>{
  for(const aborted of [false,true]){
    const res=Object.assign(new EventEmitter(),{statusCode:503,url:'private-path',body:'private-price'});
    const lines=[];
    observeResponse('quotation',res,s=>lines.push(JSON.parse(s)));
    if(!aborted)res.emit('finish');
    res.emit('close');res.emit('finish');
    assert.equal(lines.length,1);
    assert.deepEqual(lines[0],{route:'quotation',event:'api_response',aborted,status:aborted?null:503,ms:lines[0].ms});
    assert.ok(Number.isFinite(lines[0].ms));
  }
  const res=new EventEmitter();
  observeResponse('proposals',res,()=>{throw Error('transport');});
  assert.doesNotThrow(()=>res.emit('finish'));
});

const clientFor=rows=>({storage:{from:()=>({})},from:name=>({
  select(){return this;},order(){return this;},range:start=>({data:start?[]:rows(name)})
})});
async function scratch(t){
  const root=await mkdtemp(join(tmpdir(),'survey-health-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return root;
}
test('incomplete backup, age, future date and damaged contents never pass local checks',async t=>{
  const root=await scratch(t),dir=join(root,'one.field-backup');
  await assert.rejects(backupHealth(root),/No completed/);
  await backup(clientFor(()=>[]),dir);
  const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  const created=Date.parse(manifest.created);
  assert.equal((await backupHealth(root,{now:created})).verified,1);
  await assert.rejects(backupHealth(root,{now:created-1}),/clock/);
  await assert.rejects(backupHealth(root,{now:created+86400001}),/too old/);
  const other=join(root,'two.field-backup');
  await mkdir(other);
  await utimes(other,new Date(created+5000),new Date(created+5000));
  await assert.rejects(backupHealth(root),/incomplete/);
  await utimes(other,new Date(created-5000),new Date(created-5000));
  await writeFile(join(dir,'records.json'),'broken');
  await assert.rejects(backupHealth(root),/manifest/);
});

test('missing history references leave no completion marker',async t=>{
  const dir=join(await scratch(t),'invalid.field-backup');
  await assert.rejects(backup(clientFor(name=>name==='field_history'?[{room_id:'unknown'}]:[]),dir),/history reference/);
  await assert.rejects(readFile(join(dir,'manifest.json')),{code:'ENOENT'});
});

test('changing history aborts the snapshot even if the room did not change',async t=>{
  const dir=join(await scratch(t),'changed.field-backup');
  let pass=0;
  await assert.rejects(backup(clientFor(name=>name==='field_history'&&pass++?[{}]:[]),dir),/Data changed/);
});
