// Legacy surveys stored an action array. Newer surveys store actions plus undo snapshots.
import {wallsFor, addFeature} from './model.js';

function validateActions(actions) {
  if (!Array.isArray(actions) || actions.some(a => !a || !['wall', 'feature'].includes(a.type))) {
    throw Error('Invalid survey actions.');
  }
  const walls = wallsFor(actions.filter(a => a.type === 'wall'));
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
