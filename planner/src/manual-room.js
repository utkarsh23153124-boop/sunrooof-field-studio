import {areaFits} from './area-rotation.js';
// Fixed millimetres per drawing pixel keep every area physically unchanged when
// the enclosing room grows. The margin is outside the usable room boundary.
export function manualRoomGeometry({ L, W }) {
  if (![L, W].every(n => Number.isFinite(n) && n >= 100 && n <= 50000)) {
    throw new Error('Enter a room length and width between 100 and 50,000 mm.');
  }
  const scale = 10, margin = 60;
  return { scale, w: L / scale + 2 * margin, h: W / scale + 2 * margin,
    bounds: { x: margin, y: margin, w: L / scale, h: W / scale } };
}

export function manualRoomContains(room, snapshots) {
  const { bounds: b } = manualRoomGeometry(room);
  return snapshots.every(s => {
    const a = s?.marks?.area;
    return !a || areaFits(a,b);
  });
}

// A physical room is a page; each page may contain several Sunrooof areas.
// Legacy projects omit page/name and remain a single Room 1.
export function manualRoomPages(snapshots) {
  const pages = new Map();
  for (const snap of snapshots) {
    if (!snap?.manualRoom) continue;
    const page = snap.manualRoom.page || snap.page || 1;
    if (!pages.has(page)) pages.set(page, {...snap.manualRoom, page, name:snap.manualRoom.name || `Room ${page}`});
  }
  return [...pages.values()].sort((a,b)=>a.page-b.page);
}

export function manualRoomLabel(snap, fallback = 'Area 1') {
  return snap.manualRoom ? `${snap.manualRoom.name || `Room ${snap.manualRoom.page || snap.page || 1}`} · ${snap.site || fallback}` : snap.site || fallback;
}

export function replaceManualRoom(snapshots, room) {
  const page=room.page || 1;
  return snapshots.map(snap => snap.manualRoom && (snap.manualRoom.page || snap.page || 1) === page
    ? {...snap,manualRoom:{...room},page} : snap);
}
