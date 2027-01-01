import {appendKitchenFronts,appendPlanePoints,kitchenChecks,kitchenViews} from './kitchen.js';
import {planeNames} from './plane-points.js';
import {ductClearance} from './guides.js';
import {measuredBeamDrop,sprinklerIssue,headNames,outletIssue,optionalLevel,catalogue,roomHeight,runKinds,footprint,gapTypes,obstacleClearances,checkStraightBoundary,tapeStillFits,bottomHeight,checkDistance,beamLevel,distance, featureName, origin, verticalFields} from './model.js';
import {decodeDraft} from './survey-storage.js';
import {routeHeightGroups,requireSiteMeasurements,pipeHeightIssue,pipeKinds,serviceDiameter} from './model.js';

export function roomDetails(actions) {
  return actions.find(a=>a.type==='survey') || {type:'survey',site:'',slab:null};
}

const mm=n=>Number(n.toFixed(2))+' mm';
export const boundaryKey=walls=>JSON.stringify(walls.map(w=>[w.angle,w.length,w.rise]));
export const crossingKey=(walls,f)=>JSON.stringify([boundaryKey(walls),f.kind,footprint(walls[f.wall],f),f.outline?.map(p=>p.rise),f.shape]);
export function objectWarnings(...args){
  return objectProblems(...args).map(issue=>issue.text);
}
function objectProblems(walls,objects,f,details,fit){
  const warn=(field,text)=>issues.push({field,text});
  const issues=[],slab=f.localSlab??f.upperLevel??details.slab;
  const bottom=bottomHeight(f,details.slab,objects);
  if(fit===undefined && walls[f.wall] && !gapTypes.has(f.kind) && (f.outline||Number.isFinite(f.run)))
    fit=obstacleClearances(walls,objects,f).fit;
  if(fit?.outside)warn('outside',mm(fit.outside)+' outside W'+(fit.beyond+1)+'. Check the side, size and wall gap.');
  if((f.localSlab??f.upperLevel)!=null&&slab<=0)warn(f.localSlab!=null?'localSlab':'upperLevel','Local slab or shed height must be above the floor.');
  if(Number.isFinite(slab)){
    if(f.kind==='WallCutout'&&(f.height??0)+(f.topDrop??0)>slab+1e-6)
      warn('topDrop','Cutout height plus top drop exceeds the '+mm(slab)+' slab height.');
    else if((f.height??0)+(f.sill??0)>slab+1e-6)warn('height','Top exceeds the '+mm(slab)+' slab height.');
    if(f.kind==='AC'){
      if(bottom!=null&&bottom>slab+1e-6)warn('drop','AC bottom exceeds the '+mm(slab)+' slab height. Check the height reference.');
    }else if(pipeKinds.has(f.kind)&&bottom!=null&&bottom+serviceDiameter(f)>slab+1e-6){
      warn('drop','The top of the pipe is above the slab. Check the height and diameter.');
    }else if(bottom!=null&&bottom+(f.depth??0)>slab+1e-6)warn('drop','Top exceeds the '+mm(slab)+' slab height. Check depth and reference.');
    if(f.kind!=='Beam'&&f.kind!=='Girder'&&f.drop!=null&&bottom!=null&&Math.abs(slab-f.drop-bottom)>=.005)
      warn('drop','Underside '+mm(bottom)+' conflicts with slab minus drop '+mm(slab-f.drop)+'.');
  }
  if(bottom!=null && bottom<=0)warn('drop','Underside '+mm(bottom)+' must be above the floor. Check slab and drop.');
  else if(f.kind==='Duct'&&bottom!=null&&bottom<=ductClearance)warn('drop','No room for the '+mm(ductClearance)+' clearance below this duct.');
  if(f.heightReading?.from==='slab'&&f.drop!=null&&Math.abs(f.heightReading.mm-f.drop)>=.005)
    warn('drop','Two different slab drops recorded.');
  // The beam form may record the same slab drop in both legacy and current fields.
  // Include a single, actionable comparison in both the live guide and handoff.
  const level=beamLevel(f,details.slab);
  if(level&&Math.abs(level.difference??0)>=.005)
    warn('underside','floor to underside calculates to '+mm(level.calculated)+', measured '+mm(f.underside)+' (difference '+mm(level.difference)+').');
  if(f.heightReading && f.underside!=null && bottom!=null&&Math.abs(f.underside-bottom)>=.005 &&
     (!level||Math.abs(level.difference??0)<.005||Math.abs(level.calculated-bottom)>=.005))
    warn('underside','Measured underside conflicts with the height reference.');
  return issues;
}

