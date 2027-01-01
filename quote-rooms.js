import {decodeDraft} from './survey-storage.js';
import {roomDetails,surveyChecks} from './handoff.js';
import {geometry,wallsFor} from './model.js';
import * as plan from './placement.js';

// Rebuild only the selected layout, never all of a room's alternatives.
export function savedLayout(record,{catalog,rules,engine,validateHandoff,checks=surveyChecks}){
  const post=record?.post;
  if(!post||post.cleared||post.review||post.pendingFit)throw Error('Open Ceiling layout and save a layout first.');
  const {actions}=decodeDraft(JSON.stringify({actions:record.actions,history:[]}));
  const details=roomDetails(actions),steps=actions.filter(a=>a.type==='wall'),objects=actions.filter(a=>a.type==='feature');
  if(checks(wallsFor(steps),objects,details).length)throw Error('Finish the survey checks first.');
  const frame=plan.measuredFrame(steps,objects,details,details.approved?.wall);
  const s=plan.readPostSelection(post,frame,catalog,!!details.approved);
  if(s.stale)throw Error('Open Ceiling layout and check the saved design.');
  frame.regions=s.regions;
  if(s.regions.length>1&&!s.billing)throw Error('Choose how to price the marked areas.');
  let units=s.restore.map(u=>plan.exactProduct(catalog,engine,u,{x:u.x+u.w/2,y:u.y+u.h/2}));
  if(!plan.sameSelection(s.restore,units))throw Error('Check the product size.');
  if(s.mode==='approved'){
    const offset=details.approved,source=validateHandoff(offset.file,catalog).rooms[0];
    if(offset.file.catalogRevision!==catalog.geometryRevision||
      source.areas?.length>1&&source.units.some(u=>!u.areaId&&(!u.area||source.areas.filter(a=>a.name===u.area).length!==1)))
      throw Error('Check the approved design and areas.');
    const match=plan.previewLayouts(frame,catalog,rules,engine,{source,offset,underBeams:s.underBeams,minimum:s.minimum})
      .options.find(o=>o.change==='original'&&!o.crossings.length&&plan.sameSelection(o.units,units));
    if(!match)throw Error('Get approval for the revised layout.');
    units=match.units;
  }
  const issue=plan.placementIssues(frame,units,engine.params(rules))[0]||plan.zoneChecks(frame,units)[0]||
    plan.layoutHeight(frame,units,null,units.map(u=>catalog.designs.find(d=>d.code===u.family).installationDrop),s.minimum).reason;
  if(issue)throw Error(issue);
  if(s.mode==='marked'&&s.billing==='separate')for(const u of units){
    const n=s.regions.findIndex(r=>plan.insideMark(u,r))+1;
    u.areaId='mark-'+n;u.area='Area '+n;
  }
  return {groups:plan.commercialGroups(units),frame,units,scene:()=>geometry(steps,objects,details.slab),site:details.site};
}

export function planTitle(room,groups){
  const portions=new Map();
  for(const u of groups.flat()){
    const label=u.code+' '+u.finish+' · '+u.w+' × '+u.h+' mm';
    portions.set(label,(portions.get(label)||0)+1);
  }
  return room+' · '+[...portions].map(([text,n])=>(n>1?n+' × ':'')+text).join(', ');
}
