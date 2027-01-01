// Unit selection, precision caches and required readings for both plan and 3D.
import {parseLength,formatLength,units,clearanceMm} from './measurements.js';
import {englishText} from './guidance.js';
import {hindi} from './field-language.js';
const $=id=>document.getElementById(id);
let measureUnit='mm';
const unitName=()=>measureUnit==='ft-in'?'ft + in':measureUnit;
const measure=mm=>formatLength(mm,measureUnit);
const liveMeasure=mm=>measure(measureUnit==='mm'&&Math.abs(mm)>=1?Number(mm.toFixed(1)):mm);

const measureLabel=text=>text.replace(/\bmm\b/g,unitName());
const fieldUnit=input=>input.dataset.entryUnit||measureUnit;
const tapeUnitKey={pWidth:'width',pSpan:'length',p_drop:'level',levelMm:'level',
  p_depth:'depth',p_localSlab:'localSlab',p_underside:'underside',p_height:'height',
  p_topDrop:'topDrop',p_upperLevel:'upperLevel',p_sill:'sill'};
const savedUnits=f=>f?.tapeUnits??f?.beamUnits??{};
function saveTapeUnits(f,readings){
  // Retain the original key for surveys with beam readings.
  if(f.kind==='Beam')f.beamUnits={...readings};
  else f.tapeUnits={...readings};
}
function restoreUnit(input,unit){
  if(!input||!Object.hasOwn(units,unit)||fieldUnit(input)===unit)return;
  const mm=inputMm(input);
  setEntryUnit(input,unit);
  if(Number.isFinite(mm))put(input,mm);
}
const unitPickers=new WeakMap();
const repeatReadings=new WeakMap();
function readRepeats(input){
  const cached=repeatReadings.get(input);
  return cached?.text===input.value&&cached.unit===fieldUnit(input)?cached.gaps:input.value.split(',').map(v=>clearanceMm(v,fieldUnit(input)));
}
const prefilled=new WeakMap();
const directionControls=new WeakMap();
// Tape distances stay positive. Each nearby selector names the physical direction.
function directed(el,positive,negative){
  const previous=inputMm(el);
  const control=document.createElement('select');
  control.className='direction-select';
  control.setAttribute('aria-label','Direction for '+el.parentElement.firstChild.textContent);
  control.add(new Option(positive,'1'));control.add(new Option(negative,'-1'));
  directionControls.set(el,control);el.before(control);
  if(Number.isFinite(previous))put(el,previous);
  el.addEventListener('input',()=>{
    // Preserve pasted signed legacy measurements, including in mixed units.
    if(el.value.trim().startsWith('-')){
      control.value='-1';el.value=el.value.trim().slice(1);
    }
  });
}

function put(input,mm,digits=8){
  if(!input)return;
  if(directionControls.has(input)&&Number.isFinite(mm)){
    directionControls.get(input).value=mm<0?'-1':'1';mm=Math.abs(mm);
  }
  if(input.type==='number'||input instanceof HTMLSelectElement){input.value=mm??'';return;}
  const unit=fieldUnit(input);
  const bare=unit==='mm'||((input.id==='mm'||input.dataset.entryUnit||input.dataset.side)&&unit!=='ft-in');
  const text=mm==null||mm===''?'':bare?String(Number((mm/units[unit]).toFixed(digits))):formatLength(mm,unit,digits);
  input.value=text;prefilled.set(input,{text,mm,unit});input.setCustomValidity('');
  if(input.matches('[data-height-preview]'))showHeightEquivalent(input);
}
function inputMm(el){
  if(!el||!el.value.trim())return NaN;
  if(el.type==='number')return el.valueAsNumber;
  const sign=Number(directionControls.get(el)?.value||1);
  const cached=prefilled.get(el);
  if(cached?.text===el.value&&cached.unit===fieldUnit(el)&&Number.isFinite(cached.mm))return sign*cached.mm;
  try{return sign*parseLength(el.value,fieldUnit(el));}catch{return NaN;}
}
// A temporarily inactive height belongs to its reference, even if the user
// switches unit while measuring from another surface.
function captureReading(input){
  return {text:input.value,mm:inputMm(input),unit:fieldUnit(input)};
}
function restoreReading(input,saved){
  if(saved&&Number.isFinite(saved.mm))put(input,saved.mm);
  else {
    put(input,null);
    if(saved?.text){setEntryUnit(input,saved.unit);input.value=saved.text;}
  }
  validateLength(input);
}
function measuredGap(el){
  const value=inputMm(el);
  if(!Number.isFinite(value)||value<0)throw Error('Enter a distance of zero or more, for example 20 cm or 6 in.');
  return value;
}
function validateLength(el){
  if(!el.matches('input[data-length]'))return;
  const mm=inputMm(el);
  if(el.matches('[data-height-preview]'))showHeightEquivalent(el);
  const error=!el.value.trim()?'':!Number.isFinite(mm)?'Enter a length, for example 150 mm or 5 ft 6 in.':
    el.dataset.minMm!==undefined&&mm<Number(el.dataset.minMm)?'Minimum length: '+measure(Number(el.dataset.minMm)):'';
  el.setCustomValidity(document.documentElement.lang==='hi'?hindi(error):error);
}
// Model and DXF notes are expressed in mm. Translate measurement tokens in generated display text.
function displayMeasures(text){
  if(measureUnit==='mm')return text;
  return text.replace(/(-?\d+(?:\.\d+)?) × (?=-?\d+(?:\.\d+)? mm)/g,(_,n)=>measure(Number(n))+' × ')
    .replace(/(-?\d+(?:\.\d+)?) (calculated )?mm\b/g,(_,n,derived)=>measure(Number(n))+(derived?' calculated':''));
}

