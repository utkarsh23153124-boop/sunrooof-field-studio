// Tape and height rules shared by survey editors. No UI or storage dependencies.
const positive=n=>Number.isFinite(n)&&n>0;

// A ceiling or shed reading cannot substitute for a structural slab in drop calculations.
export const heightReferences=Object.freeze({slab:'Slab',ceiling:'False ceiling',shed:'Tin shed'});
export function roomHeight(details){
  if(Number.isFinite(details?.slab)&&details.slab>0)return {ref:'slab',mm:details.slab};
  const h=details?.overhead;
  return h&&['ceiling','shed'].includes(h.ref)&&Number.isFinite(h.mm)&&h.mm>0?h:null;
}
export function measuredHeight(ref,mm){
  if(!Object.hasOwn(heightReferences,ref)||!Number.isFinite(mm)||mm<=0)
    throw Error('Choose what you measured to and enter a room height above zero.');
  return ref==='slab'?{slab:mm,overhead:null}:{slab:null,overhead:{ref,mm}};
}

export const pipeKinds = new Set(['Pipe','WaterPipe','FirePipe','Conduit','ACPipe','PlumbingPipe']);

// Conversion happens at the survey UI boundary. Geometry and room files use mm.
export const units={mm:1,cm:10,m:1000,in:25.4,ft:304.8,'ft-in':304.8};
const quantity=String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d*)?|\.\d+)`;
const feetInches=new RegExp('^('+quantity+')\\s*(?:feet|foot|ft|\')\\s*(?:-\\s*)?('+quantity+')\\s*(?:inches|inch|in|")?$','i');
const single=new RegExp('^('+quantity+')\\s*(mm|cm|m|inches|inch|in|"|feet|foot|ft|\')?$','i');
function amount(s){
  if(!s.includes('/'))return Number(s);
  const [whole,fraction]=s.split(/\s+/);
  const [n,d]=(fraction??whole).split('/').map(Number);
  return (fraction?Number(whole):0)+n/d;
}
export function parseLength(input,unit='mm'){
  let s=String(input).trim().toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406))
    .replace(/मिमी|मिल[िी]\s*मीटर/g,'mm').replace(/सेंट[िी]\s*मीटर|सेमी/g,'cm').replace(/मीटर/g,'m')
    .replace(/[फफ़]़?(?:ीट|ुट)/g,'ft').replace(/इंच/g,'in').replace(/[′’‘]/g,"'").replace(/[″”“]|''/g,'"').replace(/−/g,'-');
  const fractions={'½':'1/2','¼':'1/4','¾':'3/4','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'};
  s=s.replace(/[½¼¾⅛⅜⅝⅞]/g,c=>' '+fractions[c]).trim();
  const sign=s[0]==='-'?-1:1;
  if(/^[+-]/.test(s))s=s.slice(1).trim();
  const mixed=feetInches.exec(s),v=single.exec(s);
  let mm=NaN;
  if(mixed)mm=amount(mixed[1])*units.ft+amount(mixed[2])*units.in;
  else if(v){
    let u=v[2]||unit;
    if(['feet','foot',"'"].includes(u))u='ft';
    if(['inches','inch','"'].includes(u))u='in';
    mm=amount(v[1])*units[u];
  }
  if(!Number.isFinite(mm))throw Error('Enter a length such as 150 mm, 20 cm or 5′ 6 1/2″.');
  return sign*Number(mm.toPrecision(15));
}
// Compact edit fields should agree to 0.001 mm even when the tape is in metres.
// Display precision is independent of the exact value cached for untouched inputs.
export function tapeDigits(unit){
  return 3+Math.ceil(Math.log10(unit==='ft-in'?units.in:units[unit]));
}
export function formatLength(mm,unit='mm',digits=3){
  if(!Number.isFinite(mm))return '';
  const trim=n=>Number(n.toFixed(digits));
  if(unit==='ft-in'){
    const inches=trim(Math.abs(mm)/units.in);
    const feet=Math.floor(inches/12);
    return (mm<0?'−':'')+feet+'′ '+trim(inches-feet*12)+'″';
  }
  return trim(mm/units[unit])+' '+unit;
}

export function clearanceMm(text,unit='mm'){
  const value=parseLength(text,unit);
  if(value<0)throw Error('Enter a distance of zero or more.');
  return value;
}

// Site tapes stop at the first outside edge. Files, clearances and 3D retain
// their established underside reference. Convert only at the editor boundary.
export function toBottomMm(kind,ref,gap,diameter){
  if(!pipeKinds.has(kind)||ref==='floor')return gap;
  return positive(diameter)&&Number.isFinite(gap)&&gap>=0?gap+diameter:NaN;
}
export function toFirstEdgeMm(kind,ref,bottom,diameter){
  if(!pipeKinds.has(kind)||ref==='floor'||bottom==null)return bottom;
  if(!positive(diameter))return null;
  const gap=bottom-diameter;
  return Math.abs(gap)<1e-6?0:gap;
}

// Sill is the CAD coordinate. A top-referenced window was taped from the
// overhead surface, so retain that gap through a correction to the same surface.
export function windowAfterHeightChange(f,before,after){
  if(f.kind!=='Window'||!f.sillReference||before?.ref===after?.ref&&before?.mm===after?.mm)return f;
  if(!before||before.ref!==f.sillReference||after?.ref!==before.ref||
      !Number.isFinite(f.sill)||!positive(f.height)){
    // A different surface is not the original datum. Keep the old floor
    // coordinate for review instead of reinterpreting it as a new top offset.
    const next={...f,approximate:true};
    delete next.sillReference;
    return next;
  }
  const gap=before.mm-f.height-f.sill;
  if(gap< -1e-6||after.mm+1e-6<f.height+gap)
    throw Error('The window and its top gap do not fit. Check the window or room height.');
  return {...f,sill:windowSill(after.mm,f.height,Math.max(0,gap))};
}
export function windowSill(slab,height,topGap){
  if(!positive(slab)||!positive(height)||!Number.isFinite(topGap)||topGap<0||height+topGap>slab+1e-6)
    throw Error('Check the window height and the gap above it.');
  return Math.max(0,slab-height-topGap);
}
