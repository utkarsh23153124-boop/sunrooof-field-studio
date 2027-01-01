// Apply tape readings from either editor without changing the drawing's datum.
import {roundKinds} from './model.js';
import {pipeKinds} from './measurements.js';

export function storedHeight(f){
  if(f?.heightReading)return f.heightReading;
  if(f?.drop!=null)return {from:'slab',mm:f.drop};
  if(f?.underside!=null)return {from:'floor',mm:f.underside};
  return null;
}

export function keepFixtureCentre(f,original){
  if(!original||!roundKinds.has(f.kind)||original.wall!==f.wall||original.side!==f.side)return;
  const shift=(original.width-f.width)/2;
  if(Math.abs(f.run-original.run)<0.001)f.run=original.run+shift;
  if(Math.abs(f.gap-original.gap)<0.001)f.gap=original.gap+shift;
}
export function reconcileHeightEdit(next,old){
  if(old?.localSlab!=null&&!Object.hasOwn(next,'localSlab'))next.localSlab=old.localSlab;
  if(old?.slabArea&&old.localSlab===next.localSlab)next.slabArea=old.slabArea;
  if(old?.roomLevel&&next.kind===old.kind&&old.roomLevel!=='full'&&(next.drop??null)===(old.drop??null))next.roomLevel=old.roomLevel;
  if(!old?.heightReading)return;
  if((next.drop??null)!==(old.drop??null))next.heightReading=next.drop==null?null:{from:'slab',mm:next.drop};
  else if(old.heightReading.from==='floor'&&['Beam','Girder'].includes(next.kind)&&(next.underside??null)!==(old.underside??null)){
    next.heightReading=next.underside==null?null:{from:'floor',mm:next.underside};
  }
}
export function applyHeight(f,reading){
  const next={...f,heightReading:reading,drop:reading?.from==='slab'?reading.mm:null};
  delete next.roomLevel;
  if(pipeKinds.has(f.kind)&&reading)delete next.underside;
  if(['Beam','Girder'].includes(f.kind)&&reading?.from==='floor')next.underside=reading.mm;
  else if(f.heightReading?.from==='floor'&&f.underside===f.heightReading.mm)next.underside=null;
  return next;
}
