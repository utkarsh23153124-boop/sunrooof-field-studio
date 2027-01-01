import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLength,formatLength,clearanceMm,tapeDigits,units} from '../model.js';

test('tape readings may mix metric, imperial and fractional inches',()=>{
  for(const [text,expected] of [['5 ft 6 in',1676.4],['5′ 6½″',1689.1],["5'-6 1/2\"",1689.1],['3/4 in',19.05],['-1 ft 2 in',-355.6],['12 inch',304.8],['1.2 m',1200],['20 cm',200],['35 mm',35]]){
    assert.ok(Math.abs(parseLength(text)-expected)<1e-8,text);
  }
  assert.equal(parseLength('5','ft-in'),1524);
  assert.equal(parseLength('6','in'),152.4);
  for(const text of ['1/0 in','2m 5','200 rpm','6 in extra',''])assert.throws(()=>parseLength(text));
  assert.throws(()=>clearanceMm('-1 inch'));
});
test('display conversion preserves signed values and carries a rounded 12 inches',()=>{
  assert.equal(formatLength(304.79999999,'ft-in'),'1′ 0″');
  for(const unit of ['ft-in','ft','in','mm','cm','m']){
    for(const mm of [-965.7,0,0.125,2500])assert.ok(Math.abs(parseLength(formatLength(mm,unit,8))-mm)<1e-5);
  }
});

test('manual Hindi measurements accept the same digits as dictation',()=>{
  for(const [input,expected] of [['३००',300],['२५० मिमी',250],['१२.५ सेमी',125],
    ['२ मीटर',2000],['१ फीट ६ इंच',457.2],['२ १/२ in',63.5],['१०० mm',100]]){
    assert.equal(parseLength(input),expected,input);
  }
  assert.equal(parseLength('२.५','m'),2500);
  assert.throws(()=>clearanceMm('−३ मिमी'));
  assert.throws(()=>parseLength('१२/० इंच'));
});

test('compact readback retains fractional mm in all six tape units',()=>{
  for(const unit of Object.keys(units)){
    for(const mm of [0,0.4,152.4,304.79999,2512.515]){
      const text=formatLength(mm,unit,tapeDigits(unit));
      assert.ok(Math.abs(parseLength(text)-mm)<=0.000501,text);
    }
  }
});
test('common Hindi spellings and paired inch marks work on the tape',()=>{
  for(const text of ["5' 6''","5′ 6′′",'5‘ 6“','५ फ़ुट ६ इंच','५ फ़ीट ६ इंच'])
    assert.equal(parseLength(text),1676.4,text);
  assert.equal(parseLength('१५२.४ मिलिमीटर'),152.4);
  assert.throws(()=>parseLength("5' 6'''"));
});
