// A removed room keeps its storage key, undo history and media references.
// Only the device's active list changes. Cloud permissions are independent.
export const activeRooms=index=>index.rooms.filter(room=>!room.deletedAt);

export function removeFromList(index,id,fallback,now=Date.now()){
  const row=index.rooms.find(r=>r.key===id&&!r.deletedAt);
  if(!row)throw Error('Room list changed. Open Rooms again.');
  row.deletedAt=now;
  const active=activeRooms(index);
  if(!active.length){
    if(index.rooms.some(r=>r.key===fallback.key))throw Error('Room name already used.');
    index.rooms.push(fallback);
  }
  if(index.current===id)index.current=active[0]?.key??fallback.key;
}

export function restoreToList(index,id){
  const row=index.rooms.find(r=>r.key===id&&r.deletedAt);
  if(!row)throw Error('Room list changed. Open Rooms again.');
  delete row.deletedAt;
}

export function checkedRoomName(rooms,id,value){
  const name=value.trim();
  if(!name||name.length>64||/[\x00-\x1f]/.test(name))throw Error('Enter a room name.');
  const normalized=v=>v.trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase();
  if(rooms.some(r=>r.key!==id&&!r.deletedAt&&normalized(r.name)===normalized(name)))
    throw Error('Room name already used.');
  return name;
}

export function copyMeasurements(actions){
  // Independent room. Old approvals, shared-wall relationships and requests
  // belong to the original, even when every dimension happens to match.
  const copy=structuredClone(actions);
  const details=copy.find(a=>a.type==='survey');
  if(details)for(const field of ['approved','connections','confirmed','designerRequest','curveCheck'])
    delete details[field];
  return copy;
}
