import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {lessons,diagram,lessonFor,captions} from '../measurement-lessons.js';
import {hindi} from '../field-language.js';

test('All lessons have Hindi, English and a valid diagram',()=>{
  for(const [key,[kind,en,hi]] of Object.entries(lessons)){
    assert.match(en,/[A-Za-z]{3}/,key);
    assert.match(hi,/[\u0900-\u097f]/,key);
    assert.notEqual(en,hi);
    const svg=diagram(kind);
    assert.match(svg,/^<svg .*<\/svg>$/,key);
    assert.doesNotMatch(svg,/NaN|undefined|Infinity|<script/i,key);
  }
});
test('The optional local audio pack matches every script', {skip:!existsSync(new URL('../voice/',import.meta.url))},()=>{
  for(const [key,script] of Object.entries(lessons)){
    for(const [lang,index] of [['en',1],['hi',2]]){
      const filename='../voice/'+key+'-'+lang;
      assert.equal(readFileSync(new URL(filename+'.txt',import.meta.url),'utf8'),script[index]);
      assert.ok(statSync(new URL(filename+'.m4a',import.meta.url)).size>1024);
    }
  }
});
test('Height guidance starts at the selected surface',()=>{
  for(const surface of ['slab','ceiling','shed'])assert.equal(lessonFor({id:'slab',surface}),surface);
  assert.equal(lessonFor({id:'slab'}),'choose');
  for(const object of ['Pipe','AC pipe','Fire pipe']){
    for(const [ref,topic] of Object.entries({floor:'pipeFloor',beam:'underBeam',slab:'pipeDrop'}))
      assert.equal(lessonFor({object,ref}),topic);
  }
  for(const [object,ref,topic] of [['Beam','slab','beam'],['Beam','floor','beamFloor'],['AC duct','floor','ductFloor'],['AC duct','slab','ductDrop'],['AC duct','beam','below']])
    assert.equal(lessonFor({object,ref}),topic);
});
test('Route guidance follows the selected service, including round ducts and non-pipe routes',()=>{
  for(const [object,shape,width,floor,slab,beam] of [
    ['Duct','rect','ductWidth','ductFloor','ductDrop','below'],
    ['Duct','round','round','ductFloor','ductDrop','below'],
    ['CableTray','rect','width','floor','drop','below'],
    ...['Pipe','ACPipe','FirePipe','PlumbingPipe','WaterPipe','Conduit'].map(object=>
      [object,'rect','diameter','pipeFloor','pipeDrop','underBeam'])
  ]){
    for(const id of ['routeWidth','routeEndWidth'])
      assert.equal(lessonFor({object,shape,id,label:'Width or pipe diameter (mm)'}),width,object);
    for(const [ref,expected] of Object.entries({floor,slab,beam}))
      assert.equal(lessonFor({object,shape,ref}),expected,object+' '+ref);
  }
});
test('Width, tape wrap, openings, pipes, outlets and sprinkler measurements are distinct',()=>{
  for(const [id,object,label,topic] of [
    ['newWidth','Beam','Width','beamWidth'],['newWidth','Column','Width','column'],
    ['newWidth','Pipe','Diameter','diameter'],['wrapLength','Pipe','Tape reading','wrap'],
    ['newWidth','Door','Clear width','opening'],['','Window','Opening height','openHeight'],
    ['','Window','Floor to bottom of window','sill'],['mm','Wall','','wall'],
    ['end0','Pipe','A · W1 from left','diagonal'],['end2','Pipe','Along','diagonalAlong'],
    ['end3','Pipe','Across','diagonalAcross'],['outletDepth','AC duct','Projection','outlet'],
    ['outletDrop','AC duct','','outletDrop'],['headOffset','Beam sprinkler','','headOffset'],
    ['headLevel','Sprinkler','Floor to lowest point','headLevel'],['headSpacing','Sprinkler','','centres']
  ])assert.equal(lessonFor({id,object,label,path:'diagonal'}),topic,id+label);
});
test('Hindi keeps numbers, wall IDs, units and unrecognized text intact',()=>{
  assert.equal(hindi('Join W4 + W5'),'जोड़ें W4 + W5');
  assert.equal(hindi('Clear height 2050 mm'),'अंदर की ऊँचाई 2050 mm');
  assert.equal(hindi('Sample main lobby'),'Sample main lobby');
  assert.equal(hindi('Pipe'),'पाइप');
  assert.equal(hindi('Bottom of beam to bottom of pipe (mm)'),'बीम के नीचे से पाइप के नीचे तक (mm)');
  assert.equal(hindi('4 walls · 5 site objects'),'4 दीवारें · 5 साइट की चीज़ें');
});

test('Every measurement has a short bilingual phone caption and a separate full lesson',()=>{
  for(const [key,[,en,hi]] of Object.entries(lessons)){
    if(['quote','start','finish','plan','cad'].includes(key))continue;
    const [caption,shortHindi]=captions[key];
    assert.match(caption,/[a-z]+/i);
    assert.match(shortHindi,/[\u0900-\u097f]/);
    assert.ok(caption.length<en.length&&shortHindi.length<hi.length,key);
  }
});
test('Only a pipe gets pipe-specific diameter instructions',()=>{
  assert.equal(lessonFor({id:'newWidth',shape:'round',object:'AC duct',label:'Outside diameter (mm)'}),'round');
  assert.equal(lessonFor({id:'newWidth',shape:'round',object:'Column',label:'Diameter (mm)'}),'round');
  assert.equal(lessonFor({id:'newWidth',object:'Fire pipe',label:'Outside diameter (mm)'}),'diameter');
  assert.equal(lessonFor({id:'wrapLength',object:'AC duct',label:'One full turn (mm)'}),'wrap');
  assert.doesNotMatch(lessons.wrap[1],/pipe/i);
});
test('Measurement prompts describe the tape method and the two ends in Hindi',()=>{
  assert.equal(hindi('One full turn (mm)'),'एक चक्कर का नाप (mm)');
  assert.equal(hindi('Tap both ends'),'दोनों सिरे चुनें');
  assert.equal(hindi('Wall length, corner to corner (mm)'),'एक कोने से दूसरे तक की लंबाई (mm)');
});

test('Hindi first steps, tool search and beam prompts retain units and required status',()=>{
  assert.equal(hindi('Enter site measurements in ft + in.'),'नाप ft + in में भरें।');
  assert.equal(hindi('Slab to bottom of beam · Required'),'पक्की छत से बीम के नीचे तक · ज़रूरी');
  for(const label of ['Search objects','Fire','Measure one wall at a time','Enter distance','Click any wall or object to edit']){
    assert.match(hindi(label),/[\u0900-\u097f]/,label);
  }
});
