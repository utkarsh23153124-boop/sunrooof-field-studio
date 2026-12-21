import {outerOf} from './engine.js';
import {manualRoomGeometry} from './manual-room.js';

export const HANDOFF_FORMAT = 'sunrooof-pre-post-v1';
export const HANDOFF_STORAGE = 'sunrooof-local-handoffs-v1';
const finite = n => typeof n === 'number' && Number.isFinite(n);
const clean = (v, max=300) => String(v ?? '').slice(0,max);

// `entries` are the actual selected layouts, not a new recommendation request.
export function createHandoff({entries, catalog, client='', version='', approvalReference='', approvedBy='', sourceName='', id=globalThis.crypto.randomUUID()}) {
  if(!approvalReference.trim() || !approvedBy.trim()) throw Error('Enter who recorded approval and its evidence/reference.');
  if(!entries?.length) throw Error('Select a layout before handoff.');
  const groups = new Map();
  for(const [i,{snap, choice}] of entries.entries()) {
    if(!choice?.lay?.units?.length) throw Error(`Area ${i+1}: select a non-empty layout first.`);
    if(choice.issues?.length) throw Error(`Area ${i+1}: resolve planner checks before handoff: ${choice.issues.join(' ')}`);
    const manual=snap.manualRoom, area=snap.marks?.area;
    if(manual&&!area) throw Error(`Area ${i+1}: place the selected layout in the room first.`);
    const frame=manual?'room':snap.marks?'marked-area':'room';
    const groupId=manual?`page-${manual.page||snap.page||1}`:`area-${i+1}`;
    const size=manual?{width:manual.L,length:manual.W}:{width:choice.room.L,length:choice.room.W};
    // Manual room drawings use fixed 10 mm/pixel and a known architectural margin.
    const geometry=manual?manualRoomGeometry(manual):null;
    const offset=manual?{x:(area.x-geometry.bounds.x)*geometry.scale,y:(area.y-geometry.bounds.y)*geometry.scale}:{x:0,y:0};
    const room=groups.get(groupId)||{id:groupId,name:clean(manual?.name||snap.site||`Area ${i+1}`),frame,...size,units:[],obstacles:[],areas:[]};
    const areaId=groupId+'-area-'+(i+1);
    room.areas.push({areaId,name:clean(snap.site||`Area ${i+1}`),page:snap.page||1,offset,sourceBounds:area?structuredClone(area):null,sourceScale:snap.areaScale??null,selectedKey:choice.key||null});
    for(const u of choice.lay.units){
      const family=catalog.designs.find(d=>d.sizes.some(s=>s.code===u.code));
      const sizeDef=family?.sizes.find(s=>s.code===u.code);
      const finish=choice.colour?.code||snap.colour?.[family?.code]||family?.colours[0]?.code;
      if(!sizeDef||!family.colours.some(c=>c.code===finish))throw Error('Unknown catalogue product or finish.');
      const outer=outerOf(sizeDef,finish), w=u.rotated?outer.rowsSide:outer.colsSide,h=u.rotated?outer.colsSide:outer.rowsSide;
      if(Math.abs(w-u.w)>.01||Math.abs(h-u.h)>.01)throw Error(`Catalogue dimensions changed for ${u.code}; review before handoff.`);
      room.units.push({areaId,id:`${groupId}-unit-${room.units.length+1}`,code:u.code,family:family.code,design:family.name,finish,finishName:family.colours.find(c=>c.code===finish).name,cols:sizeDef.cols,rows:sizeDef.rows,consoles:sizeDef.consoles,rotated:!!u.rotated,x:u.x+offset.x,y:u.y+offset.y,w,h,referenceDrop:family.installationDrop??null,area:clean(snap.site||`Area ${i+1}`)});
    }
    for(const o of choice.cols||snap.cols||[])room.obstacles.push({kind:clean(o.kind,40),shape:clean(o.shape||'rect',20),x:o.x+offset.x,y:o.y+offset.y,w:o.w,h:o.h,sourceElevation:finite(o.elevation)?o.elevation:null});
    groups.set(groupId,room);
  }
  const handoff={format:HANDOFF_FORMAT,id,createdAt:new Date().toISOString(),units:'mm',catalogRevision:catalog.geometryRevision,client:clean(client),version:clean(version),sourceName:clean(sourceName),approval:{reference:clean(approvalReference),recordedBy:clean(approvedBy),status:'user-recorded'},rooms:[...groups.values()]};
  validateHandoff(handoff,catalog);return handoff;
}

export function validateHandoff(h,catalog){
  if(!h||h.format!==HANDOFF_FORMAT||h.units!=='mm'||typeof h.id!=='string'||!h.id||h.id.length>100||!h.approval?.reference?.trim()||!h.approval?.recordedBy?.trim())throw Error('Invalid handoff format or missing recorded approval reference.');
  if(typeof h.client!=='string'||typeof h.version!=='string'||typeof h.createdAt!=='string'||!Array.isArray(h.rooms)||!h.rooms.length||h.rooms.length>100)throw Error('Invalid handoff metadata or rooms.');
  const ids=new Set();
  for(const r of h.rooms){
    if(typeof r.id!=='string'||ids.has(r.id)||typeof r.name!=='string'||!['room','marked-area'].includes(r.frame)||![r.width,r.length].every(n=>finite(n)&&n>=100&&n<=50000)||!Array.isArray(r.units)||!r.units.length||r.units.length>200)throw Error('Invalid room geometry in handoff.');
    ids.add(r.id);const uids=new Set();
    for(const u of r.units){
      const d=catalog.designs.find(d=>d.code===u.family),s=d?.sizes.find(s=>s.code===u.code);
      if(!s||!d.colours.some(c=>c.code===u.finish)||typeof u.id!=='string'||uids.has(u.id)||typeof u.rotated!=='boolean'||![u.x,u.y,u.w,u.h].every(finite)||u.x<0||u.y<0||u.w<=0||u.h<=0||u.x+u.w>r.width+.01||u.y+u.h>r.length+.01)throw Error('Invalid product, finish or placement in handoff.');
      const o=outerOf(s,u.finish);
      if(Math.abs(u.w-(u.rotated?o.rowsSide:o.colsSide))>.01||Math.abs(u.h-(u.rotated?o.colsSide:o.rowsSide))>.01||u.cols!==s.cols||u.rows!==s.rows||u.consoles!==s.consoles)throw Error('Handoff product differs from the current catalogue. Review its source revision.');
      uids.add(u.id);
    }
    if(!Array.isArray(r.obstacles)||r.obstacles.length>500||r.obstacles.some(o=>![o.x,o.y,o.w,o.h].every(finite)||o.w<0||o.h<0))throw Error('Invalid obstacle geometry.');
  }
  return structuredClone(h);
}