// A generated front can replace an empty manual front only after a site check.
// Link it to the geometry, not to administrative fields or later media IDs.
export function wallReviewKey(walls,objects,details){
  if(details.scope!=='wall'||walls.length!==1||walls[0].rise||
    details.elevations?.length||!roomHeight(details)||!details.ept?.some(p=>!p.surface)||
    kitchenChecks(walls,objects,details).length)return null;
  const measured=({uid,...fields})=>fields;
  return surveyRevision(walls,objects.map(measured),{
    height:roomHeight(details),ept:details.ept.map(measured)
  });
}

export function reviewRoom(walls, objects, details) {
  const items=kitchenChecks(walls,objects,details);
  for(const [index,pin] of (details.marks||[]).entries())
    items.push({blocking:true,target:'mark',index,text:'Mark '+(index+1)+' · '+(pin.label||'Identify this item on site')});
  if(details.scope==='fragment')items.push({blocking:true,text:'Partial survey only. Complete the missing section or select the correct survey area.',target:'scope'});
  if(details.scope==='wall'&&!details.elevations?.length){
    const review=wallReviewKey(walls,objects,details);
    if(!review||review!==details.eptFrontChecked)items.push({blocking:true,target:'front',
      text:review?'Check the generated wall elevation and confirm the fittings.':'Single wall needs a front view. Record height and check fittings.'});
  }
  for(const v of details.elevations||[]){
    if(v.pending)items.push({blocking:true,field:'frontPending',text:'Front view W'+(v.wall+1)+' · '+v.pending,target:'front',wall:v.wall});
    const wall=walls[v.wall];
    if(!wall||wall.rise||Math.abs(wall.length-v.length)>.001)
      items.push({blocking:true,text:'Recheck front view W'+(v.wall+1)+' after wall changes.',target:'front',wall:v.wall});
  }
  for(const c of details.connections||[]){
    if(!walls[c.wall]||walls[c.wall].rise||Math.abs(walls[c.wall].length-c.length)>.001||c.openings!==sharedOpenings(objects,c.wall))
      items.push({blocking:true,text:'Shared wall W'+(c.wall+1)+' changed. Compare with '+c.room+'.',target:'connections'});
  }
  try{checkStraightBoundary(walls);}catch(err){items.push({target:'walls',field:'intersection',blocking:true,text:err.message});}
  if(details.approved&&(!walls[details.approved.wall]||walls[details.approved.wall].rise))
    items.push({blocking:true,target:'pre',text:'Match the approved area to a straight wall again.'});
  if(!walls.length) items.push({field:'start',text:details.scope==='wall'?'Add the measured wall.':details.scope==='passage'?'Add a measured passage wall.':'Draw the room boundary.',target:'walls'});
  else if((details.scope??'room')==='room' && distance(walls.at(-1).end,origin)>1e-6) items.push({blocking:true,field:'boundary',text:'Room boundary is open.',target:'walls'});
  for(const w of walls)if(w.siteLength!=null&&Math.abs(w.siteLength-w.length)>.005){
    items.push({blocking:true,target:'walls',wall:w.index,field:'length',text:'W'+(w.index+1)+' · measured '+mm(w.siteLength)+', plan '+mm(w.length)+' · difference '+mm(Math.abs(w.siteLength-w.length))});
  }
  if(walls.some(w=>w.approximate))items.push({field:'approximate',text:'Confirm approximate wall measurements.',target:'walls',blocking:walls.some(w=>w.sketched&&w.approximate)});
  if(details.scope==='passage' && !details.openSide && !(details.passageWidth>0))items.push({field:'passageWidth',text:'How far apart are the two passage walls?',target:'details'});
  if(!roomHeight(details))items.push({blocking:true,target:'details',field:'heightRef',text:'Room height required. Measure from the floor to the slab, false ceiling or tin shed.'});
  if(walls.some(w=>w.rise)&&details.curveCheck!==boundaryKey(walls)) items.push({field:'curveCheck',text:'Confirm curve radii or midpoint offsets in Site details.',target:'details'});
  for(const [index,check] of (details.checks||[]).entries()){
    const result=checkDistance(walls,check);
    if(result.difference)items.push({blocking:true,text:result.text,target:'check',index});
  }
  for(const [index,f] of objects.entries()) {
    for(const [headIndex,h] of (f.sprinklers||[]).entries()){
      const issue=sprinklerIssue(walls,f,h,details.slab);
      const missing=[!h.checked?'position':'',!Number.isFinite(h.level)||h.level<=0?'height':''].filter(Boolean);
      if(issue||missing.length)items.push({target:'sprinkler',index,headIndex,blocking:true,
        text:headNames[h.type]+' sprinkler '+(headIndex+1)+' · W'+(f.wall+1)+' · '+(issue||'Check '+missing.join(' and '))});
    }
    if(f.kind==='Sprinkler'&&f.sprinklers?.length)continue;
    for(const [outletIndex,o] of (f.outlets||[]).entries()){
      const issue=outletIssue(walls,objects,details.slab,f,o);
      if(issue||!o.checked)items.push({target:'outlet',index,outletIndex,blocking:true,
        text:'Duct '+(index+1)+' · Outlet '+(outletIndex+1)+' · '+(issue||'Check the gap from either end.')});
    }
    // Clearance is controlled by the bottom level. Do not infer a body
    // thickness from a slab drop or request it again for every service run.
    const fields=f.openSide?[]:verticalFields(f.kind);
    const missing=fields.filter(([k])=>!optionalLevel(f.kind,k)&&f[k]==null && !(k==='drop'&&(f.heightReading||Number.isFinite(f.underside)))).map(([field,label])=>({field,label:field==='drop'?(f.kind==='Beam'?'beam drop from slab':pipeKinds.has(f.kind)?'distance to the first pipe edge':'floor to bottom of '+featureName(f)):label.toLowerCase()}));
    const need=(field,label)=>missing.push({field,label});
    if(pipeHeightIssue(f,details.slab,objects)==='low')
      items.push({target:'height',index,blocking:true,field:'drop',text:featureName(f)+' · '+mm(bottomHeight(f,details.slab,objects))+' above floor. Check the pipe height.'});
    if(f.kind==='Duct'&&f.section!=='round'&&!(f.depth>0))need('depth','duct thickness');
    if(f.kind==='SunkenSlab'&&!missing.length&&(!Number.isFinite(details.slab)||f.localSlab!=null||f.upperLevel!=null||
      f.heightReading?.from==='beam'||measuredBeamDrop(f,details.slab,objects)==null))need('drop','main slab height and positive sunken slab drop');
    if(f.kind==='Beam'&&measuredBeamDrop(f,details.slab,objects)==null&&
      !objectProblems(walls,objects,f,details,null).length&&!missing.some(m=>m.field==='drop'))need('drop','positive beam drop');
    if(f.heightReading?.from==='sunken'&&!objects.some(o=>o.kind==='SunkenSlab'&&!o.approximate&&o.uid===f.heightReading.slabId))
      items.push({target:'height',index,blocking:true,text:'Check the sunken slab used for '+featureName(f)+'.'});
    const needsLevel=f.heightReading?.from!=='beam'&&(f.heightReading||f.drop!=null)&&bottomHeight(f,details.slab,objects)==null;
    if(needsLevel)need('drop','floor to slab or floor to bottom of the object');
    if(f.heightReading?.from==='beam' && bottomHeight(f,details.slab,objects)==null)
      items.push({blocking:true,text:featureName(f)+' · check the reference beam and its height above the floor.',target:'height',index});
    if(f.tapeReading&&!tapeStillFits(f,walls,objects))
      items.push({blocking:true,text:featureName(f)+' · remeasure the edge-to-wall tape reading after the geometry changed.',target:'tape',index});
    if(f.kind==='Ceiling'&&!['level','exclude'].includes(f.ceilingRole))need('ceilingRole','height reference or keep-out');
    if(f.route?.unknownBend)need('bend','bend size at this turn');
    if(f.pointOnly)need('width','fixture diameter');
    if(pipeKinds.has(f.kind)&&!(serviceDiameter(f)>0))need('pipeDiameter','outside diameter');
    if(f.approximate)need('approximate','approximate dimensions');
    if(f.positionSource==='placed on plan' || !f.positionSource) need('position','measured position');
    if(f.fitWall && !f.clearanceMeasured) need('offset','measured wall offset');
    const fit=!gapTypes.has(f.kind)&&Number.isFinite(f.run)&&walls[f.wall]?obstacleClearances(walls,objects,f).fit:null;
    for(const {field,text:problem} of objectProblems(walls,objects,f,details,fit)){
      const crosses=field==='outside'&&fit?.mm<1e-6&&(runKinds.has(f.kind)||f.kind==='Column');
      const recorded=crosses&&f.crossing?.key===crossingKey(walls,f)&&typeof f.crossing.reason==='string'&&f.crossing.reason.trim();
      items.push({text:featureName(f)+' · '+problem+(recorded?' Intentional extension · '+recorded:''),
        target:'object',index,field,blocking:!recorded,canRecord:crosses,recorded:!!recorded});
    }
    // Old drafts remain editable. Apply the same checks as new entries before
    // planning, even for present but unusable readings such as a zero height.
    if(!missing.some(m=>!['bend','approximate'].includes(m.field))&&!items.some(item=>item.index===index&&item.blocking&&['height','object'].includes(item.target))){
      try{requireSiteMeasurements(f,details.slab,objects);}
      catch(err){items.push({target:'object',index,blocking:true,text:featureName(f)+' · '+err.message});}
    }
    const required=gapTypes.has(f.kind)||missing.some(m=>!['bend','approximate'].includes(m.field));
    if(missing.length) items.push({...(required?{blocking:true}:{}),text:featureName(f)+' on W'+(f.wall+1)+' — check '+missing.map(m=>m.label).join(', ')+'.',target:'object',index,missing});
  }
  return items;
}