// Keep a full keyboard available for signs, fractions and feet + inches.
// A field may use a different tape unit from the drawing. Only the display
// changes on a unit switch. Do not trigger placement, history or auto-fit.
function setEntryUnit(input,unit){
  if(unit)input.dataset.entryUnit=unit;
  else delete input.dataset.entryUnit;
  const picker=unitPickers.get(input);
  if(!picker)return;
  picker.value=fieldUnit(input);
  picker.classList.toggle('mixed-unit',picker.value==='ft-in');
  if(input.placeholder!=='5 ft 6 in')input.dataset.originalHint=input.placeholder;
  const hint=input.dataset.originalHint||'';
  input.placeholder=picker.value==='ft-in'?'5 ft 6 in':hint.replace(unitSuffix,'');
  if(input.hasAttribute('aria-label'))input.setAttribute('aria-label',input.getAttribute('aria-label').replace(unitSuffix,'')+' ('+picker.selectedOptions[0].text+')');
  setKeypad(input);
}
function changeEntryUnit(input,picker){
  const list=input.id==='repeatGaps',blank=!input.value.trim();
  let reading=null;
  try{
    if(!blank){
      reading=list?readRepeats(input):inputMm(input);
      if(!list&&!Number.isFinite(reading))throw Error();
    }
  }catch{
    picker.value=fieldUnit(input);
    const warning='Finish the current measurement before switching units.';
    const previous=input.validity.customError?input.validationMessage:'';
    input.setCustomValidity(document.documentElement.lang==='hi'?hindi(warning):warning);
    input.reportValidity();
    input.setCustomValidity(previous);
    return;
  }
  const direction=directionControls.get(input);
  const sign=direction?.value;
  setEntryUnit(input,picker.value);
  if(list&&reading){
    input.value=reading.map(mm=>formatLength(mm,picker.value,8)).join(', ');
    repeatReadings.set(input,{text:input.value,gaps:reading,unit:picker.value});
  }else put(input,reading);
  if(direction)direction.value=sign;
  validateLength(input);
  if(input.closest('#kForm'))input.dispatchEvent(new Event('point-unit',{bubbles:true}));
  input.dispatchEvent(new Event('entry-unit'));
  input.focus({preventScroll:true});input.select();
}
const entryFields='input[data-length],input.height-mm,#preAlong,#preInset,#wallDistanceValue,#gapMm,#beamGap,#repeatGaps,#tapSizes input:not(#tapDestination),.mark-precise input,.size-fields input,.wall-slots input,.plan-setting input,#edgeDistance';
const unitSuffix=/\s*\((?:mm|cm|m|in|ft|ft\s*[+-]\s*in)\)\s*$/i;
function attachFieldUnit(input){
  const label=input.parentElement;
  if(input.type!=='text'||input.readOnly||input.closest('#placeFields')||input.id==='mm'&&$('wallUnit'))return;
  if(!label?.matches('label,.centre-distance,.plan-setting form'))return;
  const caption=label.firstChild;
  const text=caption?.nodeType===3?caption:caption?.lastChild;
  if(text?.nodeType===3&&unitSuffix.test(englishText(text)))text.data=englishText(text).replace(unitSuffix,'');
  const host=input.id==='inkNumber'?$('inkLabel'):label;
  let picker=unitPickers.get(input);
  if(!picker){
    picker=$('measureUnit').cloneNode(true);
    picker.removeAttribute('id');
    picker.className='field-unit';picker.dataset.guide='';
    // Some native pickers display the new unit on input and commit change later.
    // Convert once, while the old unit still describes the existing number.
    picker.oninput=picker.onchange=e=>{
      e.stopPropagation();
      if(picker.value!==fieldUnit(input))changeEntryUnit(input,picker);
    };
    picker.onclick=e=>e.stopPropagation();
    unitPickers.set(input,picker);
    if(host===label&&label.matches('label'))label.classList.add('unit-label');
    if(label.matches('label')&&input.id)label.htmlFor=input.id;
    setEntryUnit(input,input.dataset.entryUnit);
  }
  if(picker.parentElement!==host){
    if(host.matches('form'))input.after(picker);
    else host.append(picker);
  }
  if(picker.value!==fieldUnit(input))setEntryUnit(input,input.dataset.entryUnit);
  const title=(label.matches('form')?englishText(label.querySelector('label'))||'Minimum finished height':englishText(label)).trim();
  picker.setAttribute('aria-label',document.documentElement.lang==='hi'?'इकाई · '+hindi(title):'Unit · '+title);
}
function attachFieldUnits(node){
  if(node.nodeType===3){
    const input=node.parentElement?.closest('label')?.querySelector(entryFields);
    if(input)attachFieldUnit(input);
  }else if(node.nodeType===1){
    if(node.matches(entryFields))attachFieldUnit(node);
    for(const input of node.querySelectorAll(entryFields))attachFieldUnit(input);
  }
}
const keypadFields='input[data-entry-unit],input[data-min-mm],.height-mm,#nearGap,#farGap,#gapMm,#inkNumber,.direction-select + input[data-length]';
function setKeypad(input){
  if(input?.matches(keypadFields)){
    const full=$('sheet').contains(input)?$('sheet').classList.contains('mixed-entry'):$('fullKeyboard').checked;
    const list=input.id==='repeatGaps'&&!$('equalSpacing').checked;
    input.inputMode=!list&&!full&&['mm','cm','m','in','ft'].includes(fieldUnit(input))?'decimal':'text';
  }
}

