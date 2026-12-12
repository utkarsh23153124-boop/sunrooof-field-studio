import {checkDistance,beamLevel,distance, featureName, origin, verticalFields} from './model.js';
import {decodeDraft} from './survey-storage.js';

export function roomDetails(actions) {
  return actions.find(a=>a.type==='survey') || {type:'survey',site:'',slab:null};
}

export function reviewRoom(walls, objects, details) {
  const items=[];
  if(!walls.length) items.push({text:'Draw the room boundary.',target:'walls'});
  else if(distance(walls.at(-1).end,origin)>1e-6) items.push({text:'Room boundary is open.',target:'walls'});
  if(walls.some(w=>w.approximate))items.push({text:'Confirm approximate wall measurements.',target:'walls'});
  if(details.slab==null) items.push({text:'Floor-to-slab height is unmeasured.',target:'details'});
  if(walls.some(w=>w.rise)) items.push({text:'Check curved walls against the site sketch.',target:'walls'});
  for(const [index,check] of (details.checks||[]).entries()){
    const result=checkDistance(walls,check);
    if(result.difference)items.push({text:result.text,target:'check',index});
  }
  for(const [index,f] of objects.entries()) {
    const missing=verticalFields(f.kind).filter(([k])=>!['underside','upperLevel','localSlab'].includes(k)&&f[k]==null).map(([,label])=>label.toLowerCase());
    if(f.pointOnly)missing.push('fixture diameter');
    if(f.approximate)missing.push('approximate dimensions');
    if(f.positionSource==='placed on plan' || !f.positionSource) missing.push('measured position');
    if(f.fitWall && !f.clearanceMeasured) missing.push('measured wall offset');
    const level=beamLevel(f,details.slab);
    if(level && (level.calculated<0 || Math.abs(level.difference||0)>=0.005))
      items.push({text:featureName(f)+' · floor to underside calculates to '+Number(level.calculated.toFixed(2))+' mm'+(level.difference!=null?', measured '+f.underside+' mm (difference '+Number(level.difference.toFixed(2))+' mm).':'. Check slab height and drop.'),target:'object',index});
    if(missing.length) items.push({text:featureName(f)+' on W'+(f.wall+1)+' — check '+missing.join(', ')+'.',target:'object',index});
  }
  return items;
}

export function roomFile(roomName, actions) {
  // Older editors render every obstacle as a simple footprint and discard
  // independent check readings. Only use the older format for compatible rooms.
  const enhanced=actions.some(a=>a.outline || a.curveMethod || a.checks?.length ||
    a.offsetX!=null || a.underside!=null || a.localSlab!=null);
  return JSON.stringify({format:'sunrooof-field-room',version:actions.some(a=>a.outline?.some(p=>p.rise)||a.kind==='WallFace'||a.pointOnly||a.approximate||a.freeRun||a.upperLevel!=null)?3:enhanced?2:1,units:'mm',roomName,actions},null,2);
}

export function openRoomFile(text) {
  const file=JSON.parse(text);
  if(file?.format!=='sunrooof-field-room'||![1,2,3].includes(file.version)||file.units!=='mm')
    throw Error('Choose a Field Studio room file in millimetres.');
  if(typeof file.roomName!=='string'||!file.roomName.trim()||file.roomName.length>64||/[\u0000-\u001f]/.test(file.roomName))
    throw Error('The room file has an invalid name.');
  if(!Array.isArray(file.actions)||file.actions.length>2000)throw Error('Invalid room data or more than 2,000 entries.');
  const {actions}=decodeDraft(JSON.stringify({actions:file.actions,history:[]}));
  return {name:file.roomName.trim(), actions};
}
