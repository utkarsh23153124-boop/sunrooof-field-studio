import test from 'node:test';
import assert from 'node:assert/strict';
import {wallsFor,wallDisplayLabel} from '../model.js';
import {hindi} from '../field-language.js';

test('Closing wall displays the selected unit in full and compact views without changing its geometry',()=>{
  const w=wallsFor([{angle:90,length:2000,rise:0},{angle:0,length:5000,rise:0},{angle:270,length:5000,rise:0},{derived:true}])[3];
  const saved={...w};
  for(const [unit,value] of Object.entries({mm:'5830.95 mm',cm:'583.095 cm',m:'5.831 m',ft:'19.13 ft',in:'229.565 in','ft-in':'19′ 1.565″'})){
    assert.equal(wallDisplayLabel(w,unit,true),'W4 · '+value+' calc.');
    assert.equal(wallDisplayLabel(w,unit),'W4 · '+value+' calculated');
    assert.equal(hindi(wallDisplayLabel(w,unit,true)),'W4 · '+value+' हिसाब से');
  }
  assert.deepEqual(w,saved);
});
test('Curved walls use one unit for chord, rise and measured or calculated radius',()=>{
  const w={index:1,length:4000,rise:1000,alignFirst:true};
  assert.equal(wallDisplayLabel(w,'m',true),'W2 · 4 m calc. chord, rise 1 m, R 2.5 m calc.');
  assert.equal(wallDisplayLabel({...w,curveMethod:'radius',alignFirst:false},'cm'),'W2 · 400 cm chord, rise 100 cm, R 250 cm measured');
});