// Read every value in the old unit first. Keep the exact mm values in put()'s
// cache, including inactive curve/offset fields, without simulating user edits.
// Reused dialogs can stay mounted across changes to the drawing unit.
function syncDefaultPickers(){
  for(const input of document.querySelectorAll(entryFields)){
    const picker=unitPickers.get(input);
    if(picker&&!input.dataset.entryUnit&&picker.value!==measureUnit)setEntryUnit(input,null);
  }
}
function switchUnits(picker,fields,error){
  const before=unitName();
  const inputs=Array.from(fields);
  const readings=inputs.map(input=>input.value.trim()?inputMm(input):null);
  const invalid=readings.findIndex(n=>n!==null&&!Number.isFinite(n));
  const warning='Finish the current measurement before switching units.';
  if(invalid!==-1){
    picker.value=measureUnit;
    error.textContent=warning;
    const input=inputs[invalid];
    const details=input.closest('details');
    if(details)details.open=true;
    input.focus();
    return false;
  }
  if(englishText(error)===warning)error.textContent='';
  measureUnit=picker.value;
    try{localStorage.setItem('field-measure-unit',measureUnit);}catch{}
  inputs.forEach((input,i)=>{
    setEntryUnit(input,null);
    put(input,readings[i]);
    const text=input.closest('label')?.firstChild;
    if(text?.nodeType===Node.TEXT_NODE)text.textContent=text.textContent.replace('('+before+')','('+unitName()+')');
    setKeypad(input);
    validateLength(input);
  });
  syncDefaultPickers();
  return true;
}

function showHeightEquivalent(input){
  const label=input.closest('label');
  let note=label.nextElementSibling;
  if(!note?.classList.contains('height-equivalent')){
    note=document.createElement('small');
    note.className='height-equivalent';
    label.after(note);
  }
  const mm=inputMm(input);
  note.hidden=!(mm>0);
  note.textContent=mm>0?formatLength(mm,'mm')+'  ·  '+formatLength(mm,'ft-in',2):'';
}

