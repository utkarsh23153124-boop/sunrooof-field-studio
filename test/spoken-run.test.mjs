import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRun,resolveRun,installDictation} from '../spoken-run.js';
import {viewPose} from '../plan-view.js';
import {rectangleWalls} from '../curves.js';
import {wallsFor,fitRunFaces,addFeature,obstacleClearances,requireSiteMeasurements} from '../model.js';

const walls=wallsFor(rectangleWalls(6200,5000));
const sample={kind:'Beam',wall:'right',width:300,drop:250,gap:500};
test('dictation in English, Hindi and Hinglish preserves gap, width and drop',()=>{
  for(const text of [
    'Right wall se 500 mm par 300 mm width ki beam lagao, drop 250 mm',
    'बीम, दाईं दीवार, दूरी 500 मिमी, चौड़ाई 300 मिमी, ड्रॉप 250 मिमी',
    'दाईं दीवार से ५०० मिमी पर ३०० मिमी चौड़ाई की बीम लगाओ ड्रॉप २५० मिमी',
    'Place a beam 500 millimetres from the right wall, 300 mm wide, drop 250 mm.',
    'Place a 300 mm wide beam 500 mm from the right wall, drop 250 mm.',
    '300 mm width ki beam right wall se 500 mm drop 250 mm',
    'Beam right wall gap 50 cm width 0.3 m drop 25 centimetres'
  ])assert.deepEqual(parseRun(text),sample);
  assert.deepEqual(parseRun('100 mm diameter pipe 500 mm from the right wall drop 250 mm'),{...sample,kind:'Pipe',width:100});
  assert.deepEqual(parseRun('beam right wall gap 50 width 30 drop 25','cm'),sample);
});
test('named straight services use the existing wall fit and clearance calculations',()=>{
  for(const [name,kind] of [['beam','Beam'],['ac duct','Duct'],['fire pipe','FirePipe'],['AC pipe','ACPipe'],['pipe','Pipe']]){
    const command=parseRun(name+' W2 gap 0 mm '+(name.includes('pipe')?'diameter':'width')+' 4 in drop 2 ft'+
      (kind==='Duct'?' thickness 3 in':''));
    const run=resolveRun(command,walls,viewPose(90),3200);
    assert.equal(run.wall,1);assert.equal(run.width,101.6);assert.equal(run.gap,0);
    assert.equal(run.kind,kind);assert.equal(run.drop,kind.endsWith('Pipe')?609.6+101.6:609.6);
    const fitted=addFeature(walls,[],fitRunFaces(walls,run));
    requireSiteMeasurements(fitted,3200,[]);
    assert.equal(fitted.span,5000);
    assert.equal(obstacleClearances(walls,[],fitted).fit.outside,0);
  }
});
test('directions follow the screen through turns, flips and reversed boundaries',()=>{
  for(const [angle,index] of [[0,1],[90,0],[180,3],[270,2]]){
    assert.equal(resolveRun(sample,walls,viewPose(angle),3200).wall,index);
    assert.equal(resolveRun(sample,walls,viewPose(angle,true),3200).wall,(index+2)%4);
  }
  const reversed=wallsFor([90,0,270,180].map(angle=>({type:'wall',angle,length:4500,rise:0})));
  const f=resolveRun(sample,reversed,viewPose(),3200);
  assert.equal(f.side,-1);assert.equal(f.wall,2);
});
test('incomplete or conflicting dictation never chooses a size or wall by guessing',()=>{
  for(const text of ['','beam right wall width 300 drop 200','pipe wall gap 300 diameter 20 drop 350',
    'beam W1 W2 gap 100 width 200 drop 250','beam W1 gap -1 width 2 drop 300',
    'beam W1 gap 2 width 3 drop 4 drop 8','beam W1 gap 0 width 1,500 drop 250',
    'beam W1 gap 1 width 2 drop 3 and pipe','fire duct W2 gap 2 width 30 drop 100',
    'beam top wall gap 0 width 200 drop 0','beam W2 gap 10 width 200 length 500 drop 200'])
    assert.throws(()=>parseRun(text),undefined,text);
  assert.throws(()=>resolveRun(sample,walls.slice(0,3),viewPose(),3200));
  assert.throws(()=>resolveRun(sample,walls,viewPose(),240));
  assert.throws(()=>resolveRun({...sample,wall:42},walls,viewPose(),3200));
  assert.throws(()=>resolveRun(sample,[...walls.slice(0,2),walls[1],...walls.slice(2)],viewPose(),3200));
  assert.throws(()=>fitRunFaces(walls,resolveRun({...sample,gap:6100},walls,viewPose(),3200)));
});