export function roomFile(roomName, actions) {
  // Older editors render every obstacle as a simple footprint and discard
  // independent check readings. Only use the older format for compatible rooms.
  const enhanced=actions.some(a=>a.outline || a.curveMethod || a.checks?.length ||
    a.offsetX!=null || a.underside!=null || a.localSlab!=null);
  return JSON.stringify({format:'sunrooof-field-room',version:actions.some(a=>a.ept?.some(p=>p.surface))?14:actions.some(a=>a.ept?.length||a.destination||a.purpose&&a.purpose!=='sunroof')?13:actions.some(a=>a.kind==='WallCutout')?12:actions.some(a=>a.kind==='SunkenSlab'||a.heightReading?.from==='sunken')?11:actions.some(a=>a.followFaces||a.mitres)?10:actions.some(a=>a.sprinklers?.length)?9:actions.some(a=>a.outlets?.length)?8:actions.some(a=>a.sketched||a.marks?.length)?7:actions.some(a=>a.roomLevel||a.overhead||a.route?.cornerBend)?6:actions.some(a=>a.elevations||a.stairs||a.connections||a.confirmed||a.scope==='fragment'||a.route?.endWidth!=null)?5:actions.some(a=>a.approved||a.ceilingRole||a.route||a.heightReading||a.scope&&a.scope!=='room'||a.tapeReading)?4:actions.some(a=>a.outline?.some(p=>p.rise)||a.kind==='WallFace'||a.pointOnly||a.approximate||a.freeRun||a.upperLevel!=null)?3:enhanced?2:1,units:'mm',roomName,actions},null,2);
}

