// Delivery is a property of one checked room revision. A request grants no access.
import {roomDetails,surveyRevision} from './handoff.js';
import {wallsFor,verticalFields,gapTypes,pipeKinds,roundKinds,fullHeightKinds} from './model.js';

// The editor mirrors the surveyor's readings. Placement controls are separate.
// A round section still has a run length. A round footprint has no second side.
export function linkedSquare(f){
  return !!f?.sameSides&&['Column','AC'].includes(f.kind)&&f.shape!=='round'&&f.width===f.span;
}
export function objectReadings(f,{full=f.fitWall,more=false,from=f.heightReading?.from??'slab',
  roundDuct=f.kind==='Duct'&&f.section==='round',linked=!!f.roomLevel,square=linkedSquare(f)}={}){
  const {kind}=f;
  if(kind==='WallFace')return ['end0','end1','end2','end3'];
  if(gapTypes.has(kind))return ['pSpan',...verticalFields(kind).map(([key])=>'p_'+key)];
  const round=roundKinds.has(kind)||kind==='Column'&&f.shape==='round';
  const ids=['pWidth'];
  const showLength=!round&&(more||!full&&!square);
  if(showLength&&kind!=='Beam')ids.push('pSpan');
  if(kind==='Beam'){
    ids.push(from==='slab'?'p_drop':'levelMm');
    if(showLength)ids.push('pSpan');
  }
  for(const [k] of verticalFields(kind)){
    if(k==='height'&&fullHeightKinds.has(kind)&&linked)continue;
    if(k==='depth'&&roundDuct)continue;
    if(k==='drop'){
      if(kind!=='Beam'&&!linked)ids.push(pipeKinds.has(kind)||from==='slab'&&kind!=='AC'?'p_drop':'levelMm');
      continue;
    }
    if(k==='underside'&&(from==='floor'||f.heightReading?.from==='floor'))continue;
    if(k==='height'||k==='depth'&&kind==='Duct'||f[k]!=null)ids.push('p_'+k);
  }
  return ids;
}

export function requestedReview(actions,id){
  const details=roomDetails(actions),request=details.designerRequest;
  if(!id||request?.room!==id||!details.confirmed||request.check!==details.confirmed)return false;
  const walls=wallsFor(actions.filter(a=>a.type==='wall'));
  return walls.length>0&&details.confirmed===surveyRevision(walls,actions.filter(a=>a.type==='feature'),details);
}

export function deliveryState(local,remote){
  if(!local||local.pending)return 'pending';
  if(!remote||remote.id!==local.id)return 'unavailable';
  if(remote.revision!==local.revision||remote.mutation!==local.mutation)return 'changed';
  if(remote.designer)return 'assigned';
  return remote.requested==='true'||remote.requested===true?'requested':'unassigned';
}

export function cadName(room,draft,view){
  return room.replace(/[^\p{L}\p{N} ._-]/gu,'_')+(draft?' - DRAFT':'')+' - '+(view||'measured')+'.dxf';
}

// A required check can also belong to a measurement or placement filter.
export function checkMatches(item,filter,section){
  if(!filter||filter===section)return true;
  if(filter==='blocking')return !!item.blocking;
  const category=item.field==='approximate'?'estimates':
    ['offset','position'].includes(item.field)?'placement':'measurements';
  return category===filter;
}

export function siteIdentity(details,floorLabel){
  const {siteClient,site,siteFloor}=details;
  const floor=String(siteFloor??'').trim();
  const described=/floor|मंज़िल|मंजिल/i.test(floor);
  return [siteClient,site,described?floor:floor&&floorLabel+' '+floor].filter(Boolean).join(' · ');
}

// Local JSON can contain an approved layout plus the measured room. Keep
// this independent of the per-document cloud quota and limit both paths.
export function checkBackupSize(bytes){
  if(bytes>8_000_000)throw Error('Room backup exceeds 8 MB. Save the measured room separately. Your work is still on this device.');
}

// A partially entered point lives outside confirmed measurements and exports.
// A stale tab may neither overwrite nor remove a newer partial reading.
export function pointWork(store,key){
  const name=key+':ept-work';
  let raw=store.getItem(name);
  return {
    read(){return raw&&JSON.parse(raw);},
    current(){return store.getItem(name)===raw;},
    write(data){
      if(!this.current())throw Error('Room changed. Reopen the room.');
      const next=data?JSON.stringify(data):null;
      if(next===raw)return;
      if(next)store.setItem(name,next);else store.removeItem(name);
      raw=next;
    }
  };
}