test('keep leading sizes and wall distances separate through placement for all five tools',()=>{
  for(const [name,width,kind] of [['Beam',300,'Beam'],['AC duct',250,'Duct'],['Pipe',100,'Pipe'],
      ['AC pipe',120,'ACPipe'],['Fire pipe',80,'FirePipe']]){
    const dim=kind.endsWith('Pipe')?'diameter':'width';
    for(const text of [
      name+' '+width+' mm '+dim+', 500 mm from the right wall, drop 350 mm',
      name+' '+width+' mm '+dim+' 500 mm from W2 drop 350 mm',
      name+' 500 mm from right wall '+width+' mm '+dim+' drop 350 mm',
      name+' right wall gap 500 mm '+dim+' '+width+' mm drop 350 mm',
      name+' '+width+' मिमी '+(dim==='width'?'चौड़ाई':'व्यास')+' दाईं दीवार से 500 मिमी ड्रॉप 350 मिमी',
      'Right wall se 500 mm par '+width+' mm '+dim+' ki '+name+' lagao drop 350 mm'
    ]){
      const run=resolveRun(parseRun(text+(kind==='Duct'?' thickness 150 mm':'')),walls,viewPose(),3200);
      const f=addFeature(walls,[],fitRunFaces(walls,run));
      requireSiteMeasurements(f,3200,[]);
      assert.deepEqual([f.kind,f.wall,f.gap,f.width,f.drop],[kind,1,500,width,kind.endsWith('Pipe')?350+width:350],text);
    }
  }
});

// Mirror the preview validation in app.js, including the site measurement gate.
function previewDuct(text){
  const run=resolveRun(parseRun(text),walls,viewPose(),3200);
  const fitted=addFeature(walls,[],fitRunFaces(walls,run));
  requireSiteMeasurements(fitted,3200,[]);
  assert.equal(obstacleClearances(walls,[],fitted).fit.outside,0);
  return fitted;
}

test('rectangular ducts retain independent width, thickness and slab drop',()=>{
  for(const text of [
    'AC duct W2 gap 500 mm width 300 mm thickness 150 mm drop 350 mm',
    'Rectangular duct 300 mm wide, 15 cm thick, 0.5 m from W2, drop 350 mm',
    'आयताकार एसी डक्ट, दाईं दीवार, दूरी ५०० मिमी, चौड़ाई ३०० मिमी, मोटाई १५० मिमी, ड्रॉप ३५० मिमी',
    'Right wall se 500 mm par AC duct 300 mm chaudai 150 mm motai drop 350 mm'
  ]){
    const f=previewDuct(text);
    assert.deepEqual([f.kind,f.section,f.wall,f.gap,f.width,f.depth,f.drop],['Duct','rect',1,500,300,150,350],text);
  }
});

test('round ducts take an explicit diameter and use it for both dimensions',()=>{
  for(const text of [
    'Round AC duct W2 gap 0 mm diameter 6 in drop 1 ft',
    'AC round duct 6 inch diameter 0 mm from W2 drop 1 ft',
    'Duct W2 diameter 152.4 mm gap 0 drop 304.8 mm',
    'गोल डक्ट, दाईं दीवार, दूरी ० मिमी, व्यास ६ इंच, ड्रॉप १ फुट',
    'गोल एसी डक्ट W2 गैप 0 डायमीटर 6 इंच ड्रॉप 1 फुट'
  ]){
    const f=previewDuct(text);
    assert.deepEqual([f.kind,f.section,f.wall,f.gap,f.width,f.depth,f.drop],['Duct','round',1,0,152.4,152.4,304.8],text);
  }
});