export function openRoomFile(text) {
  const file=JSON.parse(text);
  if(file?.format!=='sunrooof-field-room'||![1,2,3,4,5,6,7,8,9,10,11,12,13,14].includes(file.version)||file.units!=='mm')
    throw Error('Choose a survey room file in millimetres.');
  if(typeof file.roomName!=='string'||!file.roomName.trim()||file.roomName.length>64||/[\u0000-\u001f]/.test(file.roomName))
    throw Error('The room file has an invalid name.');
  if(!Array.isArray(file.actions)||file.actions.length>2000)throw Error('Invalid room data or more than 2,000 entries.');
  const {actions}=decodeDraft(JSON.stringify({actions:file.actions,history:[]}));
  return {name:file.roomName.trim(), actions};
}

// Invalidate a field sign-off whenever the measured data changes. This is a
// revision marker for the local checklist, not a signature or access control.
export function surveyRevision(walls,objects,details){
  // A review request is administrative metadata, independent of the measurements.
  const {confirmed,designerRequest,...survey}=details;
  const text=JSON.stringify([walls,objects,survey]);
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return 'v1-'+text.length+'-'+(hash>>>0);
}

export function sharedOpenings(objects,wall){
  return JSON.stringify(objects.filter(o=>o.wall===wall&&gapTypes.has(o.kind))
    .map(o=>[o.kind,o.run,o.span,o.height,o.sill,...(o.kind==='WallCutout'?[o.topDrop]:[])]).sort((a,b)=>a[1]-b[1]));
}