// Reused dialogs must drop the previous object's rules, including on Cancel.
// Native required flags follow the active shape, placement mode and reference.
const measurementGates=new WeakMap();
function resetMeasurementGate(form){
  measurementGates.get(form)?.();
}
function watchMeasurements(form,check){
  resetMeasurementGate(form);
  const submit=form.querySelector(':scope > .bar > button.primary:not([type=button])');
  const next=form.querySelector('.route-next');
  const hint=document.createElement('span');
  hint.className='measurement-needed';
  hint.setAttribute('role','status');
  // The footer stays in view when the phone keyboard covers the next reading.
  const jump=document.createElement('button');
  jump.type='button';
  let target,correct;
  jump.onclick=()=>{
    if(correct){correct();return;}
    if(!target?.isConnected||target.disabled)return;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',inline:'nearest'});
  };
  submit.before(hint);
  const controller=new AbortController();
  const refresh=()=>{
    if(controller.signal.aborted)return;
    const field=[...form.elements].find(el=>el.willValidate&&(
      !el.validity.valid||el.required&&(!el.value.trim()||
        el.matches('input[data-length],.height-mm')&&!Number.isFinite(inputMm(el)))));
    let message='';
    target=field;correct=null;
    if(field?.id==='heightRef'){
      message='Choose the ceiling type';
      target=field.closest('.room-height-fields').querySelector('.quick-choices button');
    }else if(field){
      const label=field.closest('label');
      const name=(label?.querySelector('.reading-label')?.textContent||label?.firstChild?.textContent||field.getAttribute('aria-label')||'Measurement')
        .replace(/\s*\([^()]*\)\s*$/,'').replace(/ · (Required|ज़रूरी)$/,'').trim();
      const missing=!field.value.trim();
      message=document.documentElement.lang==='hi'?hindi(name)+(missing?' भरें':' जाँचें'):(missing?'Enter ':'Check ')+name.toLowerCase();
    }else if(check){
      try{check();}catch(err){message=err.message;correct=err.fixHeight;}
    }
    if(document.documentElement.lang==='hi')message=hindi(message);
    if(correct||(target&&!target.closest('[hidden]')&&target.getClientRects().length)){
      if(jump.textContent!==message)jump.textContent=message;
      if(jump.parentNode!==hint)hint.replaceChildren(jump);
    }else if(jump.parentNode===hint||hint.textContent!==message)hint.textContent=message;
    hint.hidden=!message;
    submit.hidden=submit.disabled=!!message;
    if(next)for(const button of next.querySelectorAll('button'))button.disabled=!!message;
    return !message;
  };
  const options={signal:controller.signal};
  for(const event of ['input','change','click'])form.addEventListener(event,refresh,options);
  form.addEventListener('submit',e=>{
    if(!refresh()){e.preventDefault();e.stopImmediatePropagation();}
  },{...options,capture:true});
  measurementGates.set(form,()=>{
    controller.abort();hint.remove();submit.disabled=submit.hidden=false;
    measurementGates.delete(form);
  });
  refresh();
}

function initMeasurements(){
  try{const saved=localStorage.getItem('field-measure-unit');if(Object.hasOwn(units,saved))measureUnit=saved;}catch{}
  $('measureUnit').value=measureUnit;
  document.addEventListener('input',e=>{if(e.target instanceof HTMLInputElement)validateLength(e.target);},true);
  for(const event of ['pointerdown','focus'])document.addEventListener(event,e=>setKeypad(e.target),true);
}
function restoreDrawingUnit(unit){
  if(!Object.hasOwn(units,unit))throw Error('Invalid drawing unit.');
  measureUnit=unit;
  $('measureUnit').value=unit;
  syncDefaultPickers();
}

export {
  measureUnit,unitName,measure,liveMeasure,measureLabel,fieldUnit,
  tapeUnitKey,savedUnits,saveTapeUnits,restoreUnit,readRepeats,prefilled,
  directionControls,directed,put,inputMm,captureReading,restoreReading,
  measuredGap,validateLength,displayMeasures,setEntryUnit,attachFieldUnit,attachFieldUnits,
  keypadFields,setKeypad,switchUnits,resetMeasurementGate,watchMeasurements,initMeasurements,
  restoreDrawingUnit
};
