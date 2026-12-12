// Legacy surveys stored an action array. Newer surveys store actions plus undo snapshots.
import {checkDistance,wallsFor, addFeature} from './model.js';

function validateActions(actions) {
  if (!Array.isArray(actions) || actions.some(a => !a || !['wall', 'feature', 'survey'].includes(a.type))) {
    throw Error('Invalid survey actions.');
  }
  const details=actions.filter(a=>a.type==='survey');
  if(details.length>1 || details.some(d=>typeof d.site!=='string'|| d.site.length>100 ||
      /[\x00-\x1f]/.test(d.site) || (d.slab!=null && !(Number.isFinite(d.slab)&&d.slab>0))))
    throw Error('Invalid site name or floor-to-slab height.');
  for(const a of actions){
    if(a.type==='feature' && (!Number.isInteger(a.wall) || (a.name!=null &&
       (typeof a.name!=='string'||a.name.length>48||/[\x00-\x1f]/.test(a.name))))) throw Error('Invalid site object.');
    if(a.type==='wall' && (!Number.isFinite(a.angle)||!Number.isFinite(a.rise)||!(Number.isFinite(a.length)&&a.length>0)))
      throw Error('Invalid wall measurement.');
  }
  const walls = wallsFor(actions.filter(a => a.type === 'wall'));
  if(details[0]?.checks!=null){
    if(!Array.isArray(details[0].checks))throw Error('Invalid corner checks.');
    for(const c of details[0].checks)checkDistance(walls,c);
  }
  const features = [];
  for (const feature of actions.filter(a => a.type === 'feature')) {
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
    ? actions.slice(-12).map((_, i, tail) => actions.slice(0, actions.length - tail.length + i))
    : saved.history;
  if (!Array.isArray(history)) throw Error('Invalid undo history.');
  // Keep a usable current drawing even if an old undo snapshot is damaged.
  const usable = history.slice(-12).filter(snapshot => {
    try { validateActions(snapshot); return true; } catch { return false; }
  });
  return {actions, history: usable};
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
  const current = index.rooms.some(r => r.key === index.current) ? index.current : index.rooms[0].key;
  return {rooms: index.rooms, current};
}