export function surveyChecks(walls,objects,details){
  const checks=reviewRoom(walls,objects,details);
  if(walls.length&&details.confirmed!==surveyRevision(walls,objects,details))
    checks.push({target:'confirm',text:'Check the room against the drawing before you finish.'});
  return checks;
}

// Produce editable CAD linework below the plan, using the same frame as the preview.
export function frontPaths(view){
  const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
  return [{layer:'Elevation',closed:true,points:rect(0,0,view.length,view.height)},
    ...view.items.map(f=>({layer:'Elevation',closed:f.shape==='box',points:f.shape==='box'?
      rect(f.left,view.height-f.bottom-f.height,f.width,f.height):
      [{x:f.left,y:view.height-f.bottom},{x:f.width,y:view.height-f.height}]}))];
}
export function appendFronts(scene,views=[]){
  if(!views.length)return;
  let y=1200+Math.max(0,...scene.paths.flatMap(p=>[...p.points,...p.extrema||[]].map(q=>q.y)),...scene.notes.map(n=>n.p.y));
  for(const view of views){
    const paths=frontPaths(view);
    for(const p of paths)scene.paths.push({...p,points:p.points.map(q=>({...q,y:q.y+y}))});
    scene.notes.push({p:{x:0,y:y-160},text:'W'+(view.wall+1)+' front from marked start - '+(view.datum||'site')+' floor - '+view.length+' x '+view.height+' mm'});
    view.items.forEach((f,i)=>{
      const a=paths[i+1].points[0];
      scene.notes.push({p:{x:a.x,y:a.y+y-12},text:String(i+1)});
      scene.notes.push({manualFront:true,p:{x:view.length+250,y:y+i*90},text:(i+1)+' '+f.label+' - start '+f.left+', '+f.bottom+(f.shape==='box'?' - size ':' - end ')+f.width+', '+f.height+' mm'});
    });
    y+=Math.max(view.height,view.items.length*90)+1200;
  }
}

// The same selection is used for the file list and at download time. A
// manual front may use a different floor datum, so keep it separate.
export function surveyDrawings(walls,objects,details){
  return [{id:'plan',name:'Main plan'},
    ...Object.keys(planeNames).filter(id=>details.ept?.some(p=>p.surface===id)).map(id=>({id,name:planeNames[id]+' plan'})),
    ...kitchenViews(walls,objects,details).map(f=>({id:'ept-'+f.wall,name:'W'+(f.wall+1)+' - EPT'})),
    ...(details.elevations||[]).map(v=>({id:'front-'+v.wall,name:'W'+(v.wall+1)+' - Manual front'}))];
}
export function surveyDrawing(plan,objects,details,id='all'){
  const walls=plan.walls;
  if(id==='floor'||id==='ceiling'){
    appendPlanePoints(plan,details,id);
    return plan;
  }
  if(id==='all'||id==='plan'){
    if(id==='all')appendFronts(plan,details.elevations);
    appendKitchenFronts(plan,walls,objects,details,id);
    appendPlanePoints(plan,details);
    return plan;
  }
  const scene={walls:[],paths:[],notes:[],slab:plan.slab};
  const manual=details.elevations?.find(v=>'front-'+v.wall===id);
  if(manual){
    scene.elevationTitle='W'+(manual.wall+1)+' MANUAL FRONT';
    appendFronts(scene,[manual]);
  }else{
    const wall=walls.find(w=>'ept-'+w.index===id);
    if(!wall)throw Error('Wall elevation changed. Open Finish survey again.');
    scene.elevationTitle='W'+(wall.index+1)+' EPT ELEVATION';
    appendKitchenFronts(scene,walls,objects,details,wall.index);
  }
  return scene;
}

