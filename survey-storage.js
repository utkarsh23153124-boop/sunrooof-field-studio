// Legacy surveys stored an action array. Newer surveys store actions plus undo snapshots.
import {validateKitchen} from './kitchen.js';
import {syncRoomLevels,slabAreas,roomHeight,rebuildRoutes,checkDistance,wallsFor, addFeature} from './model.js';

function validateActions(actions) {
  if (!Array.isArray(actions) || actions.some(a => !a || !['wall', 'feature', 'survey'].includes(a.type))) {
    throw Error('Invalid survey actions.');
  }
  const details=actions.filter(a=>a.type==='survey');
  if(details.length>1 || details.some(d=>typeof d.site!=='string'|| d.site.length>100 ||
      /[\x00-\x1f]/.test(d.site) || (d.slab!=null && !(Number.isFinite(d.slab)&&d.slab>0))))
    throw Error('Invalid site name or floor-to-slab height.');
  const survey=details[0];
  validateDetails(survey);
  validateKitchen(survey);
  for(const a of actions)if(a.destination!=null&&(a.kind!=='Door'||typeof a.destination!=='string'||a.destination.length>48||/[\x00-\x1f]/.test(a.destination)))
    throw Error('Check the door destination.');
  if(survey?.approved!=null){
    const {wall,along,inset,file}=survey.approved;
    if(!Number.isInteger(wall)||wall<0||![along,inset].every(n=>Number.isFinite(n)&&n>=0)
      ||file?.format!=='sunrooof-pre-post-v1'||file.units!=='mm'||!Array.isArray(file.rooms)||file.rooms.length!==1
      ||typeof file.rooms[0]?.name!=='string'||!file.approval?.reference||typeof file.approval.reference!=='string'
      ||typeof file.approval.recordedBy!=='string'||JSON.stringify(survey.approved).length>500000)
      throw Error('Check the approved layout and its reference wall.');
  }
  if(survey?.surveyNotes!=null){
    if(typeof survey.surveyNotes!=='string'||survey.surveyNotes.length>2000)throw Error('Invalid legacy notes.');
    const old=survey.surveyNotes.trim();
    if(old && typeof (survey.notes??'')==='string' && !survey.notes?.includes(old))
      survey.notes=[survey.notes,old].filter(Boolean).join('\n');
    delete survey.surveyNotes;
  }
  if(details[0]?.notes!=null&&(typeof details[0].notes!=='string'||details[0].notes.length>4096))throw Error('Invalid site notes.');
  for(const a of actions){
    if(a.type==='feature' && (!Number.isInteger(a.wall) || (a.name!=null &&
       (typeof a.name!=='string'||a.name.length>48||/[\x00-\x1f]/.test(a.name))))) throw Error('Invalid site object.');
    if(a.type==='wall'&&a.siteLength!=null&&(!Number.isFinite(a.siteLength)||a.siteLength<=0))throw Error('Invalid site length.');
    if(a.type==='wall'&&a.parts!=null&&(!Array.isArray(a.parts)||a.parts.length!==2||
      !a.parts.every(v=>Number.isFinite(v)&&v>0)||![1,-1].includes(a.operator)||
      Math.abs(a.parts[0]+a.parts[1]*a.operator-a.length)>.00001))throw Error('Check the wall measurements.');
    if(a.type==='wall' && (!Number.isFinite(a.angle)||!Number.isFinite(a.rise)||!(Number.isFinite(a.length)&&a.length>0)))
      throw Error('Invalid wall measurement.');
  }
  const walls = wallsFor(actions.filter(a => a.type === 'wall'));
  if(details[0]?.scope!=null&&!['room','wall','passage','fragment'].includes(details[0].scope))throw Error('Unknown survey area.');
  if(details[0]?.openSide!=null&&typeof details[0].openSide!=='boolean')throw Error('Invalid open side setting.');
  if(details[0]?.passageWidth!=null&&!(Number.isFinite(details[0].passageWidth)&&details[0].passageWidth>0))throw Error('Invalid passage width.');
  if(details[0]?.checks!=null){
    if(!Array.isArray(details[0].checks))throw Error('Invalid corner checks.');
    for(const c of details[0].checks)checkDistance(walls,c);
  }
  const objects=actions.filter(a=>a.type==='feature');
  syncRoomLevels(walls,objects,survey);
  const rebuilt=rebuildRoutes(objects,walls);
  slabAreas(rebuilt);
  const features = [];
  for (const feature of rebuilt) {
    if(feature.route)Object.assign(actions.find(a=>a.type==='feature'&&a.uid===feature.uid),feature);
    addFeature(walls, features, feature);
    features.push(feature);
  }
}

export function decodeDraft(raw) {
  const saved = raw === null ? [] : JSON.parse(raw);
  const legacy = Array.isArray(saved);
  const actions = legacy ? saved : saved?.actions;
  validateActions(actions);
  const history = legacy
    ? actions.slice(-12).map((_, i, tail) => structuredClone(actions.slice(0, actions.length - tail.length + i)))
    : saved.history;
  if (!Array.isArray(history)) throw Error('Invalid undo history.');
  // Keep a usable current drawing even if an old undo snapshot is damaged.
  const usable = history.slice(-100).filter(snapshot => {
    try { validateActions(snapshot); return true; } catch { return false; }
  });
  return {actions, history: usable};
}