test('duct dictation rejects incomplete or contradictory sections, and respects slab limits',()=>{
  for(const text of [
    'AC duct W2 gap 500 mm width 300 mm drop 350 mm',
    'duct W2 gap 0 width 300 thickness 0 drop 350',
    'duct W2 gap 0 width 300 thickness 150 thickness 100 drop 350',
    'duct W2 gap 0 width 300 diameter 150 drop 350',
    'round duct W2 gap 0 width 300 thickness 150 drop 350',
    'rectangular duct W2 gap 0 diameter 150 drop 350',
    'duct W2 500 width 300 thickness 200 drop 350'
  ])assert.throws(()=>parseRun(text),/thickness.*diameter/,text);
  for(const size of ['diameter 300','width 300 thickness 250']){
    assert.throws(()=>previewDuct('duct W2 gap 0 '+size+' drop 200'),/depth exceeds the underside drop/);
  }
  for(const kind of ['beam','pipe'])assert.throws(()=>parseRun(kind+' W2 gap 0 width 300 thickness 150 drop 350'));
});

test('a missing thickness keeps the transcript editable and shows a localised correction',t=>{
  globalThis.window={};
  globalThis.document={documentElement:{}};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  for(const [lang,message] of [['en',/thickness.*diameter/],['hi',/मोटाई.*व्यास/]]){
    document.documentElement.lang=lang;
    const nodes={};
    const $=id=>nodes[id]??={setAttribute(){},focus(){},showModal(){this.open=true;},close(){this.open=false;}};
    let preview;
    installDictation($,()=>'mm',text=>{
      const fitted=previewDuct(text);
      return ()=>{preview=fitted;};
    });
    $('speakPlan').onclick();
    const text='AC duct W2 gap 500 mm width 300 mm drop 350 mm';
    $('speechText').value=text;
    const submit=()=>$('speechForm').onsubmit({preventDefault(){}});
    submit();
    assert.equal($('speechSheet').open,true);
    assert.equal($('speechText').value,text);
    assert.equal($('speechText').readOnly,false);
    assert.match($('speechMessage').textContent,message);
    assert.equal(preview,undefined);
    $('speechText').value=text+' thickness 400 mm';
    submit();
    assert.match($('speechMessage').textContent,lang==='hi'?/ड्रॉप से ज़्यादा/:/exceeds the slab drop/);
    assert.equal(preview,undefined);
    $('speechText').value=text+(lang==='hi'?' मोटाई १५० मिमी':' thickness 150 mm');
    submit();
    assert.equal($('speechSheet').open,false);
    assert.equal(preview.depth,150);
  }
});
test('ambiguous or conflicting measurements cannot silently move a run',()=>{
  assert.throws(()=>parseRun('Beam right wall 300 width 500 drop 250'),/Give each/);
  assert.throws(()=>parseRun('Pipe 100 diameter 500 drop 350 left wall'));
  assert.throws(()=>parseRun('Beam 300 width 500 from right wall 450 gap 250 drop'));
  assert.deepEqual(parseRun('beam 30 cm width 0.5 m from right wall drop 250 mm'),sample);
});

test('a feet and inches reading is one distance even next to a wall or a size',()=>{
  for(const text of [
    'Beam right wall gap 1 ft 6 in width 1 ft drop 10 in',
    'Beam right wall gap 1 foot 6 inches width 1 ft drop 10 inches',
    'Beam 1′ width 1′ 6″ from right wall drop 10″',
    'बीम दाईं दीवार दूरी १ फीट ६ इंच चौड़ाई १ फुट ड्रॉप १० इंच'
  ]){
    assert.deepEqual(parseRun(text),{...sample,gap:457.2,width:304.8,drop:254},text);
  }
  assert.deepEqual(parseRun('pipe W2 gap 1ft6in diameter 10 cm drop 1 ft 0.5 in'),
    {kind:'Pipe',wall:1,gap:457.2,width:100,drop:317.5});
});
test('accept explicit grouped millimetres without silently guessing a decimal comma',()=>{
  assert.deepEqual(parseRun('Beam, right wall, gap 1,500 mm, width 300 mm, drop 250 mm'),{...sample,gap:1500});
  for(const gap of ['1,500','1,500 m','0,500 mm','1,23 mm','12,34,567 mm']){
    assert.throws(()=>parseRun('Beam right wall gap '+gap+' width 300 drop 250'),/comma/);
  }
});