// The report keeps every missing reading. On a phone group readings that
// share an editor, keeping unresolved sections pending after a partial edit.
export function surveyGuide(walls,objects,checks){
  const groups=new Map();
  const runs=routeHeightGroups(objects);
  const add=(name,item)=>{
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(item);
  };
  for(const check of checks){
    if(check.target==='confirm')continue;
    if(['ept','destination'].includes(check.target)){add('Kitchen · points & doors',check);continue;}
    if(check.target==='sprinkler'){add('AC, pipes & fixtures',check);continue;}
    if(check.target==='outlet'){add('AC, pipes & fixtures',check);continue;}
    if(check.target==='walls'&&check.field==='approximate'){
      for(const w of walls.filter(w=>w.approximate&&w.siteLength==null&&!(w.sketched&&w.alignFirst&&walls.some(a=>a.approximate&&!a.alignFirst))))
        add('Room & walls',{...check,wall:w.index,text:'W'+(w.index+1)+' · Check length and mark as measured'});
      continue;
    }
    const object=['object','height','tape'].includes(check.target)?objects[check.index]:null;
    if(!object){
      add(check.target==='mark'?'Site marks':['front','connections','pre'].includes(check.target)?'Wall views & links':'Room & walls',check);
      continue;
    }
    const group=({Structure:'Structure',Openings:'Doors & windows',Services:'AC, pipes & fixtures',Ceiling:'Ceiling & other items'})[catalogue[object.kind].group];
    const context=featureName(object)+' · #'+(check.index+1)+' · W'+(object.wall+1);
    if(!check.missing){add(group,{...check,context});continue;}
    const combinedPosition=!object.fitWall&&check.missing.some(m=>m.field==='position')&&check.missing.some(m=>m.field==='approximate');
    for(const {field,label} of check.missing){
      if(field==='position'&&object.fitWall&&check.missing.some(m=>m.field==='offset'))continue;
      if(field==='height'&&object.roomLevel==='full'&&checks.some(c=>c.field==='heightRef'))continue;
      if(field==='position'&&combinedPosition)continue;
      const run=field==='drop'&&runs.get(object);
      if(run?.length>1){
        if(run[0]===object)add(group,{blocking:!!check.blocking,target:'object',index:check.index,field,context,text:'Height or drop · '+run.length+' connected sections'});
        continue;
      }
      const prompt={
        drop:object.kind==='AC'?'Floor to bottom of AC':pipeKinds.has(object.kind)?'Distance to the first pipe edge':'Height or drop to the bottom',
        height:gapTypes.has(object.kind)?'Clear opening height':'Height above floor',
        topDrop:'Slab to top of cutout',sill:'Floor to window sill',depth:'Vertical depth',width:'Fixture diameter',
        approximate:'Check size and position on site',position:'Confirm measured position',
        offset:'Confirm gap from wall',bend:'Check bend size',ceilingRole:'Choose how to use this ceiling'
      }[field]||label;
      const blocking=!!check.blocking&&field!=='bend'&&(field!=='approximate'||combinedPosition);
      add(group,{blocking,target:'object',index:check.index,field,context,text:prompt});
    }
  }
  const sections=Array.from(groups,([name,items])=>{
    items.sort((a,b)=>Number(!!b.blocking)-Number(!!a.blocking));
    return {name,items};
  }).sort((a,b)=>Number(!!b.items[0].blocking)-Number(!!a.items[0].blocking));
  const all=sections.flatMap(s=>s.items);
  return {sections,pending:all.length,blocking:all.filter(i=>i.blocking).length,
    needsConfirmation:checks.some(i=>i.target==='confirm')};
}