// Allocate distinct display names without changing existing room IDs or files.
export function roomNames(rooms){
  const canonical=name=>name.trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase();
  const reserved=new Set(rooms.map(r=>canonical(r.name))),seen=new Set(),counts=new Map();
  return rooms.map(({name})=>{
    const base=canonical(name);
    if(!seen.has(base)){seen.add(base);return name;}
    let count=counts.get(base)||1,candidate;
    do{
      const suffix=' ('+(++count)+')';
      const stem=name.trim().slice(0,64-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
      candidate=stem+suffix;
    }while(reserved.has(canonical(candidate)));
    counts.set(base,count);
    reserved.add(canonical(candidate));
    return candidate;
  });
}
export function readRooms(raw, firstKey) {
  if (raw === null) return {rooms: [{key: firstKey, name: 'Room 1'}], current: firstKey};
  const index = JSON.parse(raw);
  if (!Array.isArray(index?.rooms) || !index.rooms.length ||
      index.rooms.some(r => !r || typeof r.name !== 'string' ||
        !(r.key === firstKey || /^field-room-[a-zA-Z0-9-]+$/.test(r.key))) ||
      new Set(index.rooms.map(r => r.key)).size !== index.rooms.length) {
    throw Error('Unreadable room list.');
  }
  const active=index.rooms.filter(r=>!r.deletedAt);
  if(!active.length||index.rooms.some(r=>r.deletedAt!=null&&(!Number.isSafeInteger(r.deletedAt)||r.deletedAt<=0)))
    throw Error('Unreadable room list.');
  const current=active.some(r=>r.key===index.current)?index.current:active[0].key;
  return {rooms: index.rooms, current};
}

// A front view is measured from the marked start of a straight wall and the floor.
// It is deliberately separate from the plan footprints used by the planner.
export function validateElevation(view){
  const validLabel=s=>typeof s==='string'&&s.trim()&&s.length<=60&&!/[\x00-\x1f]/.test(s);
  if(!view||(view.datum!=null&&!['raw','finished'].includes(view.datum))||
     (view.pending!=null&&(typeof view.pending!=='string'||view.pending.length>300||/[\x00-\x1f]/.test(view.pending)))||
     !Number.isInteger(view.wall)||view.wall<0||
     ![view.height,view.length].every(x=>Number.isFinite(x)&&x>0)||
     !Array.isArray(view.items)||view.items.length>300)throw Error('Check the wall and its measured height.');
  for(const f of view.items){
    if(!f||!validLabel(f.label)||!['box','run'].includes(f.shape)||
      ![f.left,f.bottom,f.width,f.height].every(n=>Number.isFinite(n)&&n>=0))
      throw Error('Enter the name and all front view measurements.');
    const run=f.shape==='run';
    if(run?f.left===f.width&&f.bottom===f.height:!f.width||!f.height)
      throw Error(run?'Choose two different ends.':'Width and height must be positive.');
    if(Math.max(f.left,run?f.width:f.left+f.width)>view.length+1e-6||
       Math.max(f.bottom,run?f.height:f.bottom+f.height)>view.height+1e-6)
      throw Error('This item extends beyond the measured wall.');
  }
  return view;
}

function validateDetails(s){
  for(const field of ['siteClient','siteFloor']){
    if(s?.[field]!=null&&(typeof s[field]!=='string'||s[field].length>100||/[\x00-\x1f]/.test(s[field])))
      throw Error('Check the client or floor name.');
  }
  if(s?.marks!=null&&(!Array.isArray(s.marks)||s.marks.length>500||s.marks.some(p=>
    !p||![p.x,p.y].every(n=>Number.isFinite(n)&&Math.abs(n)<1e8)||typeof p.label!=='string'||p.label.length>80)))
    throw Error('Check the saved site marks.');
  if(s?.overhead!=null&&(s.slab!=null||!roomHeight(s)))
    throw Error('Check the room height and its reference.');
  if(s?.elevations!=null){
    if(!Array.isArray(s.elevations)||s.elevations.length>100)throw Error('Check the wall views.');
    const ids=s.elevations.map(v=>validateElevation(v).wall);
    if(new Set(ids).size!==ids.length)throw Error('Duplicate wall front view.');
  }
  if(s?.confirmed!=null&&typeof s.confirmed!=='string')throw Error('Check the survey review.');
  if(s?.connections!=null&&(!Array.isArray(s.connections)||s.connections.some(c=>
    !c||typeof c.room!=='string'||!c.room.trim()||c.room.length>64||/[\x00-\x1f]/.test(c.room)||
    !Number.isInteger(c.wall)||c.wall<0||!Number.isFinite(c.length)||c.length<=0||
    typeof c.openings!=='string'||typeof c.id!=='string'||!/^[a-f0-9]{32}$/.test(c.id))))throw Error('Check the shared walls.');
}
