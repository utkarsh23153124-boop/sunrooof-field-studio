import {distance, featureName, origin, verticalFields} from './model.js';
import {decodeDraft} from './survey-storage.js';

export function roomDetails(actions) {
  return actions.find(a=>a.type==='survey') || {type:'survey',site:'',slab:null};
}

export function reviewRoom(walls, objects, details) {
  const items=[];
  if(!walls.length) items.push({text:'Draw the room boundary.',target:'walls'});
  else if(distance(walls.at(-1).end,origin)>1e-6) items.push({text:'Room boundary is open.',target:'walls'});
  if(details.slab==null) items.push({text:'Floor-to-slab height is unmeasured.',target:'details'});
  if(walls.some(w=>w.rise)) items.push({text:'Check curved walls against the site sketch.',target:'walls'});
  for(const [index,f] of objects.entries()) {
    const missing=verticalFields(f.kind).filter(([k])=>f[k]==null).map(([,label])=>label.toLowerCase());
    if(f.positionSource==='placed on plan' || !f.positionSource) missing.push('measured position');
    if(f.fitWall && !f.clearanceMeasured) missing.push('measured wall offset');
    if(missing.length) items.push({text:featureName(f)+' on W'+(f.wall+1)+' — check '+missing.join(', ')+'.',target:'object',index});
  }
  return items;
}

export function roomFile(roomName, actions) {
  return JSON.stringify({format:'sunrooof-field-room',version:1,units:'mm',roomName,actions},null,2);
}

export function openRoomFile(text) {
  const file=JSON.parse(text);
  if(file?.format!=='sunrooof-field-room'||file.version!==1||file.units!=='mm')
    throw Error('Choose a Field Studio room file in millimetres.');
  if(typeof file.roomName!=='string'||!file.roomName.trim()||file.roomName.length>64||/[\u0000-\u001f]/.test(file.roomName))
    throw Error('The room file has an invalid name.');
  if(!Array.isArray(file.actions)||file.actions.length>2000)throw Error('Invalid room data or more than 2,000 entries.');
  const {actions}=decodeDraft(JSON.stringify({actions:file.actions,history:[]}));
  return {name:file.roomName.trim(), actions};
}
