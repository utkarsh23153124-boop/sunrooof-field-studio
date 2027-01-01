import {storedHeight,reconcileHeightEdit,applyHeight,keepFixtureCentre} from './object-measurements.js';
import {
  measureUnit,unitName,measure,liveMeasure,measureLabel,fieldUnit,
  tapeUnitKey,savedUnits,saveTapeUnits,restoreUnit,readRepeats,prefilled,
  directionControls,directed,put,inputMm,captureReading,restoreReading,
  measuredGap,validateLength,displayMeasures,setEntryUnit,attachFieldUnit,attachFieldUnits,
  keypadFields,setKeypad,switchUnits,resetMeasurementGate,watchMeasurements,initMeasurements,
  restoreDrawingUnit
} from './measurement-inputs.js';
import {manualOverlay,planeEntries,purposes,pointTypes,circular,wallFixtures,kitchenMode,destinations,kitchenViews,pointPosition,pointCode,pointIssue,validateKitchen} from './kitchen.js';
import {editPoints,drawElevation,printKitchen,printSurfaces} from './kitchen-ui.js';
import {activeRooms,checkedRoomName,removeFromList,restoreToList,copyMeasurements} from './room-management.js';
import {linkedSquare,objectReadings,cadName,checkMatches,siteIdentity,checkBackupSize,pointWork} from './field-flow.js';
import {screenLock,temporaryMode,temporaryWorkspace} from './workspace-security.js';
import {siteMedia} from './site-media.js';
import {objectCommand,pasteFeature,copyPositions,editFitting} from './object-commands.js';
import {markError} from './marked-areas.js';
import {annotatePlan} from './plan-measure.js';
import {openMeasure,paintGuides} from './measure-tools.js';
import {installShapes,resizeTemplate,fillShapes} from './room-shapes.js';
import {parseRun,resolveRun,installDictation} from './spoken-run.js';
import {hindi} from './field-language.js';
import {installGuidance,englishText} from './guidance.js';
import {wallGraphic} from './cad.js';
import {wallWinding,openingSymbols,openingPalette,paneStyles,doorStyles,straightJoin,joinWalls} from './openings.js';
import {account,workspace as roomWorkspace,editRecord,receiptOnly} from './cloud-store.js';
import {viewBoxFor,panBy,screenScale,viewPose,changeView,screenAngle,roomAngle,viewTransform,labelTransform,viewSide,viewOrder,wallPointLabel} from './plan-view.js';
import {rotatePlacement,fitBeamAxis,placeFixedRun,reconnectCut,fitRunFaces,runPiece,splitRun,crossingCut,measuredBeamDrop,fitBeamToWalls,classicalOnly,headNames,sprinklerMark,sprinklerText,straightFrame,validateSprinklers,sprinklerIssue,ductFrame,outletBox,outletIssue,validateOutlets} from './model.js';
import {beamDragSnap,needsBottom,lowPipeMm,serviceDiameter,toBottomMm,toFirstEdgeMm,pipeHeightIssue,requireSiteMeasurements,windowSill,windowAfterHeightChange} from './model.js';
import {faceGuides,ductLevel,commonDuctPlane} from './guides.js';
import {edgeLabel,edgeAllowance,routeTapeLength,startFaceOffsets,startFromEdge,drawnRoute,measuredPath,snapServiceEnd,snapSiteRun,inheritServiceHeight,editableSurveyGap,editSurveyGap,serviceStart,alignServiceStroke,dragDimensions} from './model.js';
import {arcExtrema,radiusFromRise,riseFromRadius,rectangleWalls} from './curves.js';
import {beamReading,oppositeBeamReading,drawingOrder,wallDisplayLabel,sprinklerFrame,pipeByEdge,edgePipeSize,roomOutline,syncRoomLevel,syncRoomLevels,optionalLevel,planOnlyKinds,fullHeightKinds,flushKinds,routeKinds,equalGaps,slabAreas,resizeArea,nearestFace,faceLookup,wallEquivalent,routeStop,nearbyEnds,routeChain,snapPlacement,beamId,previewBeamId,commitBeamIds,roomHeight,measuredHeight,heightReferences,acDrop,tapeStillFits,savedBeamAxis,beamSpan,wallDirection,formatLength,tapeDigits,parseLength,units,routePoint,routeLength,routeTapePoints,rebuildRoutes,shiftFootprint,closestFacePoint,resolvedDuct,bottomHeight,readingLabel,gapMovement,setWallGap,columnSplit,runKinds,obstacleClearances,repeatFeature,outlineBounds,outlineKinds,checkDistance,referenceText, checkStraightBoundary, closingWall, clearanceMm, wallsFor, geometry, distance, origin, gapTypes, addFeature, exportDxf, catalogue, featureName, levels, sizeText, verticalFields, roundKinds, pipeKinds, footprint, along} from './model.js';
import {wallReviewKey,surveyGuide,surveyRevision,sharedOpenings,surveyChecks,frontPaths,surveyDrawings,surveyDrawing,boundaryKey,crossingKey,objectWarnings,roomDetails, roomFile, openRoomFile} from './handoff.js';
import {EditHistory,packHistory,restoreHistory,writeEdit,recordCheckpoint} from './edit-history.js';
import {validateElevation,decodeDraft, readRooms, roomNames} from './survey-storage.js';
import {sketchWall,followSketchAlignment,sketchFootprint,resizeSketch,adjacentSpan,routeHeightGroups} from './model.js';
// A private installation can mount the planner at a same-origin URL.
const geometryOnly=document.documentElement.hasAttribute('data-geometry-only');
const plannerPath = document.documentElement.dataset.plannerRoot;
const plannerRoot = plannerPath ? new URL(plannerPath, document.baseURI) : null;
if (plannerRoot?.origin === location.origin) document.getElementById('layout').hidden = false;

const $=id=>document.getElementById(id);
for(const [id,name] of Object.entries(purposes))$('purpose').add(new Option(name,id));
for(const name of destinations)$('doorNames').append(new Option(name,name));
const purposePicker='<label>Survey type<select id="roomPurpose">'+$('purpose').innerHTML+'</select></label>';
const destinationInput=id=>'<label>Door leads to<input id="'+id+'" maxlength="48" autocomplete="off" list="doorNames" placeholder="Balcony, living room…"></label>';
const kitchenRoom=()=>kitchenMode(roomDetails(actions));
const planFeatureName=f=>f.kind==='Door'&&f.destination?'Door → '+f.destination:featureName(f);
initMeasurements();
const snapTargets=()=>features().filter(o=>visibleLayer(o.kind)&&!ink?.existing?.items.has(o.uid));
function wallDirections(w){
  const axis=[0,90,180,270].map(directionName);
  const d=(Math.round(w.angle/90)%4+4)%4;
  if(Math.abs(w.angle/90-Math.round(w.angle/90))>.001)return [['Along wall','Before start'],handed('Right of wall','Left of wall')];
  return [[axis[d],axis[(d+2)%4]],[axis[(d+1)%4],axis[(d+3)%4]]];
}
const board=$('board'), sheet=$('sheet');
try{$('smartSnap').checked=localStorage.getItem('field-smart-snap')!=='off';}catch{}
$('smartSnap').onchange=()=>{
  try{localStorage.setItem('field-smart-snap',$('smartSnap').checked?'on':'off');}catch{}
  alignment=[];draw();
};
let alignment=[],snapSignal='',lastBuzz=0;
const outdoor=$('outdoor');
try{outdoor.checked=localStorage.getItem('field-outdoor')==='on';}catch{}
function showOutdoor(){
  document.body.classList.toggle('outdoor',outdoor.checked);
}
showOutdoor();
outdoor.onchange=()=>{
  showOutdoor();
  try{localStorage.setItem('field-outdoor',outdoor.checked?'on':'off');}catch{}
  draw();
};
for(const name of ['Undo','Redo']){
  const original=$(name.toLowerCase()),thumb=$('thumb'+name);
  thumb.onclick=()=>original.click();
  const sync=()=>{thumb.disabled=original.disabled;};
  new MutationObserver(sync).observe(original,{attributes:true,attributeFilter:['disabled']});
  sync();
}
let lastToolOrder='';
function orderTools(closed){
  const strip=$('primaryTools');
  // Only committed room items influence order, never drag previews.
  const recent=[...new Set(features().map(f=>f.kind).reverse())].slice(0,2);
  const kinds=[...new Set([...recent,'Beam','Column','Pipe','Duct','Door','Window'])];
  const signature=closed+':'+kinds.join('/');
  if(signature===lastToolOrder)return;
  lastToolOrder=signature;
  for(const button of strip.querySelectorAll('#objectTools [data-kind]')){
    const rank=kinds.indexOf(button.dataset.kind);
    button.style.setProperty('--priority',rank<0?-2:rank-16);
  }
  if(narrowWorkspace.matches)strip.scrollLeft=0;
}
try{$('fullKeyboard').checked=localStorage.getItem('field-keyboard')==='full';}catch{}
$('fullKeyboard').onchange=()=>{
  try{localStorage.setItem('field-keyboard',$('fullKeyboard').checked?'full':'decimal');}catch{}
};
const surface=board.closest('.drawing-surface');
$('objectActions').before($('quickTools'));
document.body.append($('dragLens'));
function setCanvasFinish(finish){
  surface.dataset.finish=finish;
  $('canvasFinish').setAttribute('aria-pressed',String(finish==='blueprint'));
  $('canvasFinish').title=finish==='blueprint'?'Switch to paper canvas':'Switch to blueprint canvas';
}
try{if(localStorage.getItem('field-canvas-finish')==='blueprint')setCanvasFinish('blueprint');}catch{}

// Keep one set of tool buttons, including their selection state, across layouts.
const smallLandscape=matchMedia('(min-width:560px) and (max-width:710px) and (max-height:500px)');
const narrowWorkspace=matchMedia('(max-width:760px), (max-width:950px) and (max-height:500px)');
const toolPalette=document.querySelector('.tools');
const workspace=document.querySelector('.workspace');
const planHead=workspace.querySelector('.plan-head'),layerPanel=$('layerMenu').querySelector('.layer-panel');
// On laptops keep the measurements and position form in one inspector.
const laptopWorkspace=matchMedia('(min-width:961px) and (min-height:500px)');
const splitPhone=matchMedia('(min-width:560px) and (max-width:950px) and (max-height:500px)');
const routeActions=document.createElement('div');
routeActions.className='route-actions';
const inspector=document.createElement('aside');
inspector.className='inspector';
function positionToolPalette(){
  if(laptopWorkspace.matches&&!inspector.isConnected){
    $('liveGaps').before(inspector);
    inspector.append($('liveGaps'),$('place'));
    $('inkDock').append(routeActions);
    routeActions.append($('inkCancel'),$('inkDone'));
  }else if(!laptopWorkspace.matches&&inspector.isConnected){
      $('inkDock').querySelector('.ink-head').append($('inkCancel'),$('inkDone'));
      routeActions.remove();
      // Move both children while they can still be found in the document.
      surface.parentElement.after($('place'));
      inspector.replaceWith($('liveGaps'));
  }
  // Keep the same buttons and shortcut handlers when the device turns.
  if(laptopWorkspace.matches||splitPhone.matches)$('liveGaps').prepend($('objectBar'));
  else surface.after($('objectBar'));
  if(narrowWorkspace.matches){
    surface.after(toolPalette);
    surface.append($('closeRoom'));
    layerPanel.append($('canvasFinish'),$('desktopDrawing'));
  }else{
    workspace.prepend(toolPalette);
    planHead.prepend($('desktopDrawing'));
    $('undo').before($('closeRoom'));
    $('focusPlan').before($('canvasFinish'));
  }
}
positionToolPalette();
narrowWorkspace.addEventListener('change',positionToolPalette);
laptopWorkspace.addEventListener('change',positionToolPalette);
splitPhone.addEventListener('change',positionToolPalette);
// Measure only the rows around the board. Its own size changes as a result,
// so observing the canvas itself here would cause a resize loop.
const surveyTop=document.querySelector('.topbar'),roomHeading=document.querySelector('.heading');
const surveyBars=new ResizeObserver(()=>{
  if(!narrowWorkspace.matches)return;
  // The sketch row can wrap or share a line with the plan controls.
  const controls=surface.getBoundingClientRect().top-workspace.getBoundingClientRect().top;
  const trayStyle=getComputedStyle(toolPalette);
  const trayHeight=toolPalette.offsetHeight
    ?toolPalette.offsetHeight+parseFloat(trayStyle.marginTop):0;
  workspace.style.setProperty('--survey-title',surveyTop.offsetHeight+roomHeading.offsetHeight+'px');
  workspace.style.setProperty('--survey-controls',Math.ceil(controls)+'px');
  workspace.style.setProperty('--survey-tray',Math.ceil(trayHeight)+'px');
});
for(const row of [surveyTop,roomHeading,planHead,$('sketchBar'),toolPalette]){
  surveyBars.observe(row,{box:'border-box'});
}
// Mobile browsers can move the visual viewport without resizing the page.
// Limit sheets to the visible part above the keyboard, including on iOS.
function syncPhoneViewport(){
  const viewport=window.visualViewport,root=document.documentElement;
  const height=viewport?.height??innerHeight;
  const hidden=Math.max(0,innerHeight-height-(viewport?.offsetTop??0));
  const raised=!!viewport&&viewport.scale===1&&innerHeight-height>90;
  root.style.setProperty('--phone-height',raised?height+'px':'100dvh');
  root.style.setProperty('--phone-inset',raised?hidden+'px':'0px');
  root.classList.toggle('keyboard-open',raised);
  root.classList.toggle('short-keyboard',raised&&height<320&&narrowWorkspace.matches);
  if(!raised||!narrowWorkspace.matches)return;
  const input=document.activeElement;
  if(!input?.matches('input,textarea'))return;
  if(keepShortFieldVisible(input))return;
  const area=input.closest('#fields,#inkDock,dialog');
  if(!area)return;
  const rect=input.getBoundingClientRect(),bounds=area.getBoundingClientRect();
  if(rect.bottom>Math.min(bounds.bottom,viewport.offsetTop+height)||rect.top<Math.max(bounds.top,viewport.offsetTop))
    input.scrollIntoView({block:'nearest',behavior:'instant'});
}
// In landscape the keyboard can leave less than 200px. The entire sheet
// scrolls in that case, with its action buttons pinned above the keyboard.
function keepShortFieldVisible(input){
  if(!input?.matches('.short-keyboard #sheet[open] #fields :is(input,textarea,select)'))return false;
  const form=$('form'),rect=input.getBoundingClientRect();
  const top=form.getBoundingClientRect().top+2;
  const bottom=form.querySelector(':scope > .bar').getBoundingClientRect().top-2;
  // Browser focus scrolling reveals just the input. Keep its measurement
  // name and unit in view too, without scrolling under the pinned actions.
  const label=input.labels?.[0]||input.closest('label');
  const start=Math.min(rect.top,label?.getBoundingClientRect().top??rect.top);
  const visibleTop=Math.max(start,rect.bottom-(bottom-top));
  if(rect.bottom>bottom)form.scrollTop+=rect.bottom-bottom;
  else if(visibleTop<top)form.scrollTop+=visibleTop-top;
  return true;
}
window.visualViewport?.addEventListener('resize',syncPhoneViewport);
window.visualViewport?.addEventListener('scroll',syncPhoneViewport);
syncPhoneViewport();
$('canvasFinish').onclick=()=>{
  const finish=surface.dataset.finish==='blueprint'?'paper':'blueprint';
  setCanvasFinish(finish);
  try{localStorage.setItem('field-canvas-finish',finish);}catch{}
};
function drawScale(pxPerMm){
  const unit=units[measureUnit];
  const available=(smallLandscape.matches?54:76)/(pxPerMm*unit);
  const decade=10**Math.floor(Math.log10(available));
  const length=(available>=5*decade?5:available>=2*decade?2:1)*decade*unit;
  $('scaleRule').style.width=(length*pxPerMm)+'px';
  $('planUnit').textContent=measure(length);
}
// Local training link uses its own room index so trying the example cannot replace a survey.
const localDemo=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('demo');
const suffix=localDemo==='sunrooof'?'-product-demo':localDemo==='outlets'?'-outlet-demo':localDemo==='sprinklers'?'-sprinkler-demo-v2':'';
const workspaceId=suffix?'':account();
if(workspaceId)document.documentElement.dataset.checkStaff='';
const temporary=!workspaceId&&!suffix&&temporaryMode();
const roomStore=temporary?temporaryWorkspace():roomWorkspace(workspaceId);
const mediaPreferences=new Map();
let cloud;
let openWhenReady=false;
$('cloud').onclick=()=>{openWhenReady=true;$('cloud').textContent='…';};
function draftRecord(data,old){
  return editRecord(data,old?JSON.parse(old)?.sync:null,workspaceId);
}
const firstKey='sunrooof-field-v1'+suffix, roomsKey='sunrooof-survey-rooms-v1'+suffix;
function exampleSprinklers(){
  const common={type:'feature',wall:0,side:1,positionSource:'measured offsets'};
  const head=(type,level,other)=>({type,level,branch:0,offset:0,facing:1,checked:true,...other});
  const single=(type,level,wall,run,gap)=>({...common,kind:'Sprinkler',pointOnly:true,span:0,width:0,wall,run,gap,sprinklers:[head(type,level)]});
  return [{type:'survey',site:'Sprinkler demo',slab:3400},...rectangleWalls(6000,5000),
    {...common,kind:'Beam',gap:0,width:420,run:0,span:5500,drop:350,heightReading:{from:'slab',mm:350},
      sprinklers:[head('sidewall',2900,{station:1600,fromEnd:false,branch:1,offset:180})]},
    {...common,kind:'Column',run:5500,span:500,width:650,gap:0,roomLevel:'full',height:3400},
    {...common,kind:'Beam',gap:2350,width:350,run:0,span:6000,fitWall:true,clearanceMeasured:true,drop:400,heightReading:{from:'slab',mm:400}},
    {...common,kind:'FirePipe',run:0,span:6000,width:100,gap:3820,drop:400,heightReading:{from:'slab',mm:400},
      sprinklers:[head('pendent',2850,{station:1000,fromEnd:false}),head('pendent',2800,{station:1200,fromEnd:true,branch:1,offset:640})]},
    single('sidewall',2650,1,1600,0)];
}
const productNote='Hanging sprinkler · Classical panels only · Review before installation';
const headLabel=h=>({pendent:'Hanging',sidewall:'Side'})[h.type]||headNames[h.type];

function exampleOutlets(){
  const common={type:'feature',wall:0,side:1,positionSource:'measured offsets'};
  return [{type:'survey',site:'Outlet demo',slab:3200},...rectangleWalls(6200,4200),
    {...common,kind:'Duct',section:'rect',run:400,span:5400,width:750,gap:1300,drop:400,heightReading:{from:'slab',mm:400},
      outlets:[
        {face:'a',length:900,depth:350,drop:0,fromEnd:false,across:null,offset:650,checked:true},
        {face:'bottom',length:1000,depth:500,drop:100,fromEnd:true,across:null,offset:700,checked:true}
      ]},
    {...common,kind:'Column',run:0,span:500,width:500,gap:3700,roomLevel:'full',height:3200},
    {...common,kind:'Beam',gap:2950,width:300,run:0,span:6200,drop:350,heightReading:{from:'slab',mm:350}}];
}
let rooms=[{key:firstKey,name:'Room 1'}],key=firstKey;
let actions=[], saveProblem='', activeForm, drag, preview, pickAnchor, postPlan, previewRun=0;
const desktopPointer=matchMedia('(any-pointer:fine)');
let preferredMode='auto',selectedWall=null,spacePan=false;
let sketching=false,sketchKind=null,sketchPress=null;
let wallPreview=null,lastWallClick=null,ink=null;
const surveyHistory=new EditHistory(),designHistory=new EditHistory(),objectHistory=new EditHistory();
let pendingCheckpoint,objectSnapshot;
function checkpoint(snapshot){pendingCheckpoint={actions:snapshot,post:roomReadable?JSON.parse(savedRaw)?.post??null:null};}
function loadHistory(raw,draft){
  pendingCheckpoint=null;
  restoreHistory(JSON.parse(raw)?.timeline,draft.history,surveyHistory,designHistory);
}
function saveWithHistory(post){
  savedRaw=writeEdit(surveyHistory,designHistory,{actions,post},
    data=>draftRecord(data,savedRaw),raw=>roomStore.setItem(key,raw));
}
let outletEdit=null,outletPress=null,headEdit=null,headPress=null;
function changedPlacement(){return placement&&(!placement.original||placement.dirty||placement.moved||'measuredHeight' in placement);}
function drawingMode(closed){return preferredMode==='auto'||preferredMode==='wall'&&closed?(closed?'select':'wall'):preferredMode;}
let zoom=1, pan={x:0,y:0}, panStart;
let savedRaw=null, roomReadable=false, unsaved=false;
try {
  if(suffix&&roomStore.getItem(firstKey)===null&&roomStore.getItem(roomsKey)===null){
    const demoActions=localDemo==='sunrooof'?
      [{type:'survey',site:'Ceiling demo',slab:3200},...rectangleWalls(6200,5000)]:
      localDemo==='sprinklers'?exampleSprinklers():exampleOutlets();
    roomStore.setItem(firstKey,JSON.stringify({actions:demoActions,history:[]}));
    roomStore.setItem(roomsKey,JSON.stringify({current:firstKey,rooms:[{key:firstKey,name:demoActions[0].site}]}));
  }
  const index=readRooms(roomStore.getItem(roomsKey), firstKey);
  rooms=activeRooms(index);key=index.current;
  savedRaw=roomStore.getItem(key);
  const draft=decodeDraft(savedRaw);actions=draft.actions;loadHistory(savedRaw,draft);
  roomReadable=true;
} catch {
  saveProblem='Saved survey could not be read. Keep the original data and use a new room.';
}
const planWorld=document.createElementNS(board.namespaceURI,'g');
board.append(planWorld);
const planScale=()=>screenScale(planWorld.getScreenCTM());
function storedView(){
  try{
    const angle=Number(roomStore.getItem(key+':view-angle'));
    const flip=roomStore.getItem(key+':view-flip');
    return viewPose([90,180,270].includes(angle)?angle:0,flip==='x'||flip==='xy',flip==='y'||flip==='xy');
  }catch{return viewPose();}
}
let pose=storedView();
const screenDirection=angle=>screenAngle(angle,pose);
const handed=(right,left)=>pose.sign>0?[right,left]:[left,right];
const directionName=angle=>['Right →','Down ↓','Left ←','Up ↑'][screenDirection(angle)/90];
const steps=()=>actions.filter(a=>a.type==='wall');
const features=()=>actions.filter(a=>a.type==='feature');
let objectClip=null,noticeTimer;
let pickMessage='',beamPicking=false;
let justSaved=null;
let pickingRun=null, inspected=null, hovering=null, hoverIssue='';
let sizes=null, tool=null, placement=null, move=null, lastValid=null;
let tape=null,resizeDrag=null;
const hiddenLayers=new Set();
const activeObject=()=>placement?lastValid:inspected;
const layerFor=k=>k==='Wall'||k==='WallFace'||gapTypes.has(k)?'Walls':['Beam','Girder','Column','SunkenSlab'].includes(k)?'Beams':['Duct','AC','Grille','ACPipe'].includes(k)?'AC':pipeKinds.has(k)?'Pipes':'Other';
const visibleLayer=k=>printView || !hiddenLayers.has(layerFor(k));
function showLayers(){
  for(const box of $('layerFilter').querySelectorAll('input'))box.checked=!hiddenLayers.has(box.value);
  $('layerLabel').textContent=hiddenLayers.size?'Layers ('+(5-hiddenLayers.size)+'/5)':'Layers';
}
const getScene=()=>geometry(steps(),features(),roomDetails(actions).slab);
function displayedScene(){
  if(ink?.existing)return geometry(steps(),features().filter(f=>!ink.existing.items.has(f.uid)),roomDetails(actions).slab);
  if(!placement || !lastValid)return getScene();
  const objects=features().filter(f=>f!==placement.original);
  return geometry(steps(),[...objects,lastValid],roomDetails(actions).slab);
}
function orientText(el){
  const x=Number(el.getAttribute('x')),y=Number(el.getAttribute('y'))-.34*Number(el.getAttribute('font-size'));
  el.setAttribute('transform',`translate(${x} ${y}) ${labelTransform(0,pose)} translate(${-x} ${-y})`);
}
const svg=(name,attrs,text)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  if(text!=null) el.textContent=typeof text==='string'?displayMeasures(text):text;
  if(name==='text'&&(attrs.class==='dimension-value'||attrs['data-head-end']!=null))orientText(el);
  planWorld.append(el);
  return el;
};
function scenePath(p){
  const [a,b]=p.points;
  let path='M '+a.x+' '+a.y;
  if(p.bulges){
    for(let i=0;i<p.points.length;i++){
      const a=p.points[i], b=p.points[(i+1)%p.points.length], bulge=p.bulges[i];
      if(bulge){
        const r=distance(a,b)*(1+bulge**2)/(4*Math.abs(bulge));
        path+=' A '+r+' '+r+' 0 0 '+(bulge<0?1:0)+' '+b.x+' '+b.y;
      }else path+=' L '+b.x+' '+b.y;
    }
    path+=' Z';
  }else if(p.bulge){
    const r=distance(a,b)*(1+p.bulge**2)/(4*Math.abs(p.bulge));
    path+=' A '+r+' '+r+' 0 0 '+(p.bulge<0?1:0)+' '+b.x+' '+b.y;
  }else path+=p.points.slice(1).map(q=>' L '+q.x+' '+q.y).join('')+(p.closed?' Z':'');
  return path;
}
// The extra wall line is ink only. All offsets and wall edits use the measured face.
function wallBand(paths,walls,winding,closed,scale){
  // The open plan has no room-paper mask. A centred stroke would put the
  // zero-gap contact halfway through the ink. Use the CAD outside offset.
  if(!closed){
    const graphic=wallGraphic(paths,walls,winding,5.5/scale);
    const d=graphic.lines.map(points=>scenePath({points})).concat(
      graphic.arcs.map(({start,end,radius,rise})=>'M '+start.x+' '+start.y+
        ' A '+radius+' '+radius+' 0 0 '+(rise<0?1:0)+' '+end.x+' '+end.y)).join(' ');
    if(d)svg('path',{d,fill:'none',stroke:'#262e30','stroke-width':1.5/scale,
      class:'wall-band','pointer-events':'none'});
    return graphic.spacing;
  }
  const pieces=paths.filter(p=>p.layer==='Wall'&&p.wallIndex!=null);
  const d=pieces.map(scenePath).join(' ');
  if(!d)return;
  for(const [width,color] of [[12,'#262e30'],[9,'#faf8f2']]){
    svg('path',{d,fill:'none',stroke:color,'stroke-width':width/scale,
      class:'wall-band','stroke-linecap':'square','pointer-events':'none'});
  }
}
function wallDimension(n,w,sign,scale,font,boxes,editable){
  const length=w.length*scale;
  const text=svg('text',{'data-wall':w.index,'font-size':font,'font-weight':600,
    'text-anchor':'middle',fill:'#35454a',stroke:'#fffefa','paint-order':'stroke','stroke-width':3/scale,
    y:font*.34,x:0},wallDisplayLabel(w,measureUnit,true));
  const width=labelWidth(text)+(narrowWorkspace.matches&&!printView?6/scale:0);
  if(length<width*scale+14){text.remove();return false;}
  const a=w.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),offset=20/scale;
  const x=n.p.x+sign*s*offset,y=n.p.y-sign*c*offset;
  const dx=(Math.abs(c)*width+Math.abs(s)*font)/2+3/scale,dy=(Math.abs(s)*width+Math.abs(c)*font)/2+3/scale;
  const group=svg('g',{transform:'translate('+x+' '+y+') '+labelTransform(w.angle,pose),
    ...(editable?{class:'wall-measure','data-edit-wall':w.index,role:'button',tabindex:0,'aria-label':'Edit wall measurement '+text.textContent}:{})});
  const r=w.length/2,t=4/scale,g=width/2+5/scale;
  const d='M'+(-r)+' 0H'+(-g)+' M'+g+' 0H'+r+' M'+(-r-t)+' '+t+'l'+(2*t)+' '+(-2*t)+' M'+(r-t)+' '+t+'l'+(2*t)+' '+(-2*t);
  group.append(svg('path',{d,fill:'none',stroke:'#748182','stroke-width':1/scale,'pointer-events':'none'}));
  if(editable)group.append(svg('rect',{x:-g,y:-15/scale,width:g*2,height:30/scale,fill:'transparent'}));
  group.append(text);
  boxes.push({left:x-dx,right:x+dx,top:y-dy,bottom:y+dy});
  return true;
}
function beamCaption(f,frame,scale,font,boxes,target){
  const drop=measuredBeamDrop(f,roomDetails(actions).slab,features());
  const title=(f.approximate?'≈ ':'')+'Beam drop '+(drop==null?'pending':f.heightReading?.from==='sunken'?measure(f.heightReading.mm)+' from sunken slab':measure(drop));
  const el=svg('text',{...target,class:'beam-caption',x:0,y:font*.34,'font-size':font,
    'text-anchor':'middle','font-weight':650,fill:'#135337',stroke:'#e2f7de','stroke-width':2/scale,'paint-order':'stroke'},
    title+'  ·  Width '+measure(frame.W));
  if(frame.L<frame.W){
    // A cross-wall measurement can store the long side across its host wall.
    // Orient the caption along the drawn beam without inferring a new width.
    const {at,L,W}=frame;
    frame={L:W,W:L,at:(x,y)=>at(y,x)};
    el.textContent=title;
  }
  const start=frame.at(0,0),end=frame.at(frame.L,0);
  const c=(end.x-start.x)/frame.L,s=(end.y-start.y)/frame.L;
  const angle=Math.atan2(s,c)*180/Math.PI;
  // Leave room for the centre guide and draggable + on small plans.
  const compactPlan=!printView&&document.body.classList.contains('planning')&&frame.L*scale<460;
  if(compactPlan)el.textContent=title;
  for(const [caption,padding] of [[el.textContent,2],[title,1],[title,-1]]){
    el.textContent=caption;
    const len=labelWidth(el);
    if(len>frame.L*.96)continue;
    const dx=(Math.abs(c)*len+Math.abs(s)*font)/2+padding/scale;
    const dy=(Math.abs(s)*len+Math.abs(c)*font)/2+padding/scale;
    for(const frac of compactPlan?[.25,.75,.37,.63,.5]:[.5,.37,.63,.25,.75]){
      if(Math.min(frac,1-frac)*frame.L<len/2+2/scale)continue;
      const {x,y}=frame.at(frac*frame.L,frame.W/2+(padding<0?-2/scale:0));
      if(boxes.some(b=>x-dx<b.right&&x+dx>b.left&&y-dy<b.bottom&&y+dy>b.top))continue;
      el.setAttribute('transform','translate('+x+' '+y+') '+labelTransform(angle,pose));
      boxes.push({left:x-dx,right:x+dx,top:y-dy,bottom:y+dy});
      return true;
    }
  }
  el.remove();return false;
}
// Label compact solids from the room side. Never move the surveyed footprint.
function callout(n,f,scale,font,boxes,target,walls){
  const opening=gapTypes.has(f.kind),column=f.kind==='Column',ink=opening?'#1d5255':column?'#16191a':'#aa1f2c';
  // An outline's extent is not a measured pipe diameter. A drawn route
  // stores its diameter separately, even for vertical segments.
  const diameter=f.edgePipe?edgePipeSize(f).diameter:f.route?.width??(f.outline?f.pipeDiameter:f.span>=f.width?f.width:null);
  const label=f.kind==='WallCutout'?featureName(f)+' · '+measure(f.span)+(f.height!=null?' × '+measure(f.height):'')+
    (f.topDrop!=null?' · Top drop '+measure(f.topDrop):''):opening?planFeatureName(f)+' · '+measure(f.span):column?featureName(f)+' · '+sizeText(f):
    (f.approximate?'≈ ':'')+'Fire pipe'+(diameter!=null?' Ø '+measure(diameter):'')+(f.drop!=null?' · Drop '+measure(f.drop):'');
  const el=svg('text',{...target,'text-anchor':'middle','font-size':font,'font-weight':600,
    class:'object-callout',fill:ink,stroke:'white','stroke-width':3/scale,'paint-order':'stroke'},label);
  const half=labelWidth(el)/2,pt=n.p,pts=opening?[along(walls[f.wall],f.run),along(walls[f.wall],f.run+f.span)]:footprint(walls[f.wall],f);
  const dx=Math.max(...pts.map(q=>Math.abs(q.x-pt.x))),dy=Math.max(...pts.map(q=>Math.abs(q.y-pt.y)));
  const v=board.viewBox.baseVal,swap=pose.rotation%180;
  const view=swap?{x:v.x+(v.width-v.height)/2,y:v.y+(v.height-v.width)/2,width:v.height,height:v.width}:v;
  const dir=pt.x>view.x+view.width/2?-1:1,vert=pt.y>view.y+view.height/2?-1:1;
  const candidates=[];
  if(opening&&dy>=dx)candidates.push([dir*(half+font*2.4),0]);
  if(opening&&dx>dy){
    // Keep a jamb label inside the room when beams crowd one end of the opening.
    for(const step of [1.85,3.5,5]){
      const y=vert*(dy+font*step);
      candidates.push([0,y],[(view.x+view.width/2-pt.x)*.5,y],[view.x+view.width/2-pt.x,y]);
    }
    candidates.push([0,-vert*(dy+font*1.85)]);
  }
  else if(!column&&dx>dy)candidates.push([0,-dy-font*1.5],[0,dy+font*1.5]);
  for(const v of [vert,-vert])for(const d of [dir,-dir])
    for(const step of [1.5,3.4,4.25,5]){
      candidates.push([d*(half+font*1.7),v*(dy+font*step)]);
      if(step>3)candidates.push([d*(half+font*4.1),v*(dy+font*step)]);
    }
  candidates.push([dir*(half+dx+font),0],[0,vert*(dy+font*1.7)]);
  for(const [u,v] of candidates){
    const x=pt.x+u,y=pt.y+v,left=x-half,right=x+half,top=y-font*.65,bottom=y+font*.65;
    if(left<view.x||right>view.x+view.width||top<view.y||bottom>view.y+view.height||
      boxes.some(b=>left<b.right+4/scale&&right>b.left-4/scale&&top<b.bottom&&bottom>b.top))continue;
    el.setAttribute('x',x);el.setAttribute('y',y+font*.35);orientText(el);
    const beside=Math.abs(u)>half;
    const endX=beside?x-Math.sign(u)*(half+font*.25):pt.x,endY=y-Math.sign(v)*(beside?0:font*.7);
    const leader=svg('path',{d:'M'+pt.x+' '+pt.y+' L'+endX+' '+endY,fill:'none',stroke:ink,'stroke-width':1/scale,'pointer-events':'none'});
    el.before(leader);boxes.push({left,right,top,bottom});return true;
  }
  el.remove();return false;
}
// One dimension per visible span, from the object edge toward the next
// face. Full precision and crowded measurements stay in the register.
// These are saved-plan readings only. Draft guides and interactive gap edits
// always use the current object, including at every move and resize.
let savedGaps;
function planGaps(walls,objects,f){
  if(!savedGaps||savedGaps.actions!==actions)savedGaps={actions,readings:new Map()};
  const map=savedGaps.readings;
  if(!map.has(f))map.set(f,obstacleClearances(walls,objects,f));
  return map.get(f);
}
function dimensionGaps(walls,objects,boxes,scale){
  const visible=objects.filter(f=>visibleLayer(f.kind)),seen=new Set();
  const lookup=faceLookup(walls,visible);
  for(const f of visible){
    if(!['Beam','Column','Duct','FirePipe'].includes(f.kind)||f.route?.turn)continue;
    const frame=straightFrame(walls,f);
    if(!frame)continue;
    const {gaps,fit}=planGaps(walls,objects,f);
    if(fit?.outside)continue;
    for(const g of gaps){
      if(!g.end||g.mm<=0)continue;
      const neighbor=lookup(g,f);
      const pair=neighbor&&[visible.indexOf(f),neighbor.index].sort().join('/');
      if(pair&&seen.has(pair))continue;
      const {end,mm}=neighbor??g;
      const vertical=g.side==='Top'||g.side==='Bottom',span=mm*scale;
      if(span<48||(!printView&&narrowWorkspace.matches&&objects.length>7&&zoom<1.65&&!$('allLabels').checked&&span<105))continue;
      const text=measure(Number(mm.toFixed(2)));
      const need=text.length*6+12;
      if(span<need)continue;
      const x=(end.x+g.start.x)/2,y=(end.y+g.start.y)/2;
      const dx=(vertical?7:span/2-3)/scale,dy=(vertical?span/2-3:7)/scale;
      if(boxes.some(b=>x-dx<b.right&&x+dx>b.left&&y-dy<b.bottom&&y+dy>b.top))continue;
      const r=span/2,k=need/2-2;
      if(pair)seen.add(pair);
      const editable=!printView&&!postPlan&&!sketchKind&&preferredMode!=='pan'&&
        (editableSurveyGap(walls,f,g.side)||gapMovement(f,walls[f.wall],g.side))&&
        (!neighbor||nearestFace(walls,objects,g,f)?.object===neighbor.object);
      const group=svg('g',{class:'sheet-gap','pointer-events':'none',
        transform:'translate('+x+' '+y+') '+labelTransform(vertical?-90:0,pose)+' scale('+(1/scale)+')'});
      const d='M'+(-r)+' 0H'+(-k)+' M'+k+' 0H'+r+' M'+(-r-2)+' 2l4 -4 M'+(r-2)+' 2l4 -4';
      group.append(svg('path',{d,stroke:'#68847b','stroke-width':1,fill:'none'}),
        svg('text',{x:0,y:3.8,'text-anchor':'middle','font-size':11,fill:'#346156','font-weight':550,stroke:'white','stroke-width':2,'paint-order':'stroke'},text));
      if(editable){
        const open=()=>openPlanDistance(f,g.side,neighbor?.object);
        const hit=svg('rect',{x:-need/2,y:-16,width:need,height:32,rx:6,fill:'transparent',
          'pointer-events':'all','data-distance':g.side,role:'button',tabindex:0,cursor:'pointer',
          'aria-label':featureName(f)+' · '+viewSide(g.side,pose)+' · '+text});
        hit.openReading=open;
        hit.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();open();}};
        group.append(hit);
      }
      boxes.push({left:x-dx,right:x+dx,top:y-dy,bottom:y+dy});
    }
  }
}
let camera=null,settleView=0,registerSnapshot=null;
function positionViewport(){
  const {cx,cy,box}=viewBoxFor(camera,pan,zoom,pose.rotation);
  board.setAttribute('viewBox',box.join(' '));
  planWorld.setAttribute('transform',viewTransform(pose,cx,cy));
}
// Keep the same SVG nodes throughout trackpad, pan and pinch gestures.
// Reflow labels at the final zoom, not on every event.
function moveViewport(){
  if(!camera||printView||resizeDrag||move)return;
  positionViewport();
  postPlan?.measure?.paint();
  if(camera.zoom!==zoom){
    camera.zoom=zoom;
    $('minus').disabled=zoom<=.25;
    $('plus').disabled=zoom>=12;
    $('zoomValue').textContent=Math.round(zoom*100)+'%';
    drawScale(camera.scale*zoom);
    clearTimeout(settleView);
    settleView=setTimeout(()=>{if(!move&&!resizeDrag&&!drag&&!printView)draw();},145);
  }
}
// Avoid forcing an SVG layout after every new label. Only the label collision
// boxes use these estimates. Coordinates and export dimensions stay in mm.
const ruler=document.createElement('canvas').getContext('2d');
const labelWidths=new Map();
function labelWidth(el){
  const font=(el.getAttribute('font-weight')||400)+' 100px '+drawingFont;
  const id=font+'|'+el.textContent;
  if(!labelWidths.has(id)){
    if(labelWidths.size>=1200)labelWidths.clear();
    if(!ruler)return el.getComputedTextLength();
    ruler.font=font;
    labelWidths.set(id,ruler.measureText(el.textContent).width/100);
  }
  return labelWidths.get(id)*Number(el.getAttribute('font-size'));
}
const drawingFont=getComputedStyle(board).fontFamily;
// Look for a free part of the duct before moving its caption to another row.
// Check all four corners in the duct's own frame, including rotated sections.
function ductLabelShift(frame,boxes,left,right,top,bottom,pad){
  if(!frame)return 0;
  const row=boxes.filter(b=>top<b.bottom+pad&&bottom>b.top-pad);
  if(!row.some(b=>left<b.right+pad&&right>b.left-pad))return 0;
  const fits=x=>[left+x,right+x].every(u=>[top,bottom].every(v=>{
    const p=frame.project({x:u,y:v});
    return p.x>=pad&&p.x<=frame.L-pad&&p.y>=pad&&p.y<=frame.W-pad;
  }));
  const shifts=row.flatMap(b=>[b.left-right-pad,b.right-left+pad]).sort((a,b)=>Math.abs(a)-Math.abs(b));
  return shifts.find(x=>fits(x)&&!row.some(b=>left+x<b.right+pad-1e-6&&right+x>b.left-pad+1e-6))??0;
}
// Place phone callouts in drawing coordinates so both the leader and its
// tap target follow zoom, rotation and mirroring. Never change survey geometry.
function planCallouts(paths,walls,boxes,scale,bounds,editable){
  const px=1/scale,blocked=[];
  for(const path of paths){
    if(!visibleLayer(path.layer))continue;
    const points=path.points.concat(path.extrema||[]);
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const pad=(path.layer==='Wall'?7:2)*px;
    blocked.push({left:Math.min(...xs)-pad,right:Math.max(...xs)+pad,
      top:Math.min(...ys)-pad,bottom:Math.max(...ys)+pad});
  }
  // The product overlay is drawn later. Keep callouts out of its space.
  if(document.body.classList.contains('planning')&&walls.length){
    const corners=walls.flatMap(w=>[w.start,w.end,...arcExtrema(w)]);
    const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
    blocked.push({left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)});
  }
  return (anchor,rows,target,normal)=>{
    const font=(outdoor.checked?13:11.5)*px,line=font*1.18;
    const labels=rows.map((row,i)=>svg('text',{x:0,y:(i-(rows.length-1)/2)*line+font*.33,
      'font-size':font,'font-weight':550,'text-anchor':'middle',fill:'#213f42'},row));
    const w=Math.max(...labels.map(labelWidth))*.54+3*px,h=rows.length*line/2+2*px;
    const wall=target['data-wall']!=null;
    const dirs=normal?[normal]:[{x:0,y:-1},{x:0,y:1},{x:-1,y:0},{x:1,y:0}];
    const overlaps=b=>x-w<b.right&&x+w>b.left&&y-h<b.bottom&&y+h>b.top;
    let x,y;
    // Search in short lanes parallel to the wall before trying a longer leader.
    for(const reach of [12,32,52,72])for(const shift of [0,-18,18,-40,40,-70,70,-96,96])for(const d of dirs){
      x=anchor.x+d.x*(w+reach*px)-d.y*shift*px;
      y=anchor.y+d.y*(h+reach*px)+d.x*shift*px;
      if(x+w<bounds.xmin||x-w>bounds.xmax||y+h<bounds.ymin||y-h>bounds.ymax)continue;
      x=Math.max(bounds.xmin+w,Math.min(x,bounds.xmax-w));
      y=Math.max(bounds.ymin+h,Math.min(y,bounds.ymax-h));
      if(x+w>bounds.xmax||y+h>bounds.ymax||boxes.some(overlaps)||blocked.some(overlaps))continue;
      const endX=Math.max(x-w,Math.min(anchor.x,x+w)),endY=Math.max(y-h,Math.min(anchor.y,y+h));
      // Route around the preceding dimension at a stepped corner.
      const crosses=(a,b)=>boxes.some(box=>Math.min(a.x,b.x)<box.right&&Math.max(a.x,b.x)>box.left&&
        Math.min(a.y,b.y)<box.bottom&&Math.max(a.y,b.y)>box.top);
      const end={x:endX,y:endY};
      let leader='M'+anchor.x+' '+anchor.y;
      if(crosses(anchor,end)){
        const exit={x:anchor.x+d.x*7*px,y:anchor.y+d.y*7*px};
        const elbow=Math.abs(d.x)>Math.abs(d.y)?{x:exit.x,y:endY}:{x:endX,y:exit.y};
        if(crosses(anchor,exit)||crosses(exit,elbow)||crosses(elbow,end))continue;
        leader+='L'+exit.x+' '+exit.y+'L'+elbow.x+' '+elbow.y;
      }
      svg('path',{d:leader+'L'+endX+' '+endY,fill:'none',stroke:'#547473','stroke-width':px,'pointer-events':'none'});
      const attrs=editable&&wall?{'data-edit-wall':target['data-wall'],class:'wall-measure',role:'button',
        tabindex:0,'aria-label':'Edit wall measurement '+rows[0]}:{};
      const group=svg('g',{...target,...attrs,'data-callout':wall?'wall':normal?'opening':'pipe',
        transform:'translate('+x+' '+y+') '+labelTransform(0,pose)});
      group.append(svg('rect',{x:-w,y:-h,width:w*2,height:h*2,fill:'#fffefa',rx:3*px}),...labels);
      boxes.push({left:x-w-2*px,right:x+w+2*px,top:y-h-2*px,bottom:y+h+2*px});
      return true;
    }
    labels.forEach(el=>el.remove());
    return false;
  };
}
function draw(){
  const blank=!steps().length;
  const designer=document.body.dataset.staff==='designer';
  $('finishWord').hidden=blank||designer;
  $('reviewWord').hidden=blank||!designer;
  $('filesWord').hidden=!blank;
  if(blank)$('startSite').textContent=roomDetails(actions).siteClient!=null?'Edit site details':'Start site survey';
  clearTimeout(settleView);
  const {walls,paths,notes}=displayedScene();
  // Use the full saved list, even when a layer is hidden or a draft replaces a path.
  const featureIndices=new Map(features().map((object,index)=>[object,index]));
  const objectIndex=object=>object===lastValid?'draft':(featureIndices.get(object)??-1);
  $('options').hidden=!!(placement||pickingRun||tool);
  const selected=printView?null:pickingRun?.preview || (placement ? lastValid : tool ? hovering : featureIndices.has(inspected) ? inspected : null);
  clearWallPreview();planWorld.replaceChildren();
  $('snapHint').hidden=true;
  const end=walls.at(-1)?.end||origin;
  const points=[origin,...walls.flatMap(arcExtrema),...paths.flatMap(p=>p.points.concat(p.extrema||[])),...notes.map(n=>n.p)];
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const extent=Math.max(2000,Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  const compactFit=narrowWorkspace.matches&&!printView&&board.clientWidth>=370;
  const pad=extent*(compactFit ? .165 : .20), fs=extent*.030;
  if(!move&&!resizeDrag){
    camera=walls.length?{x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2,
      width:Math.max(...xs)-Math.min(...xs)+2*pad,height:Math.max(...ys)-Math.min(...ys)+2*pad,zoom}:null;
    if(camera)positionViewport();else board.setAttribute('viewBox','-1500 -1500 3000 3000');
  }
  if(!camera)planWorld.setAttribute('transform',viewTransform(pose));
  planWorld.viewPose=pose;
  const {rotation,flipX,flipY}=pose;
  for(const [id,on] of [['flipHorizontal',flipX],['flipVertical',flipY]]){
    $(id).disabled=!walls.length&&!on;
    $(id).setAttribute('aria-pressed',String(on));
  }
  const rotate=$('rotateView');
  // Keep rotation independent of the zoom strip, which can disappear when
  // opening a room, drawing its first wall or using the phone keyboard.
  const separate=!walls.length||distance(end,origin)>1e-6||document.documentElement.classList.contains('keyboard-open');
  if(separate&&rotate.parentElement!==surface)surface.append(rotate);
  else if(!separate&&rotate.parentElement===surface)$('minus').before(rotate);
  rotate.querySelector('span').textContent=rotation?rotation+'°':separate?'Rotate':'';
  rotate.setAttribute('aria-label','Rotate drawing clockwise 90 degrees. Current view '+rotation+' degrees');
  planWorld.dataset.rotation=rotation;
  const view=board.getBoundingClientRect(),matrix=planWorld.getScreenCTM();
  const scale=screenScale(matrix)||1;
  const inv=matrix.inverse();
  const cornerA=new DOMPoint(view.left+3,view.top+4).matrixTransform(inv);
  const cornerB=new DOMPoint(view.right-3,view.bottom-4).matrixTransform(inv);
  const xmin=Math.min(cornerA.x,cornerB.x),xmax=Math.max(cornerA.x,cornerB.x);
  const ymin=Math.min(cornerA.y,cornerB.y),ymax=Math.max(cornerA.y,cornerB.y);
  if(camera)camera.scale=scale/zoom;
  const closedPlan=walls.length>=2&&distance(end,origin)<1e-6;
  const winding=wallWinding(walls,notes);
  const band=visibleLayer('Wall')&&wallBand(paths,walls,winding,closedPlan,scale);
  if(closedPlan && visibleLayer('Wall')){
    const boundary={points:walls.map(w=>w.start),bulges:walls.map(w=>2*w.rise/w.length)};
    svg('path',{class:'room-paper',d:scenePath(boundary),'pointer-events':'none','aria-hidden':'true'});
  }
  // Put generous touch targets underneath the real linework. A direct hit
  // on a neighbouring pipe must win over another object's invisible padding.
  const touchTargets=narrowWorkspace.matches&&!printView&&!ink&&!tool&&!pickingRun&&!placement
    ?svg('g',{'aria-hidden':'true',fill:'none',stroke:'transparent','stroke-width':22,'pointer-events':'stroke'}):null;
  if(paths.some(p=>p.layer==='SunkenSlab')){
    const pitch=10/scale;
    const hatch=svg('pattern',{id:'sunkenHatch',patternUnits:'userSpaceOnUse',width:pitch,height:pitch});
    hatch.append(svg('rect',{width:pitch,height:pitch,fill:'#ede5fc'}),
      svg('path',{d:'M0 '+pitch+'L'+pitch+' 0',stroke:'#b6a1db','stroke-width':1/scale}));
  }
  for (const p of [...drawingOrder(paths),...openingSymbols(walls,notes,band||5.5/scale)]){
    if(p.headIndex!=null)continue;
    if(!visibleLayer(p.layer)&&p.feature!==selected&&!tape&& !beamPicking)continue;
    const path=scenePath(p);
    const colour=({Structure:'#735031',Services:'#176c80',Ceiling:'#725685'})[catalogue[p.layer]?.group]||'#283e46';
    const style={'data-ink':p.layer,'data-plan-layer':layerFor(p.layer),...(p.feature?{'data-object':objectIndex(p.feature)}:{}),opacity:selected&&p.feature!==selected&&!printView ? .42:1,fill:p.closed?colour:'none','fill-opacity':.16,stroke:colour,'stroke-width':p.closed?2:3,'vector-effect':'non-scaling-stroke'};
    if(p.symbol&&p.layer==='Window')svg('path',{d:path,stroke:'#fff','stroke-width':2.8,fill:'none','vector-effect':'non-scaling-stroke','pointer-events':'none'});
    if(p.symbol)Object.assign(style,{stroke:p.layer==='Door'?'#35685b':'#176c80','stroke-width':p.bulge?1.15:1.65,...(p.bulge?{'stroke-dasharray':p.feature.swing&&p.feature.swing!=='auto'?'none':'4 3'}:{})});
    if(p.layer==='Wall')Object.assign(style,{stroke:'#252f30','stroke-width':1.7});
    if(p.layer==='WallCutout')Object.assign(style,{stroke:'#273f68','stroke-width':1.25});
    if(p.layer==='Column')Object.assign(style,{stroke:'#111315',fill:'#111315','fill-opacity':1});
    if(p.layer==='SunkenSlab')Object.assign(style,{stroke:'#7953a2',fill:'url(#sunkenHatch)','fill-opacity':.85,'stroke-width':1.6});
    if(p.layer==='Beam')Object.assign(style,{stroke:'#439166',fill:'#bdebc7','fill-opacity':.92,'stroke-width':1.5});
    if(p.layer==='FirePipe')Object.assign(style,{stroke:'#c52133',fill:'#ef4854','fill-opacity':.95,'stroke-width':2});
    if(p.outletIndex!=null){
      if(!printView&&outletEdit?.host===p.feature&&outletEdit.index===p.outletIndex)continue;
      style['data-outlet']=p.outletIndex;
      style.stroke='#075d60';style['stroke-width']=p.closed?2:1.25;
      if(p.closed){style.fill='#a1e6de';style['fill-opacity']=1;}
    }
    if(p.wallIndex!=null){
      style['data-wall']=p.wallIndex;
      if(selectedWall===p.wallIndex&&!printView){style.stroke='#147562';style.class='selected-wall';}
      if(!printView)svg('path',{d:path,'data-wall':p.wallIndex,fill:'none',stroke:'transparent','stroke-width':desktopPointer.matches?14:24,'vector-effect':'non-scaling-stroke'});
    }
    const element=p.center?'circle':'path';
    const shape=p.center?{cx:p.center.x,cy:p.center.y,r:p.feature?.pointOnly?5/scale:p.radius}:{d:path};
    if(touchTargets&&p.feature)touchTargets.append(svg(element,{...shape,...(p.outletIndex!=null?{'data-outlet':p.outletIndex}:{}),'data-object':style['data-object'],'vector-effect':'non-scaling-stroke'}));
    svg(element,{...shape,...style});
  }
  const labelSize = printView?fs:Math.min(16/scale,Math.max(fs,(outdoor.checked?14:12)/scale));
  const pins=(!printView&&!ink&&!tool&&!placement&&!pickAnchor&&!pickingRun&&roomDetails(actions).marks)||[];
  const padPin=14/scale;
  const labelBoxes=pins.map(({x,y})=>({left:x-padPin,right:x+padPin,top:y-padPin,bottom:y+padPin}));
  // Keep the duct label and wall dimensions clear of small, tappable grilles.
  for(const p of paths)if(p.closed&&p.outletIndex!=null&&visibleLayer(p.layer)){
    const xs=p.points.map(q=>q.x),ys=p.points.map(q=>q.y);
    labelBoxes.push({left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)});
  }
  for(const path of paths)if(path.headPoint&&visibleLayer(path.feature.kind)){
    const p=path.center,r=11.5/scale;
    labelBoxes.push({left:p.x-r,right:p.x+r,top:p.y-r,bottom:p.y+r});
    if(path.facing!=null){
      const angle=path.facing*Math.PI/180,x=p.x+30*Math.cos(angle)/scale,y=p.y+30*Math.sin(angle)/scale;
      labelBoxes.push({left:Math.min(x,p.x)-5/scale,right:Math.max(x,p.x)+5/scale,top:Math.min(y,p.y)-5/scale,bottom:Math.max(y,p.y)+5/scale});
    }
  }
  const editableLabels=!printView&&!ink&&!tool&&!placement&&!pickAnchor&&!pickingRun&&
    drawingMode(walls.length>0&&distance(end,origin)<1e-6)!=='pan';
  // At overview scale, leave the routing visible. Zooming in or choosing
  // All labels restores the service annotations. Every object stays tappable.
  const compactNotes=!printView&&(!!postPlan||narrowWorkspace.matches&&zoom<1.65&&features().length>7)&&!$('allLabels').checked;
  const captioned=new Set();
  if((printView||$('showSizes').checked)&&!headEdit&&!outletEdit){
    for(const n of notes){
      const f=n.feature;
      if(!f||f.kind!=='Beam'||n.headIndex!=null||selected&&selected!==f||!visibleLayer(f.kind))continue;
      const frame=straightFrame(walls,f);
      if(compactNotes&&!selected&&frame&&(f.span*scale<105||f.width*scale<11))continue;
      if(frame&&beamCaption(f,frame,scale,compactNotes?11/scale:labelSize,labelBoxes,{'data-object':objectIndex(f)}))captioned.add(f);
    }
  }
  // Reserve long dimensions before trying to place the smaller callouts.
  const useCallouts=(narrowWorkspace.matches||(!postPlan&&features().length<=12))&&!printView&&!selected&&!placement&&!pickingRun&&
    !$('allLabels').checked&&zoom<1.65;
  const callout=useCallouts&&planCallouts(paths,walls,labelBoxes,scale,{xmin,xmax,ymin,ymax},editableLabels);
  const wallNotes=notes.filter(n=>n.wallIndex!=null);
  if(callout)wallNotes.sort((a,b)=>walls[b.wallIndex].length-walls[a.wallIndex].length);
  for(const n of [...wallNotes,...notes.filter(n=>n.wallIndex==null)]){
    if(captioned.has(n.feature))continue;
    if(n.headIndex!=null||n.outletIndex!=null||headEdit&&!printView)continue;
    if(!visibleLayer(n.feature?.kind||'Wall')&&n.feature!==selected)continue;
    const ref=objectIndex(n.feature);
    const target=n.feature?{'data-object':ref}:n.wallIndex!=null?{'data-wall':n.wallIndex}:{};
    if(n.feature && gapTypes.has(n.feature.kind)){
      const f=n.feature,w=walls[f.wall],a=along(w,f.run),b=along(w,f.run+f.span);
      svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'transparent','stroke-linecap':'round','stroke-width':20,'vector-effect':'non-scaling-stroke',...target});
      for(const pt of [a,b])svg('circle',{cx:pt.x,cy:pt.y,class:'jamb',r:fs*.17,fill:'#18746a',...target});
    }
    if(selected || placement || pickingRun || (!printView && (ink||!$('showSizes').checked) && n.feature))continue;
    if(n.wallIndex!=null&&closedPlan&&!walls[n.wallIndex].rise&&
       wallDimension(n,walls[n.wallIndex],winding,scale,labelSize,labelBoxes,editableLabels))continue;
    if(callout&&closedPlan&&n.wallIndex!=null&&!walls[n.wallIndex].rise){
      const w=walls[n.wallIndex],angle=w.angle*Math.PI/180;
      if(callout(n.p,[wallDisplayLabel(w,measureUnit,true)],target,
        {x:winding*Math.sin(angle),y:-winding*Math.cos(angle)})||narrowWorkspace.matches)continue;
    }
    if(compactNotes&&n.feature&&!n.feature.destination&&!['Column','SunkenSlab','WallCutout'].includes(n.feature.kind))continue;
    if(callout&&closedPlan&&['Window','Door'].includes(n.feature?.kind)&&!walls[n.feature.wall].rise){
      const f=n.feature,angle=walls[f.wall].angle*Math.PI/180;
      const outward={x:winding*Math.sin(angle),y:-winding*Math.cos(angle)};
      if(callout(n.p,[planFeatureName(f),(f.approximate?'≈ ':'')+measure(f.span)],target,outward))continue;
      if(f.destination){
        if(callout(n.p,[f.destination],target,{x:-outward.x,y:-outward.y}))continue;
      }else if(narrowWorkspace.matches)continue;
    }
    const compact=narrowWorkspace.matches&&!printView&&zoom===1;
    const ss=n.feature?.kind==='SunkenSlab';
    const label=ss?'SS'+(features().filter(o=>o.kind==='SunkenSlab').indexOf(n.feature)+1||'')+' · '+sizeText(n.feature):n.feature?planFeatureName(n.feature)+' · '+sizeText(n.feature):
      n.wallIndex!=null?wallDisplayLabel(walls[n.wallIndex],measureUnit,compact):n.text;
    const compactLabel=compact&&n.feature?.destination?n.feature.destination:compact?label.replace(' · Clear width ',' · Clear '):label;
    const primaryLabel=svg('text',{...target,x:n.p.x,y:n.p.y-labelSize*.25,'font-size':labelSize,'text-anchor':'middle',fill:'#243e46',stroke:'white','stroke-width':fs*.16,'paint-order':'stroke'},compactLabel);
    if(n.feature?.route&&editableLabels)primaryLabel.setAttribute('data-route-label',ref);
    const labels=[primaryLabel];
    if(n.feature){
      const f=n.feature;
      const drop=ss||f.kind==='Beam'?measuredBeamDrop(f,roomDetails(actions).slab,features()):f.kind==='AC'&&f.heightReading&&f.heightReading.from!=='slab'
        ?acDrop(f,roomDetails(actions).slab,features()):f.drop;
      const line=pipeKinds.has(f.kind)&&f.heightReading?.from!=='floor'&&Number.isFinite(f.heightReading?.mm??drop)?
        'Bottom · '+measure(f.heightReading?.mm??drop)+(f.heightReading?.from==='sunken'?' below sunken slab':f.heightReading?.from==='beam'?' below beam':' below slab'):
        f.heightReading?.from==='sunken'?measure(f.heightReading.mm)+' below sunken slab':ss?'Drop '+(drop==null?'pending':measure(drop)):f.kind==='Beam'?'Beam drop '+(drop==null?'pending':measure(drop)):drop!=null?'↓ '+Number(drop.toFixed(3))+' mm below slab':
        f.underside!=null?'Underside '+f.underside+' mm above floor':
        f.kind==='AC'&&f.heightReading?.from==='floor'?f.heightReading.mm+' mm above floor':'';
      if(line)labels.push(svg('text',{...target,x:n.p.x,y:n.p.y+labelSize*.86,'font-size':labelSize*.78,'text-anchor':'middle',fill:'#344f59',stroke:'white','stroke-width':fs*.14,'paint-order':'stroke'},line));
    }
    if(callout&&pipeKinds.has(n.feature?.kind)&&!n.feature.route&&!n.feature.outline){
      const f=n.feature;
      // Keep diameter and the measured level together, clear of the pipe outline.
      const rows=[(f.approximate?'≈ ':'')+featureName(f),...sizeText({...f,approximate:false}).split(' · ')];
      if(labels[1])rows.push(labels[1].textContent.replace(' below slab',''));
      if(!callout(n.p,rows,target)){
        // In a narrow margin retain the diameter and level. The full run
        // length is also available on selection or when zoomed in.
        if(!callout(n.p,rows.filter(row=>!row.endsWith(' run')),target)&&!narrowWorkspace.matches)continue;
      }
      labels.forEach(el=>el.remove());
      continue;
    }
    const bounds=labels.map(label=>{
      // Small optical font sizes can be wider than the cached 100px estimate.
      const width=labelWidth(label)*(n.feature?.outlets?.length?1.12:1.06)+4/scale,height=Number(label.getAttribute('font-size'))*1.16;
      return {x:Number(label.getAttribute('x'))-width/2,y:Number(label.getAttribute('y'))-height*.8,width,height};
    });
    let left=Math.min(...bounds.map(b=>b.x)), right=Math.max(...bounds.map(b=>b.x+b.width));
    const top=bounds[0].y, bottom=bounds.at(-1).y+bounds.at(-1).height;

    let dx=zoom===1?Math.min(Math.max(0,xmin-left),xmax-right):0;
    if(n.feature?.outlets?.length&&!dx){
      const shift=ductLabelShift(ductFrame(walls,n.feature),labelBoxes,left,right,top,bottom,3/scale);
      if(left+shift>=xmin&&right+shift<=xmax)dx=shift;
    }
    left+=dx;right+=dx;
    let dy=0;
    // Keep adjacent wall and opening measurements legible without moving the survey geometry.
    for(let lane=1;lane<=labelBoxes.length*2;lane++){
      const overlaps=labelBoxes.some(b=>left<b.right && right>b.left && top+dy<b.bottom && bottom+dy>b.top);
      if(!overlaps)break;
      dy=(lane%2?-1:1)*Math.ceil(lane/2)*(bottom-top+labelSize*.5);
    }
    if(zoom===1)dy=Math.max(ymin-top,Math.min(ymax-bottom,dy));
    const crowded=labelBoxes.some(b=>left<b.right&&right>b.left&&top+dy<b.bottom&&bottom+dy>b.top);
    if(!n.feature?.destination&&!printView&&!$('allLabels').checked&&(crowded||Math.abs(dy)>labelSize*1.8||right-left>xmax-xmin)){
      labels.forEach(el=>el.remove());continue;
    }
    for(const label of labels)orientText(label);
    for(const label of labels)if(dx||dy)label.setAttribute('transform','translate('+dx+' '+dy+') '+(label.getAttribute('transform')||''));
    if(editableLabels&&n.wallIndex!=null){
      // Keep the tap target centred on the displayed label even after collision adjustment.
      const padY=Math.max(2/scale,((desktopPointer.matches?24:36)/scale-(bottom-top))/2);
      const button=svg('g',{class:'wall-measure','data-edit-wall':n.wallIndex,role:'button',
        tabindex:0,'aria-label':'Edit wall measurement '+primaryLabel.textContent});
      const hit=svg('rect',{x:left-4/scale,y:top+dy-padY,width:right-left+8/scale,
        height:bottom-top+2*padY,rx:5/scale,fill:'transparent'});
      button.append(hit,primaryLabel);
    }
    labelBoxes.push({left,right,top:top+dy-labelSize*.14,bottom:bottom+dy+labelSize*.14});
  }
  if(closedPlan&&visibleLayer('Wall')&&!selected&&!placement&&!ink&&!pickingRun&&!headEdit&&!outletEdit&&
      !tool&&!pickAnchor&&$('showGaps').checked)dimensionGaps(walls,features(),labelBoxes,scale);
  if(pickingRun?.start&&!pickingRun.preview){
    svg('circle',{cx:pickingRun.start.x,cy:pickingRun.start.y,r:5/scale,fill:'#147467',stroke:'white','stroke-width':1.5,'vector-effect':'non-scaling-stroke','pointer-events':'none'});
  }
  if(pickingRun?.diagonal&&pickingRun.start){
    const points=pickingRun.preview?footprint(walls[pickingRun.wall],pickingRun.preview).slice(0,2):[pickingRun.start];
    points.forEach((p,i)=>svg('text',{x:p.x,y:p.y-10/scale,'text-anchor':'middle','font-size':15/scale,'font-weight':700,
      fill:'#12594d',stroke:'white','stroke-width':3/scale,'paint-order':'stroke','pointer-events':'none'},i?'B':'A'));
  }
  $('splitColumn').hidden=!selected || !!tool || !!pickingRun || !crossingsFor(walls,selected).length;
  $('positionHelp').hidden=true;$('positionHelp').replaceChildren();
  $('guideObject').textContent=selected?featureName(selected)+(selected.pointOnly?' · centre to wall':' · wall gaps'):'';
  const actual=activeObject();
  const editingObject=!!placement?.original&&!headEdit&&!outletEdit&&!pickAnchor&&!printView;
  showTapSizes(editingObject);
  $('cutRun').hidden=!canTrim(actual)||!!tool||!!pickingRun;
  $('stairSteps').hidden=!!changedPlacement()||actual?.kind!=='Stair';
  $('connectRoute').hidden=!!changedPlacement()||!actual||actual.sprinklers?.length||actual.outlets?.length||actual.route||actual.outline&&!actual.freeRun||!routeKinds.has(actual.kind);
  $('repeatHere').hidden=!!changedPlacement()||!actual||actual.kind==='WallFace'||!!actual.pointOnly||!!actual.rotation||!!actual.outline;
  $('sideTools').hidden=!placement||placement.gap;
  if(placement&&!placement.gap){
    const {w,side}=placement;
    const a=w.angle*Math.PI/180;
    const dir=['below','left of','above','right of'][((Math.round(screenDirection(w.angle)/90)+(side*pose.sign<0?2:0))%4+4)%4];
    $('sideHint').textContent='W'+(w.index+1)+' · '+(Math.abs(w.angle%90)>.001?(side*pose.sign===1?'Right of arrow':'Left of arrow'):dir+' wall');
    $('flipRun').hidden=placement.round||$('mode')?.value==='full'||!$('orient')||$('orient').value==='wall';
    const mid=along(w,w.length/2),point=along(w,w.length/2,side*24/scale);
    const arrow=(from,to,dx,dy,color)=>{
      const at=(x,y)=>[to.x+(dx*x-dy*y)/scale,to.y+(dy*x+dx*y)/scale].join(',');
      svg('path',{d:'M'+from.x+','+from.y+' L'+at(0,0)+' M'+at(-6,-4)+' L'+at(0,0)+' '+at(-6,4),fill:'none',stroke:color,'stroke-width':2.5,'vector-effect':'non-scaling-stroke','pointer-events':'none'});
    };
    if(Math.abs(w.angle%90)>.001)arrow(along(w,w.length/2-15/scale),along(w,w.length/2+15/scale),Math.cos(a),Math.sin(a),'#be6826');
    arrow(mid,point,-side*Math.sin(a),side*Math.cos(a),'#be6826');
    if(lastValid&&!placement.round){
      const [s,t]=footprint(w,lastValid),d=distance(s,t);
      if(d*scale>18)arrow(s,t,(t.x-s.x)/d,(t.y-s.y)/d,'#007668');
    }
  }
  $('beamAxisLabel').hidden=!pickingRun?.between;
  $('fitBeam').hidden=true;
  $('anotherBeam').hidden=actual?.kind!=='Beam'||!!placement;
  $('objectActions').hidden=!actual||!!pickingRun||!!tool;
  $('nextSection').hidden=!actual?.route;
  const extendible=!!actual?.route&&!ink&&!changedPlacement()&&!!measuredPath(features(),actual,walls);
  $('continuePipe').hidden=$('morePipe').hidden=!extendible;
  if(!extendible||$('morePipe').dataset.uid!==actual.uid){
    $('morePipe').dataset.uid=extendible?actual.uid:'';
    $('morePipe').setAttribute('aria-expanded','false');
  }
  $('editShape').hidden=!actual||!!changedPlacement();
  $('editShape').textContent=actual?.outline||actual?.kind==='WallFace'?'Edit shape':'Edit details';
  $('copySize').hidden=!actual||!!changedPlacement()||!!actual.outline||actual.kind==='WallFace'||!!actual.stairs;
  $('rotateObject').hidden=!lastValid||!placement||placement.gap||placement.round||
    (lastValid.fitWall?lastValid.kind!=='Beam':![0,90].includes(lastValid.rotation)||lastValid.span===lastValid.width);
  $('addHead').hidden=!['FirePipe','Beam'].includes(actual?.kind)||!!changedPlacement()||!(placement?.original||inspected);
  $('addOutlet').hidden=actual?.kind!=='Duct'||!!changedPlacement()||!(placement?.original||inspected);
  const quick=$('quickTools');
  quick.hidden=printView||!!ink||!!pickingRun||!!pickAnchor||!actual||!selected;
  $('objectBar').hidden=quick.hidden||!!outletEdit||!!headEdit||!!postPlan||
    !!changedPlacement()||!(placement?.original||inspected);
  if(inspected!==justSaved||placement||unsaved)justSaved=null;
  const followUp=!!justSaved&&!$('objectBar').hidden&&document.body.dataset.staff!=='designer';
  $('objectBar').classList.toggle('saved-action',followUp);
  $('nextObject').hidden=!followUp;
  $('objectPhoto').hidden=!followUp||skipSiteMedia();
  $('savedTools').hidden=!followUp||extendible;
  if(followUp)$('anotherBeam').hidden=true;
  $('nextBeam').hidden=!followUp||justSaved.kind!=='Beam';
  if(!quick.hidden){
    for(const b of quick.querySelectorAll('[data-do]'))b.hidden=$(b.dataset.do).hidden;
    $('copyObject').hidden=$('quickDelete').hidden=$('objectBar').hidden;
    syncPaste();
    $('dragSize').hidden=!placement||actual.pointOnly;
    const ends=placement&&canTrim(actual);

    $('dragSize').setAttribute('aria-pressed',String(!!placement?.resizing));
    if(placement?.resizing&&!ends&&!$('dragSize').hidden){
      const w=placement.w;
      const corner=placement.gap?along(w,actual.run+actual.span):footprint(w,actual)[2];
      svg('circle',{cx:corner.x,cy:corner.y,r:7/scale,fill:'#147467',stroke:'white','stroke-width':2,'vector-effect':'non-scaling-stroke','pointer-events':'none'});
    }
    quick.hidden=![...quick.children].some(b=>!b.hidden);
  }
  $('heightTool').hidden=!actual||!verticalFields(actual.kind).some(([k])=>k==='drop');
  $('viewTools').hidden=!walls.length;
  $('routeTool').hidden=!walls.length;
  $('surveyScope').value=roomDetails(actions).scope??'room';
  const awaitingPosition=!!tool || !!pickingRun || !!placement;
  $('liveGaps').hidden=!headEdit&&!selected && !awaitingPosition;
  document.body.classList.toggle('placing-object',awaitingPosition||!!outletEdit||!!headEdit);
  if(!selected && awaitingPosition){
    const kind=placement?.kind || pickingRun?.kind || tool;
    $('guideObject').textContent=(catalogue[kind]?.label || 'Object')+' · wall gaps';
    $('guideValues').textContent=placement?($('placeError').textContent||'Check the dimensions below to calculate gaps.'):
      hoverIssue?hoverIssue:
      pickingRun?.diagonal?(pickingRun.message||(pickingRun.start?'Tap B on the same pipe edge.':'Tap A where the pipe starts, then B where it ends.')):
      pickingRun?.between?(pickingRun.message||'Swipe along the span or tap to use the selected direction.') :pickingRun?'Swipe or tap both ends. Touch a wall to fit.':'Move over the plan or touch it to see distances.';
    $('guideLevel').textContent='';
  }
  if(selected&&!outletEdit&&!headEdit){
    const {profile,gaps,fit}=obstacleClearances(walls,features(),selected,placement?.original);
    {
      const paint={class:'selection-shape',fill:'#16756d','fill-opacity':.15,stroke:'#16756d','stroke-width':2,'vector-effect':'non-scaling-stroke','pointer-events':'none'};
      if(profile.center)svg('circle',{...paint,cx:profile.center.x,cy:profile.center.y,r:profile.radius||3/scale});
      else if(!profile.edges?.some(edge=>edge.rise))svg(profile.openingWall||selected.kind==='WallFace'?'polyline':'polygon',{...paint,points:profile.points.map(p=>p.x+','+p.y).join(' ')});
    }
    const values=$('guideValues');values.replaceChildren();
    for(const g of gaps){
      const editable=g.end&&!g.outside&&((placement&&selected===lastValid&&gapMovement(selected,walls[selected.wall],g.side))||
        (selected===inspected&&editableSurveyGap(walls,selected,g.side)));
      const label=document.createElement(editable?'button':'span');
      if(editable){
        label.type='button';label.dataset.side=g.side;
        label.setAttribute('aria-label','Edit '+viewSide(g.side,pose).toLowerCase()+' wall gap, '+Number(g.mm.toFixed(1))+' mm');
      }
      const value=Number.isFinite(g.mm)?gapReading(g.mm):fit?.closed?'Check':'Open';
      const side=document.createElement('small'),reading=document.createElement('strong'),face=document.createElement('em');
      side.textContent=viewSide(g.side,pose)+' ';label.style.order=viewOrder(g.side,pose);reading.textContent=value;
      face.textContent=g.wall!=null?(g.onWall?' · on W':' · W')+(g.wall+1):g.end?' · face':'';
      label.className=g.outside?'gap-cell outside':'gap-cell';label.append(side,reading,face);values.append(label);
      if(!g.end)continue;
      const attrs={class:'dimension-guide','pointer-events':'none',stroke:'#16756d','vector-effect':'non-scaling-stroke'};
      svg('line',{...attrs,x1:g.start.x,y1:g.start.y,x2:g.end.x,y2:g.end.y,'stroke-width':1.4,'stroke-dasharray':'5 3'});
      svg('circle',{cx:g.start.x,cy:g.start.y,class:'dimension-dot',r:2.5/scale,fill:'#16756d','pointer-events':'none'});
      svg('circle',{cx:g.end.x,cy:g.end.y,class:'dimension-dot',r:2.3/scale,fill:'#16756d','pointer-events':'none'});
      if(g.mm*scale>58){
        const x=(g.end.x+g.start.x)/2,y=(g.end.y+g.start.y)/2-5/scale;
        if(editable)svg('rect',{x:x-29/scale,y:y-21/scale,width:58/scale,height:32/scale,rx:8/scale,fill:'transparent','data-gap':g.side,'pointer-events':'all'});
        svg('text',{class:'dimension-value',x,y,'text-anchor':'middle','font-size':12/scale,fill:'#14564c',stroke:'white','stroke-width':4/scale,'paint-order':'stroke','pointer-events':'none'},value);
      }
    }
    if(alignment.length&&(hovering||placement)&&!printView){
      $('snapHint').hidden=false;
      $('snapHint').classList.toggle('wall-contact',alignment.some(g=>/Wall edge|Flush with wall|Wall start|Wall end/.test(g.label)));
      $('snapHint').textContent=[...new Set(alignment.map(g=>g.label))].join(' · ');
      for(const {a,b} of alignment){
        svg('line',{class:'snap-line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,'pointer-events':'none',
          stroke:'#008959','stroke-width':2,'stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'});
      }
    }
    const slab=roomDetails(actions).slab;
    let level=levels(selected,slab,features());
    if(pipeKinds.has(selected.kind)&&selected.heightReading){
      const {from,mm}=selected.heightReading,diameter=serviceDiameter(selected);
      const floor=bottomHeight(selected,slab,features());
      if(from!=='floor'&&Number.isFinite(floor)&&diameter>0)
        level=heightDistance(from,selected.kind,false)+' '+liveMeasure(toFirstEdgeMm(selected.kind,from,mm,diameter))+
          ' · Floor to bottom '+liveMeasure(floor);
    }
    if(selected.kind==='Column'&&selected.roomLevel==='full'&&selected.height>0){
      const top=selected.localSlab??roomHeight(roomDetails(actions))?.mm;
      level=(selected.height<top?'Auto height to beam ':'Auto height to ceiling ')+liveMeasure(selected.height);
    }
    if(narrowWorkspace.matches&&['Beam','Girder'].includes(selected.kind)){
      const h=bottomHeight(selected,slab,features()),base=selected.localSlab??slab;
      if(Number.isFinite(h)&&base>=h)level='Floor to beam '+liveMeasure(h)+' · Drop '+liveMeasure(base-h)+
        (selected.localSlab!=null?' · Local slab '+liveMeasure(base):'');
    }
    const tapeHint=selected.tapeReading&&!tapeStillFits(selected,walls,features())?'Recheck the edge-to-wall tape reading.':'';
    const warnings=objectWarnings(walls,features(),selected,roomDetails(actions),fit);
    const closest=fit && !fit.outside && Number.isFinite(fit.mm)&&
      !gaps.some(g=>g.wall===fit.wall&&Math.abs(g.mm-fit.mm)<.001)?'Nearest wall · W'+(fit.wall+1)+' · '+liveMeasure(fit.mm):'';
    const positionedObject=selected===lastValid&&planPositionReady();
    const pending=selected.positionSource==='placed on plan'||!selected.positionSource||selected.fitWall&&!selected.clearanceMeasured;
    const state=warnings.length||fit?.outside?'conflict':selected.approximate||pending&&!positionedObject?'pending':
      positionedObject||selected.route?.parent||selected.route?.toWall||selected.fitWall?'calculated':'measured';
    const shape=planWorld.querySelector('.selection-shape');
    const outside=fit?.outside||gaps.some(g=>g.outside);
    if(shape&&(outside||alignment.length)){
      const color=outside?'#c62828':'#008959';
      shape.setAttribute('stroke',color);shape.setAttribute('fill',color);
    }
    const badge=document.createElement('small');
    badge.className='position-state '+state;
    const askGap=state==='pending'&&selected===actual&&wallGapOnly(selected)&&(!selected.clearanceMeasured||!selected.positionSource||selected.positionSource==='placed on plan');
    badge.textContent={conflict:'Check details',pending:askGap?'Wall gap':selected.approximate?'Estimated':'Confirm gaps',calculated:'Calculated',measured:'Measured position'}[state];
    if(placement&&selected===lastValid&&needsPosition(selected)&&!positionedObject){
      const panel=$('positionHelp');panel.hidden=false;
      const hi=document.documentElement.lang==='hi';
      const prompt=placement.gap?(hi?'दूरी जाँचें, फिर सेव करें':'Check the gaps, then save'):
        selected.fitWall?(hi?'दीवार से दूरी भरें':'Enter the wall gap'):(hi?'शुरुआत और दीवार से दूरी भरें':'Enter the start and wall gap');
      panel.append(words('strong','W'+(selected.wall+1)+' · '+prompt));
      if(selected.fitWall&&selected.gap===0){
        const zero=choiceButton(hi?'दीवार से सटा है':'No gap · 0',()=>applyHostDistance(selected,0));
        zero.id='confirmWallGap';panel.append(zero);
      }
    }else if(askGap&&!placement)showWallQuestion(selected);
    else if(state==='pending'&&selected===actual&&!changedPlacement()){
      const saved=placement?.original??inspected;
      const panel=$('positionHelp');
      const simple=saved&&!saved.fitWall&&!saved.approximate&&!selected.approximate&&!saved.route&&!saved.outline&&!saved.ends&&!saved.pointOnly&&
        gaps.length>0&&gaps.every(g=>g.end&&!g.outside);
      if(simple){
        panel.append(words('strong','Do the wall gaps match the site?'),choiceButton('Yes, gaps match',()=>{
          if(activeObject()!==selected||changedPlacement()||!actions.includes(saved))return;
          if(placement)resetPlacement();
          savePosition(saved,{...saved,positionSource:'measured offsets'});
        }));
      }
      if(saved&&!extendible&&(!placement||simple))panel.append(choiceButton(saved.approximate?'Check size and position':'Edit position',()=>openTappedFeature(saved,false)));
      panel.hidden=!panel.childElementCount;
    }
    $('guideObject').append(badge);
    $('guideLevel').classList.toggle('needs-check',!!warnings.length);
    const angled=selected.kind==='Beam'&&selected.fitWall&&Math.abs(selected.span-walls[selected.wall].length)>.001;
    const fitLabel=selected.fitWall&&selected.followFaces?
      'Auto · '+measure(selected.span)+(selected.mitres?.some(Boolean)?' centre · '+measure(selected.span+selected.mitres[0]-selected.mitres[1])+' / '+measure(selected.span-selected.mitres[0]+selected.mitres[1])+' edges':''):angled&&!fit?.outside?'Fitted length '+measure(Number(selected.span.toFixed(2)))+' · Corner touches wall · Gaps at midpoints':'';
    $('fitBeam').hidden=!(placement&&selected.kind==='Beam'&&!selected.fitWall&&!selected.rotation&&fit?.outside);
    const sizing=placement?.resizing&&canTrim(selected)?'Drag either end or type a length to lock it':placement?.resizing?'Drag the green corner · '+sizeText(selected):'';
    const simpleBeam=selected.kind==='Beam'&&!selected.localSlab&&!selected.upperLevel&&!selected.heightReading?.beam&&!selected.heightReading?.slabId;
    if(simpleBeam&&Number.isFinite(slab)&&!warnings.length){
      const bottom=bottomHeight(selected,slab,features());
      if(Number.isFinite(bottom))level='Drop '+liveMeasure(slab-bottom)+' · Floor to beam '+liveMeasure(bottom);
    }
    $('guideLevel').textContent=displayMeasures([sizing,fitLabel,pickingRun?.message,...warnings,closest,level,tapeHint].filter(Boolean).join(' · '));
  }
  $('placeReadings').textContent=placement && selected
    ? [...$('guideValues').children].map(el=>el.textContent).concat($('guideLevel').textContent).filter(Boolean).join(' · ')
    : '';
  if(placement){
    const w=placement.w;
    if($('touchHost')&&$('touchHost').textContent!=='Touch W'+(w.index+1))$('touchHost').textContent='Touch W'+(w.index+1);
    svg('line',{x1:w.start.x,y1:w.start.y,x2:w.end.x,y2:w.end.y,stroke:'#18746a','stroke-dasharray':'3 6','stroke-opacity':.4,'stroke-width':1.5,'pointer-events':'none','vector-effect':'non-scaling-stroke'});
  }
  if(placement && !lastValid){const p=placement.anchor;svg('circle',{cx:p.x,cy:p.y,r:fs*.45,fill:'#da8835'});}
  if(preview&&!$('options').hidden)planWorld.append(preview.group);
  paintAreas();
  postPlan?.repaint?.();
  if(postPlan?.frame)paintGuides(planWorld,postPlan);
  postPlan?.measure?.paint();
  if(walls.length||desktopPointer.matches)svg('circle',{cx:end.x,cy:end.y,class:'wall-end',r:fs*.45,fill:'#ad6636'});
  const gap=distance(end,origin);
  const canClose=(roomDetails(actions).scope??'room')==='room' && walls.length>=2 && gap>1e-6 && walls.some(w=>Math.abs(w.start.x*w.end.y-w.start.y*w.end.x)>1e-6);
  const closed=walls.length>0&&gap<1e-6,mode=drawingMode(closed),busy=!!(headEdit||outletEdit||ink||pickAnchor||pickingRun||placement||tool);
  const roomLocked=!!(headEdit||outletEdit||ink||pickAnchor||pickingRun||tool||postPlan);
  for(const id of ['rooms','newRoom','manageRooms','projectDetails','roomDetails','siteSummary'])$(id).disabled=roomLocked;
  board.dataset.mode=spacePan?'pan':busy?'object':mode;
  for(const btn of $('drawModes').querySelectorAll('button')){
    btn.setAttribute('aria-pressed',String(!busy&&mode===btn.dataset.mode));
    btn.disabled=!!(ink||pickAnchor||pickingRun||tool||changedPlacement())||btn.dataset.mode==='wall'&&closed;
  }
  $('saveOnPlan').hidden=!placement;
  $('cancelOnPlan').hidden=!placement&&!tool&&!(narrowWorkspace.matches&&inspected&&selected&&!pickingRun);
  $('cancelOnPlan').textContent=placement||tool?'Cancel':'Close';
  const missing=placement&&lastValid?placementIssue():'';
  $('saveOnPlan').disabled=!lastValid||!!missing;
  if(placement)$('place').querySelector('[type=submit]').disabled=!lastValid||!!missing;
  const draftOnly=!!placement&&!!lastValid&&$('guideLevel').classList.contains('needs-check');
  $('saveOnPlan').textContent=draftOnly?'Save draft':'Save object';
  if(placement?.gap&&!draftOnly)$('saveOnPlan').textContent='Save';
  else if(placement&&lastValid&&needsPosition(lastValid)&&!planPositionReady())$('saveOnPlan').textContent='Check gap';
  if(missing){
    $('guideLevel').textContent=missing;
    $('saveOnPlan').textContent='Check size & height';
  }
  showObjectEditor(editingObject,missing);
  $('place').querySelector('[type=submit]').textContent=draftOnly?'Save draft':'Done';
  $('editWall').hidden=busy||mode!=='select'||!walls[selectedWall];
  if(!$('editWall').hidden)$('editWall').textContent='Edit W'+(selectedWall+1);
  $('modeHint').textContent=narrowWorkspace.matches?(busy?
    (placement?'Drag to move · Tap a gap to set it':pickMessage||'Tap to place · Pinch to zoom'):
    mode==='wall'?'Swipe to draw · Tap a length to edit':'Tap to edit · Two fingers to zoom or pan'):busy?(placement?'Drag the object · Enter to save · Esc to cancel':pickMessage||'Place on the plan · Esc to cancel'):
    mode==='wall'?'Click to draw · Click a wall measurement to edit · Shift locks straight':
    mode==='pan'?'Drag the plan. Press V to select.':'Click any wall or object to edit';
  $('closeRoom').hidden=!canClose||busy;
  if(canClose && !placement && !tool && (!desktopPointer.matches||mode==='wall')){
    svg('circle',{cx:0,cy:0,r:Math.max(fs*.7,15/scale),fill:'transparent','data-close':'1'});
    svg('circle',{cx:0,cy:0,r:fs*.65,fill:'white',stroke:'#18746a','stroke-width':2,'vector-effect':'non-scaling-stroke','data-close':'1'});
  }
  $('status').textContent=(walls.length?(gap<1e-6?'Boundary closed.':'Continue from the orange dot · '+Number(gap.toFixed(1))+' mm to start.'):'Enter site measurements in millimetres.')+' '+saveProblem;
  if(!selected && !placement && features().length && gap<1e-6)$('status').textContent+=' Tap an object for wall gaps and height.';
  if(zoom>1&&!desktopPointer.matches)$('status').textContent='Use two fingers to pan or zoom.';
  if(canClose && !placement && !tool)$('status').textContent='Continue drawing or join the first corner · closing wall '+Number(gap.toFixed(2))+' mm.';
  if(tool)$('status').textContent='Tap '+(gapTypes.has(tool)||tool==='Duct'?'a wall':'the plan')+' to place '+catalogue[tool].label.toLowerCase()+(sizes?.pointOnly?' · centre only':sizes?' · '+sizes.width+' mm':'')+'.';
  if(placement)$('status').textContent=lastValid?.pointOnly?'Distances from fixture centre · diameter unmeasured':lastValid?'Drag to move · W'+(placement.w.index+1)+' · '+(lastValid.fitWall?'Wall to wall · '+measure(lastValid.span):measure(Math.abs(lastValid.run))+(lastValid.run<0?' before wall start':' from start')):'Enter the measured size below the plan.';
  $('roomShapes').hidden=$('box').hidden=walls.length>0;
  const referenceAvailable=walls.some(w=>!w.rise);
  $('outlineTool').disabled=!walls.length;
  $('separateFace').disabled=!referenceAvailable;
  $('more').disabled=!referenceAvailable;
  for(const button of $('primaryTools').querySelectorAll('[data-kind]:not([data-kind=Wall])'))button.disabled=!referenceAvailable;
  const scope=roomDetails(actions).scope??'room';
  $('startHint').hidden=walls.length>0||sketching;
  $('startHint').querySelector('h3').textContent=scope==='room'?'Draw your room':scope==='wall'?'Measure one wall':'Draw the passage';
  $('startHint').querySelector('p').textContent=scope==='room'?(narrowWorkspace.matches?'Choose a starting shape or swipe on the plan to draw a wall.':desktopPointer.matches?'Start with a rectangle, or point from the orange dot and click.':'Start with a rectangle or swipe to draw the first wall.'):'Draw the wall you measured. You can leave the outline open.';
  if(scope==='fragment')$('startHint').querySelector('h3').textContent='Measure a section';
  // Keep the same control available when an editor replaces the sketch toolbar.
  $('skipSiteBox').hidden=temporary||!walls.length||busy||sketching||!!postPlan;
  $('skipSiteMedia').checked=skipSiteMedia();
  $('siteOpen').hidden=$('skipSiteBox').hidden||$('skipSiteMedia').checked;
  const view3d=$('room3d');
  $('sitePreviewSurvey').hidden=$('sitePreview').hidden=!closed;
  if(postPlan&&!document.body.classList.contains('focus-mode')){
    if(view3d.parentElement!==$('closePlan').parentElement)$('closePlan').before(view3d);
  }else if(busy||postPlan){
    if(view3d.parentElement!==surface)surface.append(view3d);
  }else if(view3d.parentElement!==$('sketchBar'))$('sketchTip').before(view3d);
  $('frontView').disabled=busy||!referenceAvailable;
  $('connections').disabled=$('zones').disabled=busy||!referenceAvailable;
  $('frontView').hidden=!walls.length;
  $('frontView').querySelector('span').textContent=scope==='wall'?'Draw front view':'Wall front view';
  $('roomShapes').hidden=$('box').hidden=!!walls.length||scope!=='room';
  $('firstWall').hidden=!!walls.length;
  $('firstWall').querySelector('span').textContent=scope==='room'?'Draw wall by wall':'Add first wall';
  document.body.classList.toggle('empty-plan',!walls.length);
  if(closed!==document.body.classList.contains('closed-plan')&&narrowWorkspace.matches)
    requestAnimationFrame(()=>$('primaryTools').scrollLeft=0);
  document.body.classList.toggle('closed-plan',closed);
  orderTools(closed);

  for(const btn of document.querySelectorAll('#primaryTools [data-kind]')){const active=btn.dataset.kind===(placement?.kind||tool);btn.classList.toggle('current',active);btn.setAttribute('aria-pressed',String(active));}
  drawSketchTools(walls,roomDetails(actions),busy,closed,scale);
  $('dxf').disabled=!walls.length||busy;
  $('dxf').title=busy?'Finish the current edit before exporting':'Measured CAD drawing, 1:1 in mm';
  $('layout').disabled=busy;
  $('planNow').hidden=$('layout').hidden||!closed||busy||!!postPlan||roomDetails(actions).purpose==='kitchen';
  $('designerMeasure').hidden=!designer||$('planNow').hidden||sketching;
  $('closePlan').hidden=!postPlan;
  $('linkPre').disabled=busy||!referenceAvailable;
  $('surveyScope').disabled=busy;
  $('purpose').value=roomDetails(actions).purpose||'sunroof';
  $('purpose').disabled=busy||!!postPlan;
  const unfinished=hasPointWork(key);
  $('eptOpen').hidden=!unfinished&&(!kitchenRoom()||!referenceAvailable)||busy||!!postPlan;
  $('eptOpen').textContent=unfinished?roomText('Resume point','अधूरा पॉइंट भरें'):'EPT points · '+(roomDetails(actions).ept||[]).length;
  if(!busy&&!postPlan&&roomDetails(actions).ept?.length){
    function linkPoint(label,p){
      if(board.dataset.mode!=='select'||tool||pickAnchor||sketching)return;
      label.setAttribute('pointer-events','bounding-box');
      label.setAttribute('tabindex','0');label.setAttribute('role','button');
      label.setAttribute('aria-label',pointCode(p)+' · '+p.label);
      label.classList.add('point-link');
      const open=()=>{
        if(board.dataset.mode!=='select'||spacePan||!roomDetails(actions).ept?.includes(p))return;
        if(skipSiteMedia()||temporary||unfinished)openKitchen({point:p.id});
        else evidence.point(p);
      };
      label.onpointerdown=e=>{if(e.button===0&&!spacePan)e.stopPropagation();};
      label.onclick=e=>{e.stopPropagation();open();};
      label.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();open();}};
    }
    for(const {point:p,center,shape,issue} of planeEntries(walls,roomDetails(actions))){
      if(issue)continue;
      const floor=p.surface==='floor',color=floor?'#10628c':'#92520a';
      const mark={fill:color,'fill-opacity':.2,stroke:color,'stroke-width':1.6/scale,'pointer-events':'none'};
      if(shape.center)svg('circle',{...mark,cx:center.x,cy:center.y,r:shape.radius});
      else svg('polygon',{...mark,points:shape.points.map(q=>q.x+','+q.y).join(' ')});
      const tag=svg('g',{transform:'translate('+center.x+' '+center.y+') '+labelTransform(0,pose)+' scale('+1/scale+')','pointer-events':'none'});
      tag.append(svg('text',{x:7,y:floor?16:-8,fill:color,'font-size':12,'font-weight':700,stroke:'white','stroke-width':3,'paint-order':'stroke'},pointCode(p)));
      linkPoint(tag.lastChild,p);
    }
    for(const face of kitchenViews(walls,features(),roomDetails(actions)))for(const p of face.points){
      if(pointIssue(p,face))continue;
      const at=pointPosition(p,face,walls[p.wall]),color=circular(p.type)?'#126aaf':'#a75412';
      const code=pointCode(p),label=wallPointLabel(at,walls[p.wall].angle,winding,code,scale,pose,labelBoxes);
      labelBoxes.push(label.box);
      const node=svg('g',{'pointer-events':'none',class:'wall-point'});
      node.append(svg('line',{x1:at.x,y1:at.y,x2:label.x,y2:label.y,stroke:color,'stroke-opacity':.55,'stroke-width':1/scale}),
        svg('circle',{cx:at.x,cy:at.y,r:4.5/scale,fill:color,stroke:'#fff','stroke-width':1.5/scale}),
        svg('text',{transform:'translate('+label.x+' '+label.y+') '+labelTransform(-pose.rotation,pose),
          'text-anchor':'middle',y:4/scale,fill:color,'font-size':12/scale,'font-weight':700,stroke:'white','stroke-width':3/scale,'paint-order':'stroke'},code));
      linkPoint(node.lastChild,p);
    }
  }
  $('print').disabled=!!placement;
  const details=roomDetails(actions);
  const siteSummary=$('siteSummary');
  siteSummary.replaceChildren();
  const scopeSummary=details.scope==='passage'?(details.openSide?'Open on one side':details.passageWidth?'Passage width '+measure(details.passageWidth):'Passage'):details.scope==='wall'?'Single wall':'';
  appendSummary(siteSummary,roomHeight(details)||walls.length?heightSummary(details):'Set room height');
  appendSummary(siteSummary,siteIdentity({site:details.site,siteFloor:details.siteFloor},roomText('Floor','मंज़िल')),true);
  appendSummary(siteSummary,scopeSummary);
  if(details.approved)appendSummary(siteSummary,'Linked to '+details.approved.file.rooms[0].name,true);
  $('saved').textContent=saveProblem?'Check local save':headEdit?'Editing sprinkler':outletEdit?'Editing outlet':ink?(ink.draftSaved?'Draft saved':'Unsaved route'):placement?'Editing object':temporary?'This tab only':actions.length?'Saved on device':'Local workspace';
  $('saved').title=saveProblem;
  $('saved').classList.toggle('save-error',!!saveProblem);
  if(pickingRun)$('status').textContent=pickingRun.diagonal?'Touch a wall to fit the pipe end.':pickingRun.between?'Length is calculated between the walls.':pickingRun.start?'Tap the other end.':'Start at the centre of the first end.';
  if(!tool&&!placement&&!pickingRun&&roomDetails(actions).scope==='wall')$('status').textContent='Wall survey · add the fittings measured on this face.';
  if(!tool&&!placement&&!pickingRun&&roomDetails(actions).scope==='passage')$('status').textContent='Open area · add the measured wall faces.';
  if(pickMessage)$('status').textContent=pickMessage;
  if(tape?.start)paintTape(scale);
  if(saveProblem)$('status').textContent=saveProblem;
  $('status').textContent=displayMeasures($('status').textContent).replace('in millimetres','in '+unitName());
  drawScale(scale);
  $('registerUnit').textContent='Measurements in '+unitName();
  $('primaryTools').querySelector('[data-kind=Wall]').disabled=walls.length>0 && gap<1e-6;
  $('undo').disabled=placement?!hasObjectStep('past'):busy||!surveyHistory.past.length;
  $('redo').disabled=placement?!hasObjectStep('future'):busy||!surveyHistory.future.length;
  $('minus').disabled=zoom<=0.25||!walls.length;
  $('zoomValue').textContent=Math.round(zoom*100)+'%';
  $('plus').disabled=zoom>=12 || !walls.length;
  // Only saved edits affect the register. Moving a draft never changes its rows.
  if(printView||!registerSnapshot||registerSnapshot.actions!==actions||registerSnapshot.unit!==measureUnit){
    renderRegister(notes);
    registerSnapshot=printView?null:{actions,unit:measureUnit};
  }
  $('repeatObject').hidden=!features().some(f=>f.kind!=='WallFace'&&!f.pointOnly&&!f.rotation&&!f.outline);
  $('checkCorners').disabled=walls.length<1||!!placement||!!tool;
  const checkRows=$('checkRows');checkRows.replaceChildren();
  for(const [index,check] of (details.checks||[]).entries()){
    const btn=document.createElement('button');btn.textContent=displayMeasures(checkDistance(walls,check).text);
    btn.onclick=()=>cornerCheckForm(index);checkRows.append(btn);
  }
  const rows=$('wallRows');rows.replaceChildren();
  $('wallList').hidden=!walls.length;
  const join=!printView&&!placement&&!tool&&!ink&&!pickingRun&&!pickAnchor&&!preview&&straightJoin(actions,walls);
  const merge=$('joinStraight');
  merge.hidden=!join;
  if(join){
    merge.textContent='Join W'+(join.index+1)+(smallLandscape.matches?'+W':' + W')+(join.index+2);
    merge.title='One straight wall · '+measure(join.length)+' · keep opening widths';
    merge.onclick=()=>{
      if(!currentCopy()){ $('status').textContent='Room changed. Reopen before joining.';return; }
      const next=joinWalls(actions,join);
      try{decodeDraft(JSON.stringify({actions:next,history:[]}));}
      catch(err){$('status').textContent=err.message;return;}
      checkpoint(structuredClone(actions));resetPlacement();actions=next;persist();
      if(!unsaved)$('status').textContent='W'+(join.index+1)+' · '+measure(join.length)+' · Opening widths unchanged. Undo to split again.';
    };
  }
  for(const w of walls){
    const btn=document.createElement('button');
    btn.textContent='W'+(w.index+1)+' · C'+(w.index+1)+' to C'+(w.index===walls.length-1 && gap<1e-6?1:w.index+2)+' · '+Number(w.length.toFixed(2))+' mm'+(w.rise?' chord · R '+Number(radiusFromRise(w.length,w.rise).toFixed(2))+' mm':'');
    btn.textContent=displayMeasures(btn.textContent);btn.onclick=()=>wallForm(w.angle,steps()[w.index],w);rows.append(btn);
  }
  for(const part of paths)if(part.headPoint&&(visibleLayer(part.feature.kind)||part.feature===selected)){
    const host=part.feature,index=part.headIndex;
    if(headEdit&&!printView&&host===headEdit.host&&index===headEdit.index)continue;
    const mark=sprinklerMark(walls,host,host.sprinklers[index]);
    drawHeadSymbol(planWorld,mark,host.sprinklers[index],scale,objectIndex(host),index);
  }
  if(placement&&canTrim(actual)&&!pickAnchor&&!printView)drawRunHandles(walls,actual,scale);
  if(headEdit&&!printView)paintHead();
  if(ink&&!printView)paintInk();
  if(outletEdit&&!printView)paintOutlet();
}
function currentCopy(){
  const raw=roomStore.getItem(key);
  if(receiptOnly(savedRaw,raw))savedRaw=raw;
  return savedRaw===raw;
}
function persist(restoredPost){
  registerSnapshot=null;savedGaps=null;
  const details=roomDetails(actions);
  const objects=features();
  syncRoomLevels(wallsFor(steps()),objects,details);
  commitBeamIds(objects);
  if(pendingCheckpoint){
    const before=pendingCheckpoint;pendingCheckpoint=null;
    if(!recordCheckpoint(surveyHistory,designHistory,before,actions)&&!unsaved){draw();return;}
  }
  unsaved=true;
  try {
    if (!roomReadable) throw Error('Original survey could not be read.');
    if (!currentCopy()) throw Error('Another tab changed this survey.');
    const prior=actions.length&&JSON.parse(savedRaw)?.post;
    saveWithHistory(restoredPost!==undefined?restoredPost:prior?{...prior,review:true}:null);
    unsaved=false; saveProblem='';cloud?.schedule();
  } catch(err) {
    saveProblem=(err.name==='QuotaExceededError'?'Device storage full.':err.message)+' Keep this tab open and save a JSON backup.';
    cloud?.paint();
  }
  closePlan();
  draw();scheduleSurveyCheck();
}
window.addEventListener('beforeunload',e=>{if(unsaved||headEdit||outletEdit||changedPlacement()||ink?.start){e.preventDefault();e.returnValue='';}});
// Keep the current field and its numbers when the surveyor needs a different keyboard.
function formEntryTools(){
  const fields=$('fields'),tools=$('entryTools');
  tools.replaceChildren();$('entryHint').textContent='';
  if(!fields.querySelector('[data-length]'))return;
  if($('boxWidth')){
    const units=$('measureUnit').cloneNode(true);
    units.id='boxUnit';units.value=measureUnit;units.setAttribute('aria-label','Room units');
    units.onchange=()=>{
      if(!switchUnits(units,fields.querySelectorAll('input[data-length]'),$('error')))return;
      draw();
    };
    tools.append(units);return;
  }
  if(!narrowWorkspace.matches||!['mm','cm','m'].includes(measureUnit))return;
  const toggle=choiceButton('',()=>{
    const current=fields.querySelector('.last-reading');
    sheet.classList.toggle('mixed-entry');
    fields.querySelectorAll(keypadFields).forEach(setKeypad);
    refresh();
    if(current?.getClientRects().length)current.focus();
  });
  const refresh=()=>{
    const full=sheet.classList.contains('mixed-entry');
    toggle.textContent=full?'Numbers':'Type ft / in';
    toggle.title=full?'Use the number keypad':'Switch to the full keyboard';
    $('entryHint').textContent=full?'Type 5 ft 6 in or 20 cm.':'';
  };
  tools.append(toggle);refresh();
}
$('fields').addEventListener('focusin',event=>{
  if(!event.target.matches(keypadFields))return;
  $('fields').querySelector('.last-reading')?.classList.remove('last-reading');
  event.target.classList.add('last-reading');
});
// Use one-tap choices for short lists. The select remains the single source of truth.
function quickChoices(select,title){
  const label=select.closest('label'),group=document.createElement('div');
  group.className='quick-choices';group.setAttribute('role','group');group.setAttribute('aria-label',title);
  for(const option of select.options){
    if(!option.value||option.hidden)continue;
    const button=choiceButton(option.text,()=>{
      if(select.value!==option.value){
        select.value=option.value;
        select.dispatchEvent(new Event('input',{bubbles:true}));
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }else if(select.matches('.height-from,#newShape')){
        // Re-selecting the current reference should bring its measurement
        // guide back, even if the last field was the pipe diameter.
        select.dispatchEvent(new Event('input',{bubbles:true}));
      }
      if(select.id==='heightRef')$('slab').focus();
    });
    button.dataset.choice=option.value;
    if(select.id==='newMode')button.dataset.path=option.value;
    group.append(button);
  }
  const refresh=()=>{
    for(const button of group.children)button.setAttribute('aria-pressed',String(button.dataset.choice===select.value));
  };
  select.addEventListener('input',refresh);refresh();
  label.hidden=true;
  label.after(group);
  return group;
}
function openForm(title,html,save,{preserveEdit=false}={}){
  resetMeasurementGate($('form'));
  if(!preserveEdit)resetPlacement();
  draw();
  $('sheet').querySelector('[type=submit]').textContent='Save';
  $('title').textContent=title;
  $('form').querySelector('.route-next')?.remove();
  $('fields').oninput=null;
  $('fields').dataset.object=title;
  $('fields').innerHTML=html;
  $('error').textContent='';
  $('remove').hidden=true;
  activeForm=save;
  sheet.classList.toggle('mixed-entry',$('fullKeyboard').checked);
  formEntryTools();
  const surfacePick=$('heightRef');
  if(surfacePick){
    const setLabel=()=>{
      const active=$('roomPurpose')?$('roomPurpose').value!=='sunroof':kitchenRoom();
      $('slab').closest('label').firstChild.textContent=active&&surfacePick.value!=='shed'?'Floor to ceiling / B.O.C.':'Room height';
    };
    if($('roomPurpose'))$('roomPurpose').addEventListener('change',setLabel);
    surfacePick.addEventListener('change',setLabel);
    queueMicrotask(()=>{if(surfacePick.isConnected)setLabel();});
    quickChoices(surfacePick,'From the floor, where did you measure to?');
    if(['New room','Room height','Site details'].includes(title))$('slab').dataset.heightPreview='';
  }
  $('fields').querySelectorAll('input').forEach(setKeypad);
  $('fields').scrollTop=0;
  sheet.showModal();
  const first=$('fields').querySelector('input,select');
  if(first?.id==='heightRef')($('fields').querySelector('[aria-pressed=true]')||$('fields').querySelector('.quick-choices button'))?.focus();
  else if(!$('roomMaker'))first?.focus();
}
const angleField=id=>['rotation','deg','routeAngle'].includes(id);
function number(id,label,min=0,required=true){
  const attrs=angleField(id)?'type="number" step="any" min="'+min+'"':'type="text" data-length data-min-mm="'+min+'"';
  return '<label>'+measureLabel(label)+'<input id="'+id+'" '+attrs+' '+(required?'required':'')+' autocomplete="off"></label>';
}
const val=id=>inputMm($(id));
const signedInput=(id,label)=>'<label>'+measureLabel(label)+'<input id="'+id+'" '+(angleField(id)?'type="number" step="any"':'type="text" data-length')+'></label>';
function heightFields(details={}){
  const current=roomHeight(details);
  const options=Object.entries(heightReferences).map(([ref,name])=>
    '<option value="'+ref+'" '+(ref===current?.ref?'selected':'')+'>'+name+'</option>').join('');
  return '<div class="room-height-fields"><strong>From the floor, where did you measure to?</strong><label>From floor to<select id="heightRef"><option value="">Choose the ceiling type</option>'+options+'</select></label>'+
    number('slab','Room height (mm)',.01)+'</div>';
}
function keepSurfaceReadings(height){
  // A different surface needs its own reading. Keep unsaved edits when switching back.
  const readings=new Map();
  let reference=height?.ref||'';
  $('heightRef').onchange=()=>{
    const field=$('slab');
    if(reference)readings.set(reference,captureReading(field));
    const next=$('heightRef').value;
    if(reference)restoreReading(field,readings.get(next));
    reference=next;
  };
}
function readRoomHeight(){
  if(!$('heightRef').value){
    focusCorrection('heightRef');
    throw Error('Choose Slab, False ceiling or Tin shed.');
  }
  return measuredHeight($('heightRef').value,val('slab'));
}
// Keep typed names and notes verbatim, even when they match a translated label.
function appendSummary(node,value,userText=false){
  if(!value)return;
  if(node.hasChildNodes())node.append(' · ');
  if(!userText){node.append(value);return;}
  const text=document.createElement('span');
  text.dataset.userText='';text.textContent=value;node.append(text);
}
function heightSummary(details){
  const h=roomHeight(details);
  return h?'Floor to '+heightReferences[h.ref].toLowerCase()+(kitchenMode(details)&&h.ref!=='shed'?' / B.O.C. ':' ')+measure(h.mm):'Room height required';
}
function wallForm(angle=0,original,display=original,drawn=false){
  const needHeight=!sketching&&!steps().length&&!roomHeight(roomDetails(actions));
  clearWallPreview();
  openForm(original?'Edit wall measurement':'Measure wall',number('mm','Wall length, corner to corner',0.01)+(needHeight?heightFields():'')+'<label>Wall direction<select id="dir">'+[...[0,90,180,270].map(a=>[a,directionName(a)]),['custom','Tilted · measured angle'],['xy','Tilted · horizontal and vertical offsets']].map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></label><div id="angleBox" hidden>'+number('deg','Degrees clockwise from right',-360,false)+'</div><div id="offsetBox" hidden>'+signedInput('offsetX',pose.rotation%180?'Vertical distance (mm)':'Horizontal distance (mm)')+signedInput('offsetY',pose.rotation%180?'Horizontal distance (mm)':'Vertical distance (mm)')+'</div><label>Shape<select id="shape"><option>Straight</option><option>Curves right of travel</option><option>Curves left of travel</option></select></label><div id="riseBox" hidden><p class="hint">Measure straight between the two ends of the curve. At the middle of that line measure across to the curved face.</p><label>Curve measurement<select id="curveMethod"><option value="rise">Midpoint gap</option><option value="radius">Known inside radius</option></select></label>'+number('rise','Midpoint gap (mm)',0.01,false)+number('radius','Inside radius (mm)',0.01,false)+'<output id="curveReadout"></output></div>',()=>{
    const dir=$('dir').value;
    const xy=dir==='xy', curved=$('shape').selectedIndex!==0;
    const length=xy?Math.hypot(val('offsetX'),val('offsetY')):val('mm');
    const heading=xy?Math.atan2(val('offsetY'),val('offsetX'))*180/Math.PI:dir==='custom'?roomAngle(val('deg'),pose):Number(dir);
    const byRadius=curved&&$('curveMethod').value==='radius';
    const rise=curved?(byRadius?riseFromRadius(length,val('radius')):val('rise')):0;
    if(curved && !(rise>0))throw Error('Enter the measured midpoint gap or radius.');
    const step={type:'wall',length,angle:(heading%360+360)%360,rise:pose.sign*($('shape').selectedIndex===2?-rise:rise)};
    if(!xy&&parts())Object.assign(step,parts());
    else if(!xy&&original?.parts&&length===original.length)Object.assign(step,{parts:original.parts,operator:original.operator});
    if(!xy&&siteLength!=null&&Math.abs(siteLength-length)>.005){
      step.siteLength=siteLength;step.approximate=true;
    }
    if(xy)Object.assign(step,{offsetX:val('offsetX'),offsetY:val('offsetY')});
    if($('approximate').checked)step.approximate=true;
    if(original?.sketched&&step.approximate){
      step.sketched=true;
      if(original.alignFirst&&length===original.length&&step.angle===original.angle&&!curved)step.alignFirst=true;
    }
    if(byRadius)Object.assign(step,{curveMethod:'radius',measuredRadius:val('radius')});
    if(original){
      const previous=steps();
      const isBox=previous.length===4 && previous.every(w=>w.rectangle===true);
      const resizeBox=isBox && step.angle===original.angle && step.rise===0;
      const opposite=(previous.indexOf(original)+2)%4;
      const resized=!isBox&&step.angle===original.angle&&!curved&&original.fromShape
        ?resizeTemplate(wallsFor(previous),previous.indexOf(original),step.length):null;
      if(resized||resizeBox&&original.fromShape)step.fromShape=true;
      const replacements=new Map(previous.map((w,i)=>{
        if(w===original)return [w,{...step,rectangle:resizeBox}];
        if(resizeBox && i===opposite){
          const other={...w,length:step.length};
          if(w.fromShape){
            other.approximate=!!step.approximate;
            if(!other.approximate)delete other.sketched;
          }
          return [w,other];
        }
        if(resized&&resized[i]!==w.length)return [w,{type:'wall',fromShape:true,angle:w.angle,length:resized[i],rise:0,approximate:true,sketched:true}];
        return [w,isBox && !resizeBox?{...w,rectangle:false}:w];
      }));
      const adjusted=followSketchAlignment(previous.map(w=>replacements.get(w)));
      previous.forEach((w,i)=>replacements.set(w,adjusted[i]));
      const prior=wallsFor(previous),revised=wallsFor(adjusted);
      checkStraightBoundary(revised);
      const updated=rebuildRoutes(features().map(f=>{
        const length=revised[f.wall].length;
        if(f.wholeCeiling&&f.kind==='Ceiling')return {...f,...roomOutline(revised),approximate:!!f.approximate||revised.some(w=>w.approximate)};
        if(f.kind==='Opening'&&f.openSide&&f.run===0&&Math.abs(f.span-prior[f.wall].length)<1e-6)return {...f,span:length};
        if(f.fitWall)return fitBeamToWalls(revised,{...f,run:0,span:length});
        if(f.anchorEnd==='end')return {...f,run:length-f.span-f.anchorDistance};
        return resizeSketch(f,prior,revised);
      }),revised);
      for(const f of updated)addFeature(revised,updated.filter(o=>o!==f),f);
      let featureIndex=0;
      actions=actions.map(a=>a.type==='wall'?replacements.get(a):a.type==='feature'?updated[featureIndex++]:a);
    } else {
      checkStraightBoundary(wallsFor([...steps(),step]));
      if(needHeight)updateSurvey(readRoomHeight());
      actions.push(step);
    }
  });
  $('fields').insertAdjacentHTML('beforeend',estimateField);$('approximate').checked=!!original?.approximate;
  const parts=tapeMath($('mm'));
  if(original?.sketched){
    const hint=words('p',original.alignFirst?'Aligned to the first corner. Enter a different length to break alignment.':'Rough sketch. Enter the measured length to replace it.');
    hint.className='hint';$('fields').prepend(hint);
    $('mm').addEventListener('input',()=>{
      if($('dir').value!=='custom'&&$('shape').selectedIndex===0)$('approximate').checked=false;
    });
  }
  let siteLength=original?.siteLength;
  const align=choiceButton('',()=>{
    const mm=val('mm'),length=Number(align.dataset.length);
    put($('mm'),length);$('mm').dispatchEvent(new Event('input',{bubbles:true}));
    if(mm>0&&Math.abs(mm-length)>.005)siteLength=mm;
    $('approximate').checked=true;showAlignment();
  });
  align.id='alignFirst';
  const mismatch=words('p','');mismatch.className='guide-warning';
  $('mm').closest('label').after(align,mismatch);
  $('mm').addEventListener('input',()=>{siteLength=undefined;});
  const showAlignment=()=>{
    align.hidden=true;
    mismatch.hidden=siteLength==null;
    if(!mismatch.hidden)mismatch.textContent='On site '+measure(siteLength)+' · plan '+measure(val('mm'))+'. Enter a checked length to replace both.';
    const dir=Number($('dir').value);
    $('fields').querySelector('.tape-math').hidden=$('dir').value==='xy';
    if(original||steps().length<2||!Number.isFinite(dir)||$('shape').selectedIndex)return;
    const p=wallsFor(steps()).at(-1).end;
    const length=Math.round([ -p.x,-p.y,p.x,p.y ][dir/90]*1e6)/1e6;
    if(!(length>0)||Math.abs(length-val('mm'))<.000001)return;
    align.hidden=false;align.dataset.length=length;align.textContent='Align with first corner · '+measure(length);
  };
  if(original)$('form').querySelector('[type=submit]').textContent='Update wall';
  if(original?.fromShape&&!original.rectangle){
    const hint=document.createElement('p');
    hint.className='hint';hint.textContent='The room stays closed. Check the other sides that change.';
    $('fields').prepend(hint);
  }
  if(original?.rectangle){
    const hint=document.createElement('p');
    hint.className='hint';
    hint.textContent='Changing this length also resizes the opposite side of the rectangle.';
    $('fields').prepend(hint);
  }
  const cardinal=Math.round(angle/90)*90;
  const snapped=angle%90===0;
  $('dir').value=snapped?String((cardinal+360)%360):'custom';
  $('angleBox').hidden=snapped;
  $('deg').value=original||!snapped?screenDirection(angle):'';
  if(drawn&&!snapped){
    $('approximate').checked=true;
    const hint=document.createElement('p');hint.className='hint';hint.textContent='Angle estimated from your pointer. Enter the site angle to confirm.';$('angleBox').append(hint);
    $('deg').addEventListener('input',()=>{$('approximate').checked=false;},{once:true});
    $('dir').addEventListener('change',()=>{$('approximate').checked=false;},{once:true});
  }
  if(original){
    put($('mm'),display.length);
    if(original.offsetX!=null){$('dir').value='xy';put($('offsetX'),original.offsetX);put($('offsetY'),original.offsetY);}
    if(original.curveMethod==='radius'){$('curveMethod').value='radius';put($('radius'),original.measuredRadius);}
    $('deg').value=screenDirection(angle);
    $('shape').selectedIndex=original.rise===0?0:original.rise*pose.sign>0?1:2;
    $('riseBox').hidden=!original.rise;
    if(original.rise)put($('rise'),Math.abs(original.rise));
  }
  const update=()=>{
    showAlignment();
    const dir=$('dir').value,curved=$('shape').selectedIndex!==0,byRadius=$('curveMethod').value==='radius';
    $('angleBox').hidden=dir!=='custom';$('deg').disabled=dir!=='custom';$('deg').required=dir==='custom';
    $('offsetBox').hidden=dir!=='xy';
    for(const id of ['offsetX','offsetY']){$(id).disabled=dir!=='xy';$(id).required=dir==='xy';}
    $('mm').disabled=dir==='xy';$('mm').closest('label').hidden=dir==='xy';
    $('riseBox').hidden=!curved;
    for(const [id,visible] of [['rise',curved&&!byRadius],['radius',curved&&byRadius]]){
      $(id).disabled=!visible;$(id).required=visible;$(id).closest('label').hidden=!visible;
    }
    const chord=dir==='xy'?Math.hypot(val('offsetX'),val('offsetY')):val('mm');
    let result='';
    if(curved && chord>0){
      if(byRadius && val('radius')>=chord/2)result='Calculated midpoint gap '+Number(riseFromRadius(chord,val('radius')).toFixed(2))+' mm';
      if(!byRadius && val('rise')>0 && val('rise')<=chord/2)result='Calculated radius '+Number(radiusFromRise(chord,val('rise')).toFixed(2))+' mm';
    }
    $('curveReadout').textContent=displayMeasures(result);
  };
  const row=document.createElement('div'),label=$('mm').closest('label');
  row.className='wall-length-row';
  const picker=$('measureUnit').cloneNode(true);
  picker.id='wallUnit';picker.value=measureUnit;
  const unitLabel=words('label','Units');
  unitLabel.append(picker);
  label.before(row);row.append(label,unitLabel);
  picker.onchange=()=>{
    const fields=$('fields');
    if(!switchUnits(picker,fields.querySelectorAll('input[data-length]'),$('error')))return;
    formEntryTools();
    for(const button of fields.querySelectorAll('[data-part],[data-reuse]')){
      button.textContent=button.dataset.caption+measure(Number(button.dataset.part??button.dataset.reuse));
    }
    update();draw();
  };
  $('fields').oninput=update;update();
  directed($('offsetX'),directionName(0),directionName(180));directed($('offsetY'),directionName(90),directionName(270));
  if(!$('mm').disabled){$('mm').focus();$('mm').select();}
}
function newRoomName(name){
  return roomNames([...rooms,{name}]).at(-1);
}
function renderRooms(){
  const labels=roomNames(rooms);
  const label=labels[rooms.findIndex(r=>r.key===key)]||'';
  $('roomNameDisplay').textContent=label;
  $('rooms').setAttribute('aria-label',label+' · '+roomText('Manage rooms','कमरे देखें'));
}
// Keep the open room and its edits in this tab, but show rooms added elsewhere.
window.addEventListener('storage',event=>{
  if(event.key!==roomStore.prefix+roomsKey||!event.newValue)return;
  try{
    const index=readRooms(roomStore.getItem(roomsKey),firstKey);
    rooms=activeRooms(index);
    if(rooms.some(r=>r.key===key))renderRooms();
    else{
      $('status').textContent='Room removed in another tab. Open Rooms to restore it.';
      if(roomManager.open)showRooms();
    }
  }catch{$('status').textContent='Check saved rooms before switching.';}
});
function switchRoom(next,fromCloud=false,updatedIndex=null){
  objectClip=null;
  if(pickAnchor)pickAnchor(null);
  hiddenLayers.clear();showLayers();
  if (unsaved) {
    persist();
    if (unsaved) throw Error(saveProblem);
  }
  const raw=roomStore.getItem(next);
  const draft=decodeDraft(raw);
  const index=updatedIndex??loadRoomList();
  const match=index.rooms.find(r=>r.key===next);
  if(match?.deletedAt){
    if(!fromCloud)throw Error('Room list changed. Open Rooms again.');
    restoreToList(index,next);
  }
  if(!match){
    const nextRoom=rooms.find(r=>r.key===next);
    if(!nextRoom)throw Error('Room list changed. Open Rooms again.');
    index.rooms.push(nextRoom);
  }
  roomStore.setItem(roomsKey,JSON.stringify({current:next,rooms:index.rooms}));
  rooms=activeRooms(index); savedRaw=raw; roomReadable=true;
  resetPlacement();
  loadHistory(raw,draft);selectedWall=null;preferredMode='auto';clearWallPreview();actions=draft.actions;key=next;pose=storedView();saveProblem='';zoom=1;pan={x:0,y:0};preview=null;
  lastPlan=null;closePlan();renderRooms();draw();scheduleSurveyCheck();
  if(!fromCloud)cloud?.refresh();
}
const roomManager=$('roomManager');
const loadRoomList=()=>readRooms(roomStore.getItem(roomsKey),firstKey);
const freshRoom=name=>({key:'field-room-'+crypto.randomUUID(),name});
const roomText=(en,hi)=>document.documentElement.lang==='hi'?hi:en;
function roomProblem(error){
  const message=$('roomMessage');
  message.textContent=error.name==='QuotaExceededError'?'Device storage full. Free some space and try again.':error.message;
  message.hidden=false;
  message.scrollIntoView({block:'nearest'});
}
function editRoomHeight(afterSave){
  const details=roomDetails(actions),height=roomHeight(details);
  openForm('Room height',heightFields(details),()=>{
    if(!currentCopy())throw Error('Room changed. Reopen the room.');
    const next=readRoomHeight(),value=roomHeight(next);
    if(height?.ref===value.ref&&Math.abs(height.mm-value.mm)<.00001)return;
    updateSurvey(next);
    if(typeof afterSave==='function')return {afterSave};
  });
  $('heightRef').required=true;
  put($('slab'),height?.mm??'');
  keepSurfaceReadings(height);
  if(features().length||details.confirmed||JSON.parse(savedRaw)?.post)
    $('fields').append(words('p','Linked heights will update. Check the room again after saving.'));
  watchMeasurements($('form'),()=>measuredHeight($('heightRef').value,val('slab')));
  if(height){$('slab').focus();$('slab').select();}
}
function showRooms(){
  const list=$('roomList');
  list.replaceChildren();
  list.hidden=false;
  $('roomMessage').hidden=$('roomAction').hidden=true;
  $('roomsTitle').textContent='Rooms';
  if(!roomManager.open)roomManager.showModal();
  try{
    const index=loadRoomList(),active=activeRooms(index),names=roomNames(active);
    const current=active.find(r=>r.key===key);
    const open=(r,restore=false)=>{
      try{
        const latest=loadRoomList();
        if(restore)restoreToList(latest,r.key);
        if(!activeRooms(latest).some(o=>o.key===r.key))throw Error('Room list changed. Open Rooms again.');
        switchRoom(r.key,false,latest);
        roomManager.close();
        recoverObject();
      }catch(e){roomProblem(e);}
    };
    const tile=(r,deleted=false)=>{
      const row=words('section','');
      const here=r.key===key&&!deleted;
      row.className='room-card'+(here?' current':'');
      const title=words('strong',deleted?r.name:names[active.indexOf(r)]);
      title.dataset.userText='';
      const pick=choiceButton('',()=>{
        if(here)roomManager.close();
        else open(r,deleted);
      });
      pick.className='room-select';
      const summary=words('span','');
      summary.className='room-identity';
      summary.append(title);
      try{
        const record=JSON.parse(roomStore.getItem(r.key)),records=here?actions:record?.actions;
        const identity=records&&siteIdentity(roomDetails(records),roomText('Floor','मंज़िल'));
        if(identity){
          const location=words('span',identity);
          location.dataset.userText='';
          summary.append(location);
        }
        const status=[];
        if(hasPointWork(r.key))status.push(roomText('Unfinished point','अधूरा पॉइंट'));
        if(roomStore.getItem(r.key+'-pending-route'))status.push(roomText('Unfinished route','अधूरा पाइप या डक्ट'));
        if(roomStore.getItem(r.key+'-pending-object'))status.push(roomText('Unfinished object','अधूरा नाप'));
        if(here&&(unsaved||saveProblem))status.push(roomText('Check local save','डिवाइस पर सेव होना जाँचें'));
        else if(record?.sync)status.push(record.sync.pending?roomText('Sync pending','ऑनलाइन सेव होना बाकी है'):
          roomText('Last synced','पिछली ऑनलाइन कॉपी')+' · v'+record.sync.revision);
        else if(record)status.push(roomText('On this device','इस डिवाइस पर'));
        if(status.length)summary.append(words('span',status.join(' · ')));
      }catch{summary.append(words('span',roomText('Check saved room','सेव किया कमरा जाँचें')));}
      pick.append(summary);
      if(here)pick.append(words('small',roomText('Back to plan','नक्शे पर लौटें')));
      else pick.append(words('small',deleted?'Restore':'Open'));
      row.append(pick);
      if(here){
        const change=choiceButton(heightSummary(roomDetails(actions))+' · '+roomText('Edit','बदलें'),()=>{
          roomManager.close();editRoomHeight();
        });
        change.id='editHeight';
        const tools=words('div','');tools.className='room-buttons';
        for(const [mode,label] of [['rename','Rename'],['copy','Copy room'],['delete','Delete']]){
          const b=choiceButton(label,()=>roomDecision(r,mode));
          b.dataset.roomAction=mode;
          b.disabled=mode==='copy'&&!steps().length;
          tools.append(b);
        }
        row.append(change,tools);
      }else if(!deleted){
        const remove=choiceButton('Delete',()=>roomDecision(r,'delete'));
        remove.dataset.roomAction='delete';
        row.append(remove);
      }
      return row;
    };
    if(current)list.append(tile(current));
    const add=choiceButton('+ Add room',()=>{roomManager.close();$('newRoom').click();});
    add.id='addFromRooms';list.append(add);
    for(const r of active)if(r!==current)list.append(tile(r));
    const removed=index.rooms.filter(r=>r.deletedAt).sort((a,b)=>b.deletedAt-a.deletedAt);
    if(removed.length){
      list.append(words('h3','Recently deleted'));
      for(const r of removed)list.append(tile(r,true));
    }
  }catch(e){roomProblem(e);}
}
function roomDecision(room,mode){
  const remove=mode==='delete',copy=mode==='copy';
  const record=roomStore.getItem(room.key);
  const target=$('editRoomName'),submit=$('applyRoom');
  $('roomList').hidden=$('roomMessage').hidden=true;
  $('roomAction').hidden=false;
  $('roomsTitle').textContent=remove?'Delete room?':copy?'Copy room':'Rename room';
  $('roomTarget').textContent=room.name;
  $('renameLabel').hidden=target.disabled=remove;
  target.value=copy?newRoomName(room.name.slice(0,52)+' '+roomText('copy','कॉपी')):room.name;
  const hint=$('roomImpact');
  hint.hidden=!remove&&!copy;
  hint.textContent=remove?(workspaceId?'Remove from this device’s list only. The shared cloud room stays available. Restore here before signing out.':
    temporary?'Restore from Rooms before ending this guest session.':'You can restore this room and its files from Recently deleted on this device.'):
    'Copies measurements only. Photos, layout, shared walls and sign-off stay with the original.';
  submit.textContent=remove?'Delete room':copy?'Save copy':'Save';
  submit.className=remove?'danger':'primary';
  if(remove)$('backRooms').focus();
  else{target.focus();target.select();}
  $('roomAction').onsubmit=event=>{
    event.preventDefault();
    try{
      const index=loadRoomList(),active=activeRooms(index);
      const row=active.find(r=>r.key===room.key);
      const raw=roomStore.getItem(room.key);
      if(!row||row.name!==room.name||!currentCopy()||unsaved||
        (raw!==record&&!receiptOnly(record,raw)))throw Error('Room list changed. Open Rooms again.');
      if(remove){
        if(roomDetails(decodeDraft(raw).actions).connections?.length)
          throw Error('Unlink shared walls in Room settings before deleting this room.');
        removeFromList(index,room.key,freshRoom('Room 1'));
        if(room.key===key){
          switchRoom(index.current,false,index);
          roomManager.close();recoverObject();
          if(!document.querySelector('dialog[open]'))showRooms();
        }else{
          roomStore.setItem(roomsKey,JSON.stringify(index));
          rooms=activeRooms(index);renderRooms();draw();showRooms();
        }
        return;
      }
      const name=checkedRoomName(active,copy?null:room.key,target.value);
      if(copy){
        const next=freshRoom(name);
        const data=draftRecord({actions:copyMeasurements(actions)});
        decodeDraft(data);
        roomStore.setItem(next.key,data);
        index.rooms.push(next);
        try{switchRoom(next.key,false,index);}
        catch(e){if(key!==next.key)roomStore.removeItem(next.key);throw e;}
        cloud?.schedule();
      }else if(row.name!==name){
        row.name=name;
        const previous=roomStore.getItem(roomsKey);
        roomStore.setItem(roomsKey,JSON.stringify(index));
        // Signed-in titles travel with the next revision, leaving the drawing
        // and its sign-off intact. A failed write must not leave a partial rename.
        if(workspaceId&&raw){
          try{saveWithHistory(JSON.parse(raw).post);}
          catch(e){roomStore.setItem(roomsKey,previous);throw e;}
        }
        rooms=active;renderRooms();draw();cloud?.schedule();
      }
      roomManager.close();
    }catch(e){roomProblem(e);}
  };
}
$('backRooms').onclick=showRooms;
$('closeRooms').onclick=()=>roomManager.close();
$('rooms').onclick=$('manageRooms').onclick=()=>confirmChange(()=>{
  $('surveyMenu').open=false;
  showRooms();
});
$('siteSummary').onclick=()=>confirmChange(editRoomHeight);
$('startSite').onclick=$('projectDetails').onclick=()=>{
  const details=roomDetails(actions),room=rooms.find(r=>r.key===key);
  if(!room){showRooms();return;}
  const editable=!steps().length&&!details.approved&&!details.connections?.length;
  const chooseShape=editable&&(details.scope??'room')==='room';
  openForm('Site details',
    '<label>Client name<input id="siteClient" maxlength="100" autocomplete="off"></label>'+
    '<label>Site name<input id="siteLocation" maxlength="100"></label>'+
    '<label>Floor name or number<input id="siteFloor" maxlength="100"></label>'+
    '<label>Room name<input id="siteRoom" required maxlength="64"></label>'+purposePicker,()=>{
      const name=$('siteRoom').value.trim();
      if(!name)throw Error('Enter a room name.');
      if(!currentCopy())throw Error('Room changed. Reopen the room.');
      if(editable&&name!==room.name){
        const index=readRooms(roomStore.getItem(roomsKey),firstKey);
        const target=index.rooms.find(r=>r.key===key);
        if(target?.name!==room.name)throw Error('Room changed. Reopen the room.');
        target.name=checkedRoomName(index.rooms,key,name);
        roomStore.setItem(roomsKey,JSON.stringify(index));
        rooms=activeRooms(index);
        renderRooms();
      }
      updateSurvey({purpose:$('roomPurpose').value,siteClient:$('siteClient').value.trim(),site:$('siteLocation').value.trim(),siteFloor:$('siteFloor').value.trim()});
      if(chooseShape)return {afterSave:()=>openShapeEditor()};
    });
  $('siteClient').value=details.siteClient||'';
  $('siteLocation').value=details.site||'';
  $('siteFloor').value=details.siteFloor||'';
  $('roomPurpose').value=details.purpose||'sunroof';
  $('roomPurpose').options[0].disabled=!!details.ept?.length;
  $('siteRoom').value=room.name;
  $('siteRoom').readOnly=!editable;
  if(chooseShape)$('form').querySelector('[type=submit]').textContent='Choose room shape';
};
$('newRoom').onclick=()=>{
  const {siteClient,siteFloor,site}=roomDetails(actions);
  const hasSite=!!(siteClient||siteFloor||site);
  const reuse=hasSite?'<label class="inline-check"><input type="checkbox" id="reuseSite" checked> Same site</label><div id="previousSite" class="hint" data-user-text></div><label id="nextFloorRow">Floor name or number<input id="nextFloor" maxlength="100"></label>':'';
  openForm('New room',reuse+'<label>Room name<input id="roomName" maxlength="64" required placeholder="e.g. Reception"></label>'+purposePicker+heightFields(),()=>{
    const height={...readRoomHeight(),purpose:$('roomPurpose').value};
    const project=$('reuseSite')?.checked?{siteClient:siteClient||'',site:site||'',siteFloor:$('nextFloor').value.trim()}:{};
    const name=newRoomName($('roomName').value.trim());
    if(!name)throw Error('Enter a room name.');
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
    const next={key:'field-room-'+id,name};
    rooms.push(next);
    try{switchRoom(next.key);}catch(err){rooms.pop();throw err;}
    updateSurvey({...height,...project});
  });
  if(hasSite){
    $('previousSite').textContent=[siteClient,site].filter(Boolean).join(' · ');
    $('nextFloor').value=siteFloor||'';
    $('reuseSite').onchange=()=>{$('previousSite').hidden=$('nextFloorRow').hidden=!$('reuseSite').checked;};
  }
  const note=words('small','');
  note.setAttribute('role','status');
  $('roomName').after(note);
  $('roomPurpose').value=roomDetails(actions).purpose||'sunroof';
  $('heightRef').required=true;
  watchMeasurements($('form'),()=>measuredHeight($('heightRef').value,val('slab')));
  $('roomName').oninput=()=>{
    const typed=$('roomName').value.trim(),name=newRoomName(typed);
    note.textContent=typed&&typed!==name?
      (document.documentElement.lang==='hi'?'यह नाम पहले से है। नया नाम होगा ':'Name already used. Saving as ')+name:'';
  };
};
renderRooms();
const estimateField='<label class="inline-check"><input type="checkbox" id="approximate"> Size or position is an estimate</label>';
const toolIcons={Wall:'M3 17L17 3',Column:'M4 4h12v12H4z',Beam:'M2 8h16v4H2z',Duct:'M2 15V6h15v4H6v5z',Door:'M2 17V3a14 14 0 0 1 14 14',Pipe:'M3 15L15 3m-9 14L18 5',Window:'M2 7h16v6H2zM10 7v6',Grille:'M2 5h16v10H2zM5 8h10M5 12h10'};
const quickTools=['Wall','Beam','Column','SunkenSlab','Door','Window','WallCutout','Duct','AC','ACPipe','Pipe','Grille','FirePipe','Sprinkler'];
const libraryIcons={
  SunkenSlab:'M2 4h7v4h9v5H6V9H2zM10 3h6m-3 0v3',
  WallFace:'M4 5v10m4-10v10',Girder:'M2 6h16v8H2zM2 8h16m-16 4h16',Lintel:'M2 6h16v3H2zM4 9v7m12-7v7',
  Partition:'M4 3v14m4-14v4m0 2v3m0 2v3',Wardrobe:'M3 3h14v14H3zM10 3v14M7 9v2m6-2v2',
  Lift:'M3 2h14v16H3zM7 12V6m-2 2 2-2 2 2m4 0v6m-2-2 2 2 2-2',Stair:'M2 16h4v-4h4V8h4V4h4',
  WallCutout:'M2 6h16v8H2zM2 11l5-5m-4 8 8-8m-4 8 8-8m-4 8 7-7m-3 7 3-3',
  Opening:'M2 6v8m16-8v8M2 10h4m8 0h4',SlidingTrack:'M2 6h16M2 14h16M6 8h8v4H6z',
  AC:'M2 4h16v10H2zM5 11h10m-9 5v2m4-2v2m4-2v2',CableTray:'M3 3v14m14-14v14M3 6h14m-14 4h14m-14 4h14',
  Sprinkler:'M6 3h8m-4 0v6m-4 1h8m-7 3-2 3m5-3v4m3-4 2 3',Detector:'M3 11a7 7 0 0 1 14 0zm1 3h12m-8 2h4',
  Fan:'M10 10Q5 9 5 5q4-4 5 5zm0 0q2-5 6-3 2 4-6 3zm0 0q4 4 1 7-5 0-1-7z',
  Ceiling:'M2 4h16v12H2zM5 7h10v6H5z',Cove:'M3 16V4h14v3H6v9z',
  Trapdoor:'M3 3h14v14H3zM5 15 15 5',Channel:'M3 4v12h14V4m-3 0v9H6V4',
  Pool:'M2 8q2-3 5 0t5 0 6 0M2 13q2-3 5 0t5 0 6 0',Other:'M6 3h8l4 7-4 7H6l-4-7z'
};
toolIcons.ACPipe='M2 3h8a7 7 0 0 1 7 7v8h-5v-8a2 2 0 0 0-2-2H2zM6 3v5m6 6h5';
function makeTool(kind){
  const button=document.createElement('button');
  button.className='tool';
  button.dataset.kind=kind;
  button.dataset.group=catalogue[kind]?.group||'Boundary';
  const badge=document.createElement('b');
  const icon=toolIcons[kind]||libraryIcons[kind]||(pipeKinds.has(kind)?toolIcons.Pipe:libraryIcons.Other);
  badge.innerHTML='<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="'+icon+'"/></svg>';
  badge.setAttribute('aria-hidden','true');
  button.append(badge,kind==='Wall'?'Wall':catalogue[kind].label);
  button.onclick=()=>{
    $('library').close();
    resetPlacement();
    if(kind==='Wall'){wallForm();return;}
    if(kind==='WallFace'){startFace();return;}
    if(!wallsFor(steps()).some(w=>!w.rise)){
      $('status').textContent='Draw one straight reference wall to position the '+catalogue[kind].label.toLowerCase()+'.';
      return;
    }
    if(kind==='SunkenSlab'&&!roomDetails(actions).slab){
      $('roomDetails').click();
      $('fields').prepend(words('p','Enter floor to main slab first. Then add the sunken slab.'));
      return;
    }
    if(kind==='Sprinkler'){
      hiddenLayers.delete(layerFor(kind));showLayers();headForm(null);return;
    }
    if(sketching&&!gapTypes.has(kind)&&!needsBottom(kind)&&!fullHeightKinds.has(kind)&&kind!=='Beam'&&kind!=='SunkenSlab'&&!routeKinds.has(kind)){
      sketchKind=kind;draw();return;
    }
    prepareObject(kind);
  };
  return button;
}
const toolSections=[
  ['Structure',['Beam','Column','SunkenSlab','Girder','Partition','Lintel','Wardrobe','Lift','Stair','WallFace']],
  ['Doors & windows',['Door','Window','WallCutout','Opening','SlidingTrack']],
  ['AC',['Duct','ACPipe','AC','Grille']],
  ['Pipes',['Pipe','WaterPipe','PlumbingPipe','Conduit','CableTray']],
  ['Fire',['FirePipe','Sprinkler','Detector']],
  ['Ceiling',['Ceiling','Fan','Cove','Trapdoor','Channel','Pool','Other']]
];
const listed=new Set(toolSections.flatMap(([,items])=>items));
const remaining=Object.keys(catalogue).filter(k=>!listed.has(k));
if(remaining.length)toolSections.push(['Other',remaining]);
let section='';
const sections=document.createElement('nav');
sections.className='tool-sections';sections.setAttribute('aria-label','Object categories');
$('search').before(sections);
for(const title of ['','EPT',...toolSections.map(([name])=>name)]){
  const button=document.createElement('button');
  button.type='button';button.textContent=title||'All';button.dataset.section=title;
  button.onclick=()=>{section=title;$('search').value='';renderLibrary();};
  sections.append(button);
}
function renderLibrary(){
  const list=$('catalog'),query=$('search').value.trim().toLowerCase();
  list.replaceChildren();list.scrollTop=0;
  for(const button of sections.children)button.setAttribute('aria-pressed',String(button.dataset.section===section));
  const group=(title,items)=>{
    if(!items.length)return;
    const h=document.createElement('h3');h.textContent=title;
    const palette=document.createElement('div');palette.className='palette';
    palette.append(...items);list.append(h,palette);
  };
  if(!query&&!section){
    const used=[...new Set(features().map(f=>f.kind).reverse())].slice(0,3);
    group('Used in this room',used.map(makeTool));
  }
  if(!section||section==='EPT'){
    group('EPT · Electrical & plumbing',Object.entries(pointTypes).filter(([key,[name]])=>
      ('ept electrical plumbing '+key+' '+name+' '+hindi(name)).toLowerCase().includes(query)).map(([type,[name]])=>{
      const b=choiceButton(name,()=>{$('library').close();openKitchen({type});});
      b.className='tool k-tool';b.dataset.ept=type;b.disabled=!steps().some(w=>!w.rise);
      b.prepend(words('b',circular(type)?'○':'▭'));return b;
    }));
  }
  for(const [title,items] of toolSections){
    if(section&&section!==title)continue;
    const kinds=items.filter(k=>[title,catalogue[k].label,k,k==='Partition'?'interior wall inside wall divider अंदर की दीवार':'',catalogue[k].group,hindi(catalogue[k].label),hindi(title)].join(' ').toLowerCase().includes(query));
    group(title,kinds.map(makeTool));
  }
  if(!query&&(!section||section==='Structure'||section==='Pipes'||section==='AC')){
    const tools=section==='Structure'?['outlineTool','frontView','separateFace']:section?['routeTool']:['outlineTool','frontView','routeTool'];
    group('Drawing tools',tools.filter(id=>!$(id).hidden).map(id=>choiceButton($(id).textContent,()=>{$('library').close();$(id).click();})));
  }
  if(!list.childElementCount)list.textContent='No matching objects.';
}
$('register').addEventListener('toggle',()=>{if($('register').open)renderRegister(getScene().notes);});
function renderRegister(notes){
  const list=$('items');list.replaceChildren();
  if(!features().length){
    const msg=document.createElement('p');msg.className='empty';
    msg.textContent='Added openings, structure and services appear here.';list.append(msg);
  }
  const objects=features(),walls=wallsFor(steps());
  const lookup=(printView||$('register').open)?faceLookup(walls,objects):null;
  for(const f of objects){
    const row=document.createElement('button');
    row.className='item';
    for(const value of [planFeatureName(f),referenceText(f,walls,objects)+(notes.find(n=>n.feature===f)?.gapText||''),sizeText(f),levels(f,roomDetails(actions).slab,objects)+(f.positionSource==='placed on plan'?' · position by tap':'')]){
      const el=document.createElement(row.childNodes.length?'span':'strong');el.textContent=row.childNodes.length?displayMeasures(value):value;row.append(el);
    }
    if(lookup&&f.kind!=='WallFace'&&f.kind!=='Sprinkler'){
      const {gaps}=planGaps(walls,objects,f);
      const distances=document.createElement('span');distances.className='register-gaps';
      distances.textContent='Wall gaps at midpoints · '+gaps.map(g=>g.side+' '+(g.end?gapReading(g.mm)+(g.wall!=null?' (W'+(g.wall+1)+')':''):'—')).join(' · ');
      const nearby=gaps.flatMap(g=>{
        const near=lookup(g,f);
        return near?[g.side+' to '+featureName(near.object)+' · '+measure(Number(near.mm.toFixed(2)))]:[];
      });
      if(nearby.length)distances.textContent+=' / '+nearby.join(' · ');
      row.append(distances);
    }
    row.title='Edit '+featureName(f);
    row.onclick=()=>{
      if(changedPlacement())return;
      $('register').open=false;
      resetPlacement();
      if(f.outline||f.kind==='WallFace'||f.kind==='Sprinkler'&&f.sprinklers?.length)openTappedFeature(f);
      else startPlacement(f.kind,origin,f);
    };list.append(row);
    if(f.kind==='Sprinkler'&&f.sprinklers?.length){
      row.textContent=displayMeasures(sprinklerText(wallsFor(steps()),f,f.sprinklers[0]));
      continue;
    }
    for(const [index,h] of (f.sprinklers||[]).entries()){
      const btn=document.createElement('button');btn.className='item outlet-item';
      btn.textContent=displayMeasures(sprinklerText(wallsFor(steps()),f,h));
      btn.onclick=()=>{if(!changedPlacement()){$('register').open=false;editHead(f,index);}};
      list.append(btn);
    }
    for(const n of notes.filter(n=>n.feature===f&&n.outletIndex!=null)){
      const btn=document.createElement('button');btn.className='item outlet-item';
      btn.textContent=displayMeasures(n.text);
      btn.onclick=()=>{if(!changedPlacement()){$('register').open=false;editOutlet(f,n.outletIndex);}};
      list.append(btn);
    }
  }
}
$('repeatHere').onclick=()=>$('repeatObject').click();
$('repeatObject').onclick=()=>{
  const chosen=placement?.original||activeObject();
  const objects=features().filter(f=>f.kind!=='WallFace'&&!f.pointOnly&&!f.rotation&&!f.outline);
  openForm('Repeat measured object','<label>Copy dimensions and levels from<select id="repeatSource"></select></label>'+
    '<p class="hint" id="repeatFixtureHint" hidden></p>'+
    '<label>Place copies<select id="repeatAxis"><option value="along">Along the reference wall</option><option value="across">Farther from the reference wall</option></select></label>'+
    '<label class="inline-check"><input type="checkbox" id="equalSpacing"> Equal spacing</label><label hidden>Additional copies<input type="number" inputmode="numeric" id="copyCount" min="1" max="100" value="1"></label>'+
    '<label>Clear gap to each next copy ('+unitName()+')<input id="repeatGaps" required placeholder="e.g. 1060, 880, 1105"></label><p class="hint">Measure edge to edge in sequence. Each gap adds one copy. You can edit each copy afterwards.</p>',()=>{
    const source=objects[Number($('repeatSource').value)];
    const readings=readRepeats($('repeatGaps'));
    if($('equalSpacing').checked&&readings.length!==1)throw Error('Enter one gap for all copies.');
    const gaps=$('equalSpacing').checked?equalGaps(readings[0],$('copyCount').valueAsNumber):readings;
    requireSiteMeasurements(source,roomDetails(actions).slab,features());
    const copies=repeatFeature(wallsFor(steps()),features(),source,gaps,$('repeatAxis').value==='across');
    confirmPipeHeights(copies);
    actions.push(...copies);
  });
  $('equalSpacing').onchange=()=>{
    const equal=$('equalSpacing').checked;
    $('repeatGaps').inputMode=equal&&['mm','cm','m'].includes(measureUnit)?'decimal':'text';
    $('copyCount').parentElement.hidden=$('copyCount').disabled=!equal;
    $('repeatGaps').placeholder=equal?'One gap for all copies':'e.g. 1060, 880, 1105';
    $('repeatGaps').parentElement.nextElementSibling.hidden=equal;
  };
  objects.forEach((f,i)=>$('repeatSource').add(new Option(featureName(f)+' · W'+(f.wall+1)+' · '+f.run+' mm',String(i))));
  const update=()=>{
    const source=objects[Number($('repeatSource').value)];
    const hint=$('repeatFixtureHint');
    hint.hidden=!(source.outlets?.length||source.sprinklers?.length);
    hint.textContent=source.outlets?.length?'Add outlets separately on each new duct.':'Add sprinklers separately on each new beam or pipe.';
    $('repeatAxis').options[1].disabled=gapTypes.has(source.kind);
    $('repeatAxis').value=source.fitWall?'across':'along';
  };
  if(objects.includes(chosen))$('repeatSource').value=String(objects.indexOf(chosen));
  $('repeatSource').onchange=update;update();
  if(chosen&&narrowWorkspace.matches){
    $('equalSpacing').checked=true;$('equalSpacing').onchange();
    $('copyCount').focus();$('copyCount').select();
  }
};
function heightDependants(object){
  return object.uid?features().filter(f=>f.heightReading?.from==='beam'&&f.heightReading.beam===object.uid||f.heightReading?.slabId===object.uid):[];
}
function removeSiteObject(original){
  const linked=heightDependants(original);
  if(linked.length){
    $('error').textContent='Change the height reference on '+linked.map(featureName).join(', ')+' before removing this reference.';
    return;
  }
  if(original.uid&&features().some(f=>f.route?.parent===original.uid)){
    $('error').textContent='Remove the connected branches or end sections first.';return;
  }
  const next=actions.filter(a=>a!==original);
  const updated=original.route?rebuildActions(next):next;
  checkpoint(structuredClone(actions));actions=updated;sheet.close();persist();
}
function ceilingField(kind,original){
  if(kind!=='Ceiling')return '';
  const role=original?.ceilingRole;
  return '<label>Ceiling use<select id="ceilingRole" required><option value="">Choose how to use this area</option><option value="level" '+(role==='level'?'selected':'')+'>Height reference</option><option value="exclude" '+(role==='exclude'?'selected':'')+'>Keep panels out</option></select></label>';
}
function featureForm(kind,original,compact=false){
  if(kind==='Sprinkler'&&original?.sprinklers?.length){editHead(original,0);return;}
  if(original?.route){routeForm(null,original);return;}
  if(original?.kind==='WallFace'){runForm({kind,wall:original.wall,width:0,vertical:{},verified:original.positionSource==='measured offsets',approximate:original.approximate},...original.ends,original);return;}
  if(original?.edgePipe){editEdgePipe(original);return;}
  if(original?.freeRun){editRun(original);return;}
  if(original?.outline){outlineForm(original);return;}
  const walls=wallsFor(steps()), gap=gapTypes.has(kind), circle=roundKinds.has(kind);
  const isRound=()=>circle || (kind==='Column' && $('columnShape')?.value==='round');
  let square;
  const useWidth=()=>isRound()||!!square?.checked;
  const label=catalogue[kind].label;
  const fromEnd=gap && original?.anchorEnd==='end' && Number.isFinite(original.anchorDistance);
  const startOffset=()=>fromEnd?walls[Number($('ref').value)].length-val('span')-val('run'):val('run');
  const acFloor=kind==='AC'&&(!original?.heightReading&&!Number.isFinite(original?.drop)||original?.heightReading?.from==='floor');
  let saveLevel;
  const vertical=acFloor?[]:inputLevels(kind);
  const optional=vertical.filter(([k])=>optionalLevel(kind,k)&&!requiredDimension(kind,k));
  const dimension=([key,title])=>number(key,(key==='depth'&&!planOnlyKinds.has(kind)?'Thickness, top to bottom':title)+' (mm)',key==='height'?.01:0,requiredDimension(kind,key)&&!original?.openSide);
  const dims=acFloor?number('acBottom','Floor to bottom of AC (mm)',.01):
    vertical.filter(row=>!optional.includes(row)).map(dimension).join('')+
    (optional.length?'<details><summary>More measurements</summary>'+optional.map(dimension).join('')+'</details>':'');
  const useTape=pipeKinds.has(kind)||original?.section==='round';
  const across=useTape?'Outside diameter (mm)':circle?'Diameter (mm)':kind==='Column'?'Width (mm)':'Plan width (mm)';
  const references=walls.filter(w=>!w.rise).map(w=>'<option value="'+w.index+'">W'+(w.index+1)+' · '+Number(w.length.toFixed(2))+' mm</option>').join('');
  const readFeature=()=>{
    const f={type:'feature',kind,...identityFields(original),...(original?.section?{section:original.section}:{}),name:$('name').value.trim(),wall:Number($('ref').value),run:startOffset(),span:useWidth()?val('width'):val('span')};
    if(circle && !$('width').value){f.pointOnly=true;f.span=0;}
    if($('approximate').checked)f.approximate=true;
    if(!f.name)throw Error('Enter an object name.');
    if(!gap) Object.assign(f,{gap:val('gap'),width:f.pointOnly?0:val('width'),side:Number($('side').value)});
    keepFixtureCentre(f,original);
    if(kind==='Column')f.shape=$('columnShape').value;
    if($('rotation')?.value && !isRound())f.rotation=val('rotation');
    for(const [k] of vertical) f[k]=$(k).value?val(k):null;
    if(kind==='Ceiling')f.ceilingRole=$('ceilingRole').value;
    if(kind==='WallCutout')checkCutout(f);
    reconcileHeightEdit(f,original);
    saveLevel?.(f);
    readFullHeight(f,'height');
    if(kind==='AC'&&original?.depth!=null)f.depth=original.depth; // Preserve historical room files.
    if(acFloor){
      f.heightReading=$('acBottom').value.trim()?{from:'floor',mm:val('acBottom')}:null;
      if(f.heightReading?.mm!==original?.heightReading?.mm)delete f.roomLevel;
    }
    if(original?.drop!=null && !vertical.some(([k])=>k==='drop'))f.drop=original.drop;
    if(gap && original && f.wall===original.wall && (original.anchorEnd || f.run!==original.run)){
      f.anchorEnd=fromEnd?'end':'start';
      f.anchorDistance=val('run');
    }
    if(original)f.positionSource=original.positionSource;
    if(gap && original && f.wall===original.wall && f.run!==original.run)f.positionSource='measured offsets';
    if(original && f.wall!==original.wall)f.positionSource='placed on plan';
    if(original?.mitres&&!original.fitWall&&(!f.rotation||f.rotation===90))f.mitres=original.mitres;
    if(original?.fitWall && f.wall===original.wall && f.run===original.run && f.span===original.span && !f.rotation){
      f.fitWall=true;f.followFaces=true;
      Object.assign(f,fitBeamToWalls(walls,f));
    }
    if((original?.clearanceMeasured && original.wall===f.wall) || $('verifiedPosition')?.checked || (!gap && original && f.gap!==original.gap))f.clearanceMeasured=true;
    if($('verifiedPosition')?.checked)f.positionSource=f.fitWall?'wall extent':'measured offsets';
    if(f.section==='round')f.depth=f.width;
    if($('openingType')){
      f.kind=$('openingType').value;
      if(f.kind==='Door'&&$('manualDestination')?.value.trim())f.destination=$('manualDestination').value.trim();
      else delete f.destination;
      if(f.kind!==kind&&f.name===catalogue[kind].label)delete f.name;
      if(f.kind==='Door'&&$('openingSwing').value!=='auto')f.swing=$('openingSwing').value;
      if(f.kind==='Window'){
        if($('openingPane').value!=='plain')f.pane=$('openingPane').value;
        f.sill=readWindowSill('');
      }else delete f.sill;
      if(f.kind==='Opening'&&original?.openSide&&f.run===0&&f.span===walls[f.wall].length)f.openSide=true;
    }
    const tape={...savedUnits(original)};
    for(const [id,key] of Object.entries(measureIds))if($(id)?.value)tape[key]=fieldUnit($(id));
    const level=$('fields').querySelector('.height-mm');
    if(level)tape.level=fieldUnit(level);
    saveTapeUnits(f,tape);
    if(f.kind==='Window'&&$('sillRef')&&$('sillRef').value!=='floor')f.sillReference=$('sillRef').value;
    else delete f.sillReference;
    if(square?.checked&&!isRound())f.sameSides=true;
    requireSiteMeasurements(f,roomDetails(actions).slab,features());
    return f;
  };
  const measureIds={span:'length',width:'width',height:'height',acBottom:'level',sill:'sill',
    topDrop:'topDrop',localSlab:'localSlab',upperLevel:'upperLevel',depth:'depth',underside:'underside'};
  openForm((original?'Edit ':'Add ')+label.toLowerCase(),
    '<label>Object name<input id="name" maxlength="48" required></label>'+(kind==='Column'?'<label>Column shape<select id="columnShape"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>':'')+'<label>Reference wall<select id="ref">'+references+'</select></label><button type="button" id="pickAnchor">Pick reference on plan</button><svg id="locator" role="img" aria-label="Selected wall and object position"></svg><p id="formGuides" class="hint"></p><div id="refHint" class="hint"></div><div class="pair">'+
    number('run',fromEnd?'Gap from wall end (mm)':'Start offset (mm)')+(circle?'':number('span',kind==='WallCutout'?'Length along wall (mm)':gap?'Clear width (mm)':'Length along wall (mm)',.01))+'</div>'+
    (gap?'':'<div class="pair">'+number('gap','Gap to wall face (mm)')+number('width',across,.01)+'</div><label>Side when facing along wall<select id="side"><option value="1">'+handed('Right','Left')[0]+' of arrow</option><option value="-1">'+handed('Right','Left')[1]+' of arrow</option></select></label>'+(circle?'':'<details><summary>Angled placement</summary>'+number('rotation','Angle from wall toward selected side (°)',-180,false)+'</details>'))+
    ceilingField(kind,original)+'<h3>Height and thickness</h3><div class="pair">'+dims+'</div>',()=>{
      const f=readFeature();
      if(original&&needsPosition(f)){
        $('verifiedPosition')?.focus();throw Error('Check the wall gaps before saving.');
      }
      addFeature(walls,features().filter(o=>o!==original),f);
      confirmPipeHeights([f]);
      if(original)actions[actions.indexOf(original)]=f;
      else actions.push(f);
    });
  $('fields').insertAdjacentHTML('beforeend',estimateField);$('approximate').checked=!!original?.approximate;
  let idx=1;
  while(features().some(f=>featureName(f)===label+' '+idx))idx++;
  $('name').value=original?featureName(original):label+' '+idx;
  if(['Window','Door','Opening'].includes(kind)){
    const wrap=document.createElement('div');
    wrap.innerHTML='<label>Opening type<select id="openingType"><option value="Door">Door</option><option value="Window">Window</option><option value="Opening">Open passage</option></select></label><label>Door symbol<select id="openingSwing"></select></label><label>Window style<select id="openingPane"></select></label>'+($('sill')?'':number('sill','Sill above floor (mm)',0,false));
    $('fields').prepend(wrap);
    for(const [id,styles,style] of [['openingSwing',doorStyles,original?.swing],['openingPane',paneStyles,original?.pane]]){
      for(const [key,name] of Object.entries(styles))$(id).add(new Option(name,key));
      if(Object.hasOwn(styles,style))$(id).value=style;
    }
    if(kitchenRoom()||original?.destination){
      wrap.insertAdjacentHTML('beforeend',destinationInput('manualDestination'));
      $('manualDestination').value=original?.destination||'';
    }
    $('openingType').value=kind;
    windowReference('');
    const sync=()=>{
      const next=$('openingType').value;
      $('height').required=next!=='Opening'||!original?.openSide;
      $('sill').required=next==='Window';
      if($('sillRef'))$('sillRef').closest('label').hidden=next!=='Window';
      $('openingSwing').parentElement.hidden=next!=='Door';
      if($('manualDestination'))$('manualDestination').parentElement.hidden=next!=='Door';
      $('openingPane').parentElement.hidden=next!=='Window';
      $('sill').closest('label').hidden=$('sill').disabled=next!=='Window';
    };
    $('openingType').onchange=sync;sync();
  }
  if(original){
    for(const [id,key] of Object.entries(measureIds)){
      const input=$(id);
      if(input&&$('fields').contains(input))restoreUnit(input,savedUnits(original)[key]);
    }
    if(acFloor)put($('acBottom'),original.heightReading?.mm);
    if(kind==='Column')$('columnShape').value=original.shape||'rect';
    for(const k of ['run','span','width','side','gap','rotation',...vertical.map(([k])=>k)])if($(k)&&original[k]!=null)put($(k),original[k]);
    if(kind==='Window'&&original.sillReference&&$('sillRef')&&original.sillReference===roomHeight(roomDetails(actions))?.ref){
      $('sillRef').value=original.sillReference;
      $('sillRef').onchange();
    }
    if(fromEnd)put($('run'),original.anchorDistance);
    if(original.pointOnly)$('width').value='';
    $('ref').value=original.wall;
    $('remove').hidden=false;
    $('remove').onclick=()=>removeSiteObject(original);
  }
  const showReference=()=>{
    const w=walls[Number($('ref').value)];
    const direction=screenDirection(w.angle);
    const arrow=({0:'→',90:'↓',180:'←',270:'↑'})[direction]||direction+'° clockwise';
    $('refHint').textContent=fromEnd?'Measure back from the marked end of W'+(w.index+1)+'. This gap stays fixed when the width changes.':'Measure from the start of W'+(w.index+1)+' in this direction '+arrow+'. Offsets locate the nearest edge.';
  };
  const drawLocator=()=>{
    showReference();
    const host=$('locator'), w=walls[Number($('ref').value)];
    host.replaceChildren();
    const line=(name,attrs,text)=>{
      const el=document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
      if(text)el.textContent=text;
      host.append(el);
    };
    const points=walls.flatMap(edge=>[edge.start,edge.end,along(edge,edge.length/2,edge.rise)]);
    const pointOnly=circle && !$('width').value;
    const width=gap||pointOnly?0:val('width');
    const f={kind,wall:w.index,shape:isRound()?'round':'rect',pointOnly,run:startOffset(),gap:gap?0:val('gap'),span:useWidth()?width:val('span'),side:gap?1:Number($('side').value),width,rotation:isRound()?0:valOrZero('rotation')};
    for(const [k] of vertical)f[k]=Number.isFinite(val(k))?val(k):null;
    if(original?.heightReading)f.heightReading=original.heightReading;
    reconcileHeightEdit(f,original);
    if(saveLevel){
      try{saveLevel(f);}catch{f.heightReading=null;f.drop=null;}
    }
    if(acFloor)f.heightReading=Number.isFinite(val('acBottom'))?{from:'floor',mm:val('acBottom')}:null;
    if(original?.section==='round')f.depth=width;
    keepFixtureCentre(f,original);
    const {profile,gaps}=obstacleClearances(walls,features(),f,original);
    const corners=profile.points;
    const located=corners.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
    if(located)points.push(...corners);
    const xx=points.map(p=>p.x),yy=points.map(p=>p.y);
    const dx=Math.max(...xx)-Math.min(...xx),dy=Math.max(...yy)-Math.min(...yy), pad=Math.max(dx,dy,100)*.16;
    host.setAttribute('viewBox',[Math.min(...xx)-pad,Math.min(...yy)-pad,dx+2*pad,dy+2*pad].join(' '));
    for(const edge of walls){
      const a=edge.start,b=edge.end;
      const radius=edge.rise?edge.length**2/(8*Math.abs(edge.rise))+Math.abs(edge.rise)/2:0;
      const cmd=radius?'A '+radius+' '+radius+' 0 0 '+(edge.rise<0?1:0):'L';
      line('path',{d:'M '+a.x+' '+a.y+' '+cmd+' '+b.x+' '+b.y,fill:'none',stroke:edge===w?'#166a70':'#b9c6c9','stroke-width':edge===w?4:2,'vector-effect':'non-scaling-stroke'});
    }
    line('circle',{cx:fromEnd?w.end.x:w.start.x,cy:fromEnd?w.end.y:w.start.y,r:pad*.22,fill:'#d37937'});
    $('formGuides').textContent=located?guideText(gaps,f):'';
    if(located){
      for(const g of gaps)if(g.end)line('line',{x1:g.start.x,y1:g.start.y,x2:g.end.x,y2:g.end.y,stroke:'#16756d','stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'});
      const style={fill:'#f2cf92',stroke:'#915c1d','stroke-width':3,'vector-effect':'non-scaling-stroke'};
      if(profile.center)line('circle',{cx:profile.center.x,cy:profile.center.y,r:pointOnly?pad*.14:profile.radius,...style});
      else line(gap?'polyline':'polygon',{points:corners.map(p=>p.x+','+p.y).join(' '),...style});
    }
  };
  function valOrZero(id){return val(id)||0;}
  if(original){
    const check=document.createElement('input');check.type='checkbox';check.id='verifiedPosition';
    check.style.width='auto';check.checked=!needsPosition(original);
    $('ref').addEventListener('change',()=>{check.checked=false;label.hidden=false;});
    const label=document.createElement('label');label.className='inline-check';label.append(check,' The wall gaps match the site.');
    label.hidden=check.checked;
    $('fields').append(label);
    if(original.sketched&&original.approximate&&original.positionSource==='placed on plan'){
      label.lastChild.textContent=' Size and position checked on site';
      $('approximate').closest('label').hidden=true;
      check.onchange=()=>{$('approximate').checked=!check.checked;};
    }
  }
  if(kind==='Column'){
    const start=$('run').closest('.pair');
    const row=$('width').closest('.pair');
    const length=$('span').closest('label');
    length.firstChild.textContent=measureLabel('Length (mm)');
    start.append($('gap').closest('label'));
    row.classList.remove('pair');
    row.append(length);
  }
  if(useTape)wrapMeasure($('width'),$('width').closest('.pair'));
  offerFullHeight($('height'),kind,original);
  if(original?.section==='round')$('depth').disabled=$('depth').closest('label').hidden=true;
  if(linkedSquare(original)){
    const label=document.createElement('label');
    label.className='inline-check';
    square=document.createElement('input');
    square.type='checkbox';square.id='editSquare';square.checked=true;
    label.append(square,' Square · use width for both sides');
    $('span').closest('label').before(label);
  }
  function refreshLocator(){
    if(square){
      square.closest('label').hidden=isRound();
      if(square.checked&&!isRound()){
        const width=val('width');
        put($('span'),Number.isFinite(width)?width:null);
      }
    }
    if(kind==='Column'||square){
      $('span').disabled=$('span').closest('label').hidden=useWidth();
    }
    if(kind==='Column'){
      $('width').closest('label').firstChild.textContent=measureLabel(isRound()?'Diameter (mm)':'Width (mm)');
      $('rotation').closest('details').hidden=isRound();
    }
    drawLocator();
  }
  $('pickAnchor').onclick=()=>{
    sheet.close();board.scrollIntoView({block:'center'});
    $('status').textContent='Tap near the object on the plan to select its reference wall. Escape cancels.';
    document.body.classList.add('picking');
    $('cancelPick').hidden=false;
    pickAnchor=pt=>{
      document.body.classList.remove('picking');
      $('cancelPick').hidden=true;
      if(pt){
        let best;
        for(const candidate of walls.filter(w=>!w.rise)){
          const t=candidate.angle*Math.PI/180,dx=pt.x-candidate.start.x,dy=pt.y-candidate.start.y;
          const run=dx*Math.cos(t)+dy*Math.sin(t),offset=-dx*Math.sin(t)+dy*Math.cos(t);
          const d=Math.hypot(run-Math.max(0,Math.min(run,candidate.length)),offset);
          if(!best||d<best.d)best={wall:candidate.index,offset,d};
        }
        $('ref').value=best.wall;
        if(!gap)$('side').value=best.offset<0?'-1':'1';
      }
      pickAnchor=null;draw();sheet.showModal();refreshLocator();$('run').focus();
    };
  };
  $('fields').oninput=refreshLocator;
  if(acFloor)showAcDrop($('acBottom'),original);
  else saveLevel=editLevel('',kind,original);
  refreshLocator();
  watchMeasurements($('form'),readFeature);
  if(compact&&original){
    const main=[];
    const primary=objectReadings(original,{from:beamReading(original).from});
    for(const id of primary){
      if(id==='p_drop'||id==='levelMm'){
        main.push(acFloor?$('acBottom').closest('label'):$('fields').querySelector('.height-mm')?.closest('label').parentElement);
      }else{
        const field=id==='pWidth'?'width':id==='pSpan'?'span':id.slice(2);
        if(field==='sill')main.push($('sillRef')?.closest('label'));
        main.push($(field)?.closest('label'));
      }
    }
    if(square)main.push(square.closest('label'),$('span').closest('label'));
    if(kind==='Door')main.push($('manualDestination')?.closest('label'),$('openingSwing').closest('label'));
    if(kind==='Window')main.push($('openingPane').closest('label'));
    if(kind==='Ceiling')main.push($('ceilingRole')?.closest('label'));
    if(needsPosition(original))main.push($('verifiedPosition').closest('label'));
    foldPlacement(main);
    $('editExtras').append($('formGuides'));
  }else $('run').focus();
}
// A phone keyboard's Next key steps through only the fields in the open
// section. Do not submit a half-complete size or open optional details.
function phoneEntries(){
  return [...$('fields').querySelectorAll('input:not(:disabled):is([data-min-mm],.height-mm,#roomName,#beamGap,#copyCount,#repeatGaps),select:required:invalid')]
    .filter(input=>input.getClientRects().length&&!input.readOnly);
}
// Keep the native keypad open while stepping through visible measurements.
function readingNavigation(container,entries,host){
  const nav=document.createElement('div');
  nav.className='reading-nav';nav.hidden=true;
  let current;
  function go(step){
    const list=entries(),index=list.indexOf(current);
    if(index<0||!step){current?.blur();nav.hidden=true;return;}
    const field=list[index+step];
    if(!field)return;
    field.focus();field.select?.();field.scrollIntoView({block:'nearest'});
  }
  const prev=choiceButton('Previous',()=>go(-1)),next=choiceButton('Next',()=>go(1));
  nav.append(prev,next,choiceButton('Hide keys',()=>go(0)));
  nav.onpointerdown=e=>e.preventDefault();
  host.after(nav);
  container.addEventListener('focusin',e=>{
    const list=entries(),i=list.indexOf(e.target);
    if(i<0||list.length<2||!narrowWorkspace.matches)return;
    current=e.target;prev.disabled=i===0;next.disabled=i===list.length-1;nav.hidden=false;
  });
  // Collapsing the row on blur shifts the next button between pointerdown
  // and click. Keep the layout stable until that click finishes.
  container.addEventListener('focusout',()=>setTimeout(()=>{
    if(!entries().includes(document.activeElement)&&!nav.contains(document.activeElement))nav.hidden=true;
  },180));
  container.closest('dialog')?.addEventListener('close',()=>{nav.hidden=true;});
}
$('fields').addEventListener('focusin',e=>{
  if(!narrowWorkspace.matches)return;
  requestAnimationFrame(()=>keepShortFieldVisible(document.activeElement));
  const entries=phoneEntries(),index=entries.indexOf(e.target);
  if(index>=0&&e.target.matches('input'))e.target.enterKeyHint=index<entries.length-1?'next':'done';
});
$('fields').addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing||e.defaultPrevented||!narrowWorkspace.matches||!e.target.matches('input'))return;
  const entries=phoneEntries(),index=entries.indexOf(e.target);
  if(index<0||!entries[index+1])return;
  e.preventDefault();
  if(e.target.reportValidity()){entries[index+1].focus();entries[index+1].select?.();}
});
$('form').onsubmit=e=>{
  e.preventDefault();
  const maths=$('fields').querySelector('.tape-math:not([hidden])');
  if(maths&&($('partA').value||$('partB').value)){
    maths.open=true;maths.querySelector('output').textContent='Tap Add, Subtract or Clear before saving.';maths.scrollIntoView({block:'nearest'});return;
  }
  const existing=new Set(features()),before=structuredClone(actions),previousRoom=key;
  let result;
  try{
    result=activeForm();
    if(result===false){sheet.close();draw();board.scrollIntoView({block:'nearest'});return;}
    if(previousRoom===key){
      checkpoint(before);
      inspected=features().find(f=>!existing.has(f)&&!f.openSide)??null;
      if(features().length>existing.size)justSaved=inspected;
    }
    sheet.close();
    persist();
  }catch(err){
    $('error').textContent=err.name==='QuotaExceededError'?'Device storage full. Back up your rooms and free space, then retry.':err.message;
    return;
  }
  if(previousRoom===key&&!unsaved)result?.afterSave?.();
};
$('cancel').onclick=()=>sheet.close();
function travelSurvey(forward){
  if(placement){
    if(changedPlacement()||(forward?objectHistory.future:objectHistory.past).length)return travelObject(forward);
    // A tap to inspect an existing item must not swallow a room Undo.
    resetPlacement();
  }
  if(ink||pickAnchor||pickingRun||headEdit||outletEdit||tool||postPlan||drag)return;
  const stack=forward?surveyHistory.future:surveyHistory.past;
  const target=stack.at(-1);
  if(!target)return;
  if(target.view){
    const {view}=surveyHistory.travel(forward,{view:pose});
    pose=viewPose(view.rotation,!!view.flipX,!!view.flipY);
    saveView();draw();return;
  }
  let restored;
  try{restored=decodeDraft(JSON.stringify({actions:target.actions,history:[]})).actions;}
  catch{stack.pop();draw();$('status').textContent='Skipped a damaged history step.';return;}
  surveyHistory.travel(forward,{actions:structuredClone(actions),post:JSON.parse(savedRaw)?.post??null});
  resetPlacement();designHistory.clear();lastPlan=null;
  actions=restored;
  persist(target.post);
}
$('undo').onclick=()=>travelSurvey(false);
$('redo').onclick=()=>travelSurvey(true);
$('boundaryTools').prepend(makeTool('Wall'));
$('objectTools').append(...quickTools.filter(k=>k!=='Wall').map(makeTool));
$('more').onclick=()=>{section='';$('search').value='';renderLibrary();$('library').showModal();$('library').scrollTop=0;};
$('search').oninput=()=>{section='';renderLibrary();};
$('libraryClose').onclick=()=>$('library').close();
let registerWasOpen, printView;
window.addEventListener('beforeprint',()=>{if(printView)return;printView={zoom,pan,pose};pose=viewPose();zoom=1;pan={x:0,y:0};draw();$('printReview').textContent=[printVersion||(workspaceId?'DRAFT - CLOUD VERSION UNVERIFIED':''),...reviewLines(!preview||$('options').hidden)].filter(Boolean).join('\n');printVersion='';registerWasOpen=$('register').open;$('register').open=true;});
window.addEventListener('afterprint',()=>{if(!printView)return;({zoom,pan,pose}=printView);printView=null;draw();$('register').open=registerWasOpen;});
$('print').onclick=()=>currentGuide().exportBlock?showSurveyGuide():printDrawing();
function zoomAt(next,clientX,clientY){
  if(!camera||move||resizeDrag||drag||printView)return;
  next=Math.max(.25,Math.min(12,next));
  if(!Number.isFinite(next)||next===zoom)return;
  const view=board.viewBox.baseVal;
  if(Number.isFinite(clientX)&&Number.isFinite(clientY)){
    const p=new DOMPoint(clientX,clientY).matrixTransform(planWorld.getScreenCTM().inverse());
    const factor=1-zoom/next;
    pan={x:pan.x+(p.x-view.x-view.width/2)*factor,y:pan.y+(p.y-view.y-view.height/2)*factor};
  }
  zoom=next;moveViewport();
}
function fitPlan(){zoom=1;pan={x:0,y:0};draw();}
$('plus').onclick=()=>zoomAt(zoom*1.5);
$('minus').onclick=()=>zoomAt(zoom/1.5);
$('fit').onclick=fitPlan;
function orientView(action){
  if(printView||touches.size||move||resizeDrag||drag||panStart)return;
  if(!placement&&!postPlan&&!tool&&!pickAnchor&&!headEdit&&!outletEdit&&!ink&&!pickingRun)surveyHistory.push({view:pose});
  pose=changeView(pose,action);
  updatePlacementDirections();
  saveView();draw();
}
function saveView(){
  try{
    roomStore.setItem(key+':view-angle',String(pose.rotation));
    roomStore.setItem(key+':view-flip',(pose.flipX?'x':'')+(pose.flipY?'y':''));
  }catch{/* View only. */}
}
function rotateView(reverse=false){
  if(!$('rotateView').disabled)orientView(reverse?'reverse':'rotate');
}
$('rotateView').onclick=e=>rotateView(e.shiftKey);
$('flipHorizontal').onclick=()=>orientView('horizontal');
$('flipVertical').onclick=()=>orientView('vertical');
let safariScale=null,gestureTimer;
function endGesture(){
  clearTimeout(gestureTimer);
  safariScale=null;
}
function renewGesture(){
  clearTimeout(gestureTimer);
  gestureTimer=setTimeout(endGesture,750);
}
board.addEventListener('wheel',e=>{
  if(!camera||move||resizeDrag||drag||printView)return;
  e.preventDefault();
  if(safariScale!==null)return;
  const unit=e.deltaMode===1?16:e.deltaMode===2?board.clientHeight:1;
  if(e.ctrlKey||e.metaKey){
    zoomAt(zoom*Math.exp(-Math.max(-160,Math.min(160,e.deltaY*unit))*.012),e.clientX,e.clientY);
  }else{
    const scale=camera.scale*zoom;
    pan=panBy(pan,e.deltaX*unit/scale,e.deltaY*unit/scale,pose);moveViewport();
  }
},{passive:false});
board.addEventListener('gesturestart',e=>{
  if(touches.size){e.preventDefault();return;}
  if(!steps().length||move||drag)return;
  e.preventDefault();safariScale=zoom;renewGesture();
},{passive:false});
board.addEventListener('gesturechange',e=>{
  if(touches.size||safariScale===null)return;
  e.preventDefault();renewGesture();zoomAt(safariScale*e.scale,e.clientX,e.clientY);
},{passive:false});
board.addEventListener('gestureend',e=>{if(safariScale!==null)e.preventDefault();endGesture();},{passive:false});
board.addEventListener('gesturecancel',endGesture);
board.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(['+','='].includes(e.key))zoomAt(zoom*1.5);
  else if(e.key==='-')zoomAt(zoom/1.5);
  else if(['0','Home'].includes(e.key))fitPlan();
  else if(e.key.toLowerCase()==='r')rotateView(e.shiftKey);
  else{
    // Keyboard pan from Kitchen Designer plan-viewport, with our view transform.
    const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!Object.hasOwn(arrows,e.key)||!camera||move||drag||resizeDrag||printView)return;
    const [x,y]=arrows[e.key],step=30/(camera.scale*zoom);
    pan=panBy(pan,x*step,y*step,pose);moveViewport();
  }
  e.preventDefault();
});
$('cancelPick').onclick=()=>{if(pickingRun){resetPlacement();draw();}else pickAnchor?.(null);};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pickAnchor)pickAnchor(null);});
function setFocusMode(expanded){
  document.body.classList.toggle('focus-mode',expanded);
  for(const region of document.querySelectorAll('.topbar,.heading,.registers,#options'))region.inert=expanded;
  const button=$('focusPlan');
  button.setAttribute('aria-pressed',String(expanded));
  button.title=expanded?'Return to survey':'Expand drawing workspace';
  button.setAttribute('aria-label',button.title);
  button.textContent=expanded?'↙':'⛶';
  if(!expanded)button.focus({preventScroll:true});
}
$('focusPlan').onclick=()=>setFocusMode(!document.body.classList.contains('focus-mode'));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && !document.querySelector('dialog[open]') && document.body.classList.contains('focus-mode'))setFocusMode(false);
});
// Keep a pending object separate from the saved room. Never replay it over
// a different revision or overwrite another tab's room.
const recoveryKey=()=>key+'-pending-object';
// Take one snapshot per completed gesture. Preserve the exact mm values
// separately so a unit switch cannot round an earlier measurement.
let restoringObject=false,typingField=null;
document.addEventListener('focusout',()=>{typingField=null;});
function placementSnapshot(){
  const {original,w,...state}=placement;
  const values=[...$('placeFields').querySelectorAll('input,select')].map(el=>{
    const mm=el.matches('input[data-length]')&&el.value?inputMm(el):null;
    return [el.id,el.type==='checkbox'?el.checked:el.value,Number.isFinite(mm)?mm:null];
  });
  return structuredClone({wall:w.index,state,values});
}
function hasObjectStep(side){
  return objectHistory[side].length||(!changedPlacement()&&surveyHistory[side].length);
}
function trackObject(){
  if(!placement||restoringObject||move||resizeDrag)return;
  const current=placementSnapshot();
  if(objectSnapshot&&JSON.stringify(current)!==JSON.stringify(objectSnapshot)){
    const active=document.activeElement;
    const input=active?.matches('#placeFields input:not([type=checkbox]),#tapSizes input')?active:null;
    if(!input||typingField!==input)objectHistory.push(objectSnapshot);
    typingField=input;
  }
  objectSnapshot=current;
  $('undo').disabled=!hasObjectStep('past');
  $('redo').disabled=!hasObjectStep('future');
}
function travelObject(forward){
  if(move||resizeDrag||!objectSnapshot)return;
  const entry=objectHistory.travel(forward,objectSnapshot);
  if(!entry)return;
  restoringObject=true;typingField=null;
  try{
    placement={...structuredClone(entry.state),original:placement.original,w:wallsFor(steps())[entry.wall]};
    for(const [id,value,mm] of entry.values){
      const el=$(id);if(!el)continue;
      if(el.type==='checkbox'){
        el.checked=value;
        if(el.id==='p_heightFull')el.closest('label').nextElementSibling.hidden=$('p_height').disabled=value;
      }else if(mm!==null)put(el,mm);
      else el.value=value;
    }
    refreshPlacement();
    objectSnapshot=placementSnapshot();
    if(!changedPlacement())try{roomStore.removeItem(recoveryKey());}catch{}
  }finally{restoringObject=false;}
}
function rememberObject(){
  trackObject();
  if(!changedPlacement()||unsaved)return;
  const inputs=Object.fromEntries([...$('placeFields').querySelectorAll('input,select')].map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]));
  const {w,original,...state}=placement;
  try{
    roomStore.setItem(recoveryKey(),JSON.stringify({base:savedRaw,unit:measureUnit,
      index:original?features().indexOf(original):-1,wall:w.index,state,inputs,sizes,
      beamIds:features().map(f=>f.uid?null:beamId(f))}));
  }catch{$('saved').textContent='Save before leaving';}
}
function recoverObject(){
  if(!roomReadable||offerRouteDraft())return;
  try{
    const copy=JSON.parse(roomStore.getItem(recoveryKey()));
    if(!copy||copy.base!==savedRaw&&(!workspaceId||!JSON.parse(copy.base)?.sync?.mutation||
      JSON.parse(copy.base).sync.mutation!==JSON.parse(savedRaw)?.sync?.mutation))return;
    const original=features()[copy.index]||null;
    const w=wallsFor(steps())[copy.wall];
    if(!w||!Object.hasOwn(catalogue,copy.state.kind)||!Object.hasOwn(units,copy.unit))return;
    features().forEach((f,i)=>{
      const id=copy.beamIds?.[i];
      if(['Beam','Girder','SunkenSlab'].includes(f.kind)&&typeof id==='string'&&/^[a-f0-9]{32}$/.test(id))previewBeamId(f,id);
    });
    sizes=copy.sizes;restoreDrawingUnit(copy.unit);
    startPlacement(copy.state.kind,copy.state.anchor,original);
    Object.assign(placement,copy.state,{w,original});
    for(const el of $('placeFields').querySelectorAll('input,select'))
      if(Object.hasOwn(copy.inputs,el.id)){
        if(el.type==='checkbox'){
          el.checked=copy.inputs[el.id]===true;
          if(el.id==='p_heightFull')el.dispatchEvent(new Event('input'));
        }else el.value=copy.inputs[el.id];
      }
    // Pending edits written before first-edge entry contain a bottom drop.
    if(pipeKinds.has(placement.kind)&&!copy.state.pipeReference){
      const old='measuredHeight' in copy.state?copy.state.measuredHeight:original?.heightReading??sizes?.heightReading;
      setPipeGap(old??{from:'slab',mm:$('p_drop').value?inputMm($('p_drop')):null});
    }
    refreshPlacement();$('status').textContent='Recovered an unfinished measurement. Check it before saving.';
  }catch{$('status').textContent='Could not restore the unfinished edit. Check the saved drawing.';}
}
window.addEventListener('pagehide',rememberObject);
document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberObject();});
function confirmChange(resume){
  if(!changedPlacement()){resume();return;}
  const dialog=$('pendingEdit');
  $('pendingText').textContent=(catalogue[placement.kind]?.label||'Object')+' · '+(lastValid?sizeText(lastValid):'Finish the measurements before saving.');
  $('pendingSave').disabled=!lastValid||!!placementIssue();
  $('pendingStay').onclick=()=>dialog.close();
  $('pendingDiscard').onclick=()=>{dialog.close();resetPlacement();draw();resume();};
  $('pendingSave').onclick=()=>{
    dialog.close();$('place').requestSubmit();
    if(!placement&&!unsaved)resume();
  };
  dialog.showModal();
}
document.addEventListener('click',e=>{
  if(!changedPlacement())return;
  const btn=e.target.closest('#primaryTools button,#more,#newRoom,#roomDetails,#projectDetails,#repeatObject,#wallRows button,#items button,#checkRows button,#editShape,#nextSection,#anotherBeam,#splitColumn');
  if(!btn)return;
  e.stopImmediatePropagation();e.preventDefault();
  // Register rows are rebuilt on every canvas refresh.
  const parent=btn.parentElement,index=[...parent.children].indexOf(btn);
  confirmChange(()=>{(btn.isConnected?btn:parent.children[index])?.click();});
},true);
// Keep paper sketches and unclassified site marks distinct. A mark has no
// physical size and must be reviewed before planner handoff.
function drawSketchTools(walls,details,busy,closed,scale){
  $('sketchBar').hidden=!!printView||busy;
  $('sketchMode').setAttribute('aria-pressed',String(sketching));
  const compact=smallLandscape.matches&&!$('joinStraight').hidden;
  $('sketchMode').textContent=compact?(sketching?'✓ Sketch':'Sketch'):sketching?'✓ Sketching':'Sketch first';
  $('sketchDirection').hidden=!sketching||closed||!!sketchKind;
  $('markSpot').hidden=!walls.length;
  $('speakPlan').hidden=!closed||!!sketchKind;
  $('markSpot').textContent=sketchKind==='pin'?'Done':sketchKind?'Cancel':'+ Mark';
  $('sketchTip').textContent=sketchKind==='pin'?'Mark anything to check later. Tap Finish to review it.':
    sketchKind?catalogue[sketchKind].label+' · '+(gapTypes.has(sketchKind)?'Swipe along the wall':'Drag corner to corner')+' or tap for sizes':
    sketching?(closed?'Tap to edit · Drag to move':walls.length?'Swipe to add walls':'Swipe your first wall'):
    !walls.length?'Add lengths now or tap a wall later.':details.marks?.length?details.marks.length+' unreviewed marks':'';
  if(sketchKind){
    for(const btn of $('primaryTools').querySelectorAll('[data-kind]')){
      const active=btn.dataset.kind===sketchKind;
      btn.classList.toggle('current',active);btn.setAttribute('aria-pressed',String(active));
    }
  }
  if(printView||busy)return;
  for(const [i,p] of (details.marks||[]).entries()){
    const g=svg('g',{'data-pin':i,transform:'translate('+p.x+' '+p.y+') scale('+(1/scale)+')','aria-label':'Pending mark '+(i+1)});
    g.append(svg('circle',{r:12,fill:'#fff3cf',stroke:'#965207','stroke-width':1.6}),
      svg('text',{transform:labelTransform(0,pose),x:0,y:4,'font-size':12,'font-weight':700,'text-anchor':'middle',fill:'#734200'},String(i+1)));
  }
}
$('sketchMode').onclick=()=>{
  resetPlacement();sketching=!sketching;preferredMode='auto';
  document.body.classList.toggle('sketching',sketching);
  draw();board.focus({preventScroll:true});
};
$('markSpot').onclick=()=>{
  const cancel=!!sketchKind;resetPlacement();
  if(!cancel)sketchKind='pin';
  draw();
};
function editMark(index){
  const details=roomDetails(actions),pin=details.marks[index];
  const objects=features();
  const walls=wallsFor(steps());
  const distanceTo=o=>gapTypes.has(o.kind)?distance(along(walls[o.wall],o.run+o.span/2),pin):
    Math.min(...footprint(walls[o.wall],o).map(p=>distance(p,pin)));
  const options=objects.map((o,i)=>({o,i,d:distanceTo(o)})).sort((a,b)=>a.d-b.d);
  openForm('Mark '+(index+1),' <div id="pinFormList"><label>Site note<input id="pinNote" maxlength="80" placeholder="What is here?"></label>'+
    '<label>Review<select id="pinAction"><option value="pending">Keep for later</option><option value="note">Note only · no separate obstacle</option><option value="drop">Remove accidental mark</option></select></label></div>',()=>{
    const label=$('pinNote').value.trim(),mode=$('pinAction').value;
    const marks=details.marks.slice(),change={marks};
    if(mode==='pending')marks[index]={...pin,label};
    else{
      if(mode==='note'&&!label)throw Error('Add a short note before clearing the mark.');
      if(mode!=='drop'){
        const note=[mode==='note'?'Site note':'Covered by '+$('pinAction').selectedOptions[0].textContent,label].filter(Boolean).join(' · ');
        change.notes=[details.notes,note].filter(Boolean).join('\n');
        if(change.notes.length>4096)throw Error('Shorten the site notes before saving.');
      }
      marks.splice(index,1);
    }
    updateSurvey(change);
  });
  $('pinNote').value=pin.label;
  for(const {o,i} of options)$('pinAction').add(new Option('Already recorded · '+featureName(o)+' #'+(i+1),String(i)));
  const locate=document.createElement('button');
  locate.type='button';locate.textContent='Show on drawing';
  locate.onclick=()=>{
    guideReturn=null;sheet.close();resetPlacement();draw();
    const v=board.viewBox.baseVal;
    pan.x+=pin.x-v.x-v.width/2;pan.y+=pin.y-v.y-v.height/2;
    zoom=Math.max(zoom,1.65);draw();board.scrollIntoView({block:'center'});
  };
  $('pinFormList').append(locate);
}
function drawFootprintStroke(e,release){
  const {pt,kind,existing}=sketchPress,end=point(e),scale=planScale();
  clearWallPreview();
  if(release)sketchPress=null;
  if(kind==='pin'){
    if(!release)return;
    const marks=roomDetails(actions).marks||[];
    if(marks.length>=500){$('sketchTip').textContent='Review existing marks first.';return;}
    checkpoint(structuredClone(actions));
    updateSurvey({marks:marks.concat({x:end.x,y:end.y,label:''})});persist();return;
  }
  if(distance(pt,end)*scale<7){
    if(release){sketchKind=null;if(!existing)prepareObject(kind);else if(existing.outline||existing.kind==='WallFace')openTappedFeature(existing);else startPlacement(existing.kind,pt,existing);}
    return;
  }
  try{
    const walls=wallsFor(steps());
    const item=sketchFootprint(walls,features(),kind,pt,end,Math.min(100,wallSnapDistance(e)));
    if(kind==='Column')item.roomLevel='full';
    if(kind==='Ceiling')item.ceilingRole='level';
    if(!release){
      const w=walls[item.wall],pts=gapTypes.has(kind)?[along(w,item.run),along(w,item.run+item.span)]:footprint(w,item);
      wallPreview=svg('path',{d:scenePath({points:pts,closed:!gapTypes.has(kind)}),fill:'#11756324',stroke:'#116652','stroke-width':3/scale,'pointer-events':'none'});
      $('sketchTip').textContent='≈ '+liveMeasure(item.span)+(item.width?' × '+liveMeasure(item.width):'');
      return;
    }
    checkpoint(structuredClone(actions));actions.push(item);sketchKind=null;persist();
  }catch(err){$('sketchTip').textContent=err.message;}
}
board.addEventListener('pointercancel',()=>{sketchPress=null;});
$('savedTools').onclick=()=>{justSaved=null;draw();};
$('nextObject').onclick=()=>{resetPlacement();draw();$('more').click();};
$('nextBeam').onclick=()=>{
  if(justSaved?.kind!=='Beam')return;
  resetPlacement();draw();
  prepareObject('Beam');
  // A new beam needs two readings. Existing reuse buttons remain explicit opt-ins.
};
function resetPlacement(){
  justSaved=null;
  sketchKind=null;sketchPress=null;snapSignal='';
  endResize(false);$('dragLens').hidden=true;
  if(placement)try{roomStore.removeItem(recoveryKey());}catch{}

  selectedWall=null;clearWallPreview();inspected=null;hovering=null;hoverIssue='';alignment=[];
  objectSnapshot=null;objectHistory.clear();
  sizes=null;tool=null;placement=null;lastValid=null;move=null;pickingRun=null;if(!pickAnchor)$('cancelPick').hidden=true;
  $('place').hidden=true;
}
fillShapes($('startShapes'),openShapeEditor,true);
$('roomShapes').onclick=()=>openShapeEditor();
function openShapeEditor(initial){
  if(steps().length)return;
  const needHeight=!roomHeight(roomDetails(actions));
  let editor;
  openForm('Room shapes',`
    <div id="roomMaker">
      <div class="shape-pick"></div>
      <div class="shape-toolbar"><button type="button" class="shape-undo" aria-label="Undo">↶</button><button type="button" class="shape-redo" aria-label="Redo">↷</button><button type="button" class="shape-rotate" aria-label="Rotate">↻ 90°</button><output class="shape-area"></output></div>
      <svg class="shape-plan" viewBox="0 0 300 185" aria-label="Tap a length or drag a wall"></svg>
      <div class="shape-row"><label><span class="shape-id"></span><input id="shapeLength" data-length data-min-mm=".01" autocomplete="off"></label><button type="button" class="shape-apply">Apply</button><button type="button" class="shape-open"></button></div>
      <div class="shape-status" role="status"></div><div class="shape-sides"></div>
    </div>`+(needHeight?heightFields():''),()=>{
    if(!editor.apply())throw Error($('error').textContent);
    const {walls,openings}=editor.actions(),geometry=wallsFor(walls);
    checkStraightBoundary(geometry);
    for(const f of openings)addFeature(geometry,[],f);
    if(needHeight)updateSurvey(readRoomHeight());
    actions.push(...walls,...openings);
  });
  const picker=$('measureUnit').cloneNode(true);
  picker.id='shapeUnit';picker.value=measureUnit;
  $('entryTools').replaceChildren(picker);
  editor=installShapes({initial,root:$('roomMaker'),read:inputMm,write:put,measure:liveMeasure,unit:unitName,submit:$('form').querySelector('[type=submit]'),error:$('error')});
  picker.onchange=()=>{
    if(!editor.apply()){picker.value=measureUnit;return;}
    if(switchUnits(picker,$('fields').querySelectorAll('[data-length]'),$('error'))){editor.draw();draw();}
  };
  $('fields').querySelector('[aria-pressed=true]').focus({preventScroll:true});
}
$('box').onclick=()=>{
  const corners=['Top left','Top right','Bottom right','Bottom left'];
  const fields=corners.map((label,i)=>number('corner'+i,label+' radius (mm)',0,false)).join('');
  const needHeight=!sketching&&!roomHeight(roomDetails(actions));
  openForm('Rectangular room',number('boxWidth','Inside width (mm)',.01)+number('boxLength','Inside length (mm)',.01)+(needHeight?heightFields():'')+
    '<details><summary>Rounded corners</summary><p class="hint">For a quarter-round, extend the two straight faces to their imaginary corner. Measure from that corner to where the curve starts. The setback on each face equals the radius. Leave sharp corners blank.</p>'+fields+'</details>',()=>{
    const radii=corners.map((_,i)=>$('corner'+i).value?val('corner'+i):0);
    const boundary=rectangleWalls(val('boxWidth'),val('boxLength'),radii);
    checkStraightBoundary(wallsFor(boundary));
    if(needHeight)updateSurvey(readRoomHeight());
    actions.push(...boundary);
  });
  $('form').querySelector('[type=submit]').textContent='Draw room';
};
function appendClosure(wall){
  actions.push(wall);
  const join=straightJoin(actions,wallsFor(steps()));
  if(join?.closure)actions=joinWalls(actions,join);
}
function closeBoundary(){
  if($('closeRoom').hidden)return;
  const closing=closingWall(wallsFor(steps()).at(-1).end);
  try { checkStraightBoundary(wallsFor([...steps(),closing])); }
  catch(err){$('status').textContent=err.message;return;}
  checkpoint(structuredClone(actions));
  appendClosure(closing);
  persist();
}
$('closeRoom').onclick=closeBoundary;
function readLevels(kind,prefix){
  return Object.fromEntries(inputLevels(kind).map(([k])=>[k,!$(prefix+k)?.disabled&&$(prefix+k)?.value?val(prefix+k):null]));
}
function gapReading(mm){return mm<0?liveMeasure(-mm)+' outside':liveMeasure(mm);}
function guideText(gaps,f){
  const text=gaps.map(g=>g.side+' '+(g.mm==null?'Open':gapReading(g.mm)+(g.wall==null?' to separate face':' to W'+(g.wall+1)))).join(' · ');
  const ws=wallsFor(steps()),objects=features(),fit=obstacleClearances(ws,objects,f).fit;
  const closest=fit&&!fit.outside&&Number.isFinite(fit.mm)?'Nearest W'+(fit.wall+1)+' · '+measure(fit.mm):'';
  return displayMeasures([...objectWarnings(ws,objects,f,roomDetails(actions),fit),closest,f.pointOnly?'From centre':'',text,levels(f,roomDetails(actions).slab,features())].filter(Boolean).join(' / '));
}
const clearancePreview='<figure class="clearance-preview"><svg id="clearanceMap" role="img" aria-label="Selected section, its wall faces and edge gaps"></svg><svg id="bendDetail" hidden role="img" aria-label="Zoomed bend"></svg><output id="mapReadings"></output><figcaption>Dashed lines measure from the outside edge to the wall face.</figcaption></figure>';
function renderClearanceMap(f,original,gaps,chain=[]){
  const map=$('clearanceMap');if(!map)return;
  const scene=geometry(steps(),features().filter(o=>o!==original).concat(chain,f),roomDetails(actions).slab);
  const pts=scene.walls.flatMap(arcExtrema).concat(scene.paths.flatMap(p=>p.points.concat(p.extrema||[])));
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);
  const dx=Math.max(...xs)-x,dy=Math.max(...ys)-y,pad=Math.max(dx,dy,1)*.075;
  map.replaceChildren();map.setAttribute('viewBox',[x-pad,y-pad,dx+2*pad,dy+2*pad].join(' '));
  function mark(tag,attrs,text){const e=document.createElementNS(map.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text)e.textContent=text;map.append(e);}
  for(const p of scene.paths){
    const active=p.feature===f,stroke=active?'#a24d1a':chain.includes(p.feature)?'#097569':p.feature?'#a9b7b2':'#29483f';
    const attrs={stroke,fill:p.closed?stroke:'none','fill-opacity':active?.32:.08,'stroke-width':active?2.4:1.3,'vector-effect':'non-scaling-stroke'};
    if(p.center)mark('circle',{...attrs,cx:p.center.x,cy:p.center.y,r:p.radius});else mark('path',{...attrs,d:scenePath(p)});
  }
  for(const g of gaps.filter(g=>g.end)){
    mark('line',{x1:g.start.x,y1:g.start.y,x2:g.end.x,y2:g.end.y,stroke:'#10796a','stroke-width':1.5,'stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'});
    mark('circle',{cx:g.end.x,cy:g.end.y,r:pad*.11,fill:'#10796a'});
    if(g.wall!=null)mark('text',{x:g.end.x+pad*.15,y:g.end.y-pad*.12,'font-size':pad*.62,fill:'#154f41',stroke:'white','stroke-width':pad*.12,'paint-order':'stroke'},'W'+(g.wall+1));
  }
  $('mapReadings').textContent=displayMeasures(gaps.map(g=>g.side+' '+(g.end?gapReading(g.mm)+(g.wall==null?' to separate face':' to W'+(g.wall+1)):'open')).join(' · '));
  const detail=$('bendDetail');detail.replaceChildren();
  const bend=scene.paths.find(p=>p.feature===f&&f.route?.turn);
  detail.toggleAttribute('hidden',!bend);
  if(bend){
    const ext=bend.points.concat(bend.extrema||[]),xx=ext.map(p=>p.x),yy=ext.map(p=>p.y);
    const size=Math.max(Math.max(...xx)-Math.min(...xx),Math.max(...yy)-Math.min(...yy))*1.65;
    detail.setAttribute('viewBox',[(Math.max(...xx)+Math.min(...xx)-size)/2,(Math.max(...yy)+Math.min(...yy)-size)/2,size,size].join(' '));
    for(const el of map.querySelectorAll('path,circle,line')){
      const clone=el.cloneNode();
      if(clone.localName==='circle'&&clone.getAttribute('fill')==='#10796a')clone.setAttribute('r',size*.012);
      detail.append(clone);
    }
    detail.setAttribute('aria-label','Bend detail, inside radius '+measure(f.route.radius));
  }
}
// Reuse the existing form controls, including their validation, unit pickers
// and exact readings. Folding placement never creates a second set of inputs.
function foldPlacement(main){
  const fields=$('fields'),details=document.createElement('details');
  details.id='editExtras';
  details.append(words('summary','Position & more tools'));
  const controls=main.filter(Boolean);
  for(const child of [...fields.children])if(!child.matches('[data-guide],#formGuides'))details.append(child);
  fields.append(...controls);
  if($('formGuides'))fields.append($('formGuides'));
  fields.append(details);
  const first=fields.querySelector('input:not(:disabled,[type=hidden],[type=checkbox],[readonly])');
  if(first&&!details.contains(first))first.focus({preventScroll:true});
  fields.scrollTop=0;
}
function formClearances(f,original){
  const {gaps}=obstacleClearances(wallsFor(steps()),features(),f,original);
  $('formGuides').textContent=original&&$('editExtras')?
    displayMeasures(objectWarnings(wallsFor(steps()),features(),f,roomDetails(actions)).join(' · ')):guideText(gaps,f);
  renderClearanceMap(f,original,gaps);
}
function outlineForm(original){
  const walls=wallsFor(steps());
  const kinds=outlineKinds.map(k=>'<option value="'+k+'">'+catalogue[k].label+'</option>').join('');
  const refs=walls.map(w=>'<option value="'+w.index+'">W'+(w.index+1)+(w.rise?' chord':'')+'</option>').join('');
  const directions=[[1,0],[0,1],[-1,0],[0,-1]].map(([x,y],i)=>[directionName(i*90),x,y]);
  const ref=original?.wall??0;
  const old=original?footprint(walls[ref],original):[];
  const start=old[0];
  const oldSides=old.slice(1).map((p,i)=>{
    const dx=p.x-old[i].x,dy=p.y-old[i].y;
    const dir=directions.findIndex(([,x,y])=>Math.abs(dx*y-dy*x)<1e-7&&dx*x+dy*y>0);
    return {dir,length:distance(old[i],p)};
  });
  const canWalk=!original?.outline?.some(p=>p.rise)&&oldSides.every(s=>s.dir>=0);
  const walking=()=>$('shapeMethod').value==='sides';
  const fromTape=()=>$('walkAlong')?.value.trim()||$('walkAcross')?.value.trim();
  function walkOrigin(){
    if(!fromTape())return start;
    const w=walls[Number($('walkRef').value)],far=$('walkEnd').value==='end';
    const run=measuredGap($('walkAlong')),gap=measuredGap($('walkAcross'));
    return along(w,far?w.length-run:run,Number($('walkSide').value)*gap);
  }
  const walkPoints=()=>{
    const anchor=walkOrigin();
    if(!anchor)throw Error('Tap a corner or enter its two tape distances.');
    const pts=[{...anchor}];
    for(const row of $('sideRows').children){
      const length=inputMm(row.querySelector('input'));
      if(!(length>0))throw Error('Enter a length for each side.');
      const [,dx,dy]=directions[row.querySelector('select').selectedIndex],p=pts.at(-1);
      const bend=row.querySelector('.side-bend').value;
      if(bend!=='straight'){
        const midpoint=inputMm(row.querySelector('.side-rise'));
        if(!(midpoint>0&&midpoint<=length/2))throw Error('Enter the gap at the middle, up to half the straight length.');
        p.rise=(bend==='right'?1:-1)*midpoint;
      }
      pts.push({x:p.x+dx*length,y:p.y+dy*length});
    }
    if(pts.length>1 && distance(pts[0],pts.at(-1))<1e-6)pts.pop();
    return pts;
  };
  const walkWall=()=>fromTape()?Number($('walkRef').value):ref;
  const readPoints=()=>walking()?walkPoints().map(p=>({...toOffsets(walls[walkWall()],p),...(p.rise?{rise:p.rise}:{})})):
    [...$('outlineRows').children].map(row=>({
      x:inputMm(row.querySelector('[data-axis=x]')),y:inputMm(row.querySelector('[data-axis=y]')),...($('curveEdges').checked && row.querySelector('[data-axis=rise]').value?{rise:inputMm(row.querySelector('[data-axis=rise]'))}:{})}));
  openForm('Custom shape','<label>What are you drawing?<select id="outlineKind">'+kinds+'</select></label><label>Name (optional)<input id="outlineName" maxlength="48"></label>'+
    '<label>How do you want to draw it?<select id="shapeMethod"><option value="sides">Direction and length</option><option value="corners">Distances from a wall · includes curves</option></select></label>'+
    '<fieldset id="walkShape"><button id="pickShapeStart" type="button">Tap first corner on plan</button><section id="walkTape"><strong>Or measure from a wall corner</strong><label>Reference wall<select id="walkRef">'+refs+'</select></label><div class="pair"><label>Measure from<select id="walkEnd"></select></label><label>Side<select id="walkSide"></select></label></div><div class="pair">'+number('walkAlong','Along wall (mm)',0,false)+number('walkAcross','Gap to wall (mm)',0,false)+'</div></section><p class="hint">Follow the outside edge. For each side, choose the direction you see on the plan and enter its tape length.</p><div id="sideRows"></div><button type="button" id="addShapeSide">Add side</button><p id="closingSide" class="hint"></p></fieldset>'+
    '<fieldset id="cornerShape"><label>Which wall are you measuring from?<select id="outlineRef">'+refs+'</select></label><p class="hint">Start at the first end of this wall and face its other end. For each corner, measure along the wall, then across to the corner. Choose a direction and enter a positive distance. For a curved wall, use the straight line between its ends.</p>'+
    '<label class="inline-check"><input type="checkbox" id="curveEdges"> Include curved sides</label><p hidden class="hint" id="edgeHint">Halfway between two corners, measure from the straight line to the curve. Facing the next corner, choose the side it curves towards.</p><button type="button" id="outlineAdd">Add corner</button><div id="outlineRows"></div></fieldset><div id="outlineLevels"></div>',()=>{
    const kind=$('outlineKind').value,points=readPoints();
    if(walking()&&points.length<3)throw Error('Add at least two sides that turn a corner.');
    const f={type:'feature',kind,...identityFields(original),name:$('outlineName').value.trim(),outline:points,wall:walking()?walkWall():Number($('outlineRef').value),
      ...outlineBounds(points),gap:0,side:1,positionSource:'measured offsets'};
    if($('approximate').checked)f.approximate=true;
    for(const [k] of inputLevels(kind))f[k]=$('out_'+k).value?val('out_'+k):null;
    if(pipeKinds.has(kind))f.pipeDiameter=val('out_pipeDiameter');
    if(kind==='Ceiling')f.ceilingRole=$('ceilingRole').value;
    reconcileHeightEdit(f,original);
    saveLevel?.(f);
    readFullHeight(f,'out_height');
    const tape={},level=$('outlineLevels').querySelector('.height-mm');
    if(level)tape.level=fieldUnit(level);
    if($('out_pipeDiameter'))tape.width=fieldUnit($('out_pipeDiameter'));
    const mode=walking()?'sideRows':'outlineRows';
    tape[mode]=[...$(mode).querySelectorAll('input[data-length]')].map(fieldUnit);
    for(const [key] of inputLevels(kind))if($('out_'+key)?.value)tape[key]=fieldUnit($('out_'+key));
    saveTapeUnits(f,tape);
    if(original?.wholeCeiling&&kind==='Ceiling'&&f.wall===original.wall&&points.length===original.outline.length&&
       points.every((p,i)=>distance(p,original.outline[i])<1e-6&&(p.rise||0)===(original.outline[i].rise||0)))f.wholeCeiling=true;
    requireSiteMeasurements(f,roomDetails(actions).slab,features());
    addFeature(walls,features().filter(o=>o!==original),f);
    confirmPipeHeights([f]);
    if(original)actions[actions.indexOf(original)]=f;else actions.push(f);
  });
  $('fields').insertAdjacentHTML('beforeend',estimateField);$('approximate').checked=!!original?.approximate;
  $('fields').insertAdjacentHTML('beforeend','<p class="hint">Save confirms the position shown on the plan.</p>');
  const addPoint=p=>{
    const row=document.createElement('div');row.className='outline-row';
    for(const axis of ['x','y','rise']){
      const label=document.createElement('label');label.textContent=axis==='rise'?'Gap to curve at middle (mm)':axis==='x'?'Along wall from start (mm)':'Across from wall (mm)';
      if(axis==='rise')label.hidden=!$('curveEdges').checked;
      const input=document.createElement('input');input.type='text';input.dataset.length='';input.required=axis!=='rise';input.dataset.axis=axis;
      if(p?.[axis]!=null)put(input,p[axis]);if(label.firstChild)label.firstChild.textContent=measureLabel(label.firstChild.textContent);label.append(input);row.append(label);
      const axes=wallDirections(walls[Number($('outlineRef').value)]);
      directed(input,...(axis==='rise'?handed('Bend right','Bend left'):axes[axis==='x'?0:1]));
    }
    const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>row.remove();
    row.append(remove);$('outlineRows').append(row);
  };
  $('curveEdges').checked=!!original?.outline?.some(p=>p.rise);
  $('edgeHint').hidden=!$('curveEdges').checked;
  $('curveEdges').onchange=()=>{
    $('edgeHint').hidden=!$('curveEdges').checked;
    for(const el of $('outlineRows').querySelectorAll('[data-axis=rise]'))el.parentElement.hidden=!$('curveEdges').checked;
  };
  $('outlineRef').value=original?.wall??0;
  for(const p of original?.outline||[null,null,null])addPoint(p);
  $('outlineAdd').onclick=()=>addPoint(null);
  $('outlineKind').value=original?.kind||'Duct';$('outlineRef').value=original?.wall??0;$('outlineName').value=original?.name||'';
  $('outlineRef').onchange=()=>{
    const axes=wallDirections(walls[Number($('outlineRef').value)]);
    for(const el of $('outlineRows').querySelectorAll('[data-axis=x],[data-axis=y]')){
      const dir=directionControls.get(el);
      axes[el.dataset.axis==='x'?0:1].forEach((text,i)=>dir.options[i].text=text);
    }
    refresh();
  };
  $('fields').insertAdjacentHTML('afterbegin',clearancePreview);
  let saveLevel;
  const setLevels=()=>{
    const kind=$('outlineKind').value;
    $('outlineLevels').innerHTML=ceilingField(kind,original)+
      (pipeKinds.has(kind)?number('out_pipeDiameter','Outside diameter (mm)',.01):'')+
      inputLevels(kind).map(([k,l])=>number('out_'+k,l+' (mm)',0,requiredDimension(kind,k))).join('');
    if($('out_pipeDiameter')&&original?.pipeDiameter)put($('out_pipeDiameter'),original.pipeDiameter);
    restoreUnit($('out_pipeDiameter'),savedUnits(original).width);
    if(original&&kind===original.kind)for(const [k] of inputLevels(kind)){
      restoreUnit($('out_'+k),savedUnits(original)[k]);
      put($('out_'+k),original[k]);
    }
    offerFullHeight($('out_height'),kind,original);
    saveLevel=editLevel('out_',kind,original?.kind===kind?original:null);
    if(original)for(const [k] of inputLevels(kind)){
      if(optionalLevel(kind,k)&&!requiredDimension(kind,k)&&original[k]==null)
        $('out_'+k).closest('label').classList.add('extra-reading');
    }
  };
  setLevels();$('outlineKind').onchange=setLevels;
  $('fields').insertAdjacentHTML('beforeend','<p class="hint" id="formGuides"></p>');
  const refresh=()=>{
    try{
      const outline=readPoints();
      if(walking())$('closingSide').textContent=outline.length>2?'Last side back to first corner · '+measure(distance(outline[0],outline.at(-1))):'';
      outlineBounds(outline);formClearances({wall:walking()?walkWall():Number($('outlineRef').value),outline,kind:$('outlineKind').value,
      ...readLevels($('outlineKind').value,'out_')},original);}
    catch(err){$('clearanceMap').replaceChildren();$('mapReadings').textContent='';$('formGuides').textContent=err.message;if(walking())$('closingSide').textContent=err.message;}
  };
  const addSide=(dir,length)=>{
    const row=document.createElement('div');row.className='shape-side';
    const heading=document.createElement('strong');
    const direction=document.createElement('label');direction.textContent='Direction';
    const select=document.createElement('select');
    directions.forEach(([label])=>select.add(new Option(label)));
    select.selectedIndex=dir;direction.append(select);
    const measure=document.createElement('label');measure.textContent=measureLabel('Length (mm)');
    const input=document.createElement('input');input.type='text';input.dataset.length='';input.dataset.minMm='0.01';input.required=true;
    if(length!=null)put(input,length);
    measure.append(input);
    const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';
    remove.onclick=()=>{row.remove();numberSides();refresh();};
    const bend=document.createElement('select');
    bend.className='side-bend';bend.setAttribute('aria-label','Edge shape');
    for(const [label,value] of [['Straight','straight'],[handed('Curve right','Curve left')[0],'right'],[handed('Curve right','Curve left')[1],'left']])bend.add(new Option(label,value));
    const gap=words('label','Middle gap ('+unitName()+')');
    const mid=document.createElement('input');mid.className='side-rise';mid.dataset.length='';gap.append(mid);gap.hidden=true;
    bend.onchange=()=>{gap.hidden=mid.disabled=bend.value==='straight';refresh();};
    row.append(heading,direction,measure,bend,gap,remove);$('sideRows').append(row);numberSides();
  };
  function numberSides(){[...$('sideRows').children].forEach((row,i)=>row.firstChild.textContent='Side '+(i+1));}
  if(old.length&&canWalk)for(const side of oldSides)addSide(side.dir,side.length);
  else {addSide(0);addSide(1);}
  $('addShapeSide').onclick=()=>{addSide(0);refresh();$('sideRows').lastChild.querySelector('select').focus();};
  const walkLabels=()=>{
    const w=walls[Number($('walkRef').value)],axes=wallDirections(w);
    $('walkEnd').replaceChildren(new Option('Start · '+axes[0][1],'start'),new Option('End · '+axes[0][0],'end'));
    $('walkSide').replaceChildren(new Option(axes[1][0],'1'),new Option(axes[1][1],'-1'));
  };
  $('walkRef').onchange=()=>{walkLabels();refresh();};walkLabels();
  $('pickShapeStart').textContent=start?'Change first corner on plan':'Tap first corner on plan';
  $('pickShapeStart').onclick=()=>{
    sheet.close();board.scrollIntoView({block:'center'});document.body.classList.add('picking');
    $('status').textContent='Tap the first corner of your shape.';$('cancelPick').hidden=false;
    pickAnchor=pt=>{
      pickAnchor=null;document.body.classList.remove('picking');$('cancelPick').hidden=true;
      if(pt){
        const w=nearestWall(pt)??walls[ref],{run,offset}=projectPoint(w,pt);
        $('walkRef').value=w.index;walkLabels();
        // Beyond a corner, measure back from the opposite end to keep the input positive.
        const far=run<0;
        $('walkEnd').value=far?'end':'start';
        $('walkSide').value=offset<0?'-1':'1';
        put($('walkAlong'),far?w.length-run:run,3);
        put($('walkAcross'),Math.abs(offset),3);
        $('pickShapeStart').textContent='Change first corner on plan';
      }
      draw();sheet.showModal();refresh();
    };
  };
  $('shapeMethod').value=canWalk?'sides':'corners';
  if(original&&!canWalk)$('shapeMethod').options[0].disabled=true;
  const updateMethod=()=>{
    $('walkShape').disabled=$('walkShape').hidden=!walking();
    $('cornerShape').disabled=$('cornerShape').hidden=walking();
    refresh();
  };
  if(original){
    for(const mode of ['sideRows','outlineRows']){
      const tape=savedUnits(original)[mode];
      if(Array.isArray(tape))$(mode).querySelectorAll('input[data-length]').forEach((el,i)=>restoreUnit(el,tape[i]));
    }
    const main=[$('outlineLevels')];
    if(!original.wholeCeiling){
      if(canWalk)main.push($('walkShape'));
      else main.push($('cornerShape'));
    }
    foldPlacement(main);
  }
  $('shapeMethod').onchange=updateMethod;updateMethod();
  $('fields').oninput=refresh;
  watchMeasurements($('form'));
  $('outlineRows').onclick=refresh;$('outlineAdd').onclick=()=>{addPoint(null);refresh();};refresh();
  if(original){$('remove').hidden=false;$('remove').onclick=()=>removeSiteObject(original);}
}
$('outlineTool').onclick=()=>outlineForm();
function startFace(){
  resetPlacement();
  pickingRun={kind:'WallFace',width:0,vertical:{}};
  $('cancelPick').hidden=false;draw();
}
$('separateFace').onclick=startFace;
function showAcDrop(input,original,reference){
  const out=document.createElement('output');
  out.className='ac-drop';out.setAttribute('aria-live','polite');
  input.closest('label').after(out);
  const field=input.closest('form')?.querySelector('#heightArea,#new_localSlab');
  field?.addEventListener('input',()=>update());
  const update=()=>{
    const slab=field?.value?inputMm(field):(!field?original?.localSlab:null)??original?.upperLevel??roomDetails(actions).slab;
    const floor=!reference||reference.value==='floor';
    const mm=inputMm(input);
    const invalid=floor&&Number.isFinite(mm)&&(mm<=0||(slab!=null&&mm>slab+1e-6));
    const error=mm<=0?'Enter a height above the floor.':'AC bottom is higher than the slab. Check both heights.';
    if(input.matches('[data-length]'))validateLength(input);
    else input.setCustomValidity('');
    if(invalid)input.setCustomValidity(error);
    out.hidden=!floor;
    out.classList.toggle('needs-check',invalid);
    if(!floor)return;
    const drop=acDrop({kind:'AC',heightReading:{from:'floor',mm}},slab);
    out.textContent=invalid?error:slab==null?'Slab drop needs a floor-to-slab measurement in Site details.':
      drop==null?'Floor to slab · '+measure(slab):'Drop below slab · '+measure(drop)+'  ('+measure(slab)+' − '+measure(mm)+')';
  };
  input.addEventListener('input',update);
  reference?.addEventListener('change',update);
  update();
}
// The link records intent. Never infer a link from two equal measurements.
function offerFullHeight(input,kind,original){
  const h=roomHeight(roomDetails(actions));
  if(!input||!fullHeightKinds.has(kind)||(!h&&original?.roomLevel!=='full'))return;
  const row=document.createElement('label');
  row.className='inline-check level-link';
  const box=document.createElement('input');
  box.type='checkbox';box.id=input.id+'Full';
  const column=kind==='Column';
  box.checked=original?.roomLevel==='full'||(column&&!original);
  row.append(box,!h?'Use room height when measured':column?'Auto height to beam or ceiling':
    'Full height · '+measure(original?.localSlab??h.mm));
  const label=input.closest('label');
  label.before(row);
  // A column's final height depends on its position. Keep the tape field
  // only for an explicit custom height, and restore that reading on toggle.
  let independent;
  const update=()=>{
    if(column)label.hidden=input.disabled=box.checked;
    if(box.checked){
      independent=captureReading(input);
      put(input,column?null:original?.localSlab??h?.mm??'');
    }else restoreReading(input,independent);
  };
  input.addEventListener('input',()=>{box.checked=false;});
  box.addEventListener('input',update);
  // An unchecked box must preserve the height already entered before placement.
  if(box.checked)update();
}
function readFullHeight(f,id){
  const box=$(id+'Full');
  if(!box)return;
  if(box.checked){f.roomLevel='full';syncRoomLevel(f,roomDetails(actions));}
  else delete f.roomLevel;
}
function wrapMeasure(width,after){
  const box=document.createElement('details');
  box.className='wrap-measure';
  box.innerHTML='<summary>Measure around it instead</summary>'+
    '<p class="hint">Wrap the tape once around the outside. Enter that reading to fill in the diameter.</p>'+
    number('wrapLength','One full turn (mm)',.01,false)+'<output aria-live="polite"></output>';
  after.after(box);
  const input=box.querySelector('input'),result=box.querySelector('output');
  setKeypad(input);
  let calculating=false;
  const reset=()=>{input.value='';input.setCustomValidity('');result.textContent='';};
  width.addEventListener('input',()=>{if(!calculating)reset();});
  input.oninput=()=>{
    const diameter=inputMm(input)/Math.PI;
    const valid=Number.isFinite(diameter)&&diameter>=.01;
    if(input.value.trim()&&!valid)input.setCustomValidity(document.documentElement.lang==='hi'?'टेप का नाप जाँचें।':'Check the tape reading.');
    result.textContent=valid?'Outside diameter = '+measure(diameter):'';
    calculating=true;
    try{
      put(width,valid?diameter:null,3);
      width.dispatchEvent(new Event('input',{bubbles:true}));
    }finally{calculating=false;}
  };
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();if(input.reportValidity()){box.open=false;width.focus();}}
  };
  box.ontoggle=()=>{if(!box.open&&!input.validity.valid)reset();};
  return enabled=>{
    box.hidden=input.disabled=!enabled;
    if(!enabled){box.open=false;reset();}
  };
}
function checkCutout(f){
  const slab=roomDetails(actions).slab;
  if(Number.isFinite(slab)&&(f.topDrop??0)+(f.height??0)>slab+1e-6)
    throw Error('Cutout height plus top drop exceeds the room height.');
}
function requiredDimension(kind,key){
  return gapTypes.has(kind)||fullHeightKinds.has(kind)&&key==='height'||kind==='Duct'&&key==='depth';
}
function windowReference(prefix){
  const overhead=roomHeight(roomDetails(actions));
  if(!overhead||overhead.ref==='shed')return;
  const name=heightReferences[overhead.ref];
  const input=$(prefix+'sill'),label=input.closest('label');
  const choice=words('label','Measure from'),select=document.createElement('select');
  select.id=prefix+'sillRef';
  select.add(new Option('Floor','floor'));select.add(new Option(name,overhead.ref));
  choice.append(select);label.before(choice);
  select.onchange=()=>{
    const height=val(prefix+'height'),gap=inputMm(input),slab=roomHeight(roomDetails(actions))?.mm;
    // Never reinterpret a floor reading as a slab drop.
    put(input,height>0&&gap>=0&&height+gap<=slab?slab-height-gap:null);
    label.firstChild.textContent=measureLabel(select.value==='floor'?(kitchenRoom()?'Floor to bottom of window / Sill (mm)':'Floor to bottom of window (mm)'):name+' to top of window (mm)');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
}
function readWindowSill(prefix){
  const gap=measuredGap($(prefix+'sill'));
  const ref=$(prefix+'sillRef')?.value;
  return ref&&ref!=='floor'?windowSill(roomHeight(roomDetails(actions))?.mm,val(prefix+'height'),gap):gap;
}
// Keep the opening form mounted, including its individual tape units and style.
// A height correction is a separate, undoable survey edit even if placement is cancelled.
function correctOpeningRoom(){
  const h=roomHeight(roomDetails(actions));
  if(!h)return;
  const dialog=$('heightCorrection'),field=$('correctSlab');
  const surface=heightReferences[h.ref];
  $('heightCompare').textContent=roomText(
    'Enter the measured room height. Saving updates linked heights and keeps your opening measurements.',
    'कमरे की असली ऊँचाई भरें। इससे जुड़ी ऊँचाइयाँ बदलेंगी और आपके भरे हुए नाप बने रहेंगे।');
  $('heightSurface').textContent=roomText('Floor to '+surface.toLowerCase(),'फ़र्श से '+hindi(surface)+' तक')+(kitchenRoom()&&h.ref!=='shed'?' / B.O.C.':'');
  $('heightIssue').textContent='';
  setEntryUnit(field,'mm');put(field,h.mm);attachFieldUnit(field);
  $('cancelHeight').onclick=()=>dialog.close();
  $('heightCorrectionForm').onsubmit=e=>{
    e.preventDefault();
    try{
      if(!currentCopy()||unsaved||!roomReadable)throw Error('Room changed. Reopen the room.');
      const mm=inputMm(field),next=measuredHeight(h.ref,mm);
      if(Math.abs(mm-h.mm)>.000001){
        const before=structuredClone(actions);
        updateSurvey(next);
        checkpoint(before);
        persist();
        if(unsaved)throw Error(saveProblem);
      }
      dialog.close();
      $('new_height').dispatchEvent(new Event('input',{bubbles:true}));
    }catch(err){$('heightIssue').textContent=err.message;}
  };
  dialog.showModal();field.focus();field.select();
}
function openingReadout(){
  const h=roomHeight(roomDetails(actions));
  const width=val('newWidth'),height=val('new_height');
  const dimensions=width>0&&height>0?formatLength(width,'mm')+' × '+formatLength(height,'mm')+' · ':'';
  const label=dimensions+roomText('Room height','कमरे की ऊँचाई')+' '+formatLength(h.mm,'mm')+' · '+roomText('Edit','बदलें');
  if($('openingRoom').textContent!==label)$('openingRoom').textContent=label;
}
function checkOpeningHeight(kind,vertical){
  const h=roomHeight(roomDetails(actions));
  // A false ceiling or shed is not the structural limit. Only compare it
  // when the window's top gap was explicitly measured from that surface.
  if(!h||h.ref!=='slab'&&!(kind==='Window'&&$('new_sillRef')?.value===h.ref))return;
  const offset=kind==='Window'?vertical.sill:kind==='WallCutout'?vertical.topDrop:0;
  const total=vertical.height+offset;
  if(!(vertical.height>0&&offset!=null&&offset>=0&&total>h.mm+1e-6))return;
  const name=catalogue[kind].label;
  const used=formatLength(total,'mm'),limit=formatLength(h.mm,'mm');
  const error=Error(roomText(
    name+(offset?' + gap ':' height ')+used+' exceeds room height '+limit+'. Edit room height',
    hindi(name)+(offset?' और गैप ':' की ऊँचाई ')+used+' कमरे की ऊँचाई '+limit+' से ज़्यादा है। ऊँचाई बदलें'));
  error.fixHeight=correctOpeningRoom;
  throw error;
}
function prepareObject(kind){
  if(kind==='Column'&&!roomHeight(roomDetails(actions))){
    editRoomHeight(()=>prepareObject(kind));
    $('fields').prepend(words('p','Measure room height once. Columns will stop at the beam or ceiling.'));
    return;
  }
  if(!visibleLayer(kind)){hiddenLayers.delete(layerFor(kind));showLayers();}
  const opening=gapTypes.has(kind), linear=runKinds.has(kind), pointShape=roundKinds.has(kind);
  const widthLabel=kind==='WallCutout'?'Length along wall (mm)':opening?'Opening width (mm)':pipeKinds.has(kind)?'Outside diameter (mm)':pointShape?'Diameter (mm)':'Width (mm)';
  const column=kind==='Column', duct=kind==='Duct';
  const shape=column||duct?'<label>Shape<select id="newShape"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>':'';
  const routeSupported=routeKinds.has(kind);
  let readInitialHeight;
  const beamMode=linear?'<label>How to place<select id="newMode"><option value="full">Full wall</option><option value="custom">Enter length</option><option value="between">Wall to wall</option><option value="ends">Tap two ends</option></select></label>':'';
  const readings=inputLevels(kind);
  const main=readings.filter(([k])=>!optionalLevel(kind,k)||requiredDimension(kind,k));
  const other=readings.filter(row=>!main.includes(row));
  const input=([k,l])=>number('new_'+k,(k==='depth'&&!planOnlyKinds.has(kind)?(duct?'Thickness':'Thickness, top to bottom'):l)+' (mm)',
    ['height','depth'].includes(k)?.01:0,requiredDimension(kind,k));
  const extra=kind==='AC'?number('acBottom','Floor to bottom of AC (mm)',.01):
    main.map(input).join('')+(other.length?'<details><summary>More measurements</summary>'+other.map(input).join('')+'</details>':'');
  const readDimensions=()=>{
    const round=$('newShape')?.value==='round', mode=$('newMode')?.value;
    const pointOnly=pointShape && !$('newWidth').value;
    const width=pointOnly?0:val('newWidth');
    const span=$('matchOpening')?.value?features()[Number($('matchOpening').value)].span:opening||pointShape||(column&&round)||(!column&&$('sameSides')?.checked)?width:['between','full'].includes(mode)?null:val('newSpan');
    const vertical=readLevels(kind,'new_');
    if(kind==='Door'&&$('newDestination')?.value.trim())vertical.destination=$('newDestination').value.trim();
    if(opening)checkOpeningHeight(kind,vertical);
    if(kind==='Window')vertical.sill=readWindowSill('new_');
    if(kind==='WallCutout')checkCutout(vertical);
    if(!$('new_localSlab')?.disabled&&$('new_localSlab')?.value)vertical.localSlab=val('new_localSlab');
    useArea(vertical,$('new_localSlab'));
    if(kind==='AC'&&!$('flushLevel')?.checked&&$('acBottom').value.trim())vertical.heightReading={from:'floor',mm:val('acBottom')};
    if(readInitialHeight&&!$('flushLevel')?.checked){const r=readInitialHeight();if(r){vertical.heightReading=r;vertical.drop=r.from==='slab'?r.mm:null;if(['Beam','Girder'].includes(kind)&&r.from==='floor'){
      if(vertical.underside!=null&&Math.abs(vertical.underside-r.mm)>=.005)throw Error('Two different floor heights entered for this beam. Check both readings.');
      vertical.underside=r.mm;
    }}}
    if(duct&&round)vertical.depth=width;
    const linked={kind,...vertical};
    readFullHeight(linked,'new_height');
    if(linked.roomLevel){vertical.roomLevel=linked.roomLevel;vertical.height=linked.height;}
    if($('flushLevel')?.checked){
      vertical.roomLevel=roomHeight(roomDetails(actions)).ref;
      vertical.heightReading={from:'floor',mm:roomHeight(roomDetails(actions)).mm};
      vertical.drop=null;
    }
    if(kind==='Ceiling')vertical.ceilingRole=$('wholeCeiling')?.checked?'level':$('ceilingRole').value;
    if(!round&&$('sameSides')?.checked&&width===span)vertical.sameSides=true;
    const readings={[opening?'length':'width']:fieldUnit($('newWidth'))};
    const level=kind==='AC'?$('acBottom'):$('fields').querySelector('.height-mm');
    if(level)readings.level=fieldUnit(level);
    if(!opening&&$('newSpan')?.value&&!$('newSpan').disabled)readings.length=fieldUnit($('newSpan'));
    for(const [k] of inputLevels(kind))if($('new_'+k)?.value&&!$('new_'+k).disabled)
      readings[k]=fieldUnit($('new_'+k));
    if(kind==='Window'&&$('new_sillRef')?.value&&$('new_sillRef').value!=='floor')
      vertical.sillReference=$('new_sillRef').value;
    vertical[kind==='Beam'?'beamUnits':'tapeUnits']=readings;
    const entered={kind,...vertical,width,section:round?'round':'rect'};
    requireSiteMeasurements(entered,roomDetails(actions).slab,features());
    return {round,mode,pointOnly,width,span,vertical,entered};
  };
  openForm(catalogue[kind].label,shape+number('newWidth',widthLabel,.01)+beamMode+(!opening&&!pointShape?number('newSpan','Length (mm)',.01):'')+extra,()=>{
    const {round,mode,pointOnly,width,span,vertical,entered}=readDimensions();
    confirmPipeHeights([entered]);
    if(entered.heightReading)vertical.heightReading=entered.heightReading;
    if($('wholeCeiling')?.checked){
      const walls=wallsFor(steps());
      const f={type:'feature',kind,...roomOutline(walls),side:1,gap:0,
        ...vertical,positionSource:'measured offsets',approximate:$('approximate').checked||walls.some(w=>w.approximate),
        ceilingRole:'level'};
      actions.push(addFeature(walls,features(),f));return;
    }
    if($('matchOpening')?.value){
      const o=features()[Number($('matchOpening').value)],w=wallsFor(steps())[o.wall];
      const f={type:'feature',kind,wall:o.wall,run:o.run,span:o.span,width,gap:0,side:insideSide(w,w.start),
        ...vertical,positionSource:o.positionSource||'placed on plan',approximate:!!o.approximate||$('approximate').checked};
      if(needsPosition(f))throw Error('Check the wall gaps before saving.');
      actions.push(addFeature(wallsFor(steps()),features(),f));return;
    }
    if(mode==='draw'){
      startInk(kind,width,vertical,round,$('approximate').checked);
      return false;
    }
    sizes={width,span,mode,round,vertical,ceilingRole:vertical.ceilingRole,openingStyle:$('fields').querySelector('.opening-palette')?.dataset.style,heightReading:vertical.heightReading,pointOnly,approximate:$('approximate').checked};tool=kind;
    if(mode==='diagonal'||mode==='ends'||mode==='between'){pickingRun={kind,width,vertical,round,diagonal:mode==='diagonal',between:mode==='between',approximate:sizes.approximate};if(mode==='between')$('beamAxis').value='x';tool=null;$('cancelPick').hidden=false;}
    return false;
  });
  $('fields').insertAdjacentHTML('beforeend',estimateField);
  if(!$('new_localSlab')&&(kind==='AC'||pipeKinds.has(kind))&&slabAreas(features()).size){
    $('fields').insertAdjacentHTML('beforeend','<details><summary>Ceiling area</summary>'+number('new_localSlab','Local floor to slab (mm)',.01,false)+'</details>');
  }
  if($('new_drop')){
    const old=$('new_drop').closest('label'),el=document.createElement('div');old.replaceWith(el);
    readInitialHeight=mountReading(el,null,null,kind,$('newWidth'));
    if(pipeKinds.has(kind)||duct){
      const width=$('newWidth').closest('label');
      width.after(el);
      el.classList.add('service-level');
      if(duct)width.after($('new_depth').closest('label'));
    }
    if(kind==='Beam'){
      // Keep both beam readings together, ahead of the placement choices.
      $('newWidth').closest('label').after(el);
      const from=el.querySelector('.height-from'),mm=el.querySelector('.height-mm');
      from.value='slab';
      from.dispatchEvent(new Event('input')); // Set the initial reference without moving guidance off Width.
      mm.required=true;
      mm.placeholder=measureLabel('Beam drop (mm)');
      from.options[0].textContent='Beam drop from slab';
      from.options[1].textContent='Floor to beam bottom';
      from.querySelector('[value=beam]').remove();
      const hasSlabs=!!from.querySelector('[value^="sunken:"]');
      from.parentElement.hidden=!hasSlabs;
      const toggle=choiceButton('Use floor',()=>{
        from.value=from.value==='slab'?'floor':'slab';
        from.dispatchEvent(new Event('input',{bubbles:true}));
        mm.focus();
      });
      toggle.className='beam-reference';
      const updateBeam=()=>{
        const direct=from.value==='slab';
        el.querySelector('.reading-label').textContent=beamReadingTitle(from.value)+' · Required';
        toggle.textContent=direct?'Use floor':'Use slab';
        mm.placeholder='Enter distance';
      };
      if(!hasSlabs){from.addEventListener('input',updateBeam);updateBeam();mm.parentElement.before(toggle);}
    }
    if(kind!=='Beam'){
      const from=el.querySelector('.height-from');
      // A beam reference requires a real beam in this room.
      from.querySelector('[value=beam]').hidden=kind==='SunkenSlab'||el.querySelector('.height-beam').options.length<=1;
      const group=quickChoices(from,'Measure from');
      group.before(words('strong','Measure from'));
      group.classList.add('height-choices');
    }
    // A repeated reading is opt-in and remains tied to its original reference.
    const last=features().findLast(o=>o.kind===kind);
    const savedLevel=last?.heightReading??(last?.drop!=null?{from:'slab',mm:last.drop}:null);
    const gap=savedLevel&&toFirstEdgeMm(kind,savedLevel.from,savedLevel.mm,pipeKinds.has(kind)?serviceDiameter(last):null);
    const reading=Number.isFinite(gap)&&gap>=0?{...savedLevel,mm:gap}:null;
    if(last&&['slab','floor'].includes(reading?.from)&&
       (last.approximate||last.localSlab!=null||last.upperLevel!=null)){
      const mm=el.querySelector('.height-mm'),ref=el.querySelector('.height-from');
      const choices=suggestValues(mm,[[reading.mm,last.approximate]],$('approximate'),reading.from==='floor'?'Same floor height':pipeKinds.has(kind)?'Slab to top':'Same drop');
      const sync=()=>{if(choices)choices.hidden=ref.value!==reading.from||!!mm.value;};
      ref.addEventListener('input',sync);sync();
    }
    if(last&&!last.approximate&&last.localSlab==null&&last.upperLevel==null&&
       ['slab','floor'].includes(reading?.from)&&!objectWarnings(wallsFor(steps()),features(),last,roomDetails(actions)).length){
      const reuse=document.createElement('button'),mm=el.querySelector('.height-mm');
      reuse.type='button';reuse.className='reuse-reading';reuse.dataset.reuse=reading.mm;
      reuse.textContent=(reading.from==='floor'?'Use last floor height':pipeKinds.has(kind)?'Use last top gap':'Use last drop')+' · '+measure(reading.mm);
      reuse.onclick=()=>{
        const select=el.querySelector('.height-from');
        select.value=reading.from;select.dispatchEvent(new Event('input',{bubbles:true}));
        put(mm,reading.mm);mm.dispatchEvent(new Event('input',{bubbles:true}));
      };
      mm.addEventListener('input',()=>{reuse.hidden=!!mm.value;});el.append(reuse);
    }
  }
  if(['Beam','Girder'].includes(kind)){
    const source=$('fields').querySelector('.height-from');
    const sync=()=>{
      const fromFloor=source.value==='floor';
      $('new_underside').closest('label').hidden=fromFloor;
      $('new_underside').disabled=fromFloor;
    };
    source.addEventListener('input',sync);
    source.addEventListener('change',sync);sync();
  }
  if($('newShape'))quickChoices($('newShape'),'Shape');
  if(kind==='Window')windowReference('new_');
  if(kind==='Door'&&kitchenRoom())$('new_height').closest('label').insertAdjacentHTML('afterend',destinationInput('newDestination'));
  if(kind==='Door'||kind==='Window')$('fields').append(openingPalette(kind));
  const directPath=routeSupported||kind==='Beam'||kind==='Girder'||kind==='Partition';
  let pathHint;
  if(directPath){
    const mode=$('newMode');
    if(kind==='Partition')mode.value='ends';
    mode.querySelector('[value=custom]').textContent='Set length';
    mode.querySelector('[value=ends]').textContent='Tap both ends';
    if(routeSupported){
      const ends=mode.querySelector('[value=ends]');
      mode.add(new Option('With bends','draw'),ends);
      if(pipeKinds.has(kind))mode.add(new Option('Diagonal','diagonal'),ends);
      if(sketching||kind==='ACPipe'||kind==='Cove')mode.value='draw';
      else if(pipeKinds.has(kind))mode.value='custom';
    }
    const paths=quickChoices(mode,'How to place '+catalogue[kind].label);
    paths.classList.add('path-options');
    if(pipeKinds.has(kind)&&routeSupported){
      const straight=paths.querySelector('[data-path=custom]');
      straight.textContent='Straight';
      paths.prepend(straight,paths.querySelector('[data-path=draw]'));
      paths.classList.add('pipe-paths');
    }
    pathHint=words('p','');pathHint.className='pipe-tip hint';
    paths.after(pathHint);
  }
  if(kind==='SunkenSlab'){
    $('newMode').value='custom';
    const custom=choiceButton('Draw a custom shape',()=>{
      const drop=$('fields').querySelector('.height-mm'),from=$('fields').querySelector('.height-from').value;
      const mm=drop.value?inputMm(drop):null;
      sheet.close();outlineForm();
      $('outlineKind').value=kind;$('outlineKind').dispatchEvent(new Event('change'));
      if(mm>0){
        const input=$('outlineLevels').querySelector('.height-mm');
        put(input,from==='floor'?roomDetails(actions).slab-mm:mm);
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }
    });
    $('fields').append(custom);
  }
  const wrap=(duct||pipeKinds.has(kind))&&wrapMeasure($('newWidth'),$('newWidth').closest('label'));
  const update=()=>{
    const round=$('newShape')?.value==='round';
    if(wrap)wrap(round||pipeKinds.has(kind));
    if($('newSpan')){
      if($('sameSides'))$('sameSides').closest('label').hidden=round;
      const hide=!!$('matchOpening')?.value||!!$('wholeCeiling')?.checked||(column&&round)||(!column&&$('sameSides')?.checked)||['full','ends','between','draw','diagonal'].includes($('newMode')?.value);
      $('newSpan').disabled=hide;$('newSpan').closest('label').hidden=hide;
    }
    $('newWidth').closest('label').firstChild.textContent=measureLabel(round&&duct?'Outside diameter (mm)':round?'Diameter (mm)':widthLabel);
    if(duct)$('new_depth').disabled=$('new_depth').closest('label').hidden=round;
    if(directPath){
      const path=$('newMode').value;
      pathHint.textContent={
        full:'Tap the wall you want to follow.',
        between:'Swipe across the room to fit both walls.',
        custom:'Enter the length, then tap to place.',
        ends:'Tap the centre of each end.',
        diagonal:'Tap one end of the pipe, then the other. Stay on the same edge.',
        draw:'Trace the route. Bends are added for you.'
      }[path];
      $('form').querySelector('[type=submit]').textContent=path==='draw'?'Draw on plan':
        ['diagonal','ends'].includes(path)?'Pick two ends':path==='between'?'Fit between walls':'Place on plan';
    }
    const choices=$('newWidth').closest('label').nextElementSibling;
    if($('wholeCeiling')&&choices?.classList.contains('reading-tools'))choices.hidden=$('wholeCeiling').checked||!!$('newWidth').value;
  };
  offerFullHeight($('new_height'),kind);
  const room=roomHeight(roomDetails(actions));
  if(room&&flushKinds.has(kind)){
    const group=kind==='AC'?$('acBottom').closest('label'):$('fields').querySelector('.height-from').parentElement.parentElement;
    group.insertAdjacentHTML('beforebegin','<label class="inline-check level-link"><input id="flushLevel" type="checkbox"> Bottom flush with '+heightReferences[room.ref].toLowerCase()+' · '+measure(room.mm)+'</label>');
    $('flushLevel').oninput=()=>{
      const linked=$('flushLevel').checked;
      group.hidden=linked;
      for(const el of group.querySelectorAll('input,select'))el.disabled=linked;
      if($('new_underside'))$('new_underside').closest('label').hidden=$('new_underside').disabled=linked;
      for(const el of group.parentElement.querySelectorAll('#new_localSlab,#new_upperLevel')){
        el.closest('label').hidden=el.disabled=linked;
      }
      if($('acBottom')){
        const tools=group.nextElementSibling;
        if(tools?.classList.contains('reading-tools'))tools.hidden=linked||!!$('acBottom').value;
        $('fields').querySelector('.ac-drop').hidden=linked;
      }
    };
  }
  if(kind==='Ceiling'){
    $('fields').insertAdjacentHTML('beforeend',ceilingField(kind));
    const ws=wallsFor(steps());
    if(ws.length>=3&&ws.some(w=>!w.rise)&&distance(ws.at(-1).end,origin)<1e-6){
      $('fields').insertAdjacentHTML('afterbegin','<label class="inline-check level-link"><input type="checkbox" id="wholeCeiling"> Same ceiling level across the whole room</label>');
      $('wholeCeiling').oninput=()=>{
        $('ceilingRole').disabled=$('ceilingRole').closest('label').hidden=$('wholeCeiling').checked;
        $('newWidth').closest('label').hidden=$('newWidth').disabled=$('wholeCeiling').checked;
        $('form').querySelector('[type=submit]').textContent=$('wholeCeiling').checked?'Use room outline':'Place on plan';
      };
    }
  }
  if(['Lintel','SlidingTrack'].includes(kind)&&features().some(o=>gapTypes.has(o.kind))){
    $('fields').insertAdjacentHTML('afterbegin','<label>On wall above<select id="matchOpening"><option value="">Place separately</option></select></label>');
    features().forEach((o,i)=>{if(gapTypes.has(o.kind))$('matchOpening').add(new Option(featureName(o)+' #'+(i+1)+' · W'+(o.wall+1)+' · '+measure(o.span),String(i)));});
    $('matchOpening').oninput=()=>{
      if($('newMode'))$('newMode').closest('label').hidden=!!$('matchOpening').value;
      $('form').querySelector('[type=submit]').textContent=$('matchOpening').value?'Use opening position':'Place on plan';
    };
  }
  if(kind==='AC'||column){
    const length=$('newSpan'),width=$('newWidth');
    const square=Object.assign(document.createElement('label'),{
      className:'inline-check',innerHTML:'<input type="checkbox" id="sameSides"> Square · use width for both sides'
    });
    if(column){
      length.closest('label').after(square);
      const same=$('sameSides');
      const copyWidth=()=>{
        if(!same.checked||$('newShape').value==='round')return;
        const mm=inputMm(width);
        put(length,Number.isFinite(mm)?mm:null);
        length.dispatchEvent(new Event('input',{bubbles:true}));
      };
      same.oninput=width.oninput=copyWidth;
      $('newShape').addEventListener('change',copyWidth);
      length.addEventListener('input',()=>{
        if(same.checked&&inputMm(length)!==inputMm(width)&&width.value)same.checked=false;
      });
    }else length.closest('label').before(square);
  }
  areaPicker($('new_localSlab'));
  const widthChoices=suggestValues($('newWidth'),previousSizes(kind,'width'),$('approximate'));
  if(kind==='Beam'&&widthChoices)$('fields').querySelector('.height-mm').closest('label').after(widthChoices);
  const spanChoices=suggestValues($('newSpan'),previousSizes(kind,'span'),$('approximate'));
  if(spanChoices){
    const toggle=()=>{spanChoices.hidden=$('newSpan').disabled||$('newSpan').closest('label').hidden||!!$('newSpan').value;};
    for(const el of [$('newMode'),$('sameSides'),$('newShape')])el?.addEventListener('input',()=>queueMicrotask(()=>{if(spanChoices.isConnected)toggle();}));
    queueMicrotask(toggle);
  }
  if(kind==='AC'){
    showAcDrop($('acBottom'));
    suggestValues($('acBottom'),features().slice().reverse().filter(o=>o.kind==='AC'&&o.heightReading?.from==='floor')
      .map(o=>[o.heightReading.mm,o.approximate]),$('approximate'),'Same floor height');
  }
  if(pipeKinds.has(kind)||duct){
    // Keep optional tape conversions and reused measurements below the required readings.
    const extras=[$('fields').querySelector('.wrap-measure'),widthChoices,spanChoices].filter(Boolean);
    pathHint.after(...extras);
    if(!duct)$('newWidth').closest('label').after($('newSpan').closest('label'));
  }
  const pair=column||kind==='AC'||pipeKinds.has(kind)?$('newSpan'):duct?$('new_depth'):opening?$('new_height'):null;
  if(pair){
    $('newWidth').closest('label').classList.add('dimensions-first');
    pair.closest('label').classList.add('dimensions-second');
    if(kind==='AC')pair.closest('label').after($('sameSides').closest('label'));
    if(opening||column||kind==='AC'){
      const last=$('new_sill')||$('new_height')||$('acBottom')||pair;
      last.closest('label').after(...[widthChoices,spanChoices].filter(Boolean));
    }
  }
  if(opening&&roomHeight(roomDetails(actions))){
    const edit=choiceButton('',correctOpeningRoom);
    edit.id='openingRoom';
    ($('new_topDrop')||$('new_sill')||$('new_height')).closest('label').after(edit);
    $('fields').oninput=()=>{update();openingReadout();};
    openingReadout();
  }else $('fields').oninput=update;
  update();$('newWidth').focus();
  if(!directPath)$('sheet').querySelector('[type=submit]').textContent='Place on plan';
  watchMeasurements($('form'),readDimensions);
}

function toOffsets(w,p){
  const {run,offset}=projectPoint(w,p);
  return {x:run,y:offset};
}
function pickEdgePipe(e,r,host,end,release){
  const walls=wallsFor(steps()),tol=wallSnapDistance(e);
  const ends=[r.start,end].map(p=>{
    const wall=nearestWall(p),q=closestFacePoint(wall,p);
    return tol&&distance(p,q)<=tol?{p:q,wall}:{p};
  });
  let side=1;
  try{
    const build=side=>pipeByEdge(walls,host,ends[0].p,ends[1].p,r.width,side,ends.map(x=>x.wall));
    let shape;
    try{shape=build(1);}catch{side=-1;shape=build(side);}
    r.preview={type:'feature',kind:r.kind,...r.vertical,...shape,positionSource:'placed on plan'};
    r.message='A to B · '+liveMeasure(distance(ends[0].p,ends[1].p));
  }catch(err){
    r.preview=null;r.message=err.message;
    if(release)r.start=null;
    draw();return;
  }
  if(release)edgePipeForm(r,ends,side);
  else draw();
}
function editEdgePipe(f){
  const walls=wallsFor(steps()),points=footprint(walls[f.wall],f),size=edgePipeSize(f);
  const ends=points.slice(0,2).map((p,i)=>({p,wall:walls.find(w=>!w.rise&&
    [p,points[3-i]].every(q=>distance(closestFacePoint(w,q),q)<1e-5))}));
  edgePipeForm({kind:f.kind,wall:f.wall,width:size.diameter,vertical:f,approximate:f.approximate},ends,size.side,f);
}
function edgePipeForm(r,ends,side,original){
  const walls=wallsFor(steps()),host=walls[r.wall],axes=wallDirections(host);
  const initial=r.vertical,readings=[];
  const html=ends.map(({p,wall},i)=>{
    const tag=i?'B':'A';
    if(wall){
      const reverse=distance(p,wall.end)<distance(p,wall.start);
      const corner=reverse?wall.end:wall.start;
      const angle=screenAngle(wall.angle+(reverse?180:0),pose)*Math.PI/180;
      const from=Math.abs(Math.cos(angle))>=Math.abs(Math.sin(angle))?(Math.cos(angle)>0?'left':'right'):(Math.sin(angle)>0?'top':'bottom');
      readings.push({id:'end'+i*2,value:distance(corner,p),corner,reverse});
      return number('end'+i*2,tag+' · W'+(wall.index+1)+' from '+from+' (mm)');
    }
    const local=toOffsets(host,p);
    return '<div class="pipe-offset"><b>'+tag+' · From W'+(r.wall+1)+' start</b><div class="pair">'+['x','y'].map((k,j)=>{
      const id='end'+(i*2+j);
      readings.push({id,value:local[k],axes:axes[j],corner:host.start});
      return signedInput(id,(j?'Across':'Along')+' (mm)');
    }).join('')+'</div></div>';
  }).join('');
  const candidate=()=>{
    const pts=ends.map(({wall},i)=>{
      const x=val('end'+i*2);
      if(!wall){
        const y=val('end'+(i*2+1));
        if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Enter both distances for '+(i?'B':'A')+'.');
        return along(host,x,y);
      }
      if(!(x>=0&&x<=wall.length))throw Error('Enter a distance on W'+(wall.index+1)+' up to '+measure(wall.length)+'.');
      return along(wall,readings.find(v=>v.id==='end'+i*2).reverse?wall.length-x:x);
    });
    const shape=pipeByEdge(walls,host,...pts,val('edgeDiameter'),side,ends.map(x=>x.wall));
    const f={...initial,...shape,type:'feature',kind:r.kind,positionSource:'placed on plan',
      approximate:$('approximate').checked};
    const tape={width:fieldUnit($('edgeDiameter')),level:fieldUnit($('pipeHeight').querySelector('.height-mm'))};
    for(const {id} of readings)tape[id]=fieldUnit($(id));
    saveTapeUnits(f,tape);
    return applyHeight(f,readHeight());
  };
  const height=initial.heightReading??(initial.drop!=null?{from:'slab',mm:initial.drop}:null);
  openForm(catalogue[r.kind].label+' · Diagonal',
    '<div class="edge-review"><svg id="pipeMap" role="img" aria-label="Pipe edge A to B and tape starting points"></svg>'+
    '<div><output id="edgeSize"></output><button type="button" id="edgeFlip">Flip pipe side</button></div></div>'+
    '<p class="hint">'+(ends.every(x=>x.wall)?'Measure from each dot to A or B on the same edge of the pipe.':'Use one pipe edge for A and B. Follow the dotted lines from the orange dots.')+'</p>'+
    '<div class="'+(ends.every(x=>x.wall)?'pair':'')+'">'+html+'</div>'+
    '<p class="hint">Save confirms both ends shown on the plan.</p>'+
    '<section id="pipeDetails"><strong></strong>'+number('edgeDiameter','Outside diameter (mm)',.01)+'<div id="pipeHeight"></div>'+estimateField+'</section>',()=>{
      const f=candidate();
      requireSiteMeasurements(f,roomDetails(actions).slab,features());
      f.positionSource='measured offsets';
      addFeature(walls,features().filter(o=>o!==original),f);
      confirmPipeHeights([f]);
      if(original)actions[actions.indexOf(original)]=f;else actions.push(f);
    });
  for(const {id,value,axes} of readings){
    if(axes)directed($(id),...axes);
    restoreUnit($(id),savedUnits(initial)[id]);
    put($(id),value,3);
  }
  restoreUnit($('edgeDiameter'),savedUnits(initial).width);
  put($('edgeDiameter'),r.width,3);
  wrapMeasure($('edgeDiameter'),$('edgeDiameter').closest('label'));
  const readHeight=mountReading($('pipeHeight'),height,original,r.kind,$('edgeDiameter'));
  $('approximate').checked=!!r.approximate;
  const refresh=()=>{
    const output=$('edgeSize'),summary=$('pipeDetails').querySelector('strong');
    summary.textContent='Edit diameter & height';
    try{
      const f=candidate(),size=edgePipeSize(f),pts=footprint(host,f);
      const bottom=bottomHeight(f,roomDetails(actions).slab,features());
      const angle=screenAngle(Math.atan2(pts[1].y-pts[0].y,pts[1].x-pts[0].x)*180/Math.PI,pose)%180;
      output.textContent='Run '+liveMeasure(size.length)+' · '+Number(Math.min(angle,180-angle).toFixed(2))+'°';
      summary.textContent='Ø '+liveMeasure(size.diameter)+' · '+(Number.isFinite(bottom)?'Floor to bottom '+liveMeasure(bottom):'Add height');
      $('error').textContent='';
      const tapes=ends.map(({wall},i)=>({
        corner:readings.find(v=>v.id==='end'+2*i).corner,
        bend:wall?null:along(host,val('end'+i*2))
      }));
      drawPipeMap(walls,pts,tapes,f.kind);
    }catch(err){$('pipeMap').replaceChildren();output.textContent='';$('error').textContent=err.message;}
  };
  for(const reading of readings)$(reading.id).addEventListener('focus',e=>e.target.select());
  $('fields').oninput=refresh;
  watchMeasurements($('form'),()=>{
    requireSiteMeasurements(candidate(),roomDetails(actions).slab,features());
  });
  if(original){
    const section=$('pipeDetails');
    section.querySelector('strong').hidden=true;
    foldPlacement([section]);
  }
  $('edgeFlip').onclick=()=>{side=-side;refresh();};
  if(original){$('remove').hidden=false;$('remove').onclick=()=>removeSiteObject(original);}
  $('form').querySelector('[type=submit]').textContent=original?'Save changes':'Save pipe';
  refresh();
}
function drawPipeMap(walls,points,tapes,kind){
  const map=$('pipeMap');map.replaceChildren();
  const rotate=p=>{
    const a=pose.rotation*Math.PI/180,c=Math.round(Math.cos(a)),s=Math.round(Math.sin(a));
    return {x:(c*p.x-s*p.y)*(pose.flipX?-1:1),y:(s*p.x+c*p.y)*(pose.flipY?-1:1)};
  };
  const all=walls.flatMap(w=>[w.start,w.end,...arcExtrema(w)]).concat(points,tapes.map(t=>t.bend).filter(Boolean)).map(rotate);
  const x=all.map(p=>p.x),y=all.map(p=>p.y),l=Math.min(...x),t=Math.min(...y);
  const w=Math.max(...x)-l,h=Math.max(...y)-t,pad=Math.max(w*.046,h*.095);
  map.setAttribute('viewBox',[l-pad,t-pad,w+pad*2,h+pad*2].join(' '));
  const mark=(tag,attrs,text)=>{
    const el=document.createElementNS(map.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(text)el.textContent=text;
    map.append(el);
  };
  const line=(p,q,stroke,dash='')=>mark('line',{x1:p.x,y1:p.y,x2:q.x,y2:q.y,stroke,'stroke-dasharray':dash||'none','stroke-width':2,'vector-effect':'non-scaling-stroke'});
  for(const wall of walls)mark('path',{d:scenePath({points:[rotate(wall.start),rotate(wall.end)],bulge:2*wall.rise/wall.length*pose.sign}),stroke:'#93a49e','stroke-width':1.5,'vector-effect':'non-scaling-stroke',fill:'none'});
  const pts=points.map(rotate),colour=kind==='FirePipe'?'#b62736':'#176c80';
  mark('polygon',{points:pts.map(p=>p.x+','+p.y).join(' '),fill:colour,'fill-opacity':.28,stroke:colour,'stroke-width':1,'vector-effect':'non-scaling-stroke'});
  line(pts[0],pts[1],colour);
  for(const [i,{corner,bend}] of tapes.entries()){
    const p=pts[i],q=rotate(corner);
    if(bend)line(q,rotate(bend),'#bb671f','4 3');
    line(bend?rotate(bend):q,p,'#bb671f','4 3');
    mark('circle',{cx:q.x,cy:q.y,r:pad*.32,fill:'#bb671f'});
    mark('circle',{cx:p.x,cy:p.y,r:pad*.89,fill:colour});
    mark('text',{x:p.x,y:p.y+pad*.37,fill:'white','font-size':pad*1.1,'font-weight':700,'text-anchor':'middle'},i?'B':'A');
  }
}

function runFeature(r,a,b){
  const length=Math.hypot(b.y-a.y,b.x-a.x);
  if(r.kind==='WallFace'){
    if(!(length>0))throw Error('Choose two distinct endpoints.');
    return {type:'feature',kind:r.kind,wall:r.wall,ends:[a,b],span:length,positionSource:r.verified?'measured offsets':'placed on plan',approximate:!!r.approximate};
  }
  if(!(length>0&&r.width>0))throw Error('Enter two different endpoints and a positive width.');
  const nx=-(b.y-a.y)*r.width/(2*length),ny=(b.x-a.x)*r.width/(2*length);
  const outline=[[a,1],[b,1],[b,-1],[a,-1]].map(([p,sign])=>({x:p.x+sign*nx,y:p.y+sign*ny}));
  const f={type:'feature',kind:r.kind,wall:r.wall,freeRun:true,outline,...outlineBounds(outline),side:1,gap:0,
    positionSource:r.verified?'measured offsets':'placed on plan',...r.vertical};
  if(r.approximate)f.approximate=true;
  if(r.round && r.kind==='Duct'){f.section='round';f.depth=r.width;}
  return f;
}
$('anotherBeam').onclick=()=>{
  const f=activeObject();if(f?.kind!=='Beam')return;
  if(measuredBeamDrop(f,roomDetails(actions).slab,features())==null){$('heightTool').click();return;}
  const width=f.freeRun?distance(f.outline[0],f.outline.at(-1)):f.width;
  const vertical=Object.fromEntries(verticalFields('Beam').map(([key])=>[key,f[key]??null]));
  if(f.slabArea)vertical.slabArea=f.slabArea;
  vertical.beamUnits={...savedUnits(f)};
  if(f.heightReading)vertical.heightReading={...f.heightReading};
  else if(vertical.drop!=null)vertical.heightReading={from:'slab',mm:vertical.drop};
  resetPlacement();pickingRun={kind:'Beam',width,vertical,between:true,approximate:!!f.approximate};$('cancelPick').hidden=false;
  const w=wallsFor(steps())[f.wall],pts=footprint(w,f);
  $('beamAxis').value=Math.abs(pts[1].y-pts[0].y)>Math.abs(pts[1].x-pts[0].x)?'y':'x';draw();
};
$('beamAxis').onchange=()=>{if(pickingRun){pickingRun.preview=null;draw();}};
function editRun(f){
  const [a,b,c,d]=f.outline;
  const mid=(p,q)=>({x:(p.x+q.x)/2,y:(p.y+q.y)/2});
  const axis=savedBeamAxis(wallsFor(steps()),f);
  runForm({kind:f.kind,width:distance(a,d),wall:f.wall,between:!!axis,axis,round:f.section==='round',approximate:f.approximate,
    verified:f.positionSource==='measured offsets',vertical:f},mid(a,d),mid(b,c),f);
}
function runForm(r,a,b,original){
  const fields=inputLevels(r.kind);
  let commitGap=null,saveLevel;
  const candidate=()=>{
    const coords=[0,1,2,3].map(i=>val('end'+i));if(!coords.every(Number.isFinite))throw Error('Enter both endpoint offsets.');
    const vertical=Object.fromEntries(fields.map(([k])=>[k,$('run_'+k).value?val('run_'+k):null]));
    const f=runFeature({...r,width:$('runWidth')?val('runWidth'):0,vertical,approximate:$('approximate').checked},{x:coords[0],y:coords[1]},{x:coords[2],y:coords[3]});
    Object.assign(f,identityFields(original||r.vertical));
    useArea(f,$('run_localSlab'),original||r.vertical);
    reconcileHeightEdit(f,original||r.vertical);
    saveLevel?.(f);
    const readings={...savedUnits(r.vertical)};
    if($('runWidth'))readings.width=fieldUnit($('runWidth'));
    const level=$('fields').querySelector('.height-mm');
    if(level)readings.level=fieldUnit(level);
    for(const [k] of fields)if($('run_'+k)?.value)readings[k]=fieldUnit($('run_'+k));
    for(let i=0;i<4;i++)readings['end'+i]=fieldUnit($('end'+i));
    saveTapeUnits(f,readings);
    readFullHeight(f,'run_height');
    if(original?.name)f.name=original.name;
    return f;
  };
  openForm(catalogue[r.kind].label+(r.between?' · wall to wall':' · two ends'),clearancePreview+(r.between?'<div class="beam-gap"><label>Measure gap from<select id="beamGapSide"></select></label><label>Clear gap<input id="beamGap" placeholder="mm, cm or ft"></label><button type="button" id="applyBeamGap">Apply gap</button><output id="beamGapError"></output></div>':'')+'<p class="hint">Face along W'+(r.wall+1)+' from its start. Measure along the wall and then across to each end. Choose a direction and enter a positive distance.</p><div class="pair">'+['First end · along wall','First end · across from wall','Other end · along wall','Other end · across from wall'].map((label,i)=>signedInput('end'+i,label+' (mm)')).join('')+'</div>'+(r.kind==='WallFace'?'':number('runWidth',r.round||pipeKinds.has(r.kind)?'Outside diameter (mm)':'Width (mm)',.01))+'<div class="pair">'+fields.map(([k,l])=>number('run_'+k,l+' (mm)',0,false)).join('')+'</div><p class="hint">Save confirms both ends shown on the plan.</p>'+estimateField,()=>{
    if(commitGap)commitGap();
    const f=candidate();
    requireSiteMeasurements(f,roomDetails(actions).slab,features());
    f.positionSource='measured offsets';
    addFeature(wallsFor(steps()),features().filter(x=>x!==original),f);
    confirmPipeHeights([f]);
    if(original)actions[actions.indexOf(original)]=f;else actions.push(f);
  });
  const axes=wallDirections(wallsFor(steps())[r.wall]);
  const reading=document.createElement('p');
  reading.className='hint';reading.setAttribute('aria-live','polite');
  $('fields').prepend(reading);
  [a.x,a.y,b.x,b.y].forEach((v,i)=>{const el=$('end'+i);directed(el,...axes[i%2]);restoreUnit(el,savedUnits(original)['end'+i]);put(el,v,8);});
  restoreUnit($('runWidth'),savedUnits(r.vertical).width);
  if($('runWidth'))put($('runWidth'),r.width,r.kind==='Beam'?3:8);
  $('approximate').checked=!!r.approximate;
  for(const [k] of fields){
    restoreUnit($('run_'+k),savedUnits(r.vertical)[k]);
    put($('run_'+k),r.vertical[k]);
  }
  offerFullHeight($('run_height'),r.kind,original||r.vertical);
  saveLevel=editLevel('run_',r.kind,original||r.vertical);
  areaPicker($('run_localSlab'),original||r.vertical);
  if(r.round && r.kind==='Duct')$('run_depth').closest('label').hidden=true;
  $('fields').insertAdjacentHTML('beforeend','<p class="hint" id="formGuides"></p>');
  const refresh=()=>{
    try{
      const f=candidate();
      const length=f.freeRun?distance(f.outline[0],f.outline[1]):f.span;
      const bottom=bottomHeight(f,roomDetails(actions).slab,features());
      reading.textContent=[...(r.contacts||[]).map(o=>'To '+featureName(o)),r.touching?'Touching '+featureName(r.touching):'','Calculated length · '+measure(length),
        Number.isFinite(bottom)?'Bottom '+liveMeasure(bottom)+' above floor':null].filter(Boolean).join(' · ');
      formClearances(f,original);
      if(r.between||r.attached?.length||r.contacts?.length||original){
        const fit=obstacleClearances(wallsFor(steps()),features(),f,original).fit;
        const warnings=objectWarnings(wallsFor(steps()),features(),f,roomDetails(actions),fit);
        if(bottom==null&&$('run_drop'))warnings.push('Height pending · add it in details or at Finish.');
        $('formGuides').textContent=displayMeasures(warnings.join(' · '));
      }
    }
    catch(err){reading.textContent='';$('clearanceMap').replaceChildren();$('mapReadings').textContent='';$('formGuides').textContent=err.message;}
  };
  if(!r.between&&(r.attached?.length||r.contacts?.length)){
    const ends=$('end0').closest('.pair'),details=document.createElement('details');
    details.innerHTML='<summary>Endpoint and height details</summary>';
    ends.before(details);details.append(details.previousElementSibling,ends);
    const width=$('runWidth')?.closest('label');
    if(width){
      details.append(width.nextElementSibling);
      width.before(details);
    }
    for(const el of ends.querySelectorAll('input,select')){
      el.addEventListener('input',()=>{r.contacts=[];});
    }
    details.querySelector('summary').focus({preventScroll:true});
  }
  if(r.between){
    const ends=$('end0').closest('.pair'),extras=document.createElement('details');
    extras.innerHTML='<summary>Endpoint and height details</summary>';
    ends.before(extras);extras.append(extras.previousElementSibling,ends,$('runWidth').closest('label').nextElementSibling);
    $('beamGap').inputMode=['mm','cm','m'].includes(measureUnit)&&!$('fullKeyboard').checked?'decimal':'text';
    $('beamGap').onfocus=e=>e.target.select();
    const flush=document.createElement('button');
    flush.type='button';flush.id='flushBeam';flush.textContent='Touch wall';
    $('applyBeamGap').after(flush);
    tapeMath($('beamGap'));
    flush.onclick=()=>{put($('beamGap'),0);$('beamGap').dispatchEvent(new Event('input',{bubbles:true}));$('applyBeamGap').click();};
    const vertical=(r.axis??$('beamAxis').value)==='y',host=wallsFor(steps())[r.wall],side=$('beamGapSide');
    const current=()=>runFeature({...r,vertical:{},width:val('runWidth')},{x:val('end0'),y:val('end1')},{x:val('end2'),y:val('end3')});
    const gaps=()=>obstacleClearances(wallsFor(steps()),features(),current()).gaps;
    let fromObject=false,target=null;
    const reference=choiceButton('',()=>{fromObject=!fromObject;dirtyGap=false;sync();});
    reference.id='beamObject';flush.after(reference);
    const sync=()=>{
      const g=gaps().find(g=>g.side===side.value);
      target=nearestFace(wallsFor(steps()),features(),g,original);
      if(!target)fromObject=false;
      reference.hidden=!target;
      if(target){
        const name=featureName(target.object)+' #'+(target.index+1);
        reference.textContent=fromObject?'From wall · '+measure(g.mm):'From '+name+' · '+measure(target.mm);
        flush.textContent=fromObject?'Touch '+name:'Touch wall';
      }else flush.textContent='Touch wall';
      if(g?.end)put($('beamGap'),fromObject?target.mm:g.mm,original?8:measureUnit==='mm'?1:3);
    };
    for(const g of gaps().filter(g=>g.end&&(vertical?['Left','Right']:['Top','Bottom']).includes(g.side))){
      side.add(new Option(g.side+' edge to W'+(g.wall+1),g.side));
    }
    const nearest=gaps().filter(g=>g.end&&[...side.options].some(o=>o.value===g.side)).sort((a,b)=>a.mm-b.mm)[0];
    if(nearest)side.value=nearest.side;
    side.onchange=()=>{fromObject=false;sync();dirtyGap=false;};
    for(let i=0;i<4;i++)$('end'+i).addEventListener('input',()=>{
      dirtyGap=false;fromObject=false;reference.hidden=true;
      try{sync();}catch{put($('beamGap'),'');}
    });
    sync();
    let dirtyGap=false;
    $('beamGap').oninput=()=>{dirtyGap=true;};
    commitGap=()=>{
      if(!dirtyGap)return;
        r.touching=null;
        const g=gaps().find(g=>g.side===side.value),request=measuredGap($('beamGap'));
        if(!g?.end)throw Error('Select a wall face first.');
        const wanted=fromObject?wallEquivalent(g,target,request):request;
        const delta=(['Left','Top'].includes(g.side)?1:-1)*(wanted-g.mm);
        const mid=along(host,(val('end0')+val('end2'))/2,(val('end1')+val('end3'))/2);
        const span=beamSpan(wallsFor(steps()),{x:mid.x+(vertical?delta:0),y:mid.y+(vertical?0:delta)},val('runWidth'),vertical);
        const ends=[span.a,span.b];
        const axis=vertical?'y':'x';
        if(along(host,a.x,a.y)[axis]>along(host,b.x,b.y)[axis])ends.reverse();
        const pts=ends.map(p=>toOffsets(host,p));
        const after=obstacleClearances(wallsFor(steps()),features(),runFeature({...r,vertical:{},width:val('runWidth')},...pts)).gaps.find(h=>h.side===g.side);
        if(!after?.end||after.wall!==g.wall||Math.abs(after.mm-wanted)>.01)throw Error('A different wall interrupts that gap.');
        pts.flatMap(p=>[p.x,p.y]).forEach((v,i)=>put($('end'+i),v));
        if(fromObject&&target.object.approximate)$('approximate').checked=true;
        dirtyGap=false;$('beamGapError').textContent='';refresh();
    };
    $('applyBeamGap').onclick=()=>{try{commitGap();}catch(err){$('beamGapError').textContent=err.message;}};
    $('runWidth').addEventListener('change',()=>{try{if(!dirtyGap)sync();dirtyGap=true;}catch{}});
  }
  if(original&&r.kind==='WallFace'){
    foldPlacement([$('end0').closest('.pair')]);
  }else if(original){
    const main=[$('runWidth').closest('label')];
    for(const [key] of fields){
      if(key==='drop'){
        main.push($('fields').querySelector('.height-mm')?.closest('label').parentElement);
      }else if(key==='height'||original[key]!=null||r.kind==='Duct'&&key==='depth'){
        if(key==='height')main.push($('run_heightFull')?.closest('label'));
        main.push($('run_'+key).closest('label'));
      }
    }
    foldPlacement(main);
  }
  if(r.round||pipeKinds.has(r.kind))wrapMeasure($('runWidth'),$('runWidth').closest('label'));
  $('fields').oninput=refresh;refresh();
  watchMeasurements($('form'),()=>{
    requireSiteMeasurements(candidate(),roomDetails(actions).slab,features());
  });
  if(original){$('remove').hidden=false;$('remove').onclick=()=>removeSiteObject(original);}
}

function commitCut(next,cut,original,which,deps,refs,estimated,dialog){
  const f=cut.run;
  requireSiteMeasurements(f,roomDetails(actions).slab,features());
  const kept=structuredClone(which==null?cut.pieces:[cut.pieces[which]]);
  confirmPipeHeights(kept);
  for(const k of ['outlets','sprinklers']){
    if(kept.reduce((n,p)=>n+(p[k]?.length||0),0)!==(f[k]?.length||0))throw Error('This would delete a fitting. Move or remove it first.');
  }
  if(estimated)for(const p of kept)p.approximate=true;
  if(f.uid)kept[0].uid=f.uid;
  if(which==null&&deps.length){
    const second=objectId(kept[1]);
    deps.forEach((dep,i)=>{
      if(!refs[i].value)throw Error('Choose which piece sets each linked height.');
      if(refs[i].value==='1')next[next.indexOf(dep)]={...dep,heightReading:{...dep.heightReading,[dep.heightReading.from==='sunken'?'slabId':'beam']:second}};
    });
  }
  if(f.route){
    if(kept.length>1)objectId(kept[1]);
    next=reconnectCut(wallsFor(steps()),next,cut,kept,which);
  }else if(original)next.splice(next.indexOf(original),1,...kept);else next.push(...kept);
  const checked=rebuildActions(next);
  checkpoint(structuredClone(actions));actions=checked;
  dialog.close();resetPlacement();inspected=f.route?checked.find(o=>o.uid===kept[0].uid):kept[0];persist();
}
function crossingsFor(walls,selected){
  if(selected.kind!=='Column' && !runKinds.has(selected.kind))return [];
  const crossings=[];
  for(const other of features()){
    if(other===placement?.original || other===selected)continue;
    const [run,column]=selected.kind==='Column'?[other,selected]:[selected,other];
    const cut=columnSplit(walls,run,column);
    if(cut)crossings.push({run,column,...cut});
  }
  return crossings;
}

$('splitColumn').onclick=()=>{
  const selected=placement?lastValid:inspected;
  if(!selected)return;
  const choices=crossingsFor(wallsFor(steps()),selected);
  if(!choices.length)return;
  const target=$('cutTarget');target.replaceChildren();
  for(const [i,c] of choices.entries()){
    const other=c.run===selected?c.column:c.run;
    target.add(new Option(featureName(other)+' · W'+(other.wall+1)+' · '+measure(other.run)+' from start',String(i)));
  }
  const update=()=>{
    const cut=choices[Number(target.value)],list=$('cutChoices');list.replaceChildren();
    const dependants=heightDependants(cut.run);
    const referenceSides=dependants.map(f=>{
      const label=document.createElement('label');
      label.textContent='If keeping both, which piece sets the height of '+featureName(f)+' (object '+(features().indexOf(f)+1)+')?';
      const select=document.createElement('select');select.add(new Option('Choose piece',''));
      cut.names.forEach((name,k)=>select.add(new Option(name,String(k))));
      label.append(select);list.append(label);return select;
    });
    const descriptions=cut.names.map((name,i)=>name+' '+measure(cut.lengths[i]));
    const labels=['Keep both · '+descriptions.join(' / '),...descriptions.map(text=>'Keep only '+text)];
    labels.forEach((label,i)=>{
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;
      btn.onclick=()=>{
        try{
          const next=actions.slice();
          if(placement){
            if(placement.original)next[next.indexOf(placement.original)]=selected;
            else next.push(selected);
          }
          commitCut(next,cut,cut.run,i===0?null:i-1,dependants,referenceSides,false,$('cutSheet'));
        }catch(err){
          list.querySelector('[role=alert]')?.remove();
          const warning=document.createElement('p');
          warning.setAttribute('role','alert');warning.textContent=err.message;list.append(warning);
        }
      };
      if(i===0&&referenceSides.length){
        btn.disabled=true;
        for(const select of referenceSides)select.onchange=()=>{btn.disabled=referenceSides.some(s=>s.value==='');};
      }
      list.append(btn);
    });
  };
  target.onchange=update;update();$('cutSheet').showModal();
};
function projectPoint(w,pt){
  const t=w.angle*Math.PI/180, dx=pt.x-w.start.x,dy=pt.y-w.start.y;
  return {run:dx*Math.cos(t)+dy*Math.sin(t),offset:-dx*Math.sin(t)+dy*Math.cos(t)};
}
function nearestWall(pt){
  let best,score=Infinity;
  for(const w of wallsFor(steps()).filter(w=>!w.rise)){
    const {run,offset}=projectPoint(w,pt);
    const dist=Math.hypot(offset,run-Math.max(0,Math.min(run,w.length)));
    if(dist<score){score=dist;best=w;}
  }
  return best;
}
function insideSide(w,pt,e){
  const {offset}=projectPoint(w,pt);
  const walls=wallsFor(steps());
  const closed=walls.length>=3&&distance(walls[0].start,walls.at(-1).end)<1e-6;
  const tolerance=e&&closed?wallSnapDistance(e):1/planScale();
  if(Math.abs(offset)>tolerance)return Math.sign(offset);
  const area=walls.reduce((sum,e)=>sum+e.start.x*e.end.y-e.start.y*e.end.x,0);
  return area<0?-1:1;
}
function alignPointer(f,e,original){
  alignment=[];
  if(!e||e.altKey||!$('smartSnap').checked)return f;
  const px=e.pointerType==='touch'?10:6;
  const result=snapPlacement(wallsFor(steps()),features().filter(o=>o!==original&&visibleLayer(o.kind)),
    f,Math.min(80,px/planScale()),wallSnapDistance(e));
  alignment=result.guides;
  const signal=alignment.map(g=>g.label).join('|');
  if(signal&&signal!==snapSignal&&e.pointerType==='touch'&&performance.now()-lastBuzz>180){
    navigator.vibrate?.(10);lastBuzz=performance.now();
  }
  snapSignal=signal;
  return result.feature;
}
function startPlacement(kind,pt,original=null,pointer=null,wall=null){
  const w=original?wallsFor(steps())[original.wall]:wall??nearestWall(pt);
  if(!w)return;
  const gap=gapTypes.has(kind), round=roundKinds.has(kind)||original?.shape==='round'||(kind==='Column'&&sizes?.round);
  const wallRun=runKinds.has(kind);
  const center=original?(gap?along(w,original.run+original.span/2):footprint(w,original).reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0})):pt;
  objectHistory.clear();objectSnapshot=null;typingField=null;
  placement={kind,w,original,anchor:center,side:original?.side||insideSide(w,pt,pointer),gap,round};
  tool=null;hovering=null;hoverIssue='';lastValid=null;
  $('placeTitle').textContent=original?featureName(original):catalogue[kind].label;
  const controls=[];
  if(wallRun)controls.push('<label>Run<select id="mode"><option value="full">Full wall</option><option value="custom">Custom length</option></select></label>');
  if(!round)controls.push(number('pSpan',kind==='WallCutout'?'Length along wall (mm)':gap?'Opening width (mm)':'Length (mm)',.01));
  if(kind==='Duct')controls.push('<label>Section<select id="ductSection"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>');
  if(!gap)controls.push(number('pWidth',round||pipeKinds.has(kind)?'Diameter (mm)':'Width (mm)',.01,!roundKinds.has(kind)));
  if(!gap&&!round)controls.push('<label>Wall direction<select id="orient"><option value="wall">Along wall</option><option value="0">Horizontal</option><option value="90">Vertical</option></select></label>');
  if(gap)controls.push('<div class="gap-inputs"><label><span id="startLabel"></span><input id="nearGap" placeholder="e.g. 20 cm or 6 in" autocomplete="off"></label><label><span id="endLabel"></span><input id="farGap" placeholder="e.g. 20 cm or 6 in" autocomplete="off"></label></div>');
  // For AC the Measure height action edits the single reading, including its reference.
  const placementLevels=kind==='AC'?[]:inputLevels(kind);
  controls.push('<details><summary>Measurements &amp; position</summary>'+placementLevels.map(([k,l])=>number('p_'+k,l+' (mm)',0,false)).join('')+(gap?'<input id="pos" type="hidden">':number('pos','Start from wall corner (mm)',0,false))+(gap?'':number('clear','Gap to wall (mm)',0,false))+'</details>');
  if(kind==='Window')controls.push('<label>Window style<select id="windowPane"></select></label>');
  if(kind==='Door')controls.push('<label>Door symbol<select id="doorSwing"></select></label><input type="hidden" id="doorDestination">');
  $('placeFields').innerHTML=controls.join('');
  if(kind==='Window'){
    for(const [value,label] of Object.entries(paneStyles))$('windowPane').add(new Option(label,value));
    $('windowPane').value=Object.hasOwn(paneStyles,original?.pane)?original.pane:!original&&sizes?.openingStyle||'plain';
  }
  if(kind==='Door'){
    $('doorDestination').value=original?.destination??(!original&&sizes?.vertical?.destination||'');
    for(const [value,label] of Object.entries(doorStyles))$('doorSwing').add(new Option(label,value));
    $('doorSwing').value=Object.hasOwn(doorStyles,original?.swing)?original.swing:!original&&sizes?.openingStyle||'auto';
  }
  if(!gap){
    const touch=choiceButton('Touch W'+(w.index+1),()=>{
      put($('clear'),0);$('clear').dispatchEvent(new Event('input',{bubbles:true}));
    });
    touch.id='touchHost';$('clear').closest('label').after(touch);
  }
  const anchors=document.createElement('div');
  anchors.className='reading-tools';anchors.id='wallAnchors';
  for(const [factor,text] of [[0,'Start'],[.5,'Centre'],[1,'End']]){
    const button=choiceButton(text,()=>{
      if(!lastValid||lastValid.rotation||!placement)return;
      const length=placement.w.length-lastValid.span;
      if(length<0)return;
      const input=$(gap?(factor===1?'farGap':'nearGap'):'pos');
      put(input,gap&&factor===1?0:length*factor);
      if(!gap){put($('clear'),0);placement.clearanceEntered=true;}
      input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    button.dataset.anchor=factor;anchors.append(button);
  }
  $('placeFields').append(anchors);
  if($('orient'))$('orient').add(new Option('Across wall','across'));
  if($('mode'))$('mode').value=original && !(original.fitWall ?? (kind!=='Beam'&&original.run===0&&Math.abs(original.span-w.length)<1e-6&&!original.rotation))?'custom':'full';
  if(kind==='Ceiling')$('placeFields').insertAdjacentHTML('beforeend',ceilingField(kind,original).replace('id="ceilingRole" required','id="placementCeilingRole"'));
  if(!original && sizes){
    if(sizes.ceilingRole&&$('placementCeilingRole'))$('placementCeilingRole').value=sizes.ceilingRole;
    if(sizes.rotation&&$('orient')){
      $('orient').add(new Option('Copied angle','existing'));$('orient').value='existing';
    }
    if($('mode'))$('mode').value=sizes.mode;
    if($('pSpan') && sizes.span!=null)put($('pSpan'),sizes.span);
    if($('pWidth'))put($('pWidth'),sizes.pointOnly?'':sizes.width);
    if($('ductSection'))$('ductSection').value=sizes.round?'round':'rect';
    for(const [k,v] of Object.entries(sizes.vertical)){const input=$('p_'+k);if(input&&v!=null)put(input,v);}
  }
  if(original){
    if($('ductSection'))$('ductSection').value=original.section||'rect';
    put($('pos'),original.run);
    if(gap && original.anchorEnd && Number.isFinite(original.anchorDistance)){
      placement.driver=original.anchorEnd==='end'?'farGap':'nearGap';
      $(placement.driver).value=original.anchorDistance+' mm';
    }
    if($('clear'))put($('clear'),original.gap);
    if($('pSpan'))put($('pSpan'),original.span);
    if($('pWidth'))put($('pWidth'),original.pointOnly?'':original.width);
    for(const [k] of placementLevels)if(original[k]!=null)put($('p_'+k),original[k]);
    if($('orient') && original.rotation){
      $('orient').add(new Option('Current angle','existing'));$('orient').value='existing';
    }
  }
  const source=original||sizes?.vertical;
  placement.tapeUnits={...savedUnits(source)};
  placement.sameSides=linkedSquare({kind,sameSides:source?.sameSides,shape:round?'round':'rect',span:val('pSpan'),width:val('pWidth')});
  if(original)inspector.scrollTop=0;
  if(kind==='Window'&&source?.sillReference){
    const h=roomHeight(roomDetails(actions));
    const topGap=h?.mm-source.height-source.sill;
    if(h?.ref===source.sillReference&&Number.isFinite(topGap)&&topGap>=0){
      placement.sillReference=h.ref;
      $('p_sill').dataset.sillRef=h.ref;
      put($('p_sill'),topGap);
      $('p_sill').closest('label').firstChild.textContent=heightReferences[h.ref]+' to top of window ('+unitName()+')';
    }
  }
  if(kind==='Beam'){
    const reading=beamReading(source);
    if(reading.from==='slab')put($('p_drop'),reading.mm);
    if(reading.from==='floor')put($('p_underside'),reading.mm);
  }
  if(pipeKinds.has(kind)){
    setPipeGap(source?.heightReading??sizes?.heightReading??(source?.underside!=null?
      {from:'floor',mm:source.underside}:{from:'slab',mm:source?.drop}));
  }
  offerFullHeight($('p_height'),kind,original||sizes?.vertical);
  $('placementDetails').open=!original&&((!laptopWorkspace.matches&&!narrowWorkspace.matches) || (!original && !sizes));
  $('place').hidden=false;
  refreshPlacement(pointer);
  const first=$('mode')?.value==='full' || round?$('pWidth'):$('pSpan');
  if(!sizes && !original)first?.focus({preventScroll:true});
}
// Changing the view must not re-parse or replace an in-progress reading.
function updatePlacementDirections(){
  if(!placement)return;
  const {gap,w}=placement,anchors=$('wallAnchors');
  if(gap){
    const a=screenDirection(w.angle)*Math.PI/180, horizontal=Math.abs(Math.cos(a))>=Math.abs(Math.sin(a));
    const forward=horizontal?Math.cos(a)>0:Math.sin(a)>0;
    const ends=horizontal?['Left','Right']:['Top','Bottom'];
    $('startLabel').textContent=ends[forward?0:1]+' gap';
    $('endLabel').textContent=ends[forward?1:0]+' gap';
  }
  if(!anchors.hidden){
    const [a,b]=wallDirections(w)[0];
    const names=a==='Along wall'?['Start','End']:[b,a];
    anchors.firstElementChild.textContent=(gap?'At ':'Corner · ')+names[0];
    anchors.lastElementChild.textContent=(gap?'At ':'Corner · ')+names[1];
    anchors.children[1].textContent='Centre on W'+(w.index+1);
  }
}
// The placement input always holds a tape gap. Recalculate the underside
// from it on each diameter edit without feeding the computed value back in.
function setPipeGap(reading){
  placement.pipeReference=reading;
  put($('p_drop'),toFirstEdgeMm(placement.kind,reading.from,reading.mm,inputMm($('pWidth'))));
}
function refreshPlacement(pointer=null){
  if(!placement)return;
  alignment=[];
  const {kind,w,side,gap,round,anchor,original}=placement;
  const full=$('mode')?.value==='full';
  if($('pSpan')){$('pSpan').disabled=full;$('pSpan').closest('label').hidden=full;}
  if($('orient'))$('orient').closest('label').hidden=false;
  const roundDuct=$('ductSection')?.value==='round';
  if(kind==='Duct'){
    $('pWidth').closest('label').firstChild.textContent=measureLabel(roundDuct?'Diameter (mm)':'Width (mm)');
    $('p_depth').closest('label').hidden=roundDuct;
  }
  const pointOnly=roundKinds.has(kind)&&!$('pWidth').value;
  const width=pointOnly?0:$('pWidth')?val('pWidth'):0,span=full?w.length:round?width:val('pSpan');
  const angle=$('orient')?.value;
  // Horizontal and vertical are axes. Orient the run towards the chosen side of the wall.
  let rotation=full||!angle||angle==='wall'?0:angle==='across'?90:angle==='existing'?(original?.rotation??sizes?.rotation??0):((Number(angle)-w.angle)*side%180+180)%180;
  if(placement.reverse&&!full)rotation+=rotation>0?-180:180;
  const t=rotation*Math.PI/180,hit=projectPoint(w,anchor);
  let run=Math.round(hit.run-(span*Math.cos(t)-width*Math.sin(t))/2);
  let clear=Math.round(hit.offset*side-(span*Math.sin(t)+width*Math.cos(t))/2);
  if(!original?.mitres||original.fitWall||rotation)
    run=Math.max(0,Math.min(run,rotation?w.length:w.length-span));
  clear=Math.max(0,clear);
  if(!pointer&&placement.aligned){
    run=placement.aligned.run;
    clear=placement.aligned.gap;
  }
  let offset=full?0:($('pos').value?val('pos'):run);
  if(gap){
    if(placement.driver){
      try{
        const typed=measuredGap($(placement.driver));
        offset=placement.driver==='nearGap'?typed:w.length-span-typed;
      }catch(err){lastValid=null;$('placeError').textContent=err.message;$('place').querySelector('[type=submit]').disabled=true;draw();return;}
    }
    if(placement.driver!=='nearGap')put($('nearGap'),offset);
    if(placement.driver!=='farGap')put($('farGap'),w.length-offset-span);
  }
  const f={...original,...(sizes?.heightReading?{heightReading:sizes.heightReading}:{}),type:'feature',kind,wall:w.index,run:offset,span};
  saveTapeUnits(f,placement.tapeUnits);
  if(placement.sameSides&&width===span)f.sameSides=true;else delete f.sameSides;
  if(kind==='Column'&&round)f.shape='round';
  if(kind==='Ceiling')f.ceilingRole=$('placementCeilingRole').value;
  if(!gap)Object.assign(f,{width,rotation,gap:$('clear').value?val('clear'):clear,side});
  if(pointOnly)f.pointOnly=true;else delete f.pointOnly;
  if(!placement.moved)keepFixtureCentre(f,original);
  if(sizes?.approximate||placement.estimatedReference||placement.sketchedSize)f.approximate=true;
  if(placement.lengthTyped)delete f.sketched;
  f.fitWall=full;
  if(full){
    f.followFaces=true;
    delete f.mitres;
  }else{
    delete f.followFaces;
    if(placement.trimmed){
      const trimmed=placement.trimmed;
      if(trimmed.mitres)f.mitres=trimmed.mitres;else delete f.mitres;
      for(const k of ['outlets','sprinklers'])if(trimmed[k])f[k]=trimmed[k];
    }else if(original?.fitWall||(rotation&&rotation!==90))delete f.mitres;
  }
  if(placement.turned){
    delete f.tapeReading;
    if(!full)delete f.clearanceMeasured;
  }
  if(full)f.clearanceMeasured=Boolean($('clear').value && (placement.clearanceEntered || (!placement.moved && original?.clearanceMeasured)));
  if(kind==='Duct')f.section=roundDuct?'round':'rect';
  const inheritedOffsets=original?.positionSource==='measured offsets' && !placement.moved && original.wall===w.index &&
    (gap||!clearedPlanOffset());
  const typedOffsets=placement.startEntered && $('pos').value!=='' && placement.clearanceEntered && $('clear')?.value!=='';
  f.positionSource=full?'wall extent':inheritedOffsets||typedOffsets?'measured offsets':'placed on plan';
  if(gap && placement.driver){
    f.positionSource='measured offsets';
    f.anchorEnd=placement.driver==='farGap'?'end':'start';
    f.anchorDistance=measuredGap($(placement.driver));
  } else if(gap && !move && original?.anchorEnd && $('pos').value){
    if(original.anchorEnd==='end')f.run=w.length-span-original.anchorDistance;
  } else if(gap){
    delete f.anchorEnd;delete f.anchorDistance;
    f.positionSource=inheritedOffsets?'measured offsets':'placed on plan';
  }
  if(gap && !placement.driver && !original)f.positionSource='placed on plan';
  if(gap&&placement.moved&&!placement.driver){
    delete f.anchorEnd;delete f.anchorDistance;f.positionSource='placed on plan';
  }
  for(const [k] of inputLevels(kind))if($('p_'+k))f[k]=$('p_'+k).value?val('p_'+k):null;
  if(sizes?.vertical?.roomLevel)f.roomLevel=sizes.vertical.roomLevel;
  readFullHeight(f,'p_height');
  $('pos').disabled=full;if(!gap)$('pos').closest('label').hidden=full;if($('clear'))$('clear').disabled=false;
  if(kind==='Window'){
    if(placement.sillReference)f.sillReference=placement.sillReference;
    else delete f.sillReference;
    if($('windowPane').value==='plain')delete f.pane;else f.pane=$('windowPane').value;
  }
  if(f.openSide&&(offset!==0||span!==w.length||kind!=='Opening'))delete f.openSide;
  if(kind==='Door'){
    const destination=$('doorDestination').value.trim();
    if(destination)f.destination=destination;else delete f.destination;
    if($('doorSwing').value==='auto')delete f.swing;
    else f.swing=$('doorSwing').value;
  }
  if(roundDuct)f.depth=width;
  if(!$('p_localSlab')&&sizes?.vertical?.localSlab)f.localSlab=sizes.vertical.localSlab;
  useArea(f,null,original||sizes?.vertical);
  if(placement.areaOverride){
    Object.assign(f,placement.areaOverride);
    if(!f.slabArea)delete f.slabArea;
  }
  if(!('measuredHeight' in placement) && f.heightReading && f.heightReading.from!=='slab')f.drop=null;
  if(placement.pipeReference){
    const ref=placement.pipeReference;
    const label=$('p_drop').closest('label').firstChild;
    const title=heightDistance(ref.from,kind);
    if(englishText(label)!==title)label.textContent=title;
    const mm=toBottomMm(kind,ref.from,inputMm($('p_drop')),width);
    Object.assign(f,applyHeight(f,Number.isFinite(mm)?{...ref,mm}:null));
  }else if('measuredHeight' in placement){delete f.roomLevel;Object.assign(f,applyHeight(f,placement.measuredHeight));}
  if(pointer)delete placement.aligned;
  if(pointer&&!placement.driver&&!$('pos').value&&!$('clear')?.value){
    const adjusted=alignPointer(f,pointer,original);
    if(alignment.length){
      // Freeze the preview before editing any other field. The flags that
      // require a real tape offset stay unset until the user enters one.
      Object.assign(f,adjusted);
      placement.aligned={run:f.run,gap:f.gap??0};
      if(gap){put($('nearGap'),f.run);put($('farGap'),w.length-f.run-span);}
    }
  }
  if(!gap){
    $('pos').placeholder=Number.isFinite(f.run)?measure(f.run):'';
    $('clear').placeholder=Number.isFinite(f.gap)?measure(f.gap):'';
  }
  try{
    const walls=wallsFor(steps());
    const station=placement.station??(original?.fitWall&&!placement.moved?original.run+original.span/2:hit.run);
    let fitted=f;
    if(full)fitted=fitRunFaces(walls,f,station);
    else if(!placement.trimmed&&!placement.startEntered&&(!f.mitres||placement.moved&&!f.mitres.some(Boolean))){
      fitted=placeFixedRun(walls,f,station);
      if(fitted!==f){
        // A temporary length during typing must not become a measured
        // start offset for the next keystroke.
        put($('pos'),'');
        $('pos').placeholder=measure(fitted.run);
        fitted.positionSource='placed on plan';
      }
    }
    if(full)placement.station=fitted.run+fitted.span/2;
    if(kind==='WallCutout')checkCutout(fitted);
    if(kind==='Window'&&placement.sillReference)
      fitted.sill=windowSill(roomHeight(roomDetails(actions))?.mm,fitted.height,val('p_sill'));
    const others=features().filter(o=>o!==original);
    lastValid=addFeature(walls,others,fitted);
    if(lastValid.kind==='Column'&&lastValid.roomLevel==='full')
      syncRoomLevels(walls,others,roomDetails(actions),[lastValid]);
    if(full&&fitted!==f){
      put($('pSpan'),fitted.span);
      if(original&&placement.moved)placement.dirty=true;
    }
    $('placeError').textContent='';
  }catch(err){
    lastValid=null;
    $('placeError').textContent=Number.isFinite(span)&&(gap||Number.isFinite(width))?err.message:'';
  }
  const anchors=$('wallAnchors');
  anchors.hidden=!!rotation||full||!lastValid||pointOnly;
  updatePlacementDirections();
  if(!move&&!resizeDrag)rememberObject();
  draw();
}
function tapeCandidates(walls,objects,selected){
  return walls.map(w=>({...w,label:'W'+(w.index+1)})).concat(objects.filter(o=>o.kind==='WallFace'&&o!==selected).map(o=>{
    const [start,end]=footprint(walls[o.wall],o);
    return {start,end,rise:0,label:featureName(o),face:o};
  }));
}
function closestEdge(edges,p){
  return edges.reduce((best,edge)=>{
    const q=closestFacePoint(edge,p),d=distance(q,p);
    return !best||d<best.d?{edge,q,d}:best;
  },null);
}
function paintTape(scale){
  const drawDot=(p,colour)=>svg('circle',{cx:p.x,cy:p.y,r:5/scale,fill:colour,stroke:'white','stroke-width':2,'vector-effect':'non-scaling-stroke','pointer-events':'none'});
  if(tape.end){
    svg('line',{x1:tape.start.x,y1:tape.start.y,x2:tape.end.x,y2:tape.end.y,stroke:'#aa5929','stroke-width':3,'stroke-dasharray':'5 3','vector-effect':'non-scaling-stroke','pointer-events':'none'});drawDot(tape.end,'#aa5929');
  }
  drawDot(tape.start,'#157662');
}
function stopTape(){if(guideReturn?.tape)queueMicrotask(resumeGuide);tape=null;pickAnchor=null;pickMessage='';$('cancelPick').hidden=true;document.body.classList.remove('picking');}
$('tapeTool').onclick=()=>{
  const selected=activeObject();if(!selected)return;
  const original=placement?placement.original:selected;
  const walls=wallsFor(steps()),host=walls[selected.wall];
  const profile=obstacleClearances(walls,features(),selected,original).profile;
  tape={selected,original};
  choosePoint('Tap the object edge where your tape starts.',p=>{
    if(!p){stopTape();return;}
    const {points,center,radius}=profile;
    if(center){
      const d=distance(p,center);
      if(radius&&d<1e-6){pickMessage='Tap the rim to choose the tape start.';draw();return false;}
      tape.start=radius?{x:center.x+(p.x-center.x)*radius/d,y:center.y+(p.y-center.y)*radius/d}:center;
    }else{
      const edges=profile.edges??points.map((start,i)=>({start,end:points[(i+1)%points.length]}));
      tape.start=closestEdge(edges,p).q;
    }
    if(gapTypes.has(selected.kind))tape.start=points.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b);
    if(distance(tape.start,p)*planScale()>30){tape.start=null;pickMessage='Tap closer to the object edge.';draw();return false;}
    choosePoint('Tap the wall face at the other end of your tape.',pt=>{
      if(!pt){stopTape();return;}
      const chosen=closestEdge(tapeCandidates(walls,features(),original),pt);
      if(!chosen||chosen.d*planScale()>30){pickMessage='Tap closer to a wall face.';draw();return false;}
      const edge=chosen.edge;
      const q=closestFacePoint(edge,tape.start);
      tape.end=q;tape.edge=edge;
      let len=distance(tape.start,q);
      let u=len?{x:(tape.start.x-q.x)/len,y:(tape.start.y-q.y)/len}:null;
      if(!u){const d=distance(edge.start,edge.end);u={x:(edge.start.y-edge.end.y)/d,y:(edge.end.x-edge.start.x)/d};
        const centre=profile.points.reduce((c,p)=>({x:c.x+p.x/profile.points.length,y:c.y+p.y/profile.points.length}),{x:0,y:0});
        if((centre.x-q.x)*u.x+(centre.y-q.y)*u.y<0)u={x:-u.x,y:-u.y};
      }
      tape.unit=u;tape.mm=len;
      $('gapTitle').textContent='Edge to '+edge.label;
      $('gapReference').textContent='Green dot on '+featureName(selected)+' to the highlighted point on '+edge.label+'.'+(selected.route?' Applying moves the connected route.':'');
      put($('gapMm'),len);$('gapError').textContent='';
      draw();$('gapObject').hidden=true;$('flushGap').hidden=true;$('gapSheet').showModal();$('gapMm').focus();$('gapMm').select();
    });
  });
};
function applyTape(mm){
  const {selected:f,original,start,end,edge,unit,mm:before}=tape;
  // The tape tool can commit the current draft without going through Save.
  const issue=placement&&placementIssue();
  if(issue)throw Error(issue);
  requireSiteMeasurements(f,roomDetails(actions).slab,features());
  const walls=wallsFor(steps()),w=walls[f.wall];
  let dx=(mm-before)*unit.x,dy=(mm-before)*unit.y;
  if(gapTypes.has(f.kind)||f.fitWall){
    // Constrained objects may only slide along their wall (openings) or across it (full spans).
    const a=(w.angle+(f.fitWall?90:0))*Math.PI/180,ux=Math.cos(a),uy=Math.sin(a);
    const dot=ux*unit.x+uy*unit.y;
    if(Math.abs(mm-before)>1e-7&&Math.abs(dot)<1e-8)throw Error('Choose an end wall for an opening, or a side wall for a full run.');
    const step=Math.abs(dot)<1e-8?0:(mm-before)/dot;dx=ux*step;dy=uy*step;
  }
  const newPoint={x:start.x+dx,y:start.y+dy},wallPoint=closestFacePoint(edge,newPoint);
  if(Math.abs(distance(newPoint,wallPoint)-mm)>0.02)throw Error('The tape would pass the end of this face. Choose another face.');
  let root=f;
  while(root.route?.parent)root=features().find(o=>o.uid===root.route.parent);
  let shifted=fitBeamToWalls(walls,shiftFootprint(root,w,dx,dy));
  const reading={mm,wall:edge.index??null,face:edge.face?objectId(edge.face):null,from:toOffsets(w,newPoint),to:toOffsets(w,wallPoint)};
  if(root.route)shifted.positionSource='placed on plan';
  if(root===f)shifted={...shifted,tapeReading:reading,...(f.fitWall?{clearanceMeasured:true}:{})};
  let next=replaceObject(root===f?original:root,shifted);
  if(root!==f)next=next.map(a=>a===original?{...a,tapeReading:reading}:a);
  const idx=original?next.findIndex((a,i)=>actions[i]===original):next.length-1;
  const updated=rebuildActions(next);
  confirmPipeHeights([updated[idx]]);
  checkpoint(structuredClone(actions));actions=updated;
  resetPlacement();stopTape();inspected=actions[idx];persist();
}
$('gapSheet').addEventListener('close',()=>{if(tape){stopTape();draw();}});

// A fitted run has one free measurement, perpendicular to its host wall.
// A preview alone does not confirm an offset.
function wallGapOnly(f){
  return f?.fitWall&&runKinds.has(f.kind)&&!f.rotation&&!f.outline&&!f.route&&Number.isFinite(f.gap)&&f.gap>=0;
}
function wallQuestion(f){
  const w='W'+(f.wall+1);
  return document.documentElement.lang==='hi'
    ?f.gap===0?w+' से सटा है?':w+' से दूरी '+measure(f.gap)+' है?'
    :f.gap===0?'Touching wall '+w+'?':'Gap from '+w+' is '+measure(f.gap)+'?';
}
function savePosition(f,next){
  if(placement||!actions.includes(f))throw Error('Select the object again.');
  const updated=replaceObject(f,next);
  checkpoint(structuredClone(actions));actions=updated;inspected=next;persist();
}
function applyHostDistance(f,gap){
  const walls=wallsFor(steps()),objects=features();
  if(!wallGapOnly(f))throw Error('Select the object again.');
  if(placement&&lastValid!==f)throw Error('Select the object again.');
  const direct=placement&&!changedPlacement()&&wallGapOnly(placement.original);
  if(direct)f=placement.original;
  const moved=gap!==f.gap;
  const next={...f,gap,clearanceMeasured:true,positionSource:'wall extent'};
  if(moved){
    delete next.tapeReading;
    Object.assign(next,fitBeamToWalls(walls,next));
    const others=objects.filter(o=>o!==(placement?.original??f));
    addFeature(walls,others,next);
    if(obstacleClearances(walls,others,next).fit?.outside)throw Error('This gap would move the object outside the room.');
  }
  if(direct)resetPlacement();
  if(placement){
    put($('clear'),gap);$('clear').dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  savePosition(f,next);
}
function openHostDistance(f){
  const dialog=$('wallDistance'),input=$('wallDistanceValue'),wall='W'+(f.wall+1);
  $('wallDistanceTitle').textContent=featureName(f)+' · '+wall;
  $('wallDistanceHint').textContent='Measure from the wall to the nearest edge.';
  $('wallDistanceLabel').textContent=measureLabel('Gap to wall (mm)');
  $('wallDistanceError').textContent='';
  put(input,f.gap);
  $('wallDistanceZero').onclick=()=>{put(input,0);$('wallDistanceForm').requestSubmit();};
  $('wallDistanceCancel').onclick=()=>dialog.close();
  $('wallDistanceForm').onsubmit=e=>{
    e.preventDefault();
    try{applyHostDistance(f,measuredGap(input));dialog.close();}
    catch(err){$('wallDistanceError').textContent=err.message;}
  };
  dialog.showModal();input.focus();input.select();
}
// A tap or drag sets the object's position. Mirror the final fitted geometry,
// without locking it as a manual override or rounding it back into the model.
function offsetPlacement(){
  const f=lastValid;
  return placement&&!placement.gap&&f&&!f.outline&&!f.ends&&!f.route?f:null;
}
function clearedPlanOffset(){
  if(placement.clearanceEntered&&!$('clear').value.trim())return 'clear';
  if($('mode')?.value!=='full'&&placement.startEntered&&!$('pos').value.trim())return 'pos';
}
function planPositionReady(){
  const f=offsetPlacement();
  if(!f||clearedPlanOffset())return false;
  return f.fitWall?wallGapOnly(f):Number.isFinite(f.run)&&Number.isFinite(f.gap);
}
function needsPosition(f){
  if(f.openSide)return false;
  if(f.fitWall)return !f.clearanceMeasured;
  return f.positionSource!=='measured offsets';
}
function showWallQuestion(f){
  const panel=$('positionHelp');panel.hidden=false;
  const confirm=choiceButton(f.gap===0?'Yes, no gap':'Yes, correct',()=>{
    try{applyHostDistance(f,f.gap);}catch(err){$('guideLevel').textContent=err.message;}
  });
  confirm.id='confirmWallGap';
  const change=choiceButton(f.gap===0?'Enter gap':'Change gap',()=>openHostDistance(f));change.id='changeWallGap';
  panel.append(words('strong',wallQuestion(f)),confirm,change);
}
let editingGap=null,inkGap=null;
$('gapSheet').addEventListener('close',()=>{inkGap=null;});
function openPlanDistance(f,side,neighbor){
  if(placement||tool||sketchKind||ink||pickingRun||!features().includes(f)||preferredMode==='pan')return;
  if(f.outline){inspected=f;draw();}
  else startPlacement(f.kind,origin,f);
  const button=$('guideValues').querySelector('button[data-side="'+side+'"]');
  if(!button)return;
  button.click();
  if(neighbor&&$('gapSheet').open&&!$('gapObject').hidden)$('gapObject').click();
}
$('guideValues').onclick=e=>{
  const button=e.target.closest('button[data-side]');
  const selected=activeObject(),original=placement?.original??inspected;
  if(!button||!selected)return;
  editingGap=button.dataset.side;
  const g=obstacleClearances(wallsFor(steps()),features(),selected,original).gaps.find(item=>item.side===editingGap);
  $('gapTitle').textContent=viewSide(editingGap,pose)+' gap';
  const target=nearestFace(wallsFor(steps()),features(),g,original);
  const toggle=$('gapObject');
  toggle.hidden=!target;
  toggle.setAttribute('aria-pressed','false');
  if(target){
    const title=featureName(target.object)+' #'+(target.index+1);
    toggle.textContent='From '+title+' · '+measure(target.mm);
    const wallLabel=featureName(selected)+' to '+(g.wall==null?'separate wall face':'wall W'+(g.wall+1));
    toggle.onclick=()=>{
      const use=toggle.getAttribute('aria-pressed')!=='true';
      toggle.setAttribute('aria-pressed',String(use));
      toggle.textContent=use?'From wall · '+measure(g.mm):'From '+title+' · '+measure(target.mm);
      $('gapReference').textContent=use?viewSide(editingGap,pose)+' edge to '+title+' · sets this position once.':wallLabel;
      $('flushGap').textContent=use?'Touch '+title:'Touch wall · zero gap';
      put($('gapMm'),use?target.mm:g.mm,narrowWorkspace.matches&&measureUnit==='mm'?1:8);$('gapMm').focus();$('gapMm').select();
    };
  }
  $('flushGap').textContent='Touch wall · zero gap';
  $('gapReference').textContent=featureName(selected)+' to '+(g.wall==null?'separate wall face':'wall W'+(g.wall+1))+
    (selected.route?' · Moves the connected route.':' · Opposite gap updates automatically.');
  $('flushGap').hidden=false;
  put($('gapMm'),g.mm,narrowWorkspace.matches&&measureUnit==='mm'?1:8);$('gapError').textContent='';
  $('gapSheet').showModal();$('gapMm').focus();$('gapMm').select();
};
$('flushGap').onclick=()=>{put($('gapMm'),0);$('gapForm').requestSubmit();};
$('cancelGap').onclick=()=>$('gapSheet').close();
$('gapForm').onsubmit=e=>{
  e.preventDefault();
  try{
    if(tape){applyTape(measuredGap($('gapMm')));$('gapSheet').close();return;}
    if(inkGap){applyInkGap(measuredGap($('gapMm')));$('gapSheet').close();return;}
    const walls=wallsFor(steps()),objects=features();
    const selected=activeObject(),original=placement?.original??inspected;
    const g=obstacleClearances(walls,objects,selected,original).gaps.find(o=>o.side===editingGap);
    const target=$('gapObject').getAttribute('aria-pressed')==='true'?nearestFace(walls,objects,g,original):null;
    const requested=measuredGap($('gapMm'));
    const mm=target?wallEquivalent(g,target,requested):requested;
    if(!placement){
      const index=objects.indexOf(selected);
      const changed=editSurveyGap(walls,objects,selected,editingGap,mm);
      if(target?.object.approximate)changed[index].approximate=true;
      let i=0;
      const updated=actions.map(o=>o.type==='feature'?changed[i++]:o);
      checkpoint(structuredClone(actions));actions=updated;inspected=changed[index];
      $('gapSheet').close();persist();return;
    }
    const next=setWallGap(walls,objects,lastValid,editingGap,mm,placement.original);
    if(target?.object.approximate)placement.estimatedReference=true;
    placement.dirty=true;
    const movement=gapMovement(next,placement.w,editingGap);
    placement.moved=true;
    put($('pos'),next.run);
    if(placement.gap){
      const fromStart=movement.run>0;
      placement.driver=fromStart?'nearGap':'farGap';
      const hostGap=fromStart?next.run:placement.w.length-next.span-next.run;
      $(placement.driver).value=Math.max(0,hostGap)+' mm';
    }else{
      put($('clear'),next.gap);
      if(lastValid.positionSource==='measured offsets')placement.startEntered=placement.clearanceEntered=true;
      else if(movement.across===0)placement.startEntered=true;
      else if(movement.run===0)placement.clearanceEntered=true;
      else {placement.startEntered=false;placement.clearanceEntered=false;}
    }
    refreshPlacement();$('gapSheet').close();
    const focusGap=$('guideValues').querySelector('[data-side="'+editingGap+'"]');
    focusGap?.focus({preventScroll:true});
  }catch(err){$('gapError').textContent=err.message;}
};
$('placeFields').oninput=e=>{
  placement.dirty=true;
  if(['pWidth','pSpan'].includes(e.target.id))placement.resizing=false;
  if(placement.sameSides&&e.target.id==='pWidth'){
    const mm=inputMm(e.target);
    put($('pSpan'),Number.isFinite(mm)?mm:null);
  }
  if(e.target.id==='pSpan')placement.sameSides=false;
  if(e.target.id==='mode'){
    if($('mode').value==='full'&&lastValid?.kind==='Beam'&&lastValid.rotation===90){
      $('mode').value='custom';
      return turnPlacement(true);
    }
    delete placement.trimmed;delete placement.station;
    if($('mode').value==='custom'&&lastValid){
      put($('pSpan'),lastValid.span);put($('pos'),Math.max(0,lastValid.run));put($('clear'),lastValid.gap);
    }
  }
  if(e.target.id==='p_localSlab')delete placement.areaOverride;
  if(e.target.id==='p_drop'&&!placement.pipeReference){placement.measuredHeight=$('p_drop').value?{from:'slab',mm:val('p_drop')}:null;}
  if(e.target.id==='p_underside'){
    // An independent check reading must never erase a typed slab drop.
    if($('p_drop')?.value)placement.measuredHeight={from:'slab',mm:val('p_drop')};
    else if((placement.measuredHeight??placement.original?.heightReading??sizes?.heightReading)?.from==='floor')
      placement.measuredHeight=$('p_underside').value?{from:'floor',mm:val('p_underside')}:null;
  }
  if(e.target.id==='pos')placement.startEntered=true;
  if(['pSpan','pWidth'].includes(e.target.id)&&placement.original?.sketched)placement.lengthTyped=true;
  if(e.target.id==='clear')placement.clearanceEntered=true;
  if(['nearGap','farGap'].includes(e.target.id))placement.driver=e.target.value.trim()?e.target.id:null;
  if(['mode','orient'].includes(e.target.id)){placement.reverse=false;delete placement.aligned;}
  if(['mode','orient'].includes(e.target.id)&&$('mode')?.value==='full' && $('orient') && ['0','90'].includes($('orient').value)){
    const axis=Number($('orient').value);
    const candidates=wallsFor(steps()).filter(w=>!w.rise && ((w.angle%180)+180)%180===axis);
    if(candidates.length){
      const pt=placement.anchor;
      placement.w=candidates.sort((a,b)=>distance(along(a,Math.max(0,Math.min(a.length,projectPoint(a,pt).run))),pt)-distance(along(b,Math.max(0,Math.min(b.length,projectPoint(b,pt).run))),pt))[0];
      if(!placement.sideLocked)placement.side=insideSide(placement.w,pt);
    }else{
      $('mode').value='custom';
    }
  }
  refreshPlacement();
};
function placementIssue(){
  if(!lastValid)return '';
  // Clearing the active reading must not fall back to a secondary check
  // or a value inherited from the original object.
  if(placement?.pipeReference&&!lastValid.heightReading)return 'Measure to the first edge of the pipe.';
  if(!placement?.pipeReference&&placement?.measuredHeight===null)return 'Enter the height from the floor or the drop from the slab.';
  try{requireSiteMeasurements(lastValid,roomDetails(actions).slab,features());}
  catch(err){return err.message;}
  return '';
}
$('place').onsubmit=e=>{
  e.preventDefault();if(!lastValid)return;
  const issue=placementIssue();
  if(issue){
    $('placeError').textContent=issue;
    $('guideLevel').textContent=issue;
    if(lastValid.kind==='Ceiling'&&!lastValid.ceilingRole)$('tapCeilingRole')?.focus();
    else if(fullHeightKinds.has(lastValid.kind))$('tap_p_height')?.focus();
    else if(placement.gap){
      const id=lastValid.height>0&&$('tap_p_sill')?'tap_p_sill':'tap_p_height';
      $(id)?.focus();
    }else if(lastValid.kind==='Duct'&&!(lastValid.depth>0))$('tap_p_depth')?.focus();
    else $('heightTool').click();
    return;
  }
  // Saving an opening explicitly confirms the two displayed corner gaps.
  // A preview alone must never count as a confirmed survey position.
  if(placement.gap&&needsPosition(lastValid)){
    const start=lastValid.run,end=placement.w.length-start-lastValid.span;
    if(!Number.isFinite(start+end)||Math.min(start,end)<-1e-6){
      $('guideLevel').textContent='Check the opening width and corner gaps.';
      return;
    }
    lastValid={...lastValid,anchorEnd:'start',anchorDistance:Math.max(0,start),positionSource:'measured offsets'};
  }
  // Save confirms the visible offsets, just as it confirms an opening's gaps.
  if(needsPosition(lastValid)&&planPositionReady()){
    lastValid=lastValid.fitWall?{...lastValid,clearanceMeasured:true,positionSource:'wall extent'}:
      {...lastValid,positionSource:'measured offsets'};
  }
  if(needsPosition(lastValid)){
    const id=(offsetPlacement()&&clearedPlanOffset())||(lastValid.fitWall||placement.startEntered?'clear':'pos');
    if(placement.original&&!placement.more){placement.more=true;draw();}
    const input=$('tap_'+id);
    input?.focus();input?.select();
    return;
  }
  try{confirmPipeHeights([lastValid]);}
  catch(err){$('guideLevel').textContent=err.message;$('heightTool').click();return;}
  checkpoint(structuredClone(actions));
  if(placement.original)actions[actions.indexOf(placement.original)]=lastValid;
  else actions.push(lastValid);
  const saved=lastValid,isNew=!placement.original;
  resetPlacement();inspected=saved;
  if(isNew)justSaved=saved;
  persist();
  if(narrowWorkspace.matches&&!unsaved)navigator.vibrate?.(12);
};
function flipPlacement(reverse){
  if(!placement||placement.gap)return;
  delete placement.aligned;
  if(reverse)placement.reverse=!placement.reverse;
  else {placement.side*=-1;placement.sideLocked=true;}
  placement.dirty=true;
  if(lastValid){
    if(!$('pos').value)put($('pos'),lastValid.run);
    if(!$('clear').value)put($('clear'),lastValid.gap);
  }
  refreshPlacement();
}
$('fitBeam').onclick=()=>{
  if(!placement||!$('mode'))return;
  $('mode').value='full';placement.dirty=true;refreshPlacement();
};
$('flipSide').onclick=()=>flipPlacement(false);
$('flipRun').onclick=()=>flipPlacement(true);
// The sheet disappears after Save. A second touch at the same point can
// otherwise select the newly exposed wall. Leave normal plan taps alone.
let savedTouch=null;
$('saveOnPlan').onclick=e=>{
  if(!lastValid)return;
  $('place').requestSubmit();
  if(!placement&&e.isTrusted&&e.detail)
    savedTouch={x:e.clientX,y:e.clientY,until:performance.now()+330};
};
document.addEventListener('pointerdown',e=>{
  if(!savedTouch)return;
  if(e.pointerType!=='touch'||performance.now()>savedTouch.until||
      Math.hypot(e.clientX-savedTouch.x,e.clientY-savedTouch.y)>22){
    savedTouch=null;return;
  }
  if(board.contains(e.target)){
    savedTouch.block=true;
    e.preventDefault();e.stopImmediatePropagation();
  }
},true);
// Chrome can still dispatch a native dblclick to the wall under the sheet.
for(const event of ['click','dblclick'])board.addEventListener(event,e=>{
  if(savedTouch?.block&&performance.now()<=savedTouch.until+150&&e.detail&&Math.hypot(e.clientX-savedTouch.x,e.clientY-savedTouch.y)<=22){
    e.preventDefault();e.stopImmediatePropagation();
  }
},true);
$('cancelOnPlan').onclick=()=>{resetPlacement();draw();board.focus({preventScroll:true});};
$('stopPlace').onclick=()=>{resetPlacement();draw();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!pickAnchor&&(tool||placement||pickingRun)){confirmChange(()=>{resetPlacement();draw();});}});
function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(planWorld.getScreenCTM().inverse());}
function clearWallPreview(){
  wallPreview?.remove();wallPreview=null;
}
function strokeAt(e){
  const pt=point(e),start=drag?.start??wallsFor(steps()).at(-1)?.end??origin;
  const isDrag=drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5;
  const from=isDrag?drag.a:start;
  const dx=pt.x-from.x,dy=pt.y-from.y,scale=planScale();
  const close=!$('closeRoom').hidden&&Math.min(distance(pt,origin),Math.hypot(start.x+dx,start.y+dy))*scale<=14;
  const style=sketching?$('sketchDirection').value:'auto';
  let {angle,snapped}=wallDirection(dx,dy,e.shiftKey||style==='straight');
  if(style==='tilt'&&!e.shiftKey){angle=(Math.atan2(dy,dx)*180/Math.PI+360)%360;snapped=false;}
  if(style==='auto'&&sketching&&!snapped){
    const straight=wallDirection(dx,dy,true);
    if(Math.abs((straight.angle-angle+540)%360-180)<15)({angle,snapped}=straight);
  }
  let parallel=null;
  if(!snapped&&style!=='tilt'&&$('smartSnap').checked&&!e.altKey){
    let best=3;
    for(const w of wallsFor(steps())){
      if(w.rise||w.approximate||w.angle%90===0)continue;
      const delta=((angle-w.angle)%180+270)%180-90;
      if(Math.abs(delta)>=best)continue;
      best=Math.abs(delta);parallel=w;
    }
    if(parallel)angle=(parallel.angle+Math.round((angle-parallel.angle)/180)*180+360)%360;
  }
  const rad=angle*Math.PI/180,projected=dx*Math.cos(rad)+dy*Math.sin(rad);
  const end=close?origin:{x:start.x+projected*Math.cos(rad),y:start.y+projected*Math.sin(rad)};
  return {start,end,angle,snapped,parallel,close,scale,length:distance(start,end)};
}
function paintStroke(e){
  const s=strokeAt(e);clearWallPreview();
  if(!s.close&&s.length*s.scale<6)return;
  wallPreview=svg('g',{'pointer-events':'none',class:'wall-preview'});
  function mark(tag,attrs,text){const el=document.createElementNS(board.namespaceURI,tag);
    for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v);
    if(text)el.textContent=text;if(tag==='text')orientText(el);wallPreview.append(el);}
  const colour=s.close?'#197158':'#a15626';
  mark('line',{x1:s.start.x,y1:s.start.y,x2:s.end.x,y2:s.end.y,stroke:colour,'stroke-width':2,'stroke-dasharray':'6 3','vector-effect':'non-scaling-stroke'});
  mark('circle',{cx:s.end.x,cy:s.end.y,r:(s.close?7:4)/s.scale,fill:'white',stroke:colour,'stroke-width':2,'vector-effect':'non-scaling-stroke'});
  const dir=s.snapped?directionName(s.angle):'Tilted '+Number(screenDirection(s.angle).toFixed(1))+'°';
  const label=s.close?'Close room · '+measure(s.length):(s.parallel?'Parallel to W'+(s.parallel.index+1):dir)+' · '+measure(s.length)+' sketch';
  mark('text',{x:(s.start.x+s.end.x)/2,y:(s.start.y+s.end.y)/2-9/s.scale,'text-anchor':'middle','font-size':13/s.scale,fill:colour,stroke:'white','stroke-width':4/s.scale,'paint-order':'stroke'},label);
}
function setDrawingMode(mode){
  if($('drawModes').querySelector('[data-mode="'+mode+'"]').disabled)return;
  if(placement)resetPlacement();
  preferredMode=mode;selectedWall=null;inspected=null;clearWallPreview();draw();board.focus({preventScroll:true});
}
$('drawModes').onclick=e=>{const btn=e.target.closest('[data-mode]');if(btn)setDrawingMode(btn.dataset.mode);};
function editSelectedWall(){
  const original=steps()[selectedWall];if(!original)return;
  const wall=wallsFor(steps())[selectedWall];
  wallForm(wall.angle,original,wall);
}
$('editWall').onclick=editSelectedWall;
function editWallLabel(index){
  if(sheet.open||pickAnchor||pickingRun||placement||tool||spacePan||board.dataset.mode==='pan')return;
  clearWallPreview();lastWallClick=null;selectedWall=index;
  editSelectedWall();
}
board.addEventListener('keydown',e=>{
  const label=e.target.closest('[data-edit-wall]');
  if(postPlan||!label||!['Enter',' '].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(!e.repeat)editWallLabel(Number(label.dataset.editWall));
});
board.addEventListener('dblclick',e=>{
  if(postPlan)return;
  if(headEdit||outletEdit||board.dataset.mode!=='select'||sheet.open||!e.target.closest('[data-wall]'))return;
  selectedWall=Number(e.target.closest('[data-wall]').dataset.wall);lastWallClick=null;editSelectedWall();
});
function stopDeskPan(){spacePan=false;board.classList.remove('space-pan');}

document.addEventListener('keyup',e=>{if(e.code==='Space')stopDeskPan();});
function commandNotice(message){
  const node=$('objectNotice');
  const parent=document.querySelector('dialog[open]')||document.body;
  if(node.parentNode!==parent)parent.append(node);
  node.textContent=message;node.hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>node.hidden=true,2600);
}
// Keep project geometry in memory only. A normal text copy supersedes it.
function syncPaste(){
  postPlan?.syncCommands?.();
  $('pasteObject').hidden=$('quickDelete').hidden||objectClip?.type!=='feature'||objectClip.room!==key;
}
function clearObjectClip(){
  if(!objectClip)return;
  objectClip=null;syncPaste();
}
for(const event of ['copy','cut'])document.addEventListener(event,clearObjectClip);
$('copyObject').onclick=()=>objectShortcut('copy');
$('pasteObject').onclick=()=>objectShortcut('paste');
function removeSelection(f){
  if(heightDependants(f).length||f.uid&&features().some(o=>o.route?.parent===f.uid))
    throw Error('Remove connected sections or height links first.');
  const updated=rebuildActions(actions.filter(o=>o!==f));
  checkpoint(structuredClone(actions));resetPlacement();actions=updated;persist();
}
function insertFeature({value,restore,slot,afterCut}){
  if(!visibleLayer(value.kind))throw Error('Show this layer before pasting.');
  // Existing overlaps were measured on site. Reinstating them is safe only
  // with the same surroundings. Never move a cut item to a guessed position.
  if(restore&&afterCut!==JSON.stringify(actions))
    throw Error('The room changed after Cut. Undo the changes to restore the object.');
  const objects=features();
  const f=pasteFeature(wallsFor(steps()),objects,value,objectId({}),restore);
  if(!restore){requireSiteMeasurements(f,roomDetails(actions).slab,objects);confirmPipeHeights([f]);}
  assertHeightReference(f,null,objects);
  const index=restore?slot:actions.length;
  const next=actions.slice();
  next.splice(index,0,f);
  const updated=rebuildActions(next);
  checkpoint(structuredClone(actions));resetPlacement();
  actions=updated;inspected=actions[index];persist();
}
async function openPanelSelection(dialog,item,command){
  const room=key,original=actions,unit=item.panel.unit;
  dialog.close();
  const [{sameSelection}]=await Promise.all([import('./placement.js'),$('planNow').onclick()]);
  if(key!==room||original!==actions||!postPlan||document.querySelector('dialog[open]'))return;
  const index=postPlan.units?.findIndex(u=>sameSelection([unit],[u]));
  if(!(index>=0)||postPlan.mode==='approved'){
    commandNotice('Check the saved layout before editing.');
    return;
  }
  postPlan.selectTarget();
  postPlan.focusUnit(index);
  objectShortcut(command);
}
function objectShortcut(command,e){
  if(!command||postPlan?.measure)return false;
  const modal=document.querySelector('dialog[open]'),in3d=modal===$('preview3d');
  if(modal&&!in3d||printView||drag||move||panStart||resizeDrag||ink||pickAnchor||pickingRun||tool||sketchKind||spacePan||changedPlacement())return false;
  const item=in3d?modal.chosenObject:null;
  if(in3d&&(!item||!item.f&&!item.panel)||headPress||outletPress)return false;
  // A 3D site item belongs to the survey even if the preview was opened
  // from the layout tab. A saved layout must be loaded before editing it.
  if(item?.panel&&!postPlan){
    e?.preventDefault();
    if(!e?.repeat)openPanelSelection(modal,item,command);
    return true;
  }
  const state=item?.f?null:postPlan;
  if(state?.editing&&!in3d&&command==='delete'&&!state.productPress&&state.deleteDraftSelection){
    e?.preventDefault();
    if(!e?.repeat)state.deleteDraftSelection();
    return true;
  }
  if(state?.resizingArea)return false;
  if(state&&(state.mode==='approved'||state.press||state.markPress||state.productPress||state.alignment||state.editing||state.anchor||!state.frame))return false;
  if(state?.extending)return false;
  const mark=state?.marked&&!state.targetPortion;
  const paste=command==='paste',copy=command==='copy',cut=command==='cut';
  // Recommendations show starter measurements. Only the user's selection
  // can be cut or deleted, never the fallback index of a suggested layout.
  if(state&&!in3d&&!paste&&!state.hasTarget&&(cut||command==='delete'||state.deselected)){
    if(command==='delete')e?.preventDefault();
    return command==='delete';
  }
  const editor=headEdit||outletEdit;
  if(editor&&(in3d||editor.index<0))return false;
  const selected=in3d?item.f:editor?.host??placement?.original??inspected;
  const child=outletEdit||item?.outlet!=null?'outlets':headEdit?.pipe||item?.head!=null?'sprinklers':null;
  const fitting=child||(paste&&['outlets','sprinklers'].includes(objectClip?.type)?objectClip.type:null);
  const type=state?(mark?'area':'portion'):fitting||'feature';
  if(paste&&(!objectClip||objectClip.type!==type||objectClip.room!==key))return false;
  let index,value;
  if(state){
    if(in3d&&!item.panel)return false;
    if(mark){
      index=in3d?state.areaFor(item.panel.unit):state.marks.index;
      value=state.regions[index];
      if(!state.setMarks||state.picking&&!paste)return false;
    }else{
      index=in3d?Number(item.id.slice(1)):state.active;
      value=state.units?.[index];
      if(!state.insertPortion||in3d&&(!value||value.code!==item.panel.unit.code))return false;
    }
  }else{
    if((!paste||fitting)&&(!features().includes(selected)||selected.openSide||!visibleLayer(selected.kind)))return false;
    index=editor?.index??item?.outlet??item?.head;
    value=fitting?selected[fitting]?.[index]:selected;
  }
  if(!paste&&!value)return false;
  e?.preventDefault();
  if(e?.repeat)return true;
  try{
    if(!currentCopy())throw Error('This room changed in another tab. Reload it first.');
    const boundary=JSON.stringify(steps());
    if(paste&&objectClip.boundary!==boundary)throw Error('The walls changed. Copy the object again.');
    const clip=paste?objectClip:{type,room:key,boundary,value:structuredClone(value),restore:cut};
    if(mark&&!paste)clip.frames=structuredClone(state.units?.filter(u=>state.areaFor(u)===index)||[]);
    if(copy){
      objectClip=clip;syncPaste();
      commandNotice(mark?'Area copied. Paste in this room.':'Copied. Paste in this room.');
      return true;
    }
    const remove=cut||command==='delete';
    if(mark){
      if(!remove&&state.regions.length>=200)throw Error('This room already has 200 areas.');
      const next=state.regions.slice();
      let frames;
      if(remove)next.splice(index,1);
      else{
        const box=Array.from(copyPositions(clip.value,next,clip.restore)).find(b=>{
          if(markError(state.frame.room,next,-1,b))return false;
          if(!state.adjusted)return true;
          if(clip.frames.some(u=>u.family!==state.units[0].family||u.finish!==state.units[0].finish))
            throw Error('Choose the same design family before pasting.');
          frames=state.units.concat(clip.frames.map(u=>({...u,x:u.x-clip.value.x+b.x,y:u.y-clip.value.y+b.y})));
          return frames.length<=2000&&!state.checkAreas([...next,b],frames).issues.length;
        });
        if(!box)throw Error('No room for another area of this size.');
        next.push({...box});
      }
      state.setMarks(next,remove?Math.min(index,next.length-1):next.length-1,frames);
    }else if(state){
      if(remove){
        const next=state.units.filter((_,i)=>i!==index);
        if(state.marked&&!next.some(u=>state.areaFor(u)===state.areaFor(value))){
          // An empty marked area cannot be quoted. Keep the other frames at
          // their measured positions instead of rerunning the layout search.
          const regions=state.regions.filter((_,i)=>i!==state.areaFor(value));
          if(!regions.length){
            state.recordDesign();
            saveDesign({cleared:true});
            state.redo({mode:'marked',regions:[],billing:'',picking:true,active:0,marks:{index:0}},undefined,false);
          }else state.redo({regions,adjusted:next,marks:{index:0},active:0,billing:regions.length>1?state.billing:''});
        }else if(!next.length)state.redo({mode:'size',manual:[],active:0});
        else state.redo({[state.mode==='size'?'manual':'adjusted']:next,active:Math.min(index,next.length-1)});
      }else state.insertPortion(clip.value);
    }else if(fitting){
      const next=editFitting(wallsFor(steps()),selected,fitting,index,remove?null:clip.value,roomDetails(actions).slab);
      const updated=replaceObject(selected,next);
      if(headEdit)finishHead(false);
      if(outletEdit)leaveOutlet(false);
      checkpoint(structuredClone(actions));resetPlacement();actions=updated;inspected=next;persist();
      if(!remove){
        const i=next[fitting].length-1;
        if(fitting==='outlets')editOutlet(next,i);
        else editHead(next,i);
        (outletEdit||headEdit).justPasted=true;
      }
    }else{
      if(headEdit)finishHead(false);
      if(remove){
        if(cut)clip.slot=actions.indexOf(value);
        removeSelection(value);
        if(cut)clip.afterCut=JSON.stringify(actions);
      }else insertFeature(clip);
    }
    if(cut){objectClip=clip;syncPaste();}
    const restored=paste&&clip.restore&&type==='feature';
    if(paste){clip.restore=false;delete clip.afterCut;delete clip.slot;}
    if(in3d)modal.close();
    board.focus({preventScroll:true});
    commandNotice(remove?(cut?'Cut. Paste in this room.':'Deleted. Undo to restore.'):restored?'Restored at the original position.':'Copy added. Check its position.');
  }catch(err){commandNotice(err.message);}
  return true;
}
document.addEventListener('keydown',e=>{
  if(postPlan&&!document.querySelector('dialog[open]')){
    const textEntry=e.target.closest('input,textarea,select,[contenteditable="true"]');
    if(!textEntry&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&e.key.toLowerCase()==='m'){
      e.preventDefault();$('planMeasure').click();return;
    }
    if(postPlan.measure){
      if(e.key==='Escape'){e.preventDefault();postPlan.measure.close();}
      else if(!textEntry&&(['Delete','Backspace'].includes(e.key)||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'))){
        e.preventDefault();postPlan.measure.undo();
      }
      return;
    }
  }
  const command=objectCommand(e,window.getSelection()?.isCollapsed===false);
  if(objectShortcut(command,e))return;
  // Some devices don't emit a clipboard event when copying from an input.
  if(!command&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&['c','x'].includes(e.key.toLowerCase())&&
      (e.target.isContentEditable||e.target.closest('input,textarea,[role="textbox"]')))clearObjectClip();
  if((e.metaKey||e.ctrlKey)&&['z','y'].includes(e.key.toLowerCase()))$('objectNotice').hidden=true;
  if((headEdit||outletEdit)&&!document.querySelector('dialog[open]')&&e.key==='Escape'){
    e.preventDefault();
    if(headEdit)finishHead(false);
    else leaveOutlet(false);
    return;
  }
  if(postPlan&&!document.querySelector('dialog[open]')){
    if(e.key.toLowerCase()==='r'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&
      !e.target.closest('input,textarea,select,[contenteditable="true"]')&&!postPlan.alignment&&
      !postPlan.productPress&&!postPlan.markPress&&!postPlan.picking&&postPlan.rotateFrame){
      e.preventDefault();postPlan.rotateFrame();return;
    }
    if(e.key==='Escape'){
      if(postPlan.alignment)postPlan.alignment.close();
      else if(postPlan.markPress)postPlan.cancelMark();
      else if(postPlan.resizingArea)postPlan.cancelResize();
      else if(postPlan.editing)postPlan.backFromDraft();
      else if(postPlan.adding&&postPlan.cancelAdd)postPlan.cancelAdd();
      else if(postPlan.stopPicking)postPlan.stopPicking();
      else $('closePlan').click();
    }
    if(e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if(postPlan.alignment)return;
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
      e.preventDefault();
      postPlan.travel?.(e.shiftKey||e.key.toLowerCase()==='y');
    }
    if(e.code==='Space'&&board.matches(':hover')&&!e.target.closest('button')){
      e.preventDefault();spacePan=true;board.style.cursor='grab';
    }
    return;
  }
  if(ink&&!document.querySelector('dialog[open]')){
    if(e.key==='Escape'){e.preventDefault();ink.settingStart?resetInkStart():ink.edit?cancelInkEntry():cancelInk();}
    else if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())&&!e.target.closest('input,textarea,select,[contenteditable="true"]')){
      e.preventDefault();travelInk(e.shiftKey||e.key.toLowerCase()==='y');return;
    }
    // A repeated Enter after confirming a length must never finish the route.
    else if(e.key==='Enter'&&board.contains(document.activeElement))e.preventDefault();
    if(e.code!=='Space'||e.target.closest('input,button'))return;
  }
  if(document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
  const keyName=e.key.toLowerCase(),shortcut=e.ctrlKey||e.metaKey;
  if(shortcut&&!e.altKey&&(keyName==='z'||(e.ctrlKey&&keyName==='y'))){
    if(headEdit||outletEdit){
      e.preventDefault();
      const editor=headEdit||outletEdit,forward=keyName==='y'||e.shiftKey;
      if(editor.justPasted&&!forward&&!editor.history.past.length&&!headPress&&!outletPress){
        if(headEdit)finishHead(false);
        else leaveOutlet(false);
        travelSurvey(false);
      }else travelFitting(forward);
      return;
    }
    const btn=$(keyName==='y'||e.shiftKey?'redo':'undo');
    if(!btn.disabled){e.preventDefault();btn.click();}return;
  }
  if(headEdit||outletEdit||shortcut||e.altKey||!desktopPointer.matches)return;
  if(e.code==='Space'&&(board.contains(document.activeElement)||board.matches(':hover'))&&!drag){
    e.preventDefault();spacePan=true;board.classList.add('space-pan');clearWallPreview();return;
  }
  if(e.repeat)return;
  if(keyName==='escape'&&!drag&&!placement&&!tool&&!pickingRun&&!pickAnchor){setDrawingMode('select');return;}
  if(keyName==='escape'&&drag){drag=null;clearWallPreview();draw();return;}
  if(e.key==='Enter'&&placement&&lastValid&&board.contains(document.activeElement)){e.preventDefault();$('place').requestSubmit();return;}
  if(pickAnchor||tool||pickingRun||changedPlacement()||drag)return;
  const mode={v:'select',w:'wall',h:'pan'}[keyName];if(mode){e.preventDefault();setDrawingMode(mode);}
});
let pendingPick=null;
board.addEventListener('click',e=>{
  if(postPlan)return;
  const label=e.target.closest('[data-edit-wall]');
  if(label&&e.detail===0){editWallLabel(Number(label.dataset.editWall));return;}
  if(!pendingPick)return;
  const hit=pendingPick;pendingPick=null;
  if(pickAnchor!==hit.handler)return;
  e.preventDefault();hit.handler(hit.pt,hit.id);
});
// Postpone touch actions until release or deliberate drag. A second
// finger can now pan/zoom even when a tool, gap label or object is active.
const touches=new Map();
let pinch=null,firstTouch=null;
function touchSpan(){
  const [a,b]=touches.values();
  return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
    distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
}
function endResize(cancel){
  const previous=resizeDrag;
  resizeDrag=null;
  if(!previous||!placement)return;
  if(cancel||previous.invalid||!lastValid){
    placement=previous.state;
    if(previous.mode)$('mode').value=previous.mode;
    for(const [id,mm] of previous.inputs)put($(id),mm);
    refreshPlacement();
  }
  rememberObject();
}
function dragSizeTo(e){
  if(resizeDrag.end){resizeRunEnd(e);return;}
  const {pt,feature:f}=resizeDrag,p=point(e);
  if(!resizeDrag.started&&distance(pt,p)*planScale()<2)return;
  resizeDrag.started=true;
  const dims=dragDimensions(placement.w,f,p.x-pt.x,p.y-pt.y);
  resizeDrag.invalid=!dims;
  if(!dims){
    $('guideLevel').textContent='Corner crossed the opposite edge. Release to restore the original size.';
    return;
  }
  if($('pWidth'))put($('pWidth'),dims.width);
  if($('pSpan'))put($('pSpan'),dims.span);
  placement.driver=null;
  placement.dirty=true;placement.sketchedSize=true;
  put($('pos'),f.run);
  if($('clear'))put($('clear'),f.gap);
  refreshPlacement();
}
function showDragLens(e){
  if(e.pointerType!=='touch'||pinch||!(resizeDrag||move||ink?.press||pickingRun?.press||drag&&!drag.tapOnly))return;
  const lens=$('dragLens'),rect=board.getBoundingClientRect();
  const x=e.clientX-rect.left,y=e.clientY-rect.top;
  // Reuse the live vector board. Zoom and pan are already in its viewBox.
  const use=lens.querySelector('use');
  if(!use.hasAttribute('href'))use.setAttribute('href','#board');
  use.setAttribute('width',rect.width);use.setAttribute('height',rect.height);
  lens.querySelector('svg').setAttribute('viewBox',[x-29,y-29,58,58].join(' '));
  lens.style.left=Math.max(6,Math.min(innerWidth-122,e.clientX-58))+'px';
  lens.style.top=(e.clientY>165?e.clientY-154:e.clientY+40)+'px';
  lens.hidden=false;
}
function hideLens(){
  $('dragLens').hidden=true;
  $('dragLens').querySelector('use').removeAttribute('href');
}
board.addEventListener('pointermove',showDragLens);
for(const type of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(type,hideLens);
board.onpointerdown=e=>{
  endGesture();
  if(queuedMove)flushMove();
  if(e.pointerType!=='touch'){if(e.isPrimary)beginPress(e);return;}
  // Suppress the synthetic mouse press before it steals focus from a
  // measurement editor opened on release.
  if(!pickAnchor)e.preventDefault();
  board.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,e);
  if(touches.size===1&&!pinch){firstTouch=e;return;}
  postPlan?.alignment?.cancel();
  postPlan?.cancelMark?.();
  postPlan?.cancelProduct?.();
  if(postPlan?.press){postPlan.press=postPlan.hover=null;paintAreas();}
  firstTouch=null;headPress=null;outletPress=null;pendingPick=null;drag=null;panStart=null;sketchPress=null;clearWallPreview();
  endResize(true);hideLens();
  cancelRunPress();
  if(ink){ink.press=null;ink.hover=null;paintInk();}
  if(move){move=null;rememberObject();}
  clearWallPreview();
  if(touches.size===2)anchorPinch();
};
function anchorPinch(){
  pinch={...touchSpan(),zoom,pan:{...pan},scale:planScale(),rect:board.getBoundingClientRect()};
}
// A short movement on a fitted plan may span hundreds of millimetres.
function touchDragDistance(start){
  // Only tighten the threshold for moving an existing selected shape.
  // Keep the normal tap tolerance on labels, handles and sketch tools.
  const target=start.target.closest('[data-object]')?.dataset.object;
  const selected=placement&&(target==='draft'||(placement.original&&features()[Number(target)]===placement.original));
  return selected&&!placement.resizing&&!start.target.closest('[data-gap],[data-run-end]')?4:6;
}
function finishTouch(e,cancel){
  if(!touches.delete(e.pointerId))return false;
  const tap=firstTouch;firstTouch=null;
  if(pinch){
    if(!touches.size)pinch=null;
    else if(touches.size===2)anchorPinch();
    return true;
  }
  if(tap&&!cancel){
    const threshold=touchDragDistance(tap);
    beginPress(tap);
    // Some touch screens only deliver the final position on release.
    if(move?.id===e.pointerId&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>=threshold)handleMove(e);
  }
  return false;
}
function spanGesture(e,r){
  const press=r.press,end=point(e);
  if(!press||press.id!==e.pointerId)return end;
  const dx=e.clientX-press.x,dy=e.clientY-press.y;
  if(Math.hypot(dx,dy)<10)return end;
  $('beamAxis').value=Math.abs(dy)>Math.abs(dx)?'y':'x';
  return {x:(press.pt.x+end.x)/2,y:(press.pt.y+end.y)/2};
}
function wallSnapDistance(e){
  return $('smartSnap').checked&&!e.altKey?(e.pointerType==='touch'?16:9)/planScale():0;
}
function cancelRunPress(){
  const r=pickingRun;
  if(!r?.press)return;
  if(r.press.first)r.start=null;
  r.press=null;r.preview=null;r.message='';draw();
}
function updateRunEnds(e,r,release){
  const walls=wallsFor(steps()),w=walls[r.wall],end=point(e);
  if(!w||distance(r.start,end)<1){r.preview=null;r.message='';draw();return;}
  if(r.diagonal){pickEdgePipe(e,r,w,end,release);return;}
  const {a,b,attached,contacts}=snapSiteRun(walls,snapTargets(),r.kind,r.start,end,r.width,wallSnapDistance(e));
  const offsets=p=>{
    const local=toOffsets(w,p);
    // Discard trig noise without rounding a measured wall length.
    for(const k of ['x','y'])if(Math.abs(local[k])<1e-7)local[k]=0;
    return local;
  };
  const first=offsets(a),last=offsets(b);
  const vertical=inheritServiceHeight({kind:r.kind,...r.vertical},contacts);
  const info={...r,vertical,attached,contacts,approximate:r.approximate||contacts.some(o=>o.approximate)};
  r.preview=runFeature(info,first,last);
  r.message=[...attached.map(i=>'W'+(i+1)),...contacts.map(featureName),liveMeasure(distance(a,b))].join(' · ');
  if(!release){draw();return;}
  const axis=attached.length===2&&savedBeamAxis(walls,r.preview);
  runForm({...info,between:!!axis,axis},first,last);
}
function pickedSpan(e,width,p){
  const walls=wallsFor(steps()),vertical=$('beamAxis').value==='y';
  if($('smartSnap').checked&&!e.altKey){
    const tolerance=Math.min(80,(e.pointerType==='touch'?10:6)/planScale());
    const sides=vertical?['Left','Right']:['Top','Bottom'],axis=vertical?'x':'y';
    const edges=faceGuides(walls,{points:[p],center:p,radius:0})
      .filter(g=>g.end&&sides.includes(g.side)&&Math.abs(g.mm-width/2)<=tolerance)
      .sort((a,b)=>Math.abs(a.mm-width/2)-Math.abs(b.mm-width/2));
    for(const g of edges){
      const at=g.end[axis]+(g.side===sides[0]?1:-1)*width/2;
      try{return spanAt({x:p.x,y:p.y,[axis]:at});}
      catch{/* Try the original pointer when a step prevents alignment. */}
    }
    const near=adjacentSpan(walls,snapTargets(),pickingRun.kind,p,width,vertical,tolerance);
    if(near)return near;
  }
  return spanAt(p);
  function spanAt(pt){
    try{return beamSpan(walls,pt,width,vertical);}
    catch(err){
      const refs=walls.filter(w=>!w.rise&&Math.abs(Math.sin((w.angle-(vertical?90:0))*Math.PI/180))<1e-7)
        .map(w=>({w,...projectPoint(w,pt)})).sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset));
      for(const {w,offset,run} of refs){
        const side=insideSide(w,pt,e);
        if(offset*side<0)continue;
        try{
          const auto=fitRunFaces(walls,{type:'feature',kind:pickingRun.kind,wall:w.index,width,side,
            gap:Math.max(0,Math.round(Math.abs(offset)-width/2)),run:0,span:w.length,fitWall:true,followFaces:true},run);
          if(!auto.mitres)continue;
          const frame=straightFrame(walls,auto);
          return {auto,w,a:frame.at(0,width/2),b:frame.at(frame.L,width/2)};
        }catch{/* Another parallel reference may cover this part of the room. */}
      }
      throw err;
    }
  }
}
function beginPress(e){
  if(postPlan){
    if(e.button!==0&&e.button!==1)return;
    board.focus({preventScroll:true});
    if(e.pointerType!=='touch'){e.preventDefault();board.setPointerCapture(e.pointerId);}
    if(postPlan.measure){
      panStart={id:e.pointerId,x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale(),measuring:true};
      return;
    }
    // A touch near an SVG button can be retargeted by the browser.
    // Resolve the original contact before stealing a placement or + drag.
    const target=e.pointerType==='touch'?document.elementFromPoint(e.clientX,e.clientY):e.target;
    const gap=target?.closest('[data-edit-product-gap]');
    if(gap&&!spacePan&&e.button===0){
      panStart={x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale(),id:e.pointerId,gap,plan:postPlan};
      return;
    }
    if(postPlan.alignment){
      if(e.button===0&&!spacePan&&postPlan.alignment.start(postPlan.frame.local(point(e)),e))return;
      panStart={x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale(),id:e.pointerId};
      return;
    }
    if(!spacePan&&e.button===0){
      if(postPlan.resizingArea){postPlan.startMark(e);return;}
      if(postPlan.adjusted&&!postPlan.editing&&postPlan.startMark?.(e))return;
      if(postPlan.startProduct?.(postPlan.frame.local(point(e)),e.pointerId))return;
      if(postPlan.startMark?.(e))return;
    }
    if(postPlan.picking&&e.button===0&&!spacePan){
      if(postPlan.findingArea)return;
      postPlan.press={a:areaPoint(e),id:e.pointerId,x:e.clientX,y:e.clientY};
      paintAreas();
    }else panStart={x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale(),id:e.pointerId};
    return;
  }
  // Chrome can redirect a touch on an opening to the nearby focusable
  // dimension. Prefer the actual plan shape underneath the finger.
  let hitTarget=e.target;
  if(e.pointerType==='touch'&&hitTarget.closest('[data-edit-wall],[data-wall]')){
    const precise=document.elementFromPoint(e.clientX,e.clientY);
    if(precise?.closest('#board [data-object],#board [data-run-end]'))hitTarget=precise;
  }
  if(e.button===0&&(pressHead(e)||pressOutlet(e))){board.focus({preventScroll:true});return;}
  const mouse=e.pointerType!=='touch';
  if(mouse&&(e.button===1||e.button===0&&(spacePan||board.dataset.mode==='pan'))){
    e.preventDefault();clearWallPreview();panStart={x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale(),id:e.pointerId};
    board.classList.add('panning');board.setPointerCapture(e.pointerId);return;
  }
  if(e.button!==0)return;
  board.focus({preventScroll:true});clearWallPreview();
  if(ink){
    if(mouse)board.setPointerCapture(e.pointerId);
    ink.press={id:e.pointerId,pt:point(e),index:hitTarget.closest('[data-leg]')?.dataset.leg};
    return;
  }
  if(pickAnchor){pendingPick={handler:pickAnchor,pt:point(e),id:hitTarget.closest('[data-object]')?.dataset.object};return;}
  pendingPick=null;
  if(sketchKind){
    sketchPress={pt:point(e),id:e.pointerId,kind:sketchKind,
      existing:features()[Number(hitTarget.closest('[data-object]')?.dataset.object)]};
    if(mouse)board.setPointerCapture(e.pointerId);
    return;
  }
  const pin=hitTarget.closest('[data-pin]');
  if(pin&&!tool&&!placement&&!pickingRun){editMark(Number(pin.dataset.pin));return;}
  const handle=hitTarget.closest('[data-run-end]');
  if(handle&&placement&&lastValid){
    resizeDrag={id:e.pointerId,pt:point(e),feature:lastValid,end:handle.dataset.runEnd,
      inverse:planWorld.getScreenCTM().inverse(),state:{...placement},mode:$('mode').value,
      inputs:['pSpan','pos','clear'].map(id=>[id,$(id).value?val(id):null])};
    if(mouse)board.setPointerCapture(e.pointerId);
    return;
  }
  if(placement?.resizing&&lastValid&&!canTrim(lastValid)){
    resizeDrag={pt:point(e),id:e.pointerId,feature:lastValid,state:{...placement},
      inputs:['pSpan','pWidth','pos','clear'].filter(id=>$(id)).map(id=>[id,$(id).value?val(id):null])};
    if(mouse)board.setPointerCapture(e.pointerId);
    return;
  }
  if(hitTarget.openReading){
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,tapOnly:true,reading:hitTarget.openReading};
    if(mouse)board.setPointerCapture(e.pointerId);
    return;
  }
  if(e.target.dataset.gap){
    const side=e.target.dataset.gap;
    const reading=()=>$('guideValues').querySelector('[data-side='+side+']')?.click();
    if(mouse)reading();
    else drag={id:e.pointerId,x:e.clientX,y:e.clientY,tapOnly:true,reading};
    return;
  }
  // Opening the mobile controls changes the canvas height and position.
  // Use the pointer-down transform for the entire drag, including its first frame.
  const dragTransform=planWorld.getScreenCTM().inverse();
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(dragTransform);
  if(pickingRun){
    const r=pickingRun;
    if(r.between){
      r.press={id:e.pointerId,x:e.clientX,y:e.clientY,pt};
      if(mouse)board.setPointerCapture(e.pointerId);
      return;
    }
    const first=!r.start;
    if(first){
      const w=nearestWall(pt);
      if(!w)return;
      r.start=pt;r.wall=w.index;if(r.diagonal)r.message='';
    }
    r.press={id:e.pointerId,first,x:e.clientX,y:e.clientY};
    if(mouse)board.setPointerCapture(e.pointerId);
    draw();return;
  }
  if(hitTarget.closest('text[data-route-label]')){
    const under=document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.matches('#board path[data-object]'));
    if(under)hitTarget=under;
  }
  const clickedObject=hitTarget.closest('[data-object]')?.dataset.object;
  const canMove=tool||!placement||clickedObject==='draft'||(placement.original&&features()[Number(clickedObject)]===placement.original);
  if(placement&&!canMove&&changedPlacement()&&!mouse&&clickedObject==null){
    panStart={id:e.pointerId,x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale()};return;
  }
  if(placement&&!canMove){
    if(changedPlacement()){
      $('modeHint').textContent='Save this object or cancel before selecting another.';return;
    }
    resetPlacement();draw();
  }
  if(tool)startPlacement(tool,pt,null,e);
  if(!placement && (!mouse||board.dataset.mode==='wall') && hitTarget.closest('[data-close]')){closeBoundary();return;}
  const objectId=hitTarget.closest('[data-object]')?.dataset.object;
  if(!placement && objectId!=null && !(mouse&&preferredMode==='wall'&&board.dataset.mode==='wall')){
    const f=features()[Number(objectId)];
    const measured=f?.route&&measuredPath(features(),f,wallsFor(steps()));
    if(f?.route&&!measured&&hitTarget.closest('[data-route-label]')){openTappedFeature(f);return;}
    if(f?.outline||f?.kind==='WallFace'){
      inspected=f;draw();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,tapOnly:true,editFeature:f};
      if(mouse)board.setPointerCapture(e.pointerId);
      return;
    }
    if(f)startPlacement(f.kind,pt,f);
  }
  if(placement){
    let anchor=placement.anchor;
    if(lastValid){
      if(placement.gap)anchor=along(placement.w,lastValid.run+lastValid.span/2);
      else{
        const corners=footprint(placement.w,lastValid);
        anchor={x:(corners[0].x+corners[2].x)/2,y:(corners[0].y+corners[2].y)/2};
      }
    }
    move={id:e.pointerId,from:pt,anchor,dragTransform,screenX:e.clientX,screenY:e.clientY};
    if(lastValid?.kind==='Beam'&&!placement.sideLocked&&!placement.trimmed&&!placement.reverse&&!lastValid.rotation){
      move.beam={source:lastValid,w:placement.w,side:placement.side,turned:placement.turned,
        station:placement.station,orient:$('orient')?.value};
    }
    if(mouse)board.setPointerCapture(e.pointerId);return;
  }
  if(inspected){inspected=null;draw();}
  const label=hitTarget.closest('[data-edit-wall]')||hitTarget.closest('[data-wall]');
  if(label&&!spacePan&&board.dataset.mode!=='pan'){
    // Suppress the compatibility mouse press that would blur the input after a tap.
    e.preventDefault();
    // Wait for release so swiping from a dimension can still draw or pan.
    const press={id:e.pointerId,x:e.clientX,y:e.clientY,labelIndex:Number(label.dataset.editWall??label.dataset.wall)};
    if(mouse)board.setPointerCapture(e.pointerId);
    if(!mouse&&zoom>1&&board.dataset.mode!=='wall')panStart={...press,pan:{...pan},scale:planScale()};
    else drag={...press,a:pt,start:wallsFor(steps()).at(-1).end,tapOnly:board.dataset.mode!=='wall'};
    return;
  }
  if(mouse&&board.dataset.mode==='select'){
    const hit=hitTarget.closest('[data-wall]');selectedWall=hit?Number(hit.dataset.wall):null;
    const now=e.timeStamp,last=lastWallClick;
    lastWallClick=hit?{index:selectedWall,t:now,x:e.clientX,y:e.clientY}:null;
    if(hit&&(e.detail===2||(last&&last.index===selectedWall&&now-last.t<450&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<6))){lastWallClick=null;editSelectedWall();return;}
    draw();return;
  }
  if(!mouse&&board.dataset.mode!=='wall'){
    if(zoom>1||board.dataset.mode==='pan')panStart={x:e.clientX,y:e.clientY,pan:{...pan},scale:planScale(),id:e.pointerId};
    return;
  }
  const end=wallsFor(steps()).at(-1)?.end;
  if(end && distance(end,origin)<1e-6)return;
  const a=point(e),start=end||origin;
  if(mouse)board.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,a,start,x:e.clientX,y:e.clientY};
};
board.onpointerleave=e=>{
  postPlan?.measure?.hover(null);
  // Do not paint a stale queued hover after the pointer left the drawing.
  if(!queuedMove?.buttons&&queuedMove?.pointerId===e.pointerId){
    cancelAnimationFrame(moveFrame);moveFrame=0;queuedMove=null;
  }
  if(!drag)clearWallPreview();
  if(hovering||hoverIssue){hovering=null;hoverIssue='';draw();}
};
function withinLabelTap(press,e){
  return Math.hypot(e.clientX-press.x,e.clientY-press.y)<(e.pointerType==='touch'?10:6);
}
// Coalesce expensive drag and hover previews. Flush before release so a
// fast drag never saves a stale sample. Multi-touch owns its own pointer map.
let queuedMove=null,moveFrame=0;
function flushMove(){
  cancelAnimationFrame(moveFrame);moveFrame=0;
  const e=queuedMove;queuedMove=null;
  if(e)handleMove(e);
}
board.onpointermove=e=>{
  // If the mouse was released outside this window, the first hover back
  // must not drag the corner to the new cursor position.
  if(ownsGrip(e)&&postPlan.markPress.captureLost&&e.pointerType==='mouse'&&!e.buttons){
    if(queuedMove?.pointerId===e.pointerId)flushMove();
    postPlan.finishResize();
    return;
  }
  if(!postPlan?.alignPress&&!postPlan?.markPress&&!postPlan?.productPress&&(firstTouch||pinch||panStart||pendingPick||drag||sketchPress||ink||headEdit||outletEdit||(!move&&!resizeDrag&&!tool&&!pickingRun))){
    handleMove(e);return;
  }
  queuedMove=e;
  if(!moveFrame)moveFrame=requestAnimationFrame(flushMove);
};
function handleMove(e){
  if(touches.has(e.pointerId)){
    touches.set(e.pointerId,e);
    if(pinch){
      if(touches.size===2&&steps().length&&!printView){
        const now=touchSpan(),rect=pinch.rect;
        const next=Math.max(.25,Math.min(12,pinch.zoom*now.distance/pinch.distance));
        const shift=(start,current,centre)=>(start-centre-(current-centre)*pinch.zoom/next)/pinch.scale;
        pan=panBy(pinch.pan,shift(pinch.x,now.x,rect.left+rect.width/2),
          shift(pinch.y,now.y,rect.top+rect.height/2),pose);
        zoom=next;moveViewport();
      }
      return;
    }
    if(firstTouch){
      if(Math.hypot(e.clientX-firstTouch.clientX,e.clientY-firstTouch.clientY)<touchDragDistance(firstTouch))return;
      const press=firstTouch;firstTouch=null;beginPress(press);
    }
  }
  const press=drag?.id===e.pointerId?drag:panStart?.id===e.pointerId?panStart:null;
  if(headEdit&&!panStart){moveHead(e);return;}
  if(outletEdit&&!panStart){moveOutlet(e);return;}
  if(sketchPress?.id===e.pointerId){drawFootprintStroke(e,false);return;}
  if(resizeDrag?.id===e.pointerId){dragSizeTo(e);return;}
  if(press?.labelIndex!=null){
    if(withinLabelTap(press,e))return;
    delete press.labelIndex;
  }
  if(press?.tapOnly)return;
  if(press?.gap){
    if(withinLabelTap(press,e))return;
    delete press.gap;
  }
  if(panStart?.id===e.pointerId){
    pan=panBy(panStart.pan,(panStart.x-e.clientX)/panStart.scale,(panStart.y-e.clientY)/panStart.scale,pose);moveViewport();return;
  }
  if(postPlan){
    if(postPlan.measure){
      if(e.pointerType!=='touch')postPlan.measure.hover(postPlan.frame.local(point(e)),10/planScale(),e.altKey);
      return;
    }
    if(postPlan.alignment){
      if(postPlan.alignPress?.id===e.pointerId)postPlan.alignment.move(postPlan.frame.local(point(e)),false);
      return;
    }
    if(postPlan.productPress?.id===e.pointerId)postPlan.moveProduct(postPlan.frame.local(point(e)),false);
    else if(postPlan.markPress?.id===e.pointerId)postPlan.moveMark(e,false);
    else if(postPlan.picking)areaGesture(e,false);
    else if(!spacePan&&e.pointerType==='mouse')postPlan.markCursor?.(e);
    return;
  }
  if(ink){
    if(!ink.edit&&ink.press?.id===e.pointerId)inkStroke(e,false);
    return;
  }
  if(drag?.id===e.pointerId||(e.pointerType==='mouse'&&!e.buttons&&!spacePan&&board.dataset.mode==='wall')){
    if(!drag&&e.target.closest('[data-edit-wall]')){clearWallPreview();return;}
    paintStroke(e);return;
  }
  if(tool && sizes && e.pointerType!=='touch'){
    const pt=point(e),w=nearestWall(pt);
    if(!w)return;
    const side=insideSide(w,pt,e),hit=projectPoint(w,pt),opening=gapTypes.has(tool);
    const span=sizes.mode==='full'?w.length:sizes.span,width=sizes.width;
    hovering={type:'feature',kind:tool,wall:w.index,side,width,span,
      run:Math.max(0,Math.min(w.length-span,Math.round(hit.run-span/2))),
      gap:Math.max(0,Math.round(hit.offset*side-width/2)),...sizes.vertical};
    if(opening)hovering.gap=0;
    if(sizes.pointOnly)hovering.pointOnly=true;
    if(tool==='Column' && sizes.round)hovering.shape='round';
    hovering.fitWall=sizes.mode==='full';
    try{
      hovering=alignPointer(hovering,e);
      if(hovering.fitWall)hovering=fitRunFaces(wallsFor(steps()),{...hovering,followFaces:true},hit.run);
      const walls=wallsFor(steps()),objects=features();
      addFeature(walls,objects,hovering);
      if(tool==='Column'&&hovering.roomLevel==='full')syncRoomLevels(walls,objects,roomDetails(actions),[hovering]);
      hoverIssue='';}
    catch(err){hovering=null;hoverIssue=err.message;}
    draw();return;
  }
  if(pickingRun?.between){
    const r=pickingRun;
    try{const span=pickedSpan(e,r.width,spanGesture(e,r)),w=nearestWall(span.a);
      r.preview=span.auto?{...span.auto,...r.vertical}:runFeature({...r,wall:w.index},toOffsets(w,span.a),toOffsets(w,span.b));
      r.message='Calculated length · '+measure(distance(span.a,span.b));
    }catch(err){r.preview=null;r.message=err.message;}
    draw();return;
  }
  if(pickingRun?.start){
    updateRunEnds(e,pickingRun,false);return;
  }
  if(move?.id===e.pointerId && placement){
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(move.dragTransform);if(Math.hypot(e.clientX-move.screenX,e.clientY-move.screenY)<3)return;
    placement.anchor={x:move.anchor.x+pt.x-move.from.x,y:move.anchor.y+pt.y-move.from.y};
    placement.driver=null;placement.moved=true;placement.clearanceEntered=false;placement.startEntered=false;
    put($('pos'),'');if($('clear'))put($('clear'),'');
    if(placement.gap){
      const w=nearestWall(pt);
      if(w.index!==placement.w.index){placement.w=w;placement.anchor=pt;move.anchor=pt;move.from=pt;}
    }
    if(move.beam){
      const {source,w,side,turned,station,orient}=move.beam;
      const walls=wallsFor(steps()),snap=beamDragSnap(walls,source,placement.anchor,wallSnapDistance(e));
      if(snap){
        Object.assign(placement,{w:walls[snap.wall],side:snap.side,station:snap.station,
          turned:true,aligned:{run:snap.run,gap:snap.gap}});
        if($('orient'))$('orient').value='wall';
        refreshPlacement();return;
      }
      // Pulling back or holding Alt in the same gesture restores the original axis.
      Object.assign(placement,{w,side,turned,station});
      if($('orient'))$('orient').value=orient;
    }
    if($('mode')?.value==='full'){
      // A transverse drag must not swivel the beam onto an end wall.
      const w=placement.w;
      placement.station=projectPoint(w,pt).run;
      if(!placement.sideLocked)placement.side=insideSide(placement.w,pt,e);
      if($('orient'))$('orient').value='wall';
    }
    refreshPlacement(e);return;
  }
};
function cancelInput(){
  postPlan?.alignment?.cancel();
  postPlan?.cancelMark?.();
  postPlan?.cancelProduct?.();
  if(postPlan?.press){postPlan.press=postPlan.hover=null;paintAreas();}
  endGesture();stopDeskPan();hideLens();
  cancelAnimationFrame(moveFrame);moveFrame=0;queuedMove=null;
  touches.clear();firstTouch=null;pinch=null;
  headPress=null;outletPress=null;
  pendingPick=null;sketchPress=null;drag=null;panStart=null;
  board.classList.remove('panning');clearWallPreview();
  if(move){move=null;rememberObject();}
  endResize(true);cancelRunPress();
  if(ink?.press){ink.press=null;ink.hover=null;paintInk();}
}
board.onpointercancel=cancelInput;
// Losing capture is not a cancelled resize. The matching release may still
// arrive on the board, or over a sibling after the SVG gets redrawn.
function ownsGrip(e){
  const press=postPlan?.markPress;
  return press?.id===e.pointerId&&press.handle!=='move';
}
board.addEventListener('lostpointercapture',e=>{
  if(ownsGrip(e)){
    postPlan.markPress.captureLost=true;
    return;
  }
  if(touches.has(e.pointerId)||[postPlan?.press,postPlan?.alignPress,postPlan?.markPress,postPlan?.productPress,drag,move,resizeDrag,panStart,sketchPress,ink?.press,pickingRun?.press,headPress,outletPress]
      .some(active=>active?.id===e.pointerId))cancelInput();
});
// Only forward events that would miss the normal board handlers.
for(const type of ['pointermove','pointerup','pointercancel']){
  window.addEventListener(type,e=>{
    if(!ownsGrip(e)||!postPlan.markPress.captureLost||board.contains(e.target))return;
    if(type==='pointercancel')cancelInput();
    else if(type==='pointerup')board.onpointerup(e);
    else board.onpointermove(e);
  },true);
}
window.addEventListener('blur',cancelInput);
window.addEventListener('pagehide',cancelInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelInput();});
// A touch can open a bottom sheet under the finger. Ignore only the
// compatibility click from that same release, never the next real press.
let releasedOnPlan=null;
document.addEventListener('pointerdown',()=>{releasedOnPlan=null;},true);
document.addEventListener('click',e=>{
  const release=releasedOnPlan;
  if(!release||!e.isTrusted||!e.detail||board.contains(e.target))return;
  // On a busy phone the compatibility click can arrive after a long redraw.
  // A genuine new tap has already cleared the release on pointerdown.
  if(e.target.closest('#guideValues')||(e.pointerType==='touch'&&e.pointerId===release.id)||
      Math.hypot(e.clientX-release.x,e.clientY-release.y)<12){
    e.preventDefault();e.stopImmediatePropagation();
  }
  releasedOnPlan=null;
},true);
board.onpointerup=e=>{
  if(e.pointerType==='touch')releasedOnPlan={id:e.pointerId,x:e.clientX,y:e.clientY};
  if(queuedMove?.pointerId===e.pointerId)flushMove();
  if(finishTouch(e,false))return;
  if(postPlan?.measure){
    if(panStart?.id===e.pointerId&&panStart.measuring&&withinLabelTap(panStart,e)&&e.button===0)
      postPlan.measure.tap(postPlan.frame.local(point(e)),(e.pointerType==='touch'?18:10)/planScale(),e.altKey);
    panStart=null;
    return;
  }
  if(postPlan&&panStart?.id===e.pointerId&&panStart.gap&&withinLabelTap(panStart,e)){
    // The delayed zoom redraw may have replaced the SVG during the tap.
    // Use the reference pressed, only while still on the same plan.
    const {gap,plan}=panStart;panStart=null;
    if(plan===postPlan)gap.dispatchEvent(new Event('editgap'));
    return;
  }
  if(postPlan?.alignPress?.id===e.pointerId){postPlan.alignment.move(postPlan.frame.local(point(e)),true);return;}
  if(postPlan?.productPress?.id===e.pointerId){
    postPlan.moveProduct(postPlan.frame.local(point(e)),true);return;
  }
  if(postPlan?.markPress?.id===e.pointerId){postPlan.moveMark(e,true);return;}
  if(postPlan?.picking&&!panStart){areaGesture(e,true);return;}
  if(postPlan?.frame&&!postPlan.alignment&&!postPlan.picking&&!postPlan.editing&&
      panStart?.id===e.pointerId&&withinLabelTap(panStart,e)&&!spacePan&&e.button===0){
    const p=postPlan.frame.local(point(e));
    const i=postPlan.units?.findIndex(u=>p.x>=u.x&&p.x<=u.x+u.w&&p.y>=u.y&&p.y<=u.y+u.h)??-1;
    postPlan.selectTarget(i>=0,i>=0);
    if(i>=0)postPlan.focusUnit(i);
  }
  if(headEdit&&!panStart){moveHead(e);headPress=null;watchFitting();return;}
  if(outletEdit&&!panStart){moveOutlet(e);outletPress=null;watchFitting();return;}
  if(sketchPress?.id===e.pointerId){drawFootprintStroke(e,true);return;}
  if(resizeDrag?.id===e.pointerId){endResize(false);draw();return;}
  const press=drag?.id===e.pointerId?drag:panStart?.id===e.pointerId?panStart:null;
  if(press?.labelIndex!=null&&withinLabelTap(press,e)){
    drag=null;panStart=null;
    editWallLabel(press.labelIndex);return;
  }
  if(press?.tapOnly){
    drag=null;
    if(press.reading&&withinLabelTap(press,e))press.reading();
    if(press.editFeature&&withinLabelTap(press,e))openTappedFeature(press.editFeature);
    return;
  }
  if(move?.id===e.pointerId){move=null;rememberObject();return;}
  if(panStart?.id===e.pointerId){panStart=null;board.classList.remove('panning');return;}
  if(pickingRun?.between&&pickingRun.press?.id===e.pointerId){
    const r=pickingRun,hit=spanGesture(e,r);
    r.press=null;
    try{
      const span=pickedSpan(e,r.width,hit),w=nearestWall(span.a);
      if(span.auto){
        pickingRun=null;$('cancelPick').hidden=true;
        sizes={width:r.width,vertical:r.vertical,round:r.round,mode:'full',approximate:r.approximate,heightReading:r.vertical.heightReading};
        startPlacement(r.kind,along(span.w,span.auto.run+span.auto.span/2,span.auto.side*(span.auto.gap+r.width/2)),null,e,span.w);
        return;
      }
      runForm({...r,wall:w.index,touching:span.touching,approximate:r.approximate||!!span.touching?.approximate},toOffsets(w,span.a),toOffsets(w,span.b));
    }catch(err){r.message=err.message;r.preview=null;draw();}
    return;
  }
  if(pickingRun?.start&&pickingRun.press?.id===e.pointerId){
    const r=pickingRun,press=r.press;r.press=null;
    if(press.first&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<7){r.preview=null;r.message='';draw();return;}
    updateRunEnds(e,r,true);return;
  }
  if(ink){if(ink.press?.id===e.pointerId)inkStroke(e,true);return;}
  if(drag?.id!==e.pointerId)return;
  const travelled=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
  const s=strokeAt(e);drag=null;clearWallPreview();
  if(e.pointerType==='touch'&&travelled<10)return;
  if(s.close){closeBoundary();return;}
  if(s.length*s.scale>=6){
    if(!sketching){wallForm(s.angle,undefined,undefined,true);return;}
    try{
      const item=sketchWall(steps(),s.angle,s.length,wallSnapDistance(e));
      checkpoint(structuredClone(actions));actions.push(item);persist();
    }catch(err){$('sketchTip').textContent=err.message;}
  }
};
const currentName=()=>roomNames(rooms)[rooms.findIndex(r=>r.key===key)]||'Room';
function reviewLines(includeDuctLevel=true){
  const walls=wallsFor(steps()),details=roomDetails(actions);
  const checks=fieldChecks(walls,features(),details);
  const matches=(details.checks||[]).map(c=>checkDistance(walls,c)).filter(r=>!r.difference);
  return [(checks.length?'DRAFT · '+checks.length+' checks · ':'')+currentName()+' · '+(englishText($('siteSummary'))||'Field survey'),
    ...(classicalOnly(features())?[productNote]:[]),
    ...[includeDuctLevel&&commonDuctPlane(features().filter(f=>f.kind==='Duct').map(f=>resolvedDuct(f,details.slab,features())),details.slab)].filter(Boolean),
    ...(details.notes?[details.notes.replaceAll(/\s+/g,' ')]:[]),
    ...(details.connections||[]).map(c=>'W'+(c.wall+1)+' shared with '+c.room+' · check opposite face separately'),
    ...matches.map(result=>result.text), ...checks.map(item=>'Review: '+item.text)];
}
function roomFileName(suffix){
  return currentName().replace(/[^\p{L}\p{N} ._-]/gu,'_')+suffix;
}
function downloadBlob(blob,name){
  if(name.endsWith('.json'))checkBackupSize(blob.size);
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=name;link.hidden=true;
  // Keep the URL alive while the phone opens its download prompt.
  (document.querySelector('dialog[open]')||document.body).append(link);
  try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
function downloadFile(content,type,suffix){
  downloadBlob(new Blob([content],{type}),roomFileName(suffix));
}
async function exportVersion(){
  const checks=fieldChecks(wallsFor(steps()),features(),roomDetails(actions));
  const missing=checks.find(i=>i.blocking)??(postPlan&&checks[0]);
  if(missing)throw Error('Finish survey · '+missing.text);
  if(!workspaceId)return null;
  if(!cloud)throw Error('Cloud check unavailable. Save a backup and reload.');
  return cloud.checkExport();
}
function stampExport(scene,version){
  if(version){
    version.validate();
    scene.title=version.label+' / '+scene.title;
    scene.review.splice(1,0,version.label);
  }
  return scene;
}
let printVersion='';
async function printDrawing(){
  try{
    const version=await exportVersion();
    version?.validate();
    printVersion=version?.label||'';
    $('handoffSheet').close();
    window.print();
  }catch(e){exportWarning(e);}
}
function exportWarning(e){
  const status=$('handoffSheet').open?$('cadStatus'):$('status');
  status.textContent=e.message;
  if(postPlan){
    const line=$('options').querySelector('.post-downloads small');
    if(line)line.textContent=e.message;
  }
}
function measuredCad(version,drawing){
  const scene=surveyDrawing(getScene(),features(),roomDetails(actions),drawing?.id);
  scene.review=reviewLines();
  scene.title=currentName();
  stampExport(scene,version);
  const draft=draftCad(currentGuide())||!!version?.label?.startsWith('DRAFT');
  const name=cadName(currentName(),draft,drawing?.name);
  return new File([exportDxf(scene).replaceAll('\n','\r\n')],name,{type:'application/dxf'});
}
function showCadDrawings(details,objects,guide){
  const draft=draftCad(guide);
  const panel=$('cadDrawings');
  panel.replaceChildren();panel.hidden=true;
  if(!steps().length)return;
  const drawings=surveyDrawings(wallsFor(steps()),objects,details);
  if(drawings.length<2)return;
  panel.hidden=false;
  const title=words('strong',roomText('Download one drawing','एक ड्रॉइंग डाउनलोड करें'));
  const grid=words('div','');
  for(const drawing of drawings){
    const label=drawing.name.replace('Floor plan',roomText('Floor plan','फ़र्श का नक्शा')).replace('Ceiling plan',roomText('Ceiling plan','छत का नक्शा')).replace('Main plan',roomText('Main plan','मुख्य नक्शा'))
      .replace('Manual front',roomText('Manual front','मैनुअल दीवार')).replace('EPT',roomText('Elevation','सामने से'));
    const button=choiceButton(label,()=>exportMeasuredCad(false,drawing));
    button.dataset.drawing=drawing.id;button.disabled=$('handoffDxf').disabled;
    button.append(words('small',draft?'↓ DRAFT DXF':'↓ DXF'));
    grid.append(button);
  }
  panel.append(title,grid);
  $('cadLabel').textContent=roomText('All '+drawings.length+' drawings','सभी '+drawings.length+' ड्रॉइंग')+
    (draft?' · DRAFT DXF':' · DXF');
}
function canShareCad(){
  try{
    return !!navigator.share&&!!navigator.canShare?.({files:[new File(['DXF'],'Room.dxf',{type:'application/dxf'})]});
  }catch{return false;}
}
async function exportMeasuredCad(share=false,drawing){
  if($('dxf').disabled)return;
  const status=$('handoffSheet').open?$('cadStatus'):$('status');
  let file;
  try{
    const room=key,raw=savedRaw,version=await exportVersion();
    if(room!==key||savedRaw!==raw)throw Error('Room changed. Open Finish survey again.');
    file=measuredCad(version,drawing);
    if(share&&navigator.canShare?.({files:[file]})){
      await navigator.share({files:[file]});
      status.textContent='';
      return;
    }
    downloadBlob(file,file.name);
    status.textContent='Check Downloads for '+file.name;
  }catch(err){
    if(share&&err.name==='AbortError')return;
    status.textContent=share&&file?'Sharing unavailable. Tap Download CAD.':'Could not export CAD. '+err.message;
  }
}
$('dxf').onclick=()=>currentGuide().exportBlock?showSurveyGuide():exportMeasuredCad();
function cornerCheckForm(index){
  const walls=wallsFor(steps()),details=roomDetails(actions),checks=details.checks||[],before=checks[index];
  const points=[origin,...walls.map(w=>w.end)];
  if(distance(points.at(-1),origin)<1e-6 && before?.from!==walls.length && before?.to!==walls.length)points.pop();
  const choices=points.map((p,i)=>'<option value="'+i+'">C'+(i+1)+' · '+(i===0?'start of W1':'end of W'+i)+'</option>').join('');
  openForm('Check site distance','<label>From corner<select id="fromCorner">'+choices+'</select></label><label>To corner<select id="toCorner">'+choices+'</select></label>'+
    '<svg id="cornerPreview" aria-label="Selected measurement across the room"></svg>'+number('checkMm','Tape or laser reading (mm)',.01)+
    number('tapeStep','Smallest tape or laser step (optional)',.0001,false)+
    '<p class="hint">This records instrument precision. It does not change the check.</p><p id="checkResult" class="hint"></p>',()=>{
    const c=reading();checkDistance(walls,c);
    const next=[...checks];if(before)next[index]=c;else next.push(c);
    actions=actions.filter(a=>a.type!=='survey').concat({...details,checks:next});
  });
  const reading=()=>({from:Number($('fromCorner').value),to:Number($('toCorner').value),mm:val('checkMm'),
    ...($('tapeStep').value.trim()?{resolution:val('tapeStep')}:{})});
  const show=()=>{
    const host=$('cornerPreview');host.replaceChildren();
    const element=(name,attrs,text)=>{
      const node=document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      if(text)node.textContent=text;host.append(node);
    };
    const extent=points.concat(walls.map(w=>along(w,w.length/2,w.rise)));
    const xs=extent.map(p=>p.x),ys=extent.map(p=>p.y);
    const width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys),pad=Math.max(width,height,1)*.15;
    host.setAttribute('viewBox',[Math.min(...xs)-pad,Math.min(...ys)-pad,width+2*pad,height+2*pad].join(' '));
    for(const w of walls){
      const r=w.rise?radiusFromRise(w.length,w.rise):0;
      const cmd=w.rise?'A '+r+' '+r+' 0 0 '+(w.rise<0?1:0):'L';
      element('path',{d:'M '+w.start.x+' '+w.start.y+' '+cmd+' '+w.end.x+' '+w.end.y,fill:'none',stroke:'#61767a','vector-effect':'non-scaling-stroke','stroke-width':2});
    }
    const {from,to}=reading(),a=points[from],b=points[to];
    element('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#166a70','stroke-width':2,'vector-effect':'non-scaling-stroke','stroke-dasharray':'5 4'});
    for(const i of new Set([from,to]))element('text',{x:points[i].x,y:points[i].y-pad*.12,'font-size':pad*.52,fill:'#123e44'},'C'+(i+1));
    try{$('checkResult').textContent=displayMeasures(checkDistance(walls,reading()).text);}
    catch{$('checkResult').textContent='Use a separate site reading to check the drawing.';}
  };
  $('fromCorner').value=before?.from??0;$('toCorner').value=before?.to??Math.min(2,points.length-1);
  if(before){
    put($('checkMm'),before.mm);if(before.resolution)put($('tapeStep'),before.resolution);
    $('remove').hidden=false;
    $('remove').onclick=()=>{
      checkpoint(structuredClone(actions));
      actions=actions.filter(a=>a.type!=='survey').concat({...details,checks:checks.filter((_,i)=>i!==index)});
      sheet.close();persist();
    };
  }
  $('fields').oninput=show;show();
}
$('checkCorners').onclick=()=>cornerCheckForm();
const surveyMenu=$('surveyMenu');
document.addEventListener('click',event=>{
  if(surveyMenu.open && !surveyMenu.contains(event.target))surveyMenu.open=false;
});
surveyMenu.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    surveyMenu.open=false;
    surveyMenu.querySelector('summary').focus();
    event.stopPropagation();
  }
});
$('roomDetails').onclick=()=>{
  const details=roomDetails(actions);
  const currentWalls=wallsFor(steps()),curves=currentWalls.filter(w=>w.rise);
  const curveControl=curves.length?'<label class="inline-check"><input type="checkbox" id="curveCheck"> I checked the curves on site ('+curves.map(w=>'W'+(w.index+1)+' radius '+measure(radiusFromRise(w.length,w.rise))).join(', ')+')</label>':'';
  openForm('Site details',heightFields(details)+curveControl+'<label>Site or project<input id="siteName" maxlength="100"></label><label>Site notes<textarea id="siteNotes" maxlength="4096" rows="3"></textarea></label>'+
    (details.scope==='passage'?number('passageWidth','Distance between passage walls (mm)',.01,false)+'<label><input id="openSide" type="checkbox"> Open on one side</label>':''),()=>{
    const next={...details,type:'survey',site:$('siteName').value.trim(),notes:$('siteNotes').value.trim(),...readRoomHeight()};
    if(curves.length)next.curveCheck=$('curveCheck').checked?boundaryKey(currentWalls):null;
    if($('passageWidth')){next.openSide=$('openSide').checked;next.passageWidth=!next.openSide&&$('passageWidth').value?val('passageWidth'):null;}
    actions=actions.filter(a=>a.type!=='survey').concat(next);
  });
  if(curves.length)$('curveCheck').checked=details.curveCheck===boundaryKey(currentWalls);
  $('siteName').value=details.site;$('siteNotes').value=details.notes||'';
  const height=roomHeight(details);
  put($('slab'),height?.mm??'');
  keepSurfaceReadings(height);
  if($('passageWidth')){$('openSide').checked=!!details.openSide;put($('passageWidth'),details.passageWidth??'');$('openSide').onchange=()=>{$('passageWidth').disabled=$('openSide').checked;};$('openSide').onchange();}
};
// Recheck only after a saved change or room switch, never on a pointer move.
let surveyTimer,guideReturn=null;
function currentGuide(){
  const walls=wallsFor(steps()),objects=features(),details=roomDetails(actions);
  const checks=fieldChecks(walls,objects,details);
  return {...surveyGuide(walls,objects,checks),exportBlock:checks.find(i=>i.blocking)?.text};
}
function draftCad(guide){
  return !!(guide.pending||guide.needsConfirmation||unsaved||!roomReadable||(workspaceId&&!navigator.onLine));
}
function updateFileActions(guide){
  const blocked=!!guide.exportBlock;
  $('handoffDxf').disabled=$('dxf').disabled||blocked;
  $('shareDxf').hidden=$('dxf').disabled||!canShareCad();
  $('shareDxf').disabled=blocked;
  $('handoffPrint').disabled=!steps().length||blocked;
  showCadDrawings(roomDetails(actions),features(),guide);
  const notice=$('cadNotice');
  notice.textContent=!steps().length?'':blocked?
    roomText('Before CAD or print, fix this first · ','CAD या प्रिंट से पहले यह जाँचें · ')+roomText(guide.exportBlock,hindi(guide.exportBlock)):
    workspaceId&&!navigator.onLine?roomText('Offline · Reconnect to verify the drawing. Exports are drafts.',
      'ऑफ़लाइन · ड्रॉइंग जाँचने के लिए इंटरनेट से जुड़ें। अभी सिर्फ़ ड्राफ़्ट मिलेगा।'):'';
  notice.hidden=!notice.textContent;
}
function updateSurveyBadge(guide){
  const draft=draftCad(guide);
  $('cadLabel').textContent=draft?'Download DRAFT CAD (.dxf)':'Download CAD (.dxf)';
  if($('handoffSheet').open)updateFileActions(guide);
  $('shareDxf').textContent=draft?'Share DRAFT CAD':'Share CAD';
  $('dxf').textContent=draft?'DRAFT DXF':'DXF';
  const exportHint=guide.exportBlock?roomText('Review required measurements before exporting','पहले ज़रूरी नाप जाँचें'):'';
  $('dxf').setAttribute('aria-label',exportHint||$('cadLabel').textContent);
  if(!$('dxf').disabled)$('dxf').title=exportHint||$('cadLabel').textContent;
  $('print').title=exportHint||roomText('Print / PDF','प्रिंट / PDF');
  const badge=$('finishCount');
  $('handoff').setAttribute('aria-label',(document.body.dataset.staff==='designer'?'Designer review':'Finish survey')+(guide.pending?', '+guide.pending+' pending':''));
  badge.hidden=!steps().length;
  if(badge.hidden)$('handoff').setAttribute('aria-label','Room files');
  badge.textContent=guide.pending||(guide.needsConfirmation||unsaved?'…':'✓');
  $('handoff').title=badge.hidden?'Room files':guide.pending?guide.pending+' pending checks':unsaved?'Check local save':guide.needsConfirmation?'Confirm room details':'Survey complete';
}
function scheduleSurveyCheck(){
  clearTimeout(surveyTimer);
  // Reserve the pending count immediately so the add-room target stays put.
  $('finishCount').hidden=!steps().length;
  surveyTimer=setTimeout(()=>updateSurveyBadge(currentGuide()),120);
}
function focusCorrection(id){
  const dialog=document.querySelector('dialog[open]');
  if(!dialog)return;
  const input=id==='heightRef'?dialog.querySelector('.room-height-fields button'):id&&/^[.#]/.test(id)?dialog.querySelector(id):id?$(id):null;
  if(!input||!dialog.contains(input))return;
  for(let el=input.parentElement;el&&el!==dialog;el=el.parentElement)
    if(el.tagName==='DETAILS')el.open=true;
  input.focus({preventScroll:true});
  if(input.type==='text'||input.type==='number')input.select();
  requestAnimationFrame(()=>{if(dialog.open&&input.isConnected)input.scrollIntoView({block:'center',behavior:'instant'});});
}
function resumeGuide(){
  if(!guideReturn||pickAnchor||document.querySelector('dialog[open]'))return;
  const back=guideReturn;
  guideReturn=null;
  if(key!==back.room||placement||tool||pickingRun)return;
  showSurveyGuide(back);
}
// The object, wall and height editors are shared with drawing mode. Only an
// explicit checklist action should return here after Save, Cancel or Escape.
document.addEventListener('close',e=>{
  if(guideReturn&&['sheet','heightSheet','gapSheet','preSheet','wallDistance'].includes(e.target.id))resumeGuide();
},true);
function objectField(f,field){
  if(f.edgePipe)return field==='approximate'?'approximate':'end0';
  if(f.route)return {depth:'routeDepth',bend:'routeShape',position:'routeAlong',approximate:'routeEstimate',
    outside:f.route.parent?'routeLength':'routeAlong',localSlab:'routeLocalSlab'}[field];
  if(field==='approximate'||field==='ceilingRole')return field;
  if(field==='position')return f.freeRun||f.kind==='WallFace'?'end0':f.outline?'pickShapeStart':'verifiedPosition';
  if(field==='offset')return 'gap';
  if(field==='outside')return f.freeRun?'end0':f.outline?'shapeMethod':'gap';
  return (f.freeRun?'run_':f.outline?'out_':'')+field;
}
function focusReading(points){
  if(!camera||!points.length)return;
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
  if(!Number.isFinite(left+top+width+height))return;
  zoom=Math.min(3,Math.max(1,.8*Math.min(camera.width/(width||1),camera.height/(height||1))));
  pan={x:left+width/2-camera.x,y:top+height/2-camera.y};
  draw();
}
function correctFromGuide(item,button){
  const {target,index}=item;
  const field=item.field??item.missing?.[0]?.field;
  const walls=wallsFor(steps()),f=features()[index];
  if(camera&&f&&['object','height','sprinkler','outlet','tape'].includes(target)){
    const w=walls[f.wall];
    const points=gapTypes.has(f.kind)?[along(w,f.run),along(w,f.run+f.span)]:footprint(w,f);
    focusReading(points);
  }else if(target==='walls'&&walls[item.wall]){
    const w=walls[item.wall];focusReading([w.start,w.end]);
  }
  guideReturn={room:key,filter:$('guideSubset').value,scroll:$('handoffSheet').scrollTop,row:button?.dataset.row,tape:target==='tape'};
  $('handoffSheet').close();
  let focus=field;
  if(target==='object'&&['offset','position'].includes(field)&&wallGapOnly(f)){
    inspected=f;draw();openHostDistance(f);return;
  }
  if(target==='sprinkler'){editHead(features()[index],item.headIndex);return;}
  if(target==='outlet'){editOutlet(features()[index],item.outletIndex);return;}
  if(target==='confirm'){confirmInventory();return;}
  if(target==='mark'){editMark(index);return;}
  if(target==='ept'){openKitchen(item);return;}
  if(target==='destination'){editDestination(f);return;}
  if(target==='front'){frontEditor(item.wall);focus=field||'frontHeight';}
  else if(target==='connections'){connectionForm();focus='#peers button';}
  else if(target==='scope'){
    openForm('Survey area','<p>Choose the area you finished measuring. Keep partial surveys as drafts.</p><label>Area<select id="finishScope"></select></label>',()=>{
      updateSurvey({scope:$('finishScope').value});
    });
    for(const option of $('surveyScope').options)$('finishScope').add(new Option(option.text,option.value));
    $('finishScope').value=roomDetails(actions).scope;
    focus='finishScope';
  }else if(target==='pre'){$('linkPre').click();focus='preFile';}
  else if(target==='details')$('roomDetails').click();
  else if(target==='check'){cornerCheckForm(index);focus='checkMm';}
  else if(target==='walls'){
    const walls=wallsFor(steps());
    if(field==='boundary'&&!$('closeRoom').hidden){
      const end=walls.at(-1).end;
      openForm('Close the room','<p>Join the last corner to the first with a straight wall of <strong>'+measure(distance(end,origin))+'</strong>?</p><p class="hint">Only join if this matches the site. Otherwise continue drawing.</p>',()=>{
        const wall=closingWall(end);checkStraightBoundary(wallsFor([...steps(),wall]));appendClosure(wall);
      });
      $('form').querySelector('[type=submit]').textContent='Join corners';
      $('fields').append(choiceButton('Continue drawing',()=>{
        guideReturn=null;sheet.close();preferredMode='wall';draw();board.scrollIntoView({block:'center'});
      }));
    }else if(field==='start'||field==='boundary'){
      wallForm();focus='mm';
    }else{
      const i=item.wall??walls.length-1;
      wallForm(walls[i].angle,steps()[i],walls[i]);
      focus=field==='approximate'&&!walls[i].sketched?'approximate':$('mm').disabled?'offsetX':'mm';
    }
  }else{
    const f=features()[index];
    hiddenLayers.delete(layerFor(f.kind));showLayers();
    if(target==='tape'||target==='height'||field==='drop'){
      inspected=f;draw();
      if(target==='tape'){$('tapeTool').click();return;}
      $('heightTool').click();
      focus=target==='height'?'.height-from':'.height-mm';
    }else{
      featureForm(f.kind,f);
      focus=f.sketched&&field==='approximate'&&f.positionSource==='placed on plan'?'run':objectField(f,field);
    }
  }
  const dialog=document.querySelector('dialog[open]');
  if(!dialog){guideReturn=null;return;}
  const heading=dialog.querySelector('h2');
  if(item.context&&heading)heading.textContent=item.context;
  if(dialog===$('heightSheet')&&item.blocking){
    $('heightIssue').hidden=false;$('heightIssue').textContent=displayMeasures(item.text);
  }
  if(dialog===sheet&&field==='approximate'&&focus!=='mm'){
    const hint=words('p',focus==='run'?'Verify size and position, then tick the check below.':'Check the measurements on site, then untick “Approximate” and save.');
    hint.className='hint';$(focus)?.closest('label')?.before(hint);
  }
  if(item.blocking&&item.text&&dialog===sheet&&target==='object'){
    $('fields').prepend(words('p',displayMeasures(item.text)));
    $('fields').firstChild.className='guide-warning';
  }
  focusCorrection(focus);
}
function guideRow(item,order){
  const li=document.createElement('li');
  const btn=choiceButton('',()=>correctFromGuide(item,btn));
  btn.dataset.row=String(order);btn.dataset.field=item.field||item.target;
  const copy=document.createElement('span');
  if(item.context)copy.append(words('small',item.context));
  copy.append(words('span',displayMeasures(item.text)));
  const arrow=words('span','›');arrow.setAttribute('aria-hidden','true');
  btn.append(copy,arrow);btn.className='guide-row'+(item.blocking?' needs-check':'');
  li.append(btn);
  if(item.canRecord){
    const f=features()[item.index];
    li.append(choiceButton(item.recorded?'Remove extension note':'Continues through wall…',()=>{
      guideReturn={room:key,filter:$('guideSubset').value,scroll:$('handoffSheet').scrollTop};
      $('handoffSheet').close();
      if(item.recorded){
        checkpoint(structuredClone(actions));delete f.crossing;persist();resumeGuide();return;
      }
      openForm('Confirm wall crossing','<p>This keeps the full measured object and flags it for designer review. Pricing stays paused.</p><label>Reason for extending beyond the room<input id="crossReason" required maxlength="160"></label>',()=>{
        const reason=$('crossReason').value.trim();if(!reason)throw Error('Enter the site reason.');
        f.crossing={key:crossingKey(wallsFor(steps()),f),reason};
      });
    }));
  }
  return li;
}
$('checkSlot').append(document.querySelector('#handoffSheet .finish-actions'),$('guideFilter'),$('fixNext'),$('reviewItems'));
$('fileSlot').append($('fileTitle'));
let deliveryCheck=0;
const deliveryOpen=()=>$('handoffSheet').open;
async function refreshDelivery(){
  const ticket=++deliveryCheck,roomKey=key;
  const live=()=>ticket===deliveryCheck&&key===roomKey&&deliveryOpen();
  if(!live())return;
  const panel=$('delivery'),action=$('deliveryAction');
  const guide=currentGuide();
  panel.hidden=!steps().length||guide.pending>0||guide.needsConfirmation||unsaved||!roomReadable;
  if(panel.hidden)return;
  const hi=document.documentElement.lang==='hi';
  const say=(en,hin)=>hi?hin:en;
  const show=(title,detail,button,run)=>{
    if(!live())return;
    $('deliveryTitle').textContent=title;
    $('deliveryDetail').textContent=detail;
    action.hidden=!button;
    action.textContent=button||'';
    action.onclick=()=>{if(live())run();};
  };
  const saved=say('Measurements verified · Saved on device','नाप जाँच लिए · इस डिवाइस पर सेव है');
  const openRooms=()=>{$('handoffSheet').close();$('cloud').click();};
  const retry=say('Check again','फिर जाँचें');
  if(temporary||suffix){
    show(say('Measurements verified','नाप जाँच लिए'),say('Save a copy before leaving.','जाने से पहले एक कॉपी सेव करें।'),
      say('Save editable room file','कमरे की फ़ाइल सेव करें'),()=>$('backup').click());
    return;
  }
  if(!workspaceId){
    show(saved,say('Sign in and copy this room to share it with a designer.','डिज़ाइनर को दिखाने के लिए साइन इन करें और इस कमरे को कॉपी करें।'),
      say('Sign in to share','शेयर करने के लिए साइन इन करें'),()=>{
        try{sessionStorage.setItem('field-copy-request',key);}catch{}
        openRooms();
      });
    return;
  }
  show(saved,say('Checking cloud version and designer…','ऑनलाइन कॉपी और डिज़ाइनर जाँच रहे हैं…'));
  let result;
  try{result=await cloud?.delivery();}catch{}
  if(!live())return;
  const {state,row}=result||{};
  if(state==='pending'||state==='offline'){
    show(saved,say('Sync pending. Reconnect before handing over.','ऑनलाइन सेव होना बाकी है। इंटरनेट जोड़कर फिर जाँचें।'),retry,refreshDelivery);
    return;
  }
  if(state==='changed'||!currentCopy()){
    show(say('Check the latest version','नई कॉपी जाँचें'),say('Open Cloud rooms to resolve changes before sharing.','शेयर करने से पहले ऑनलाइन कमरे में बदलाव जाँचें।'),say('Open Cloud rooms','ऑनलाइन कमरे देखें'),openRooms);
    return;
  }
  if(!row){
    show(saved,say('Designer access could not be verified.','डिज़ाइनर की पहुँच जाँच नहीं पाए।'),retry,refreshDelivery);
    return;
  }
  const synced=say('Drawing synced','ड्रॉइंग ऑनलाइन सेव है')+' · v'+row.revision;
  const role=document.body.dataset.staff;
  const ready=row.requested==='true'||row.requested===true;
  if(state==='assigned'&&row.reviewed_at){
    show(synced,say('Reviewed by ','इस कॉपी को जाँच लिया है · ')+row.designer+' · '+new Date(row.reviewed_at).toLocaleDateString(),retry,refreshDelivery);
  }else if(state==='assigned'&&role==='designer'&&ready&&row.reviewed_at===null){
    show(synced,say('Surveyor marked this version ready.','सर्वे टीम ने यह कॉपी जाँच के लिए भेजी है।'),
      say('Mark reviewed','जाँच पूरी हुई'),async()=>{
        if(!currentCopy()||!confirm(say('Confirm review of ','इस कॉपी की जाँच पूरी हुई? ')+currentName()+' · v'+row.revision))return;
        action.disabled=true;
        try{await cloud.recordReview(row);if(live())await refreshDelivery();}
        catch{if(live())show(synced,say('Check the latest version before confirming.','पुष्टि से पहले नई कॉपी जाँचें।'),retry,refreshDelivery);}
        finally{action.disabled=false;}
      });
  }else if(state==='assigned'&&(ready||role!=='surveyor')){
    show(synced,row.designer+(ready?say(' · Ready for review',' · जाँच के लिए तैयार'):say(' · Assigned · waiting for surveyor',' · सर्वे टीम से पुष्टि बाकी है')),retry,refreshDelivery);
  }else if(role==='admin'){
    show(synced,say('Choose a designer for this room.','इस कमरे के लिए डिज़ाइनर चुनें।'),say('Assign in Cloud rooms','ऑनलाइन कमरों में डिज़ाइनर चुनें'),openRooms);
  }else if(state==='requested'||role!=='surveyor'){
    show(synced,state==='requested'?say('Request saved · Waiting for admin to assign a designer.','अनुरोध सेव है। एडमिन को डिज़ाइनर चुनना है।'):say('No designer assigned.','डिज़ाइनर तय नहीं हुआ है।'),retry,refreshDelivery);
  }else{
    show(synced,row.designer?row.designer+say(' · Assigned',' · डिज़ाइनर तय है'):say('No designer yet. Your request will appear in the admin’s room list.','अभी डिज़ाइनर तय नहीं है। अनुरोध एडमिन को कमरों की सूची में दिखेगा।'),
      row.designer?say('Mark ready for review','जाँच के लिए भेजें'):say('Request a designer','डिज़ाइनर के लिए अनुरोध करें'),()=>{
        if(!currentCopy()||unsaved||!roomReadable)return refreshDelivery();
        const record=JSON.parse(savedRaw),sync=record.sync;
        if(sync.pending||sync.id!==row.id||sync.mutation!==row.mutation||sync.revision!==row.revision)return refreshDelivery();
        const previous=actions;
        actions=actions.map(a=>a.type==='survey'?{...a,designerRequest:{room:sync.id,check:a.confirmed}}:a);
        try{saveWithHistory(record.post);}
        catch{
          actions=previous;
          show(saved,say('Could not save request. Check device storage.','अनुरोध सेव नहीं हुआ। डिवाइस में जगह जाँचें।'),retry,refreshDelivery);
          return;
        }
        cloud.schedule();
        refreshDelivery();
      });
  }
}
$('handoffSheet').addEventListener('close',()=>{if(!deliveryOpen())deliveryCheck++;});
for(const event of ['online','offline'])window.addEventListener(event,()=>{
  updateSurveyBadge(currentGuide());
  const layoutCad=$('options').querySelector('.post-downloads .layout-cad');
  if(layoutCad)layoutCad.textContent=draftCad(currentGuide())?'Download DRAFT CAD':'Download CAD';
  if(deliveryOpen())refreshDelivery();
});

function showSurveyGuide(back){
  const guide=currentGuide(),details=roomDetails(actions),objects=features();
  const level=commonDuctPlane(objects.filter(f=>f.kind==='Duct').map(f=>resolvedDuct(f,details.slab,objects)),details.slab);
  const complete=!guide.pending&&!guide.needsConfirmation&&!unsaved&&roomReadable;
  updateSurveyBadge(guide);
  evidence.summary();
  $('finishStatus').textContent=guide.pending?guide.pending+' to check'+(guide.blocking?' · '+guide.blocking+' required':''):
    complete?'Survey complete':unsaved?'Check local save':'Check the drawing against the room';
  const info=$('handoffInfo');
  info.replaceChildren();
  appendSummary(info,currentName(),true);
  appendSummary(info,siteIdentity(details,roomText('Floor','मंज़िल')),true);
  for(const value of [steps().length+' walls',(objects.length||!details.ept?.length)?objects.length+' objects':'',
    details.ept?.length?details.ept.length+roomText(' EPT points',' EPT पॉइंट'):'',displayMeasures(level),classicalOnly(objects)?productNote:''])appendSummary(info,value);
  appendSummary(info,details.notes,true);
  appendSummary(info,saveProblem);
  $('finishStatus').parentElement.classList.toggle('complete',complete);
  $('inventory').textContent=guide.pending?'Site checklist':guide.needsConfirmation?'Check room details':'Review room details';
  $('inventory').disabled=!steps().length;
  $('inventory').classList.toggle('primary',!guide.pending&&guide.needsConfirmation);
  $('finishPlan').hidden=!complete||$('planNow').hidden;
  if(!$('finishPlan').hidden)$('finishPlan').textContent=JSON.parse(savedRaw)?.post?'Open ceiling layout':'Place panels';
  $('finishDiagonal').hidden=(details.scope??'room')!=='room'||steps().length<4||distance(wallsFor(steps()).at(-1).end,origin)>1e-6;
  $('finishDiagonal').textContent=details.checks?.length?'Check another distance':'Check diagonal';
  $('fileTitle').textContent=complete?'Room files':'Draft files';
  const filter=$('guideSubset');
  const checks=guide.sections.flatMap(s=>s.items);
  $('guideFilter').hidden=!guide.pending||(guide.pending<7&&!back?.filter);
  filter.replaceChildren(new Option('All checks ('+guide.pending+')',''));
  if(guide.blocking)filter.add(new Option('Blocking only ('+guide.blocking+')','blocking'));
  for(const [id,name] of [['measurements','Missing readings'],['placement','Positions'],['estimates','Estimates to verify']]){
    const count=checks.filter(i=>checkMatches(i,id)).length;
    if(count)filter.add(new Option(name+' ('+count+')',id));
  }
  for(const section of guide.sections)filter.add(new Option(section.name+' ('+section.items.length+')',section.name));
  if(!$('guideFilter').hidden&&back?.filter&&[...filter.options].some(o=>o.value===back.filter))filter.value=back.filter;
  const render=()=>{
    let order=0;
    $('reviewItems').replaceChildren();
    for(const section of guide.sections){
      const rows=section.items.filter(i=>checkMatches(i,filter.value,section.name));
      if(!rows.length)continue;
      const group=document.createElement('section'),list=document.createElement('ul');
      const title=words('h3',section.name);
      title.append(words('span',String(rows.length)));
      list.append(...rows.map(item=>guideRow(item,order++)));
      group.append(title,list);$('reviewItems').append(group);
    }
    const next=$('reviewItems').querySelector('.guide-row.needs-check')||
      $('reviewItems').querySelector('.guide-row[data-field="drop"],.guide-row[data-field="topDrop"]')||
      $('reviewItems').querySelector('.guide-row');
    $('fixNext').hidden=!next;
    $('fixNext').onclick=()=>{
      next?.click();
      // Only advance when the operator chose the guided sequence and
      // actually resolved a check. Cancel and edits with no progress stop it.
      if(guideReturn)guideReturn.advanceFrom=guide.pending;
    };
  };
  filter.onchange=render;render();
  updateFileActions(guide);
  $('fileMessage').textContent=$('cadStatus').textContent='';
  const dialog=$('handoffSheet');
  dialog.classList.toggle('files-only',!steps().length);
  const designer=document.body.dataset.staff==='designer';
  $('handoffTitle').textContent=!steps().length?'Room files':designer?'Designer review':'Finish survey';
  if(designer)$('checkSlot').after($('finishPlan'));
  else $('siteChecklist').after($('delivery'),$('finishPlan'));
  dialog.showModal();
  refreshDelivery();
  dialog.scrollTop=back?.scroll??0;
  if(back?.advanceFrom>guide.pending&&!unsaved&&!$('fixNext').hidden&&
      (back.filter||'')===filter.value){
    $('fixNext').click();return;
  }
  if(back?.row!=null){
    const next=$('reviewItems').querySelector('[data-row="'+back.row+'"]')||$('reviewItems').querySelector('.guide-row')||$('inventory');
    next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
  }
}
$('handoff').onclick=()=>showSurveyGuide();
$('finishDiagonal').onclick=()=>correctFromGuide({target:'check'});
scheduleSurveyCheck();
$('handoffClose').onclick=()=>$('handoffSheet').close();
$('handoffDxf').onclick=()=>exportMeasuredCad();
$('shareDxf').onclick=()=>exportMeasuredCad(true);
$('handoffPrint').onclick=printDrawing;
$('backup').onclick=()=>{
  try{downloadFile(roomFile(currentName(),actions),'application/json','.field.json');}
  catch(e){alert(roomText(e.message,hindi(e.message)));}
};
// A demo preference stays in this tab, separate from the survey and its evidence.
function skipSiteMedia(){
  if(temporary)return true;
  if(!mediaPreferences.has(key)){
    let skip=false;
    try{skip=sessionStorage.getItem(roomStore.prefix+key+'-skip-media')==='1';}catch{}
    mediaPreferences.set(key,skip);
  }
  return mediaPreferences.get(key);
}
$('skipAtFinish').onclick=()=>{
  $('skipSiteMedia').checked=true;
  $('skipSiteMedia').dispatchEvent(new Event('change'));
  evidence.summary();
};
$('skipSiteMedia').onchange=event=>{
  const skip=event.target.checked;
  mediaPreferences.set(key,skip);
  try{
    const pref=roomStore.prefix+key+'-skip-media';
    if(skip)sessionStorage.setItem(pref,'1');
    else sessionStorage.removeItem(pref);
  }catch{}
  $('siteOpen').hidden=skip;
  $('objectPhoto').hidden=skip||$('nextObject').hidden;
  if(workspaceId)cloud?.media?.countFiles();
};
function previewWithoutUploads(){
  if($('handoffSheet').open)$('handoffSheet').close();
  $('room3d').click();
}
$('finishPlan').onclick=()=>{
  $('handoffSheet').close();
  $('planNow').click();
};
if(!plannerRoot)$('restore').textContent='Open room file as a copy';
$('restore').onclick=()=>$('roomFile').click();
$('roomFile').onchange=async()=>{
  const file=$('roomFile').files[0];$('roomFile').value='';
  if(!file)return;
  try{
    checkBackupSize(file.size);
    const text=await file.text(),data=JSON.parse(text);
    const post=data?.format==='sunrooof-measured-post-v1';
    const copy=openRoomFile(post?JSON.stringify(data.measurement):text);
    let selection;
    if(post){
      if(!plannerRoot)throw Error('Open this draft in the local planner workspace.');
      const [geometry,catalog]=await Promise.all([import('./placement.js'),plannerData('catalog')]);
      const details=roomDetails(copy.actions);
      const frame=geometry.measuredFrame(copy.actions.filter(a=>a.type==='wall'),copy.actions.filter(a=>a.type==='feature'),details,details.approved?.wall);
      selection=geometry.readPostSelection(data,frame,catalog,!!details.approved);
    }
    if(unsaved)throw Error('Save or back up the current edits before opening another room. Reload after backing up.');
    const next={key:'field-room-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),name:newRoomName(copy.name)};
    const raw=draftRecord({actions:copy.actions,post:post?compactPlan(data):null});
    roomStore.setItem(next.key,raw);
    rooms.push(next);
    try{switchRoom(next.key);}catch(err){rooms.pop();roomStore.removeItem(next.key);throw err;}
    $('handoffSheet').close();
    if(selection){
      try{roomStore.setItem(minimumKey(),String(selection.minimum));}
      catch{$('status').textContent='Height setting is only available in this draft. Save the layout file before leaving.';}
      showPlan(selection.underBeams,selection);return;
    }
    const urgent=fieldChecks(wallsFor(steps()),features(),roomDetails(actions)).find(item=>item.blocking);
    $('status').textContent=urgent?'Draft · '+urgent.text:'Opened '+next.name+' as a separate editable room.';
  }catch(err){$('fileMessage').textContent='Could not open room. '+err.message;}
};

let plannerAssets;
const plannerModule=name=>import(new URL('src/'+name+'.js',plannerRoot).href);
async function plannerData(name){
  const response=await fetch(new URL('data/'+name+'.json',plannerRoot));
  if(!response.ok)throw Error('Could not load '+name+'.');
  return response.json();
}
const words=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
const choiceButton=(text,action)=>{
  const b=words('button',text);b.type='button';b.onclick=action;return b;
};
const unitPoints=(frame,u)=>[[0,0],[u.w,0],[u.w,u.h],[0,u.h]].map(([x,y])=>frame.world({x:u.x+x,y:u.y+y}));
function postScene(label,units,frame,summary,paths,geometry){
  const scene=getScene();
  scene.paths.push(...paths);
  scene.panelGaps=[];
  const seenPairs=new Set();
  const mm=v=>Number(v.toFixed(3));
  scene.portions=units.map((u,i)=>{
    const points=unitPoints(frame,u);
    const refs=geometry.alignmentReferences(frame,units,i);
    const gaps=geometry.alignmentGaps(u,refs);
    const gapNotes=[];
    for(const g of gaps){
      if(!g.end)continue;
      gapNotes.push(g.side+' to '+g.end.label+'  '+mm(g.mm)+' mm');
      const other=g.end.portion;
      if(other!=null){
        const pair=Math.min(i,other)+':'+Math.max(i,other);
        if(seenPairs.has(pair))continue;
        seenPairs.add(pair);
      }
      scene.panelGaps.push({a:frame.world(g.start),b:frame.world(g.end),between:other!=null});
    }
    scene.paths.push({layer:'Sunrooof',points,closed:true,outerFrame:true});
    scene.notes.push({p:frame.world({x:u.x+u.w/2,y:u.y+u.h/2}),panel:true,gapNotes,
      text:u.code+' '+u.finish+' '+mm(u.w)+' x '+mm(u.h)+' mm'});
    return {unit:u,gaps};
  });
  scene.panelGaps.sort((a,b)=>Number(b.between)-Number(a.between));
  scene.title=currentName();
  scene.review=[label,...summary,...reviewLines(false)];
  return scene;
}

function postDownloads(makeScene,saveDraft){
  const row=words('section','');row.className='sheet-summary post-downloads';
  const status=words('small','');status.setAttribute('role','status');
  const failure=err=>{
    status.textContent=err.message;
    if(workspaceId&&cloud)status.append(' ',choiceButton('Cloud rooms',()=>$('cloud').click()));
  };
  const pdf=choiceButton('Download PDF',async()=>{
    const name=roomFileName(' - Ceiling layout.pdf');
    pdf.disabled=true;status.textContent='Preparing PDF…';
    try{
      const version=await exportVersion();
      if(!row.isConnected)return;
      const scene=stampExport(makeScene(),version);
      const [view,lib]=await Promise.all([import('./post-pdf.js'),import(new URL('vendor/pdf-lib/pdf-lib.esm.min.js',plannerRoot).href)]);
      const bytes=await view.layoutPdf(lib,scene,scenePath);
      if(!row.isConnected)return;
      version?.validate();
      downloadBlob(new Blob([bytes],{type:'application/pdf'}),name);
      status.textContent='Check Downloads for '+name;
    }catch(err){failure(err);}
    finally{pdf.disabled=false;}
  });
  const cad=choiceButton(draftCad(currentGuide())?'Download DRAFT CAD':'Download CAD',async()=>{
    try{
      const version=await exportVersion();
      if(!row.isConnected)return;
      const scene=stampExport(makeScene(),version);
      surveyDrawing(scene,features(),roomDetails(actions));
      scene.title+=' / Post draft';
      const suffix=(draftCad(currentGuide())||version?.label?.startsWith('DRAFT')?' - DRAFT':'')+' - Ceiling layout.dxf';
      downloadFile(exportDxf(scene).replaceAll('\n','\r\n'),'application/dxf',suffix);
      status.textContent='Check Downloads for '+roomFileName(suffix);
    }catch(err){failure(err);}
  });
  cad.className='layout-cad';
  cad.title='Editable DXF · 1:1 mm';
  row.append(pdf,cad,choiceButton('Save draft',saveDraft),status);
  return row;
}
let cancelSearch,lastPlan;
const searchCache=new Map();
async function searchLayouts(frame,catalog,rules,engine,config,revision){
  // Finishes with identical outer sizes share geometry, never prices.
  const dimensions=catalog.designs.map(d=>d.sizes.map(s=>engine.outerOf(s,frame.colours[d.code]||d.colours[0].code)));
  const cacheKey=JSON.stringify([revision,frame.regions,dimensions,!!config.source,config.underBeams,config.minimum]);
  if(searchCache.has(cacheKey))return searchCache.get(cacheKey);
  const {local,world,obstacleLabels,openings,...snapshot}=frame;
  const result=await new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./placement-worker.js',import.meta.url),{type:'module'});
    const finish=(result,error)=>{
      worker.terminate();cancelSearch=null;
      if(error)reject(Error(error));else resolve(result);
    };
    cancelSearch=()=>finish(null);
    worker.onmessage=({data})=>finish(data.result,data.error);
    worker.onmessageerror=worker.onerror=()=>finish(null,'Layout search failed. Reopen the preview to retry.');
    try{
      worker.postMessage({frame:snapshot,catalog,rules,config,engineUrl:new URL('src/engine.js',plannerRoot).href});
    }catch(e){finish(null,e.message);}
  });
  if(result){
    if(searchCache.size>=4)searchCache.delete(searchCache.keys().next().value);
    searchCache.set(cacheKey,result);
  }
  return result;
}
function measurePlan(align=false){
  if(!postPlan)return;
  if(postPlan.measure)return postPlan.measure.close();
  if(!postPlan.frame||postPlan.resizingArea||postPlan.alignment||postPlan.findingArea||postPlan.press||postPlan.markPress||postPlan.productPress){
    commandNotice('Finish the current step before measuring.');return;
  }
  openMeasure({state:postPlan,board:planWorld,panel:$('options'),toggle:$('planMeasure'),unit:measureUnit,preview,align,download:csv=>downloadFile(csv,'text/csv;charset=utf-8',' - Plan readings.csv')});
}
$('planMeasure').onclick=()=>measurePlan();
$('designerMeasure').onclick=async()=>{
  const start=key;
  await $('planNow').onclick();
  if(key===start&&postPlan?.frame&&!postPlan.measure)measurePlan();
};
function closePlan(){
  postPlan?.measure?.close();
  cancelSearch?.();
  $('options').classList.remove('refitting');
  ++previewRun;
  postPlan=null;preview=null;
  $('options').replaceChildren();
  document.body.classList.remove('planning','marking','editing-mark');
  board.style.cursor='';
}
function paintAreas(){
  board.querySelector('.marked-areas')?.remove();
  if(!postPlan?.marked||!postPlan.frame||printView)return;
  const {frame,anchor,press,hover}=postPlan;
  const regions=postPlan.resizingArea?.boxes||postPlan.gapPreview?.regions||postPlan.draftRegions||postPlan.regions;
  const group=svg('g',{class:'marked-areas','pointer-events':'none'});
  const {marks,markPress,picking}=postPlan;
  for(const [i,region] of regions.entries()){
    const editing=!postPlan.deselected&&!picking&&!postPlan.alignment&&!postPlan.editing&&i===marks.index;
    const r=editing&&markPress?.box||region;
    const colour=editing&&(markPress?.error||postPlan.resizingArea?.failed&&!markPress)?'#b13625':'#087966';
    group.append(svg('polygon',{'data-mark':i,points:unitPoints(frame,r).map(p=>p.x+','+p.y).join(' '),
      fill:editing?colour:'none','fill-opacity':markPress?.box ? .12 : .035,
      stroke:editing?colour:'#507d76','stroke-width':editing?2:1.5,'stroke-dasharray':editing?'7 4':'3 4','vector-effect':'non-scaling-stroke'}));
  }
  if(!postPlan.deselected&&!postPlan.alignment&&!postPlan.editing&&!picking&&regions.length)postPlan.drawGrips?.(group,markPress?.box||regions[marks.index]);
  const start=anchor||press?.a;
  if(!start)return;
  const p=frame.world(start);
  if(hover){
    const box={x:start.x,y:start.y,w:hover.x-start.x,h:hover.y-start.y};
    group.append(svg('polygon',{points:unitPoints(frame,box).map(p=>p.x+','+p.y).join(' '),fill:'#188574','fill-opacity':.16,stroke:'#087966','stroke-width':2,'vector-effect':'non-scaling-stroke'}));
  }
  group.append(svg('circle',{cx:p.x,cy:p.y,r:5/planScale(),fill:'#087966',stroke:'white','stroke-width':2,'vector-effect':'non-scaling-stroke'}));
}
function areaPoint(e){
  const {local,room}=postPlan.frame,p=local(point(e));
  return {x:Math.max(0,Math.min(Math.round(p.x),room.L)),y:Math.max(0,Math.min(Math.round(p.y),room.W))};
}
function areaGesture(e,finish){
  const s=postPlan,press=s.press;
  if(s.findingArea)return;
  if(press?.id!==e.pointerId&&(!s.anchor||finish))return;
  const a=s.anchor||press.a,b=areaPoint(e);
  const hint=$('markHint');
  hint.classList.remove('error');
  if(!finish){
    s.hover=b;
    hint.textContent=measure(Math.abs(b.x-a.x))+' × '+measure(Math.abs(b.y-a.y));
    paintAreas();return;
  }
  s.press=s.hover=null;
  if(!s.anchor&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<6){
    s.anchor=a;hint.textContent='Tap the opposite corner.';paintAreas();return;
  }
  s.anchor=null;
  try{
    const box=s.markBox(s.frame.room,a,b,s.regions);
    if(s.extending)s.fitNextArea(box,hint);
    else s.setMarks([...s.regions,box],s.regions.length);
  }catch(err){hint.textContent=err.message;hint.classList.add('error');paintAreas();}
}
const minimumKey=()=>key+'-placement-minimum';
function roomMinimum(){
  try{
    const mm=Number(roomStore.getItem(minimumKey()));
    if(mm>0&&mm<=50000)return mm;
  }catch{}
  return 8*304.8;
}
function minimumControl(panel,minimum,redo){
  const line=words('details','');line.className='plan-setting';
  line.append(words('summary','Minimum finished height · '+(minimum===8*304.8?'8 ft':measure(minimum))));
  const form=words('form',''),field=words('input',''),error=words('p','');
  field.setAttribute('aria-label','Minimum finished height');
  field.value=minimum===8*304.8?'8 ft':String(minimum)+' mm';
  field.onfocus=()=>field.select();
  const apply=words('button','Apply');
  form.append(field,apply);
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const value=inputMm(field);
      if(!Number.isFinite(value)||value<=0||value>50000)throw Error();
      try{roomStore.setItem(minimumKey(),String(value));}
      catch{error.textContent='Could not save this room setting. Check device storage.';return;}
      redo({minimum:value});
    }catch{error.textContent='Use a height above zero and up to 50 m, e.g. 8 ft.';}
  };
  line.append(form,words('small','Floor to finished panels · default 8 ft.'),error);
  panel.append(line);
}
function designSnapshot(){
  const {settings,underBeams}=lastPlan;
  if(settings.repair)return structuredClone(settings.repair);
  if(settings.turning)return structuredClone(settings.turning);
  if(settings.addingTo)return structuredClone(settings.addingTo);
  const {marks,editing,add,...rest}=settings;
  return structuredClone({underBeams,settings:{...rest,marks:{index:marks.index}}});
}
// Jump to the current controls, even after a design change rebuilds them.
function planJump(panel,label,selector){
  const button=choiceButton(label,()=>{
    const target=panel.querySelector(selector);
    if(!target)return;
    if(panel.scrollHeight>panel.clientHeight&&getComputedStyle(panel).overflowY==='auto'){
      if(selector==='.plan-modes')panel.scrollTop=0;
      else panel.scrollTop+=target.getBoundingClientRect().top-panel.getBoundingClientRect().top-panel.querySelector('.design-history').getBoundingClientRect().height-64;
    }else{
      target.scrollIntoView({block:'start',inline:'nearest'});
    }
    target.querySelector('button:not(:disabled):not([hidden])')?.focus({preventScroll:true});
  });
  button.className='plan-jump';
  return button;
}
function planToolbar(panel,state,hasLink,view){
  const {marked,regions,redo,picking}=state;
  const areaEditor=()=>view.markEditor({state,clearSaved:()=>saveDesign({cleared:true}),panel,board,world:planWorld,measure,button:choiceButton,words,put,inputMm,unit:unitName(),paint:paintAreas,point});
  const row=words('div','');row.className='plan-modes';
  function openAreaSize(){
    state.selectMark(state.marks.index);
    const details=panel.querySelector('.mark-precise');
    details.open=true;
    details.scrollIntoView({block:'start',inline:'nearest'});
  }
  const mode=(label,on,props,container=row)=>{
    const btn=choiceButton(label,()=>{
      if(state.freshPlacement&&props.mode!=='approved')return state.freshPlacement(props);
      if(state.resizingArea)state.cancelResize();
      if(props.picker){
        if(state.editing&&on&&state.returnToPicker)return state.returnToPicker();
        if(state.canExtend||state.extending||state.adding||state.editing&&state.mode!=='approved')
          return state.beginAdd(props.picker);
      }
      if(props.mode==='marked'){
        if(picking)return;
        if(marked&&regions.length){
          if(state.editing)return state.backFromDraft();
          return openAreaSize();
        }
        if(state.canExtend||state.adding||state.manual.length&&state.mode==='size')return state.beginNextArea();
      }
      if(!on||state.editing)redo(props);
    });
    btn.dataset.mode=props.picker||props.mode;
    btn.setAttribute('aria-pressed',String(on));container.append(btn);return btn;
  };
  for(const [picker,label] of [['size','By size'],['grid','By grid']]){
    mode(label,state.mode==='size'&&state.picker===picker,
      {mode:'size',picker,picking:false,add:!!state.manual.length,editing:null});
  }
  mode('Mark area',marked,{mode:'marked',picking:true});
  const actions=words('div','');actions.className='design-history';
  const more=choiceButton('+ Mark next area',()=>state.beginNextArea());
  more.className='next-area';more.hidden=true;
  actions.append(more);
  if(hasLink)mode('Approved',state.mode==='approved',{mode:'approved',picking:false},actions);
  mode('Auto fit',state.mode==='auto'&&!state.adjusted,{mode:'auto',picking:false},actions);
  const back=choiceButton('↶',()=>state.travel(false)),next=choiceButton('↷',()=>state.travel(true));
  back.setAttribute('aria-label','Undo');next.setAttribute('aria-label','Redo');
  back.title='Undo';next.title='Redo';
  back.id='designUndo';next.id='designRedo';
  state.historyButtons=()=>{
    back.disabled=!(state.draftPast||designHistory.past.length);next.disabled=!(state.draftFuture||designHistory.future.length);
  };
  const files=planJump(panel,'Files & quote','.post-downloads');
  files.classList.add('jump-files');
  const site=choiceButton('',evidence.review);
  site.className='review-site';
  site.title='Review site photos and video';
  site.setAttribute('aria-label',site.title);
  site.append($('siteOpen').querySelector('svg').cloneNode(true),words('span','Site'));
  state.historyButtons();actions.append(...(temporary?[]:[site]),files,back,next);panel.append(row,actions);
  if(state.fitProblem){files.hidden=true;actions.hidden=back.disabled&&next.disabled;return;}
  if(state.extending){actions.hidden=true;areaEditor();return;}

  // The on-screen actions use the keyboard command path including history,
  // clearance checks and the same room-scoped clipboard.
  const strip=words('div','');strip.className='frame-actions';strip.hidden=true;
  const name=words('strong','');
  const resize=choiceButton('',openAreaSize);
  resize.className='area-resize';
  resize.append(words('span','Resize'));
  const cmd=(label,command)=>{
    const b=choiceButton(label,()=>objectShortcut(command));
    b.dataset.command=command;return b;
  };
  const copy=cmd('Copy','copy'),paste=cmd('Paste','paste'),del=cmd('Delete','delete');
  strip.append(resize,name,copy,paste,del);panel.append(strip);
  state.syncCommands=()=>{
    const area=marked&&!state.targetPortion;
    state.canExtend=!picking&&!state.editing&&state.mode!=='approved'&&
      !!(marked&&regions.length||state.adjusted?.length||state.mode==='size'&&state.manual.length||state.chosenLayout);
    more.hidden=!state.canExtend;
    const selected=state.hasTarget&&!state.picking&&(area?regions[state.marks.index]:state.units?.[state.active]);
    const canPaste=objectClip?.room===key&&objectClip.type===(area?'area':'portion');
    strip.hidden=state.mode==='approved'||!!state.editing||!!state.adding||(!selected&&!canPaste);
    copy.hidden=del.hidden=!selected;paste.disabled=!canPaste;
    const label=selected?(area?'Area '+(state.marks.index+1):selected.code+' · '+(state.active+1)):objectClip?.value?.code||'Area';
    resize.hidden=!(area&&selected);
    if(resize.hidden&&resize.contains(name))resize.after(name);
    if(!resize.hidden&&!resize.contains(name))resize.prepend(name);
    name.textContent=label;
  };
  state.syncCommands();
  if(hasLink&&state.mode!=='approved')panel.append(words('p','New draft · your approved layout stays unchanged.'));
  if(state.adjusted){
    const bar=words('div','');bar.className='adjust-tools';
    bar.append(words('strong',marked?'Move frame and area':'Move in room'),
      choiceButton('Back to suggestions',()=>redo({adjusted:null,editing:null})));
    panel.append(bar);
  }
  if(!marked)return;
  areaEditor();
  if(!picking&&regions.length>1){
    const label=words('label','Price marked areas as'),select=words('select','');
    select.id='areaBilling';
    for(const [v,text] of [['','Choose to see pricing'],['separate','Separate quote areas'],['together','One combined area']])
      select.add(new Option(text,v));
    select.value=state.billing;
    select.onchange=()=>redo({billing:select.value});
    label.className='plan-setting';label.append(select);panel.append(label);
  }
}
async function showPlan(underBeams=false,settings={}){
  postPlan?.measure?.close();
  cancelSearch?.();
  const initial=!postPlan;
  const id=++previewRun,panel=$('options'),revision=JSON.stringify(actions),roomKey=key;
  panel.classList.remove('refitting');
  const current=()=>id===previewRun&&roomKey===key&&revision===JSON.stringify(actions);
  const details=roomDetails(actions),objects=features(),walls=wallsFor(steps());
  const checks=fieldChecks(walls,objects,details);
  const blockers=checks.filter(i=>i.blocking);
  const inspect=choiceButton('Review measurements',()=>{$('closePlan').click();$('handoff').click();});
  const {mode=details.approved?'approved':'auto',regions=[],colours={},picking=false,billing='',minimum=roomMinimum()}=settings;
  const marked=mode==='marked',bySize=mode==='size';
  const adjusted=settings.adjusted,manualMode=bySize||!!adjusted;
  const marks=settings.marks||{index:0};
  lastPlan={roomKey,revision,underBeams,settings:{...settings,mode,regions,marks,colours,minimum,billing}};
  delete lastPlan.settings.selectedByUser;
  const guides=postPlan?.roomKey===roomKey&&postPlan.revision===revision?postPlan.guides:[];
  const state=postPlan={roomKey,revision,guides,openPosition:()=>measurePlan(true),mode,regions,marks,replaying:!!settings.replaying,billing,marked,adjusted,picking:false,family:settings.family,colours,manual:settings.manual||[],active:settings.active||0};
  state.hasTarget=!!settings.selectedByUser&&!settings.replaying;
  state.picker=settings.picker==='grid'?'grid':'size';
  state.adding=!!settings.add;
  state.targetPortion=!!adjusted&&!settings.areaSelected;
  state.extending=settings.extending;
  state.selectTarget=(selected=true,portion=false)=>{
    state.targetPortion=portion;
    if(selected&&state.mode==='auto'&&state.units?.length)state.chosenLayout=true;
    if(selected&&!state.alignment&&panel.scrollTop>0)panel.scrollTop=0;
    state.hasTarget=selected;
    state.deselected=!selected;
    state.syncCommands?.();
    state.repaint?.();
    if(marked)paintAreas();
  };
  state.recordDesign=()=>{
    designHistory.push(designSnapshot());
    state.historyButtons?.();
  };
  state.travel=forward=>{
    if(state.resizingArea){state.cancelResize();return;}
    if(state.extending){state.stopPicking();return;}
    if(!current()||state.markPress||state.productPress||state.alignment)return;
    if(state.travelDraft?.(forward))return;
    if(settings.addingTo){state.cancelAdd();return;}
    const target=designHistory.travel(forward,designSnapshot());
    if(!target)return;
    const s=target.settings;
    if(s.mode==='marked'&&!s.regions.length)saveDesign({cleared:true});
    if(Number.isFinite(s.minimum)&&s.minimum!==minimum){
      try{roomStore.setItem(minimumKey(),String(s.minimum));}catch{}
    }
    showPlan(target.underBeams,{...s,replaying:true});
  };
  const redo=state.redo=(patch={},below=underBeams,record=true)=>{
    if(!current())return;
    const changes=['billing','minimum','colours','manual','adjusted'].some(k=>Object.hasOwn(patch,k)&&JSON.stringify(patch[k])!==JSON.stringify(lastPlan.settings[k]));
    if(record&&(changes||below!==underBeams||patch.mode&&patch.mode!==mode))state.recordDesign();
    const recheck=below!==underBeams||['minimum','regions','billing','colours','manual','adjusted'].some(k=>Object.hasOwn(patch,k));
    showPlan(below,{mode,picker:state.picker,regions,marks,colours,picking,billing,minimum,recheck,family:state.family,manual:state.manual,
      active:state.active,adjusted:patch.mode?null:state.adjusted,editing:patch.mode?null:state.editing,variant:state.variant,...patch});
  };
  document.body.classList.add('planning');
  document.body.classList.remove('marking','editing-mark','moving-mark');
  board.style.cursor='';
  preview=null;inspected=null;selectedWall=null;panel.replaceChildren();panel.scrollTop=0;draw();
  if(initial)document.querySelector('main').scrollIntoView({block:'start'});
  $('surveyMenu').open=false;
  if(classicalOnly(objects)){
    const index=objects.findIndex(o=>o.sprinklers?.some(h=>h.type==='pendent'));
    const headIndex=objects[index].sprinklers.findIndex(h=>h.type==='pendent');
    panel.append(words('p',productNote+' · W'+(objects[index].wall+1)+'. Placement paused until the designer verifies rafter alignment.'),
      choiceButton('Check hanging sprinkler',()=>{$('closePlan').click();correctFromGuide({target:'sprinkler',index,headIndex});}),inspect);
    panel.scrollIntoView({block:'nearest'});return;
  }
  if(blockers.length||details.scope&&details.scope!=='room'){
    const count=blockers.length;
    panel.append(words('p',count?'Placement paused · '+count+(count===1?' check':' checks')+' to resolve':'Select a closed whole room for placement.'));
    for(const item of blockers){
      const btn=choiceButton(displayMeasures(item.text),()=>{
        $('closePlan').click();
        correctFromGuide(item);
      });
      btn.className='plan-correction';btn.dataset.field=item.field||item.target;
      panel.append(btn);
    }
    panel.append(inspect);
    panel.firstChild.scrollIntoView({block:'nearest'});return;
  }
  const unresolved=objects.findIndex(f=>!gapTypes.has(f.kind)&&(f.kind==='WallFace'||f.pointOnly&&!f.sprinklers?.length));
  if(unresolved>=0){
    const f=objects[unresolved],name=featureName(f);
    panel.append(words('p','Placement paused · '+name+' #'+(unresolved+1)+' on W'+(f.wall+1)+
      (f.pointOnly?' has only a centre mark. Verify its size and position.':' needs a designer to confirm the room boundary.')),
      choiceButton('Review '+name,()=>{$('closePlan').click();correctFromGuide({target:'object',index:unresolved,field:'width'});}),inspect);
    panel.scrollIntoView({block:'nearest'});return;
  }
  panel.append(words('p','Checking room and product dimensions…'));
  try{
    const [geometry,engine,prices,catalog,rules,view,panels,bars]=await (plannerAssets??=Promise.all([import('./placement.js'),plannerModule('engine'),geometryOnly?null:plannerModule('quote'),plannerData('catalog'),plannerData('rules'),
      import('./product-view.js'),plannerModule('panel-geometry'),plannerModule('planner-interactions')]).catch(error=>{plannerAssets=null;throw error;}));
    const render=view.productView(panels,bars);
    if(!current())return;
    const link=mode==='approved'?details.approved:null;
    const frame=geometry.measuredFrame(steps(),objects,details,details.approved?.wall);
    state.turnSuggestion=(units,index)=>{
      if(!current()||state.mode==='approved')return;
      showPlan(underBeams,{mode,regions,marks:{index:marks.index},colours,minimum,billing,
        adjusted:units,active:index,family:units[0].family,turning:designSnapshot()});
    };
    if(settings.turning)state.cancelTurn=()=>showPlan(underBeams,settings.turning.settings);
    // Opening an add picker is temporary. A single Undo should remove just
    // the new frame and restore the previous mode, areas and quote grouping.
    state.beginAdd=picker=>{
      if(!current()||state.alignment||state.mode==='approved')return;
      const units=state.extending?.units||state.units||state.adjusted||state.manual;
      if(!units.length)return showPlan(underBeams,{mode:'size',picker,colours,minimum,manual:[]});
      showPlan(underBeams,{mode:'size',picker,manual:units,add:true,addingTo:state.extending?.previous||designSnapshot(),
        colours,minimum,family:units[0].family,active:state.active});
    };
    const original=settings.addingTo?.settings;
    if(original){
      state.cancelAdd=()=>showPlan(underBeams,original);
      if(original.mode==='marked'){
        state.addRegions=original.regions;
        state.commitAddedFrame=(list,index)=>{
          const {x,y,w,h}=list[index];
          redo({mode:'marked',adjusted:list,manual:[],active:index,selectedByUser:true,editing:null,
            regions:[...original.regions,{x,y,w,h}],marks:{index:original.regions.length},billing:original.billing});
        };
      }
    }
    state.beginNextArea=()=>{
      if(!current()||state.alignment||state.mode==='approved')return;
      const units=state.units||state.adjusted||state.manual;
      if(!units?.length){
        if(marked)redo({picking:true});
        return;
      }
      const areas=geometry.placementAreas(state.addRegions||(marked?regions:[]),units);
      if(areas.length>=200)return commandNotice('This room already has 200 areas.');
      const previous=designSnapshot();
      showPlan(underBeams,{mode:'marked',regions:areas,marks:{index:areas.length-1},
        colours,minimum,billing:state.addRegions?original.billing:marked?billing:'',picking:true,extending:{previous,units}});
    };
    const checkAreas=(boxes,list)=>{
      const design=catalog.designs.find(d=>d.code===list[0].family);
      return geometry.checkExact({...frame,regions:boxes,previewSlabs:true,underBeams,underDucts:true},
        list,engine.params(rules),details.slab,design.installationDrop,minimum);
    };
    state.changeAreas=(boxes,list)=>geometry.updateMarkedFrames(regions,boxes,list);
    state.checkAreas=checkAreas;
    state.areaFor=u=>regions.findIndex(r=>geometry.insideMark(u,r));
    frame.regions=marked?regions:[];
    frame.colours=colours;
    Object.assign(state,{frame,markBox:geometry.markBox,picking:marked&&picking});
    panel.replaceChildren();
    // A clearance conflict belongs in the design tool, not the survey checklist.
    // Never offer a moved draft as an approved source.
    if(!link&&(settings.restore?.length||settings.repair)){
      const original=settings.repair||designSnapshot();
      state.freshPlacement=(props={mode:'marked',picking:true})=>{
        if(!current())return;
        state.recordDesign();
        showPlan(underBeams,{mode:props.mode,picker:props.picker,picking:props.picking,minimum,colours});
      };
      if(settings.repair){
        state.cancelRepair=()=>showPlan(original.underBeams,original.settings);
      }else{
        const fit=view.savedFit({settings,frame,catalog,engine,geometry,params:engine.params(rules),underBeams,checkAreas});
        if(fit){
          if(settings.replaying){
            // Undo can restore a conflicted layout. Retain its exact placements
            // for the next reopen, and exclude it from quotes until repaired.
            saveDesign({review:true,catalogRevision:catalog.geometryRevision,mode,adjusted:!!adjusted,
              billing,minimum,colours,regions:frame.regions,referenceWall:frame.reference,underBeams,
              placements:settings.restore});
            delete lastPlan.settings.replaying;
            delete original.settings.replaying;
          }
          state.fitProblem=true;
          state.deselected=true;
          planToolbar(panel,state,!!details.approved,view);
          preview=Object.assign(render(frame,fit.units,catalog),{underBeams,minimum});
          planWorld.append(preview.group);
          view.highlightFit(preview.group,fit.units,fit.conflicts,fit.index);
          paintAreas();
          const edit=units=>{
            if(!current())return;
            showPlan(underBeams,{mode,regions,marks:{index:Math.max(0,state.areaFor(fit.units[fit.index]))},
              colours,minimum,billing,family:fit.units[0].family,repair:original,
              ...(bySize?{manual:fit.units}:{adjusted:fit.units}),editing:{units,index:fit.index}});
          };
          view.fitPanel(panel,fit,measure,edit,()=>state.freshPlacement(),index=>{
            if(!current())return;
            const f=objects[index];
            $('closePlan').click();
            hiddenLayers.delete(layerFor(f.kind));showLayers();
            inspected=f;draw();openTappedFeature(f);
          });
          return;
        }
        delete state.freshPlacement;
      }
    }
    planToolbar(panel,state,!!details.approved,view);
    if(marked){
      document.body.classList.toggle('marking',picking);
      if(state.extending){
        const {previous,units}=state.extending;
        preview=Object.assign(render(frame,units,catalog),{underBeams,minimum});
        planWorld.append(preview.group);
        state.fitNextArea=async(box,hint)=>{
          const boxes=[...regions,box];
          state.findingArea=true;
          hint.classList.remove('error');
          hint.textContent='Finding a fit…';
          state.anchor={x:box.x,y:box.y};state.hover={x:box.x+box.w,y:box.y+box.h};
          paintAreas();
          try{
            const result=await searchLayouts({...frame,regions:[box]},catalog,rules,engine,{underBeams,minimum},revision);
            if(!current()||!result)return;
            const next=geometry.extendPlacement(units,result.options,list=>checkAreas(boxes,list));
            if(!next)throw Error('No fit here. Mark a larger area or leave more space around it.');
            designHistory.push(previous);
            showPlan(underBeams,{mode:'marked',regions:boxes,marks:{index:regions.length},colours,minimum,billing,
              adjusted:next,active:units.length,selectedByUser:true,areaSelected:true,family:units[0].family});
          }catch(err){
            if(!current())return;
            hint.classList.add('error');hint.textContent=err.message;
          }finally{
            state.findingArea=false;state.anchor=state.hover=null;
            if(current())paintAreas();
          }
        };
        state.cancelNextArea=()=>showPlan(previous.underBeams,previous.settings);
      }
      paintAreas();
      if(picking||!regions.length)return;
    }
    // A different room can be quoted while this worker is still searching.
    // Save the new limits first so a previous fit cannot leak into that quote.
    if((settings.recheck||settings.replaying)&&!settings.restore&&!settings.editing&&!settings.add){
      saveDesign({pendingFit:true,catalogRevision:catalog.geometryRevision,mode,adjusted:!!adjusted,
        billing,minimum,colours,regions:frame.regions,referenceWall:frame.reference,underBeams,
        placements:adjusted||(bySize?state.manual:[])});
    }
    let source,refText='';
    if(link){
      const {validateHandoff}=await plannerModule('post-handoff');
      if(!current())return;
      source=validateHandoff(link.file,catalog).rooms[0];
      refText=[link.file.client,source.name,link.file.version,link.file.approval.reference].filter(Boolean).join(' · ');
    }
    state.views=[];
    const showProduct=units=>{
      if(!units.length){preview?.group.remove();preview=null;return;}
      const product=render(frame,units,catalog);
      Object.assign(product,{underBeams,minimum});
      product.top=geometry.layoutLevel({...frame,underBeams,underDucts:true},units).top;
      product.slab=geometry.layoutSlab(frame,units,details.slab);
      if(preview?.group.isConnected)preview.group.replaceWith(product.group);
      else planWorld.append(product.group);
      preview=product;
    };
    if(marked){state.previewMove=showProduct;state.paintMarks=paintAreas;}
    if(marked&&adjusted){
      state.previewArea=index=>showProduct(state.units.filter(u=>state.areaFor(u)!==index));
      state.restoreAreas=()=>{cancelSearch?.();showProduct(state.units);state.repaint();paintAreas();};
      state.refitArea=async(boxes,index)=>{
        cancelSearch?.();
        const result=await searchLayouts({...frame,regions:[boxes[index]]},catalog,rules,engine,{underBeams,minimum},revision);
        if(!current()||!result)return;
        return geometry.refitMarkedArea(state.units,regions[index],result.options,list=>checkAreas(boxes,list));
      };
    }
    const showGaps=view.gapInspector({board:planWorld,frame,panel,state,geometry,measure,showProduct,minimum,
      slab:details.slab,params:engine.params(rules),catalog,underBeams,parse:inputMm,put,unit:unitName(),measureUnit,paintAreas});
    if(!link&&!settings.add&&!settings.editing)state.insertPortion=unit=>{
      const base=state.units||state.adjusted||state.manual;
      if(base.length>=2000)throw Error('This room already has 2000 portions.');
      if(base.length&&base[0].family!==unit.family)throw Error('Choose the same design family before pasting.');
      const params=engine.params(rules);
      const design=catalog.designs.find(d=>d.code===unit.family);
      const u=geometry.exactProduct(catalog,engine,{...unit,finish:colours[unit.family]||unit.finish},
        {x:unit.x+unit.w/2,y:unit.y+unit.h/2});
      const working={...frame,previewSlabs:true,underBeams,underDucts:true};
      const copy=view.findProductSpace(frame,params,base,u,candidate=>
        !geometry.checkExact(working,[...base,candidate],params,details.slab,design.installationDrop,minimum).issues.length);
      if(!copy)throw Error('No clear space found for this panel. Try another size.');
      redo({[bySize?'manual':'adjusted']:[...base,copy],active:base.length,family:unit.family,selectedByUser:true});
    };
    // Moving a layout makes it manual. Keep recommendations available for
    // its current marked bounds without silently replacing the saved design.
    let chooser;
    const layoutUnits=option=>{
      const family=option.designCode;
      const finish=colours[family]||catalog.designs.find(d=>d.code===family).colours[0].code;
      return option.units.map(u=>({...u,family,finish,rotated:!!u.rotated}));
    };
    if(marked&&!settings.repair){
      chooser=view.markedDesigns({panel,frame,catalog,scenePath,expanded:settings.expanded,
        select:(fit,expanded)=>{
          if(!current()||state.resizingArea)return;
          const units=layoutUnits(fit);
          const active=Math.max(0,units.findIndex(u=>geometry.insideMark(u,regions[marks.index])));
          redo({adjusted:units,family:fit.designCode,active,expanded,editing:null,areaSelected:true,selectedByUser:true});
        }});
      if(adjusted){
        searchLayouts(frame,catalog,rules,engine,{underBeams,minimum},revision).then(result=>{
          if(!current()||!result)return;
          const match=result.options.find(o=>geometry.sameSelection(adjusted,layoutUnits(o)));
          chooser.show(result.options,adjusted[0]?.family,match);
        }).catch(()=>{if(current())chooser.error();});
      }
    }
    let comparison;
    if(manualMode){
      const manual=view.manualEditor({state,panel,frame,catalog,engine,geometry,params:engine.params(rules),underBeams,
        minimum,slab:details.slab,measure,unit:unitName(),parse:inputMm,settings,showProduct,showGaps,board:planWorld});
      comparison={options:manual?[manual]:[],rejected:[]};
    }else{
      const loading=words('p','Finding layouts…');loading.setAttribute('role','status');panel.append(loading);
      comparison=await searchLayouts(frame,catalog,rules,engine,{source,offset:link&&{along:link.along,inset:link.inset},underBeams,minimum},revision);
      if(!current()||!comparison)return;
      loading.remove();
    }
    minimumControl(panel,minimum,redo);
    for(const reason of comparison.rejected){
      const warning=words('p',(reason.startsWith('Below the minimum')?'Placement blocked':'Crossing blocked')+' · '+reason);
      warning.className='height-block';panel.append(warning);
    }
    const options=[...comparison.options];
    if(frame.obstacles.some(o=>o.kind==='SunkenSlab'))
      panel.append(words('p','Sunken slab · Layouts below it are for review only. Side gaps use the room’s obstacle setting.'));
    const beams=frame.obstacles.filter(o=>o.kind==='Beam');
    if(beams.length){
      const toggle=choiceButton('Allow below beams',()=>redo({},!underBeams));
      toggle.className='beam-switch';
      toggle.setAttribute('role','switch');
      toggle.setAttribute('aria-checked',String(underBeams));
      toggle.append(words('span',underBeams?'On':'Off'));
      panel.append(toggle);
      if(underBeams){
        const missing=beams.filter(o=>!Number.isFinite(o.topLimit)).length;
        panel.append(words('p','Keep at least 50 mm below each crossed beam.'+
          (missing?' '+missing+' blocked by unverified heights or fittings.':'')));
      }
    }
    if(manualMode&&!options.length)return;
    if(comparison.rejected.some(r=>!r.startsWith('Below the minimum'))&&options.length)
      panel.append(words('p','Only layouts that avoid the blocked crossing are shown.'));
    if(!link&&underBeams)options.sort((a,b)=>Number(b.crossings.some(c=>c.kind==='Beam'))-Number(a.crossings.some(c=>c.kind==='Beam')));
    if(link){
      panel.append(words('p','Approved source · '+refText+' · '+source.width+' × '+source.length+' mm. Measured span in this direction '+measure(frame.room.L)+' × '+measure(frame.room.W)+'.'));
      if(comparison.conflicts.length)panel.append(words('p','Original position needs review · '+comparison.conflicts.join(' · ')));
    }

    if(!options.length&&!comparison.rejected.length){
      panel.append(words('p',link?'No verified position found for this product group. Review the reference wall or revise the layout.':marked?'No layout fits every marked area. Drag a corner to enlarge the area or move it away from obstacles.':'No option found at the tested positions. Check measured gaps or review manually.'));
    }
    const buttons=words('div','');buttons.className='preview-choices';buttons.hidden=manualMode||marked;
    const variations=words('div','');variations.className='layout-variants';
    variations.hidden=marked;
    if(marked&&!adjusted)chooser.show(options);
    const readings=panel.querySelector('.layout-readings');
    if(readings&&!manualMode&&!marked&&!link)readings.before(buttons,variations);
    else panel.append(buttons,variations);
    const groups=new Map();
    if(checks.length){
      inspect.className='review-checks';
      inspect.textContent=checks.length+(checks.length===1?' measurement check':' measurement checks')+' · Review before export or pricing →';
      panel.append(inspect);
    }
    let restored;
    for(const option of options){
      const family=catalog.designs.find(d=>d.code===option.designCode);
      const finish=family?.colours.find(c=>c.code===colours[family.code])||family?.colours[0];
      const units=option.units.map(u=>{
        const design=link?catalog.designs.find(d=>d.code===u.family):family;
        const {cols,rows,consoles}=design.sizes.find(s=>s.code===u.code);
        const area=marked&&billing==='separate'?regions.findIndex(r=>geometry.insideMark(u,r))+1:0;
        return {cols,rows,consoles,...u,...(area?{areaId:'mark-'+area,area:'Area '+area}:{}),finish:link?u.finish:finish.code,family:design.code};
      });
      const warnings=geometry.zoneChecks({...frame,top:option.top},units);
      const height=geometry.layoutHeight(frame,units,option.top,units.map(u=>catalog.designs.find(d=>d.code===u.family).installationDrop),minimum);
      if(height.reason)warnings.push(height.reason);
      if(marked&&regions.length>1&&!billing)warnings.push('Choose separate or combined quote areas to see pricing.');
      if(source?.areas?.length>1&&source.units.some(u=>!u.areaId&&(!u.area||source.areas.filter(a=>a.name===u.area).length!==1)))
        warnings.push('Ambiguous approved area names. Re-export the pre layout with area IDs.');
      if(link&&link.file.catalogRevision!==catalog.geometryRevision)warnings.push('Check the approved catalogue revision.');
      const changes={original:'Original positions fit in plan',shift:'Proposed shift',rotate:'Rotate '+option.degrees+'°',
        rearrange:'New arrangement',smaller:'Smaller layout'};
      const needsApproval=link&&(option.change!=='original'||option.crossings.length>0);
      const countOf=list=>list.reduce((sum,u)=>sum+(u.consoles??catalog.designs.find(d=>d.code===u.family).sizes.find(s=>s.code===u.code).consoles),0);
      const count=countOf(units);
      const over=[...new Set(option.crossings.map(c=>c.kind.toLowerCase()))];
      if(geometry.layoutSlab(frame,units)<frame.slab)over.push('sunken slab');
      const label=(link?changes[option.change]:family.name+' · '+finish.name)
        +(over.length?' · Below '+over.join(' & '):'')+(needsApproval?' · approval required':'');
      const quoteUnits=list=>geometry.commercialGroups(list).map(group=>{
        const first=group[0];
        return {...prices.quoteFor({units:group},catalog.designs.find(d=>d.code===first.family),first.finish),
          areaId:first.areaId,area:first.area};
      });
      if(unsaved)warnings.push('Save the survey before pricing.');
      const quoteHold=checks.length?'Complete '+checks.length+' survey check'+(checks.length===1?'':'s')+' first.':
        warnings[0]||(needsApproval?'Reapprove the revised design before quoting.':'');
      const canPrice=!!prices&&!quoteHold;
      const quotes=canPrice?quoteUnits(units):[];
      const subtotal=lines=>lines.some(q=>q.missing)?null:lines.reduce((n,q)=>n+q.subtotal,0);
      const price=!prices?(quoteHold?'Review only':'Ready to quote'):canPrice&&subtotal(quotes)!=null?prices.inr(subtotal(quotes))+' before tax':'Review only · price held';
      const previous=link&&canPrice?subtotal(quoteUnits(source.units)):null;
      if(!link&&!manualMode&&!height.reason&&!height.pending&&!warnings.length){
        state.views.push({units,label:label+' · '+count,build:()=>Object.assign(render(frame,units,catalog),{
          underBeams,minimum,top:option.top,slab:geometry.layoutSlab(frame,units,details.slab)
        })});
      }
      const groupKey=link?option:family.code+'-'+over.join();
      if(!groups.has(groupKey))groups.set(groupKey,[]);
      const group=groups.get(groupKey);
      const btn=choiceButton(label+' · '+count+(count===1?' console · ':' consoles · ')+price,()=>{
        if(!current()||placement||pickingRun||tool)return;
        const switching=!!state.units&&!geometry.sameSelection(state.units,units);
        if(switching){state.recordDesign();state.hasTarget=false;state.targetPortion=false;state.chosenLayout=true;}
        for(const b of buttons.children)b.setAttribute('aria-pressed',String(b===btn));
        if(!link)state.family=family.code;
        state.variant=group.findIndex(v=>v.btn===btn);
        lastPlan.settings={mode,picker:state.picker,regions,marks,colours,minimum,billing,adjusted:state.adjusted,family:state.family,restore:units,manual:state.manual,active:state.active};
        variations.replaceChildren();
        if(marked&&!adjusted)chooser.show(options,family.code,option);
        if(!marked&&group.length>1){
          group.forEach(({btn:target,count,layout},i)=>{
            const parts=layout.length;
            target.hidden=target!==btn;
            const pick=choiceButton('',()=>target.click());
            pick.setAttribute('aria-pressed',String(target===btn));
            pick.append(words('strong','Layout '+(i+1)),view.layoutMap(frame,layout,scenePath),
              words('small',count+' panels · '+parts+(parts===1?' part':' parts')));
            variations.append(pick);
          });
        }
        const product=render(frame,units,catalog);
        Object.assign(product,{underBeams,minimum});
        product.review=!!quoteHold||!!height.pending;
        product.top=option.top;
        product.slab=geometry.layoutSlab(frame,units,details.slab);
        preview=product;state.units=units;
        if(!manualMode)state.focusUnit=i=>{
          state.active=i;lastPlan.settings.active=i;
          if(marked)state.selectMark(regions.findIndex(r=>geometry.insideMark(units[i],r)),false);
          state.syncCommands();
          showGaps(units,i,option);
          if(marked)paintAreas();
        };
        let active=Math.min(state.active,units.length-1);
        if(marked&&!adjusted&&!geometry.insideMark(units[active],regions[marks.index]))
          active=Math.max(0,units.findIndex(u=>geometry.insideMark(u,regions[marks.index])));
        draw();state.focusUnit(active);
        state.syncCommands();
        panel.querySelector('.adjust-layout')?.remove();
        if(!manualMode&&!link){
          const edit=choiceButton('Move frame',()=>redo({adjusted:units,active,selectedByUser:true}));
          edit.className='adjust-layout';
          panel.querySelector('.layout-readings').after(edit);
        }
        panel.querySelector('.finish-picker')?.remove();
        if(!link){
          const picker=words('div','');picker.className='finish-picker';
          picker.append(words('span',finish.name));
          for(const c of family.colours){
            const swatch=choiceButton('',()=>redo({colours:{...colours,[family.code]:c.code},family:family.code,crossing:over.join()}));
            swatch.title=c.name;swatch.setAttribute('aria-label',c.name);
            swatch.setAttribute('aria-pressed',String(c===finish));
            swatch.style.setProperty('--swatch',c.swatch);picker.append(swatch);
          }
          if(marked)panel.querySelector('.marked-designs').append(picker);
          else variations.after(picker);
        }
        panel.querySelectorAll('.sheet-summary,.post-notes,:scope > .plan-jump').forEach(node=>node.remove());
        const summary=words('details','');summary.className='post-notes';
        summary.append(words('summary','Layout details'));
        const heading=(!quoteHold?'Post layout draft · ':'DRAFT · REVIEW ONLY · ')+label;
        const notes=[refText,checks.length?checks.length+(checks.length===1?' open survey check':' open survey checks'):'Confirm installation on site',...warnings,
          link?'Reference W'+(frame.reference+1)+' · '+measure(link.along)+' along, '+measure(link.inset)+' inward':marked?'New proposal · '+regions.length+' marked area'+(regions.length===1?'':'s'):bySize?'New proposal · By size':'New proposal · Automatic',
          comparison.rejected.some(r=>!r.startsWith('Below the minimum'))&&!over.length?'Side clearance layout only. Lowered option failed the minimum height check.':'',
          link?'Original · '+source.units.map(u=>u.code+' '+u.finish).join(', '):'',
          link?'Consoles · '+countOf(source.units)+' selected → '+count+' proposed':'',
          adjusted?'Manually adjusted placement':'',
          'Minimum finished height · '+measure(minimum)+(height.finished!=null?' · Catalogue finished level '+measure(height.finished):''),
          ...(quotes.length>1?quotes.map(q=>(q.area||'Area')+' · '+prices.inr(q.subtotal)+' before tax'):[]),
          previous!=null&&subtotal(quotes)!=null&&previous!==subtotal(quotes)?'Catalogue change before tax · '+prices.inr(subtotal(quotes)-previous):'',
          option.dx||option.dy?'Shift along '+measure(option.dx)+' · inward '+measure(option.dy):'',
          'Offsets from the upper left of the measured bounds at '+Number(frame.angle.toFixed(3))+'° · '+price,
          option.top!=null?'Proposed panel top · '+measure(option.top)+' above floor. Confirm mounting and finished height.':'',
          ...option.crossings.map(c=>c.name+' · '+measure(c.limit+c.clearance-option.top)+' clear below'),
          ...frame.zones.map(z=>z.name+' underside · '+(z.bottom==null?'unmeasured':measure(z.bottom)))].filter(Boolean);
        summary.append(words('h2',heading),...notes.map(n=>words('p',n)));
        const list=words('ol','');
        const gapFrame={...frame,underBeams,underDucts:true,top:option.top};
        const gaps=[];
        for(const u of units){
          const item=words('li',u.code+' · '+u.finish+' · '+measure(u.w)+' × '+measure(u.h)+' · left '+measure(u.x)+' · top '+measure(u.y));
          const readings=geometry.productGaps({...gapFrame,obstacles:[],openings:[]},[u],0);
          // Keep the draft linear in the number of portions. The full list of
          // object and wall distances is recomputed from the imported survey.
          gaps.push({walls:readings.walls.map(({side,wall,mm})=>({side,wall,mm})),margins:readings.margins});
          item.append(words('small',readings.walls.map(g=>g.side+' W'+(g.wall+1)+' '+measure(g.mm)).join(' · ')));
          list.append(item);
        }
        summary.append(list,choiceButton('Print',printDrawing));
        if(switching||settings.replaying||!settings.restore || !JSON.parse(savedRaw)?.post || JSON.parse(savedRaw)?.post?.review)
          saveDesign({catalogRevision:catalog.geometryRevision,mode,adjusted:!!adjusted,billing,minimum,colours,
            regions:frame.regions,referenceWall:frame.reference,underBeams,placements:units});
        const downloads=postDownloads(()=>{
          const scene=postScene(heading,units,frame,notes,product.paths,geometry);
          return state.includeReadings&&state.readingLayout===units?annotatePlan(scene,frame,state.readings):scene;
        },
          ()=>downloadFile(JSON.stringify({format:'sunrooof-measured-post-v1',status:'draft',measurement:JSON.parse(roomFile(currentName(),actions)),units:'mm',catalogRevision:catalog.geometryRevision,mode,adjusted:!!adjusted,billing,minimum,colours,regions:frame.regions,referenceWall:frame.reference,underBeams,top:option.top,crossings:option.crossings,change:option.change||'new',checks,notes,placements:units.map((u,i)=>({...u,corners:unitPoints(frame,u),gaps:gaps[i]})),quotes},null,2),'application/json',' - post draft.json'));
        const quote=choiceButton(checks.length?'Review for quotation':'Quotation',async()=>{
          if(checks.length){inspect.click();return;}
          const status=downloads.querySelector('small');
          status.textContent=quoteHold;
          if(quoteHold){if(!billing&&regions.length>1)$('areaBilling')?.focus();return;}
          quote.disabled=true;
          try{
            const selectedRaw=savedRaw;
            const validate=()=>{
              if(!current()||!downloads.isConnected||preview!==product||!currentCopy()||selectedRaw!==savedRaw&&!receiptOnly(selectedRaw,savedRaw)||saveProblem||unsaved)
                throw Error('Save and reopen the current layout before quoting.');
              if(fieldChecks(walls,objects,details).length)throw Error('Review the survey before quoting.');
            };
            validate();
            const [{openQuotation},{savedLayout},{validateHandoff}]=await Promise.all([
              import('./quotation.js'),import('./quote-rooms.js'),plannerModule('post-handoff')]);
            validate();
            openQuotation({groups:geometry.commercialGroups(units),catalog,room:currentName(),rendered:quoteView(key,actions,units,frame),site:details.site,siteClient:details.siteClient,siteFloor:details.siteFloor,
              scene:getScene(),product:product.group,scenePath,validate,exportVersion,
              extras:rooms.filter(r=>r.key!==key).map(r=>{
                try{
                  const post=JSON.parse(roomStore.getItem(r.key))?.post;
                  return {...r,reason:!post||post.cleared?'Save a ceiling layout first.':post.review?'Check the layout first.':''};
                }catch{return {...r,reason:'Open this room to check the saved drawing.'};}
              }).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)),readExtra:r=>{
                const raw=roomStore.getItem(r.key);
                const layout=savedLayout(JSON.parse(raw),{catalog,rules,engine,validateHandoff,
                  checks:(w,o,d)=>fieldChecks(w,o,d,r.key)});
                return {groups:layout.groups,site:layout.site,plan:()=>({scene:layout.scene(),product:render(layout.frame,layout.units,catalog).group,rendered:quoteView(r.key,JSON.parse(raw).actions,layout.units,layout.frame)}),
                  validate:()=>{
                    const fresh=roomStore.getItem(r.key);
                    if(raw!==fresh&&!receiptOnly(raw,fresh))throw Error(r.name+' changed. Open the quotation again.');
                    return JSON.parse(fresh).sync;
                  }};
              },
              currentSync:()=>JSON.parse(savedRaw)?.sync,links:workspaceId&&cloud?.proposals,
              linkStore:roomStore,verifyRooms:workspaceId&&cloud?.verifyRooms,
              signIn:()=>{if(cloud)$('cloud').click();},loadRates:workspaceId&&cloud?.quotationFile});
          }catch(err){status.textContent=err.message;}
          finally{quote.disabled=false;}
        });
        quote.className='quote-open';
        downloads.querySelector('small').before(quote);
        if(quoteHold||height.pending)summary.open=true;
        panel.append(downloads,summary,planJump(panel,'Back to design','.plan-modes'));
      });
      btn.hidden=group.length>0;
      group.push({btn,count,layout:units});
      btn.dataset.design=units[0].family;
      if(finish)btn.style.setProperty('--finish',finish.swatch);
      btn.dataset.crossing=over.join();
      const name=link?label:family.name+(option.compact?' · Fewer consoles':'');
      btn.replaceChildren(words('strong',name),words('span',count+(count===1?' console':' consoles')+(over.length&&!link?' · Below '+over.join(' & '):'')),words('small',price));
      if(settings.restore&&geometry.sameSelection(settings.restore,units))restored=btn;
      buttons.append(btn);
    }
    if(settings.restore){
      if(restored&&!settings.stale)restored.click();
      else{
        buttons.replaceChildren();
        panel.append(words('p','Saved layout needs review. The reference, catalogue or verified fit has changed. No replacement was selected.'),
          choiceButton('Find new layouts',()=>redo({family:undefined,adjusted:null})));
      }
      return;
    }
    const preferred=link?[]:[...buttons.children].filter(b=>b.dataset.design===settings.family);
    if(!link&&settings.family&&!preferred.length&&options.length){
      buttons.before(words('p','Previous design or finish does not fit. Showing another available design.'));
    }
    const preferredGroup=preferred.filter(b=>b.dataset.crossing===(settings.crossing??preferred[0]?.dataset.crossing));
    (preferredGroup[settings.variant]||preferredGroup[0]||preferred[0]||buttons.firstChild)?.click();
  }catch(error){
    if(!current())return;
    const unavailable=/failed to fetch|importing a module|module script|load failed|networkerror|could not load|layout search failed/i.test(error.message);
    if(!unavailable){
      panel.replaceChildren(words('p',error.message));
      if(settings.restore||settings.repair)panel.append(choiceButton('Start Fresh',()=>showPlan(false,{mode:'marked',picking:true})));
      else panel.append(inspect);
      return;
    }
    const message=words('p','Ceiling layout could not load. Reconnect to the local planner and try again. '+
      (unsaved?'Save your survey edits first.':'Your saved measurements are still on this device.'));
    message.setAttribute('role','alert');
    // Browsers can remember failed module imports for the page lifetime.
    const retry=choiceButton('Reload planner',()=>{
      if(current()&&!unsaved)location.reload();
    });
    panel.replaceChildren(message,...(unsaved?[]:[retry]),choiceButton('Back to survey',()=>$('closePlan').click()));
  }
}
$('closePlan').onclick=()=>{closePlan();draw();};
function compactPlan(plan){
  const {catalogRevision,mode,adjusted,billing,minimum,colours,regions,referenceWall,underBeams,placements}=plan;
  return {format:'sunrooof-measured-post-v1',units:'mm',catalogRevision,mode,adjusted,billing,minimum,colours,
    ...(plan.pendingFit?{pendingFit:true,review:true}:plan.review?{review:true}:{}),
    regions,referenceWall,underBeams,placements:placements.map(({code,family,rotated,x,y,w,h,finish})=>
      ({code,family,rotated,x,y,w,h,finish}))};
}
function saveDesign(plan){
  if(!roomReadable||unsaved||!savedRaw)return;
  try{
    const post=plan.cleared?{mode:'marked',cleared:true,regions:[],placements:[]}:compactPlan(plan),old=JSON.parse(savedRaw);
    if(JSON.stringify(old.post)===JSON.stringify(post)&&!postPlan?.replaying&&!plan.cleared)return;
    if(!currentCopy())throw Error('Another tab changed this room.');
    saveWithHistory(post);
    saveProblem='';cloud?.schedule();
  }catch(e){
    saveProblem='Design not saved. Save the layout file before leaving. '+e.message;
    $('saved').textContent='Design not saved';$('saved').title=saveProblem;
    $('options').prepend(words('p',saveProblem));cloud?.paint();
  }
}
$('planNow').onclick=$('layout').onclick=async()=>{
  if(lastPlan?.roomKey===key&&lastPlan.revision===JSON.stringify(actions))
    return showPlan(lastPlan.underBeams,lastPlan.settings);
  const raw=savedRaw,room=key,post=JSON.parse(raw)?.post;
  if(!post||unsaved)return showPlan();
  if(post.cleared&&post.mode==='marked')return showPlan(false,{mode:'marked',picking:true});
  try{
    const [geometry,catalog]=await Promise.all([import('./placement.js'),plannerData('catalog')]);
    if(key!==room||postPlan||unsaved||JSON.stringify(JSON.parse(savedRaw)?.post)!==JSON.stringify(post))return;
    const details=roomDetails(actions);
    const frame=geometry.measuredFrame(steps(),features(),details,details.approved?.wall);
    const selection=geometry.readPostSelection(post,frame,catalog,!!details.approved);
    return showPlan(selection.underBeams,selection);
  }catch{
    if(key!==room||savedRaw!==raw)return;
    document.body.classList.add('planning');
    $('options').replaceChildren(words('p','Cannot restore this layout. Check measurements and catalogue.'),
      choiceButton('Find new layouts',()=>showPlan()),choiceButton('Start Fresh',()=>showPlan(false,{mode:'marked',picking:true})));
  }
};
$('linkPre').hidden=!plannerRoot;
$('linkPre').onclick=()=>{
  $('surveyMenu').open=false;
  const details=roomDetails(actions),walls=wallsFor(steps());
  const dialog=$('preSheet'),select=$('preRoom'),ref=$('preWall'),message=$('preMessage');
  let file=null;
  const straight=walls.filter(w=>!w.rise);
  ref.replaceChildren(...straight.map(w=>new Option('W'+(w.index+1)+' · '+measure(w.length),w.index)));
  if(details.approved)ref.value=details.approved.wall;
  const setFile=data=>{
    file=data;select.replaceChildren(...(data?.rooms??[]).map((r,i)=>new Option(r.name+' · '+r.width+' × '+r.length+' mm',i)));
    message.textContent=data?[data.client,data.version,data.approval.reference,'→ '+currentName()].filter(Boolean).join(' · '):'Choose the approved handoff JSON from the pre-planner.';
  };
  setFile(details.approved?.file);
  put($('preAlong'),details.approved?.along??0);put($('preInset'),details.approved?.inset??0);
  $('preFile').value='';$('unlinkPre').hidden=!details.approved;
  $('preFile').onchange=async()=>{
    const chosen=$('preFile').files[0];if(!chosen)return;
    setFile(null);
    try{
      if(chosen.size>4e6)throw Error('Choose a handoff under 4 MB.');
      const [mod,catalog,raw]=await Promise.all([plannerModule('post-handoff'),plannerData('catalog'),chosen.text()]);
      if($('preFile').files[0]===chosen)setFile(mod.validateHandoff(JSON.parse(raw),catalog));
    }catch(err){message.textContent=err.message;}
  };
  function save(approved){
    const next={...details,approved};
    checkpoint(structuredClone(actions));actions=actions.filter(a=>a.type!=='survey').concat(next);
    dialog.close();persist();showPlan();
  }
  $('unlinkPre').onclick=()=>save(undefined);
  $('preForm').onsubmit=e=>{
    e.preventDefault();
    try{
      if(!file||!ref.value||!select.value)throw Error('Select a source and straight reference wall.');
      const wall=Number(ref.value);
      const source=file.rooms[Number(select.value)];
      const next={wall,along:measuredGap($('preAlong')),inset:measuredGap($('preInset')),file:{...file,rooms:[source]}};
      if(JSON.stringify(next).length>500000)throw Error('Choose a smaller handoff.');
      save(next);
    }catch(err){message.textContent=err.message;}
  };
  $('closePre').onclick=()=>dialog.close();dialog.showModal();
};
function identityFields(f){
  if(!f)return {};
  return Object.fromEntries(['uid','heightReading','beamUnits','tapeUnits','sillReference','tapeReading','stairs','outlets','sprinklers','destination'].filter(k=>f[k]!=null).map(k=>[k,f[k]]));
}
function objectId(f){return f.uid??=Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');}
function replaceObject(original,f){
  if(!original)return actions.concat(f);
  if(!actions.includes(original))throw Error('Select the object again.');
  return actions.map(a=>a===original?f:a);
}
function rebuildActions(next){
  const walls=wallsFor(next.filter(a=>a.type==='wall'));
  const objects=next.filter(a=>a.type==='feature'),rebuilt=rebuildRoutes(objects,walls);
  for(const f of rebuilt)addFeature(walls,rebuilt.filter(o=>o!==f),f);
  let i=0;return next.map(a=>a.type==='feature'?rebuilt[i++]:a);
}
function choosePoint(message,onPoint){
  pickMessage=message;
  $('cancelPick').hidden=false;document.body.classList.add('picking');
  pickAnchor=(pt,id)=>{
    if(pt && onPoint(pt,id)===false)return;
    if(!pt)onPoint(null);
    if(pickAnchor===handler){
      pickAnchor=null;pickMessage='';beamPicking=false;
      $('cancelPick').hidden=true;document.body.classList.remove('picking');
    }
    draw();
  };
  const handler=pickAnchor;
  draw();board.scrollIntoView({block:'center'});
}
const readingControls='<label>Measure from<select class="height-from"><option value="slab">Slab</option><option value="floor">Floor</option><option value="beam">Bottom of a beam</option></select></label><label class="beam-row">Reference beam<select class="height-beam"></select></label><button type="button" class="pick-beam">Tap beam on plan</button><label><span class="reading-label">Distance</span><input class="height-mm" placeholder="e.g. 20 cm or 6 in"></label>';
function inputLevels(kind){
  if(kind==='WallCutout')return verticalFields(kind);
  const labels={
    drop:heightDistance('slab',kind,false),underside:heightDistance('floor',kind,false),
    localSlab:'Floor to slab here, if different',upperLevel:'Floor to slab or shed here',
    sill:kitchenRoom()?'Floor to bottom of window / Sill':'Floor to bottom of window',
    height:kind==='Door'&&kitchenRoom()?'Door height / Lintel':gapTypes.has(kind)?'Opening height':'Floor to top',
    depth:planOnlyKinds.has(kind)?'Depth':'Thickness, top to bottom'
  };
  return verticalFields(kind).map(([key,title])=>[key,labels[key]||title]);
}
function heightDistance(ref,kind,unit=true){
  const object=(catalogue[kind]?.label||'object').replace(/^([A-Z])(?=[a-z])/,c=>c.toLowerCase());
  if(kind==='SunkenSlab')return (ref==='floor'?'Floor to bottom of sunken slab':'Drop from main slab')+(unit?' ('+unitName()+')':'');
  const start=ref==='sunken'||ref?.startsWith('sunken:')?'Sunken slab':ref==='floor'?'Floor':ref==='beam'?'Bottom of beam':'Slab';
  return start+(pipeKinds.has(kind)&&ref!=='floor'?' to top of ':' to bottom of ')+object+(unit?' ('+unitName()+')':'');
}
// Only ask on an explicit action. Preview, redraw and restore must not
// acknowledge a height or change a saved reading. Group equal route levels.
function confirmPipeHeights(items){
  const slab=roomDetails(actions).slab,objects=features(),confirmed=new Set();
  for(const f of items){
    if(pipeHeightIssue(f,slab,objects)!=='low')continue;
    const bottom=bottomHeight(f,slab,objects),distance=measure(bottom);
    if(!confirmed.has(bottom)){
      const hi=document.documentElement.lang==='hi';
      const message=hi?'पाइप का निचला हिस्सा फर्श से सिर्फ '+distance+' ऊपर है। क्या यह सही है? अगर छत से नापा है तो वापस जाकर पक्की छत चुनें।':
        'The bottom of the pipe is only '+distance+' above the floor. Is that correct? If you measured down from the slab, cancel and choose Slab.';
      if(!window.confirm(message))throw Error(hi?'पाइप की ऊँचाई और नाप कहाँ से लिया है, जाँचें।':'Check the pipe height and where you measured from.');
      confirmed.add(bottom);
    }
    const reading=f.heightReading??(f.drop!=null?{from:'slab',mm:f.drop}:{from:'floor',mm:bottom});
    f.heightReading={...reading,confirmedBottomMm:bottom};
  }
}
function mountReading(el,initial,original,kind=original?.kind,size=null){
  el.innerHTML=readingControls;
  const currentKind=()=>el.id==='routeReading'?$('routeKind').value:kind;
  const diameter=()=>size?inputMm(size):original&&pipeKinds.has(original.kind)?serviceDiameter(original):null;
  el.querySelector('.height-mm').dataset.object=catalogue[kind]?.label||'';
  const select=el.querySelector('.height-from'),beams=el.querySelector('.height-beam'),mm=el.querySelector('.height-mm');
  mm.required=needsBottom(kind)||kind==='Beam';
  beams.add(new Option('Choose beam',''));
  for(const [i,b] of features().entries())if(b!==original&&['Beam','Girder'].includes(b.kind)){
    beams.add(new Option(featureName(b)+' · W'+(b.wall+1)+' · object '+(i+1),beamId(b)??previewBeamId(b,objectId({}))));
  }
  if(initial?.from==='beam'&&![...beams.options].some(o=>o.value===initial.beam))beams.add(new Option('Missing beam · choose again',initial.beam));
  const slab=original?.localSlab??original?.upperLevel??roomDetails(actions).slab;
  // Default to the floor. A team working from slab drops can keep that
  // convention across consecutive objects in this room.
  const recent=features().findLast(f=>f.kind!=='SunkenSlab'&&['floor','slab'].includes(f.heightReading?.from));
  if(kind!=='SunkenSlab'){
    let index=0;
    for(const f of features().filter(f=>f.kind==='SunkenSlab')){
      index++;
      const id=beamId(f)??previewBeamId(f,objectId({}));
      const level=bottomHeight(f,roomDetails(actions).slab,features());
      if(level>0&&!f.approximate)select.add(new Option('Sunken slab SS'+index+' · '+measure(level),'sunken:'+id));
    }
  }
  const fromSlab=initial?.from==='sunken'?'sunken:'+initial.slabId:null;
  if(fromSlab&&![...select.options].some(o=>o.value===fromSlab))select.add(new Option('Check sunken slab',fromSlab));
  const readingFor=value=>select.value.startsWith('sunken:')?{from:'sunken',slabId:select.value.slice(7),mm:value}:
    {from:select.value,mm:value,...(select.value==='beam'?{beam:beams.value}:{})};
  select.value=fromSlab||initial?.from||(slab==null?'floor':recent?.heightReading.from??'floor');
  if(Object.hasOwn(units,savedUnits(original).level))setEntryUnit(mm,savedUnits(original).level);
  put(mm,toFirstEdgeMm(currentKind(),select.value,initial?.mm,diameter()),kind==='Beam'?3:8);
  beams.value=initial?.beam||'';
  if(kind==='SunkenSlab'){
    select.querySelector('[value=beam]').hidden=true;
    select.options[0].textContent='Main slab';
    if(!initial)select.value='slab';
    mm.required=true;
  }
  const level=document.createElement('output');level.className='ac-drop';el.append(level);
  const preview=()=>{
    const baseInput=el.closest('form')?.querySelector('#new_localSlab,#new_upperLevel,#routeLocalSlab,#heightArea');
    const base=baseInput?.value?inputMm(baseInput):baseInput?roomDetails(actions).slab:slab;
    const object=currentKind(),value=toBottomMm(object,select.value,inputMm(mm),diameter());
    const bottom=bottomHeight({heightReading:readingFor(value)},select.value.startsWith('sunken:')?roomDetails(actions).slab:base,features());
    if(pipeKinds.has(object)&&bottom>0&&bottom<lowPipeMm){
      level.hidden=false;level.classList.add('needs-check');
      level.textContent=document.documentElement.lang==='hi'?'फर्श से पाइप तक सिर्फ '+measure(bottom)+'। नाप जाँचें।':
        'Only '+measure(bottom)+' above the floor. Check where you measured from.';
      return;
    }
    level.hidden=!Number.isFinite(value)||value<0||!Number.isFinite(bottom)||(select.value==='floor'&&base==null);
    if(level.hidden)return;
    const top=bottom+(pipeKinds.has(object)&&diameter()>0?diameter():0);
    const error=bottom<=0||base!=null&&top>base+1e-6;
    level.classList.toggle('needs-check',error);
    level.textContent=error?'Check where you started measuring. This height falls outside the room.':select.value==='floor'?
      'Drop below slab · '+measure(base-bottom):
      (pipeKinds.has(object)&&select.value==='slab'?'Slab to bottom · '+measure(value)+' · ':'')+'Floor to bottom · '+measure(bottom);
  };
  mm.addEventListener('input',preview);
  if(size&&(pipeKinds.has(kind)||el.id==='routeReading'))size.addEventListener('input',preview);
  el.closest('form')?.querySelectorAll('#new_localSlab,#new_upperLevel,#routeLocalSlab').forEach(input=>input.addEventListener('input',preview));
  const update=()=>{
    preview();
    mm.placeholder='e.g. '+formatLength(select.value==='floor'?2500:200,fieldUnit(mm));
    el.querySelector('.beam-row').hidden=select.value!=='beam';el.querySelector('.pick-beam').hidden=select.value!=='beam';
    el.querySelector('.reading-label').textContent=kind==='Beam'?
      beamReadingTitle(select.value)+(initial?'':' · Required'):heightDistance(select.value,currentKind());
  };
  // Start a blank reading in the width or outside diameter's unit. Keep
  // existing measurements and an explicit choice of tape independent.
  if(size&&(kind==='Beam'||pipeKinds.has(kind)||el.id==='routeReading')){
    let picked=false;
    mm.addEventListener('entry-unit',()=>{picked=true;update();});
    size.addEventListener('entry-unit',()=>{
      if(!picked&&!mm.value.trim()&&(kind==='Beam'||pipeKinds.has(currentKind()))){
        setEntryUnit(mm,fieldUnit(size));update();
      }
    });
  }
  // Values belong to the surface (and specific beam) they were measured from.
  const keyForReading=()=>(pipeKinds.has(currentKind())?'pipe:':'')+(select.value==='beam'?'beam:'+beams.value:select.value);
  const readings=new Map();
  let reference=keyForReading();
  const changeReference=()=>{
    const key=keyForReading();
    if(key!==reference){
      readings.set(reference,captureReading(mm));
      restoreReading(mm,readings.get(key));
      reference=key;
      mm.dispatchEvent(new Event('input',{bubbles:true}));
    }
    update();
  };
  select.oninput=select.onchange=beams.oninput=beams.onchange=changeReference;
  if(el.id==='routeReading')$('routeKind').addEventListener('input',changeReference);
  if(!initial&&el.id==='routeReading'){
    let buttons;
    const refresh=()=>{
      buttons?.remove();
      if(select.value==='beam')return;
      const options=features().slice().reverse().flatMap(f=>{
        const r=f.heightReading??(f.drop!=null?{from:'slab',mm:f.drop}:null);
        if(r?.from!==select.value||pipeKinds.has(f.kind)!==pipeKinds.has(currentKind()))return [];
        const gap=toFirstEdgeMm(f.kind,r.from,r.mm,pipeKinds.has(f.kind)?serviceDiameter(f):null);
        return Number.isFinite(gap)&&gap>=0?[[gap,f.approximate,catalogue[f.kind].label]]:[];
      });
      buttons=suggestValues(mm,options,$('routeEstimate'),select.value==='floor'?'Floor':pipeKinds.has(currentKind())?'Slab to top':'Drop');
    };
    select.addEventListener('input',refresh);$('routeKind').addEventListener('input',refresh);refresh();
  }
  update();
  el.querySelector('.pick-beam').onclick=()=>{
    const dialog=el.closest('dialog');
    dialog?.close();beamPicking=true;
    choosePoint('Tap the beam that the tape starts from.',(p,id)=>{
      if(p){
        const b=features()[Number(id)];
        if(!b||b===original||!['Beam','Girder'].includes(b.kind)){pickMessage='Tap a beam or girder on the plan.';draw();return false;}
        beams.value=beamId(b);beams.dispatchEvent(new Event('input',{bubbles:true}));
      }
      dialog?.showModal();return true;
    });
  };
  return ()=>{
    if(!mm.value.trim())return null;
    const value=toBottomMm(currentKind(),select.value,measuredGap(mm),diameter());
    if(!Number.isFinite(value))throw Error('Enter the outside diameter.');
    if(select.value==='floor'&&value<=0)throw Error('Enter a height above the floor.');
    if(select.value==='beam'&&!features().some(b=>['Beam','Girder'].includes(b.kind)&&beamId(b)===beams.value))throw Error('Choose the beam used for this measurement.');
    const reading=readingFor(value);
    if(initial?.confirmedBottomMm!=null&&initial.from===reading.from&&initial.mm===value&&
      initial.beam===reading.beam&&initial.slabId===reading.slabId)reading.confirmedBottomMm=initial.confirmedBottomMm;
    if(reading.from==='sunken'&&!features().some(f=>f.kind==='SunkenSlab'&&!f.approximate&&beamId(f)===reading.slabId))
      throw Error('Check the sunken slab used for this reading.');
    return reading;
  };
}
// Preserve the tape reference when editing a saved object or a two-end run.
// The old drop input is retained for the form's existing geometry preview.
function editLevel(prefix,kind,old){
  const input=$(prefix+'drop');
  if(!input||!$('fields').contains(input))return;
  const initial=storedHeight(old);
  const label=input.closest('label'),row=document.createElement('div');
  row.style.gridColumn='1 / -1';
  label.before(row);label.hidden=input.disabled=true;
  const size=prefix==='out_'?$('out_pipeDiameter'):prefix==='run_'?$('runWidth'):$('width');
  const read=mountReading(row,initial,old,kind,size);
  if(kind==='Beam')row.querySelector('[value=beam]').hidden=true;
  const underside=$(prefix+'underside');
  if(underside&&initial?.from==='floor'&&initial.mm===old?.underside)
    underside.closest('label').hidden=underside.disabled=true;
  return f=>{
    const reading=read();
    if(!reading)throw Error('Enter the height from the floor or the drop from the slab.');
    if(reading.from===initial?.from&&reading.mm===initial.mm&&reading.beam===initial.beam&&reading.slabId===initial.slabId&&old?.kind===kind)return;
    delete f.roomLevel;
    Object.assign(f,applyHeight(f,reading));
  };
}
$('heightTool').onclick=()=>{
  const f=activeObject();if(!f)return;
  const dialog=$('heightSheet'),original=placement?placement.original:f;
  dialog.querySelector('h2').textContent=featureName(f)+' height';
  $('heightIssue').hidden=true;
  const initial=storedHeight(f)??(f.kind==='AC'||!roomDetails(actions).slab?{from:'floor'}:null);
  // A required beam drop in Finish survey is measured down from the slab.
  // Preserve any existing height and the reference used to take it.
  const missingDrop=guideReturn&&f.kind==='Beam'&&!initial&&roomDetails(actions).slab;
  const read=mountReading($('heightFields'),missingDrop?{from:'slab'}:initial,f);
  if(f.kind==='Duct'&&f.section!=='round'&&!(f.depth>0)){
    $('heightFields').insertAdjacentHTML('beforeend',number('heightDepth','Thickness, top to bottom (mm)',.01));
    setKeypad($('heightDepth'));
  }
  const batch=!placement&&f.route?routeHeightGroups(features()).get(f):null;
  if(batch?.length>1)$('heightFields').insertAdjacentHTML('beforeend',
    '<label class="inline-check"><input type="checkbox" id="sameRouteLevel"> Same height on all '+batch.length+' connected sections</label>');
  if(f.kind!=='SunkenSlab'&&!f.upperLevel&&(slabAreas(features()).size||f.localSlab)){
    $('heightFields').insertAdjacentHTML('beforeend',number('heightArea','Local floor to slab (mm)',.01,false));
    put($('heightArea'),f.localSlab);areaPicker($('heightArea'),f);
    $('heightArea').addEventListener('input',()=>$('heightFields').querySelector('.height-mm').dispatchEvent(new Event('input')));
  }
  if(f.kind==='AC')showAcDrop($('heightFields').querySelector('.height-mm'),f,$('heightFields').querySelector('.height-from'));
  $('heightError').textContent='';dialog.showModal();
  const readHeightEdit=()=>{
    const next=applyHeight(f,read());
    saveTapeUnits(next,{...savedUnits(f),level:fieldUnit($('heightFields').querySelector('.height-mm'))});
    if($('heightDepth'))next.depth=val('heightDepth');
    if($('heightArea')){
      next.localSlab=$('heightArea').value?val('heightArea'):null;
      if(next.localSlab!=null&&!(next.localSlab>0))throw Error('Check the slab height.');
      useArea(next,$('heightArea'));
    }
    requireSiteMeasurements(next,roomDetails(actions).slab,features());
    assertHeightReference(next,original,features());
    return next;
  };
  watchMeasurements($('heightForm'),readHeightEdit);
  $('heightForm').onsubmit=e=>{
    e.preventDefault();
    try{
      const next=readHeightEdit();
      confirmPipeHeights([next]);
      if(placement){
        if($('heightArea')){
          placement.areaOverride={localSlab:next.localSlab,slabArea:next.slabArea};
          put($('p_localSlab'),next.localSlab);
        }
        placement.measuredHeight=next.heightReading;
        placement.tapeUnits={...savedUnits(next)};
        if($('heightDepth'))put($('p_depth'),next.depth);
        if(placement.pipeReference)setPipeGap(next.heightReading);
        else if($('p_drop'))put($('p_drop'),next.drop??'');
        if($('p_underside'))put($('p_underside'),next.underside??'');
        refreshPlacement();
      }else{
        let changed=replaceObject(original,next);
        if(batch?.length>1&&$('sameRouteLevel').checked){
          if(!next.heightReading)throw Error('Measure the height first.');
          if((next.localSlab??null)!==(original.localSlab??null)||(next.slabArea??null)!==(original.slabArea??null))throw Error('Save the local level separately before sharing a height.');
          changed=changed.map(item=>{
            if(!batch.includes(item))return item;
            const shared=applyHeight(item,{...next.heightReading});
            assertHeightReference(shared,item,features());
            requireSiteMeasurements(shared,roomDetails(actions).slab,features());
            return shared;
          });
        }
        const list=rebuildActions(changed);
        checkpoint(structuredClone(actions));actions=list;inspected=features().find(o=>o.uid===next.uid&&next.uid)||next;persist();
      }
      dialog.close();
    }catch(err){$('heightError').textContent=err.message;}
  };
};
function assertHeightReference(next,original,objects){
  if(!next.heightReading || next.heightReading.from!=='beam')return;
  const seen=new Set(original?.uid?[original.uid]:[]);
  for(let r=next.heightReading;r?.from==='beam';){
    if(seen.has(r.beam))throw Error('A beam cannot reference itself through another object.');
    seen.add(r.beam);const beam=objects.find(b=>beamId(b)===r.beam && ['Beam','Girder'].includes(b.kind));
    if(!beam)throw Error('Choose an existing beam.');r=beam.heightReading;
  }
}
$('heightCancel').onclick=()=>$('heightSheet').close();
$('editShape').onclick=()=>{const f=placement?.original||inspected;if(f)featureForm(f.kind,f);};
$('quickTools').onclick=e=>{
  const id=e.target.closest('[data-do]')?.dataset.do;
  if(id&&!$(id).hidden)$(id).click();
};
$('dragSize').onclick=()=>{
  if(!placement||!lastValid)return;
  placement.resizing=!placement.resizing;draw();
};
board.addEventListener('pointercancel',()=>endResize(true));
$('quickDelete').onclick=()=>{
  const f=placement?.original??inspected;
  if(!f||changedPlacement())return;
  try{
    if(!currentCopy())throw Error('This room changed in another tab. Reload it first.');
    removeSelection(f);commandNotice('Deleted. Undo to restore.');
  }catch(err){$('guideLevel').textContent=err.message;}
};
$('copySize').onclick=()=>{
  const f=placement?.original||inspected;if(!f)return;
  resetPlacement();
  const vertical=Object.fromEntries(inputLevels(f.kind).map(([k])=>[k,f[k]??null]));
  if(f.roomLevel)vertical.roomLevel=f.roomLevel;
  if(f.localSlab)vertical.localSlab=f.localSlab;
  if(f.slabArea)vertical.slabArea=f.slabArea;
  if(f.heightReading)vertical.heightReading={...f.heightReading};
  sizes={width:f.width??f.span,span:f.span,mode:f.fitWall?'full':'custom',rotation:f.rotation,
    round:f.shape==='round'||f.section==='round',vertical,heightReading:vertical.heightReading,
    pointOnly:f.pointOnly,approximate:f.approximate,ceilingRole:f.ceilingRole};
  tool=f.kind;draw();board.scrollIntoView({block:'center'});
};
function turnPlacement(fitAcross=false){
  if(!placement||!lastValid)return;
  const walls=wallsFor(steps());
  let next;
  try{
    next=(fitAcross?fitBeamAxis:rotatePlacement)(walls,lastValid);
  }catch(err){
    // A measured length never changes silently. Let the user explicitly
    // accept a new wall-to-wall length when a fixed beam is too long.
    if(!fitAcross&&lastValid.kind==='Beam'&&!lastValid.fitWall){
      const beam=lastValid;
      let fitted;
      try{fitted=fitBeamAxis(walls,beam,!beam.rotation);}catch{/* No verified bay on this axis. */}
      if(fitted&&fitted.span<beam.span-1e-6){
        const accept=choiceButton('Rotate & fit to '+measure(fitted.span),()=>{
          if(lastValid===beam)applyTurn(walls,fitted);
        });
        accept.id='rotateFit';
        $('guideLevel').replaceChildren(measure(beam.span)+' is too long here. ',accept);
        return;
      }
    }
    $('placeError').textContent=err.message;
    $('guideLevel').textContent=err.message;
    return;
  }
  applyTurn(walls,next);
}
function applyTurn(walls,next){
  const frame=straightFrame(walls,next);
  Object.assign(placement,{w:walls[next.wall],anchor:frame.at(frame.L/2,frame.W/2),side:next.side,
    dirty:true,moved:true,turned:true,reverse:false,sideLocked:false,resizing:false,startEntered:false,clearanceEntered:false});
  delete placement.aligned;delete placement.station;
  if(next.fitWall){
    delete placement.trimmed;
    placement.station=next.run+next.span/2;
    $('mode').value='full';
  }
  $('orient').value=next.rotation?'across':'wall';
  put($('pos'),next.run);put($('clear'),next.gap);
  refreshPlacement();
}
$('rotateObject').onclick=()=>turnPlacement();
$('measureUnit').onchange=()=>{
  const inputs=placement?$('place').querySelectorAll('[data-length],#nearGap,#farGap,#pos'):[];
  if(!switchUnits($('measureUnit'),inputs,$('placeError')))return;
  if(placement)refreshPlacement();else draw();
};
$('firstWall').onclick=()=>wallForm();
$('surveyScope').onchange=()=>{
  const details={...roomDetails(actions),scope:$('surveyScope').value};
  checkpoint(structuredClone(actions));actions=actions.filter(a=>a.type!=='survey').concat(details);persist();
  if(details.scope==='passage'&&!details.passageWidth)$('roomDetails').click();
};
$('layerFilter').onchange=e=>{
  const box=e.target;
  if(box.checked)hiddenLayers.delete(box.value);else hiddenLayers.add(box.value);
  if(inspected&&!visibleLayer(inspected.kind))inspected=null;
  showLayers();draw();
};
document.addEventListener('click',e=>{if(!e.target.closest('#layerMenu'))$('layerMenu').open=false;});
$('showGaps').onchange=draw;
$('allLabels').onchange=draw;
$('showSizes').checked=true;
let sizesOverride=false;
$('showSizes').onchange=()=>{sizesOverride=true;draw();};
narrowWorkspace.addEventListener('change',()=>{
  if(!sizesOverride)$('showSizes').checked=true;
  draw();
});

// Direct drawing stays outside the room history until Done. The draft stores
// tape readings, not pointer coordinates for each corner.
const inkArrow=angle=>['→','↓','←','↑'][screenDirection(angle)/90];
// Keep accepted runs separate from the saved room and cloud outbox. A changed
// drawing must never inherit offsets or object contacts from an older room.
function routeKey(){return key+'-pending-route';}
function clearRouteDraft(){
  try{roomStore.removeItem(routeKey());}catch{}
}
function rememberRoute(){
  ink.draftSaved=false;
  $('saved').textContent='Unsaved route';
  if(ink.legs.length===(ink.existing?.legs.length??0)){clearRouteDraft();return;}
  if(unsaved||!ink.anchor.offsets.every(o=>Number.isFinite(o.gap)))return;
  try{
    const {defaults,width,sketching,snapshot,history}=ink;
    const draft={defaults,width,sketching,snapshot,extend:ink.existing?.root.uid,base:JSON.parse(savedRaw).actions};
    // A zero gap on the negative side has a different centre offset.
    const encode=()=>JSON.stringify(draft,(k,v)=>k==='gap'&&Object.is(v,-0)?'-0':v);
    const undo={past:history.past,future:history.future};
    if(JSON.stringify(undo).length<100000)draft.undo=undo;
    try{roomStore.setItem(routeKey(),encode());}
    catch(e){
      if(!draft.undo)throw e;
      delete draft.undo;
      roomStore.setItem(routeKey(),encode());
    }
    ink.draftSaved=true;
    $('saved').textContent='Draft saved';
  }catch{inkWarning('Route draft could not be saved. Finish before leaving.');}
}
function offerRouteDraft(){
  if(!savedRaw||ink||placement)return false;
  let draft;
  try{
    draft=JSON.parse(roomStore.getItem(routeKey()),(k,v)=>k==='gap'&&v==='-0'?-0:v);
    if(!draft||JSON.stringify(draft.base)!==JSON.stringify(JSON.parse(savedRaw).actions))return false;
    const {defaults,width,snapshot}=draft;
    if(!routeKinds.has(defaults.kind)||!Number.isFinite(width)||width<=0||
       !Array.isArray(snapshot.legs)||!snapshot.legs.length||
       !wallsFor(steps())[snapshot.anchor.w.index]||snapshot.anchor.offsets.length!==2||
       !snapshot.anchor.offsets.every(o=>Number.isFinite(o.gap)&&Number.isFinite(o.pad)))return false;
    const dialog=$('resumeRoute');
    $('routeSummary').textContent=catalogue[defaults.kind].label+' · '+measure(width)+' · '+snapshot.legs.map(l=>inkArrow(l.angle)+' '+(l.toWall?'To wall':measure(l.value))).join('  ');
    $('discardRoute').onclick=()=>{clearRouteDraft();dialog.close();};
    const resume=()=>{
      dialog.close();
      try{
        if(!currentCopy())throw Error();
        startInk(defaults.kind,width,defaults,defaults.section==='round',defaults.approximate);
        if(draft.extend){
          ink.existing=measuredPath(features(),features().find(o=>o.uid===draft.extend),ink.walls);
          if(!ink.existing)throw Error();
        }
        const restored=structuredClone(snapshot);
        restored.anchor.w=ink.walls[restored.anchor.w.index];
        Object.assign(ink,restored,{snapshot,sketching:draft.sketching});
        inkChain(ink.legs);
        if(Array.isArray(draft.undo?.past)&&Array.isArray(draft.undo?.future)){
          ink.history.past=draft.undo.past;ink.history.future=draft.undo.future;
        }else{
          for(let i=Math.max(ink.existing?.legs.length??0,ink.legs.length-100);i<ink.legs.length;i++)
            ink.history.push(i?{...snapshot,legs:ink.legs.slice(0,i)}:{legs:[]});
        }
        refreshInk();draw();
      }catch{
        if(ink)leaveInk(false);
        draw();$('status').textContent='Could not restore the unfinished edit. Check the saved drawing.';
      }
    };
    $('resumeRuns').onclick=resume;
    dialog.oncancel=e=>{e.preventDefault();resume();};
    dialog.showModal();return true;
  }catch{return false;}
}
function startInk(kind,width,vertical,round,approximate){
  if(!(width>0))throw Error('Enter the outside width first.');
  const defaults={...vertical,kind,type:'feature',approximate};
  if(kind==='Duct')defaults.section=round?'round':'rect';
  assertHeightReference(defaults,null,features());
  const locked=[toolPalette,...document.querySelectorAll('.heading,.registers,#options,.plan-view-controls,.plan-actions,#desktopDrawing')].filter(el=>!el.inert);
  locked.forEach(el=>el.inert=true);
  ink={history:new EditHistory(),defaults,width,walls:wallsFor(steps()),legs:[],locked,sketching};
  document.body.classList.add('drawing-route');
  $('inkDock').hidden=false;
  $('inkDetails').open=false;
  $('inkName').textContent=catalogue[kind].label+' · '+(pipeKinds.has(kind)||round?'Ø ':'')+measure(width);
  const level=vertical.heightReading;
  if(level&&['slab','floor'].includes(level.from))
    $('inkName').append(words('small',(level.from==='floor'?'Floor to bottom':pipeKinds.has(kind)?'Slab to top':'Slab to bottom')+
      ' · '+measure(toFirstEdgeMm(kind,level.from,level.mm,width))));
  refreshInk(false);
  queueMicrotask(()=>{board.focus({preventScroll:true});surface.scrollIntoView({block:'start'});});
}
$('morePipe').onclick=()=>{
  if(justSaved){justSaved=null;draw();}
  const button=$('morePipe');
  button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
};
$('continuePipe').onclick=()=>{
  const path=measuredPath(features(),activeObject(),wallsFor(steps()));
  if(!path||changedPlacement())return;
  const {root,end,legs}=path,{start,width}=root.route;
  try{requireSiteMeasurements(end,roomDetails(actions).slab,features());}
  catch(err){commandNotice(err.message);featureForm(end.kind,end);return;}
  const {heightReading,drop,localSlab,slabArea,depth}=end;
  resetPlacement();
  startInk(root.kind,width,{heightReading,drop,localSlab,slabArea,depth,tapeUnits:savedUnits(end)},end.section==='round',end.approximate);
  ink.existing=path;
  ink.sketching=false;
  const w=ink.walls[root.wall];
  ink.anchor={w,offsets:[start.x,start.y].map(gap=>({gap,pad:0,set:true}))};
  ink.start=along(w,start.x,start.y);
  ink.legs=legs.slice();
  ink.snapshot=null;
  refreshInk(false);draw();
};
function leaveInk(discard=true){
  if(discard)clearRouteDraft();
  ink.locked.forEach(el=>el.inert=false);
  ink=null;
  $('inkDock').hidden=true;
  $('inkStart').querySelector('.pair').replaceChildren();
  document.body.classList.remove('drawing-route');
  board.focus({preventScroll:true});
}
function cancelInk(){
  if(ink.settingStart)return resetInkStart();
  if(ink.legs.length===(ink.existing?.legs.length??0)){leaveInk();draw();return;}
  const dialog=$('pendingEdit');
  $('pendingText').textContent='Keep the '+catalogue[ink.defaults.kind].label+' route in this room?';
  $('pendingStay').onclick=()=>dialog.close();
  $('pendingDiscard').onclick=()=>{dialog.close();leaveInk();draw();};
  $('pendingSave').disabled=false;
  $('pendingSave').onclick=()=>{dialog.close();finishInk();};
  dialog.showModal();
}
function inkAnchor(pt,angle,tolerance,alignEdge=false){
  const originHit=serviceStart(ink.walls,snapTargets(),ink.defaults.kind,ink.width,pt,angle,tolerance);
  if(originHit)pt=originHit.start;
  const w=nearestWall(pt),local=toOffsets(w,pt),pads=startFaceOffsets(angle-w.angle,ink.width);
  const offsets=[local.x,local.y].map((value,i)=>{
    const gap=Math.abs(value)-pads[i];
    if((originHit||alignEdge&&pads[i]>1e-6)&&gap>=-1e-6)return {gap:(value<0?-1:1)*Math.max(0,gap),pad:pads[i],set:false};
    const flush=tolerance>0&&(Math.abs(gap)<=tolerance||Math.abs(value)<=tolerance);
    const sign=i===1&&flush?insideSide(w,along(w,local.x,0)):value<0?-1:1;
    return {gap:sign*(flush?0:Math.max(0,Math.round(gap))),pad:pads[i],set:flush};
  });
  return {w,offsets,contact:originHit?.object};
}
function inkBase(anchor){
  const {w,offsets}=anchor;
  const [x,y]=offsets.map(({gap,pad})=>startFromEdge(gap,pad));
  if(!Number.isFinite(x+y))throw Error('Check the two start distances.');
  return {...ink.defaults,wall:w.index,positionSource:offsets.every(o=>o.set)?'measured offsets':'placed on plan',
    route:{width:ink.width,start:{x,y}}};
}
function beginInkStart(){
  ink.settingStart=structuredClone(ink.anchor);
  showInkStart();refreshInk(false);
  $('inkDock').scrollTop=0;
}
function resetInkStart(){
  const pending=ink.settingStart;
  if(!pending)return;
  ink.settingStart=null;
  ink.anchor=pending;
  refreshInk(false);
}
$('inkResetStart').onclick=resetInkStart;
$('inkEditStart').onclick=beginInkStart;
$('inkDirections').onclick=()=>{
  const open=$('inkStart').classList.toggle('directions');
  $('inkDirections').setAttribute('aria-expanded',String(open));
};
$('inkConfirmStart').onclick=()=>{
  if(!ink?.settingStart)return;
  const {offsets}=ink.anchor;
  try{
    for(const [i,o] of offsets.entries()){
      o.gap=inputMm($('inkOffset'+i));
      if(!Number.isFinite(o.gap))throw Error('Enter both distances. Use 0 where the pipe touches the wall.');
    }
    // Moving the start may invalidate a snap to an existing object.
    inkChain(ink.legs);
    offsets.forEach(o=>o.set=true);
    ink.settingStart=null;
    refreshInk();
  }catch(err){inkWarning(err.message);}
};
function showInkStart(){
  const {w,offsets}=ink.anchor,pair=$('inkStart').querySelector('.pair');
  pair.replaceChildren();
  $('inkStart').classList.remove('directions');
  $('inkDirections').setAttribute('aria-expanded','false');
  const dirs=wallDirections(w);
  offsets.forEach((offset,i)=>{
    const label=i?'Wall to start':offset.pad?'Corner to edge':'Corner to start';
    pair.insertAdjacentHTML('beforeend',signedInput('inkOffset'+i,label+' (mm)'));
    const input=$('inkOffset'+i);
    directed(input,...dirs[i]);put(input,offset.gap,3);
    if(Object.is(offset.gap,-0))directionControls.get(input).value='-1';
    if(directionControls.get(input).value==='-1'&&offset.gap!==0&&!$('inkStart').classList.contains('directions'))$('inkDirections').click();
    input.inputMode=['mm','cm','m'].includes(measureUnit)&&!$('fullKeyboard').checked?'decimal':'text';
    input.parentElement.oninput=()=>{
      offset.gap=inputMm(input);delete ink.anchor.contact;paintInk();
    };
    input.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();$('inkConfirmStart').click();}
    };
  });
}
function takeInkLeg(leg){
  if(leg.toWall||leg.contact||leg.sketch){ink.legs.push(leg);refreshInk();}
  else editInk(ink.legs.length,leg);
}
function inkChain(legs,anchor=ink.anchor){
  const contacts=[anchor.contact,...legs.map(l=>l.contact)].filter(Boolean);
  const base=inheritServiceHeight(inkBase(anchor),contacts);
  if(contacts.some(o=>o.approximate))base.approximate=true;
  const last=legs.at(-1);
  if(last?.contact&&last.stop){
    const resolved=snapServiceEnd(base,legs,ink.walls,[last.contact],last.stop,.001);
    if(resolved?.contact!==last.contact)throw Error('This run no longer meets the selected object. Edit its length.');
    legs=[...legs.slice(0,-1),resolved];
  }
  const chain=drawnRoute(base,legs,ink.walls);
  if(!ink.existing)return chain;
  return chain.map(item=>{
    const original=ink.existing.items.get(item.uid);
    return original?{...original,route:{...original.route,...item.route},outline:item.outline,
      run:item.run,span:item.span,width:item.width}:item;
  });
}
function inkTip(chain){
  const item=chain.at(-1),r=item.route,p=routePoint(r,routeLength(r));
  return along(ink.walls[item.wall],p.x,p.y);
}
function inkStroke(e,release){
  if(ink.settingStart){if(release)ink.press=null;return;}
  const press=ink.press,end=point(e),scale=planScale();
  const swipe=distance(press.pt,end)*scale>=7;
  const endTolerance=wallSnapDistance(e);
  if(release){ink.press=null;ink.hover=null;}
  // A new stroke can confirm the typed reading and choose the next heading
  // in one gesture. Always start from the solved end, never the pointer.
  if(release&&ink.edit?.index===ink.legs.length&&$('inkNumber').value.trim()&&
    (swipe||press.index==null)){
    if(!acceptInk())return;
  }
  if(ink.edit){
    // A second tap can finish a short swipe. Never replace a typed distance.
    if(release&&endTolerance&&ink.edit.index===ink.legs.length&&!$('inkNumber').value.trim()){
      try{
        const hit=snapServiceEnd(inkBase(ink.anchor),inkCandidate(null,false),ink.walls,snapTargets(),end,endTolerance);
        if(hit){
          if(hit.contact){ink.edit.leg=hit;put($('inkNumber'),hit.value);}
          acceptInk(!!hit.toWall);return;
        }
      }catch(err){inkWarning(err.message);return;}
    }
    if(release)$('inkNumber').focus();
    return;
  }
  if(!swipe&&press.index!=null){
    if(release)editInk(Number(press.index));
    return;
  }
  if(ink.legs.at(-1)?.toWall){
    if(release)inkWarning('Already at the wall. Undo to turn earlier.');
    return;
  }
  const first=!ink.legs.length,start=ink.start??press.pt;
  if(!ink.start&&!swipe){
    if(release){ink.start=start;refreshInk();}
    return;
  }
  try{
    const tip=first?start:inkTip(inkChain(ink.legs));
    const ref=swipe?press.pt:tip;
    if(distance(ref,end)*scale<5)return;
    const {angle}=wallDirection(end.x-ref.x,end.y-ref.y,true);
    let anchor=ink.anchor??inkAnchor(start,angle,endTolerance);
    const axis=angle%180?'y':'x';
    const turn=!first&&angle!==ink.legs.at(-1).angle;
    const value=Math.max(1,Math.abs(end[axis]-tip[axis])-(turn?ink.width/2:0));
    const leg={angle,uid:release?objectId({}):'preview',value};
    const trial=ink.legs.concat(leg);
    if(endTolerance){
      const targets=snapTargets();
      let snap=snapServiceEnd(inkBase(anchor),trial,ink.walls,targets,end,endTolerance);
      if(first&&!ink.anchor&&!anchor.contact&&!snap){
        const aligned=alignServiceStroke(ink.walls,targets,ink.defaults.kind,ink.width,start,end,angle,endTolerance);
        if(aligned){
          const next=inkAnchor(aligned.start,angle,endTolerance,true);
          const hit=snapServiceEnd(inkBase(next),trial,ink.walls,targets,end,endTolerance);
          if(hit?.contact===aligned.object){anchor=next;snap=hit;}
        }
      }
      if(snap)Object.assign(leg,snap);
    }
    inkChain(trial,anchor);
    if(!release){ink.hover={legs:trial,anchor};paintInk();return;}
    if(!ink.anchor){ink.start=start;ink.anchor=anchor;}
    if(ink.sketching&&!leg.contact&&!leg.toWall)leg.sketch=true;
    takeInkLeg(leg);
  }catch(err){
    ink.hover=null;paintInk();inkWarning(err.message);
  }
}
function inkWarning(message){
  $('inkHint').textContent=message;$('inkHint').classList.add('needs-check');
}
function inkCandidate(value,toWall=false){
  const {index,leg}=ink.edit,legs=ink.legs.slice();
  legs[index]={...leg,value,toWall};
  if(toWall||ink.edit.typed)delete legs[index].sketch;
  if(toWall||value!==leg.value)delete legs[index].contact;
  return legs;
}
function editInk(index,leg=ink.legs[index]){
  if(ink.settingStart||ink.edit||index<(ink.existing?.legs.length??0))return;
  const creating=index===ink.legs.length;
  let initial='';
  if(!creating){
    try{initial=routeTapeLength(inkChain(ink.legs).find(o=>o.uid===leg.uid).route);}
    catch(err){inkWarning(err.message);return;}
  }
  ink.edit={index,leg};
  $('inkDetails').open=false;
  $('inkLabel').replaceChildren(inkArrow(leg.angle)+' ',Object.assign(document.createElement('span'),{textContent:'Length A → B'}),' ('+unitName()+')');
  $('inkApply').textContent=creating?'Continue':'Update';
  $('inkWall').hidden=!!ink.legs[index+1];
  const input=$('inkNumber');
  input.inputMode=['mm','cm','m'].includes(measureUnit)&&!$('fullKeyboard').checked?'decimal':'text';
  put(input,initial);
  input.placeholder='Enter length';
  input.enterKeyHint='next';
  refreshInk();
  input.focus();input.select();
}
function cancelInkEntry(){
  ink.edit=null;
  if(!ink.legs.length){ink.anchor=null;ink.start=null;}
  refreshInk();board.focus({preventScroll:true});
}
function acceptInk(toWall=false){
  try{
    const legs=inkCandidate(toWall?null:val('inkNumber'),toWall);
    const chain=inkChain(legs);
    chain.forEach(o=>addFeature(ink.walls,features(),o));
    ink.legs=legs;ink.edit=null;refreshInk();
    board.focus({preventScroll:true});
    return true;
  }catch(err){inkWarning(err.message);return false;}
}
function finishInk(){
  if(ink.settingStart)return;
  if(ink.edit&&!acceptInk())return;
  if(!ink.legs.length)return;
  try{
    const chain=inkChain(ink.legs);
    for(const f of chain)requireSiteMeasurements(f,roomDetails(actions).slab,features());
    if(!ink.existing)chain[0].positionSource='measured offsets';
    confirmPipeHeights(chain);
    const changed=new Map(chain.filter(f=>ink.existing?.items.has(f.uid)).map(f=>[f.uid,f]));
    if(changed.size!==(ink.existing?.items.size??0))throw Error('Check the original pipe.');
    const next=rebuildActions(actions.map(a=>changed.get(a.uid)??a).concat(chain.filter(f=>!changed.has(f.uid))));
    const lastId=!ink.existing&&chain.at(-1)?.uid;
    checkpoint(structuredClone(actions));actions=next;leaveInk(false);
    if(lastId)inspected=justSaved=features().find(f=>f.uid===lastId)??null;
    persist();
    if(!unsaved)clearRouteDraft();
  }catch(err){inkWarning(err.message);}
}
function refreshInk(store=true){
  $('inkEntry').hidden=!ink.edit;
  const locating=!!ink.settingStart;
  $('inkDone').textContent=ink.defaults.kind==='Duct'?'Save duct':'Save pipe';
  $('inkDone').hidden=locating||!!ink.edit||ink.legs.length===(ink.existing?.legs.length??0);
  $('inkDetails').hidden=locating||!!ink.edit||!ink.legs.length;
  $('inkGaps').hidden=$('inkDetails').hidden;
  const editStart=$('inkEditStart');
  editStart.hidden=!!ink.existing||$('inkDetails').hidden;
  if(!editStart.hidden){
    const {w,offsets}=ink.anchor;
    const dirs=wallDirections(w);
    const gaps=offsets.map(({gap},i)=>{
      const direction=dirs[i][gap<0||Object.is(gap,-0)?1:0];
      const arrow=direction.match(/[←↑→↓]$/)?.[0];
      return (gap===0?'':(arrow||direction)+' ')+liveMeasure(Math.abs(gap));
    });
    editStart.textContent='Edit start · W'+(w.index+1)+' · '+gaps.join(' · ');
  }
  if(!ink.edit&&!locating){
    const current=structuredClone({legs:ink.legs,anchor:ink.anchor,start:ink.start&&{x:ink.start.x,y:ink.start.y}});
    if(ink.snapshot&&JSON.stringify(current)!==JSON.stringify(ink.snapshot))ink.history.push(ink.snapshot);
    ink.snapshot=current;
  }
  $('inkUndo').disabled=!ink.edit&&!ink.history.past.length;
  $('inkRedo').disabled=!!ink.edit||!ink.history.future.length;
  $('inkStart').hidden=!locating;
  if(locating){$('inkUndo').disabled=false;$('inkRedo').disabled=true;}
  $('inkLegs').replaceChildren();
  for(const [i,leg] of ink.legs.entries()){
    const b=choiceButton(inkArrow(leg.angle)+' '+(leg.toWall?'To wall':leg.contact?featureName(leg.contact):(leg.sketch?'≈ ':'')+liveMeasure(leg.value)),()=>editInk(i));
    if(ink.edit?.index===i)b.setAttribute('aria-current','step');
    b.disabled=!!ink.edit||i<(ink.existing?.legs.length??0);b.setAttribute('aria-label','Edit run '+(i+1)+' · '+b.textContent);
    $('inkLegs').append(b);
  }
  const runs=$('inkLegs');
  runs.scrollLeft=runs.scrollWidth;
  if(!narrowWorkspace.matches){
    const target=runs.querySelector('[aria-current]')||runs.lastElementChild;
    if(target)runs.scrollTop=target.offsetTop-(runs.clientHeight-target.offsetHeight)/2;
  }
  paintInk();
  if(store&&!ink.edit&&!locating&&ink.snapshot)rememberRoute();
}
function openInkGap(g,legs,current){
  inkGap={g,legs,current};
  $('gapTitle').textContent=viewSide(g.side,pose)+' gap';
  $('gapReference').textContent='End of run to wall W'+(g.wall+1)+' · Adjusts the last length.';
  $('gapObject').hidden=true;
  $('flushGap').hidden=false;
  $('flushGap').textContent='Touch wall · zero gap';
  put($('gapMm'),g.mm);
  $('gapError').textContent='';
  $('gapSheet').showModal();$('gapMm').focus();$('gapMm').select();
}
function applyInkGap(mm){
  const {g,legs,current}=inkGap;
  const leg=legs.at(-1);
  const value=routeTapeLength(current.route)+g.mm-mm;
  const trial=[...legs.slice(0,-1),{uid:leg.uid,angle:leg.angle,value:mm===0?null:value,toWall:mm===0}];
  const chain=inkChain(trial);
  chain.forEach(o=>addFeature(ink.walls,features(),o));
  const after=obstacleClearances(ink.walls,features(),chain.at(-1)).gaps.find(x=>x.side===g.side);
  if(!after?.end||Math.abs(after.mm-mm)>.005)throw Error('Check this gap against the wall at the end of the run.');
  ink.legs=trial;ink.edit=null;refreshInk();
}
// Draw in screen pixels so the tape stays readable after a flip or zoom.
function inkDimension(group,start,end,text,letters){
  const m=planWorld.getScreenCTM();
  const project=p=>new DOMPoint(p.x,p.y).matrixTransform(m);
  const a=project(start),b=project(end),len=distance(a,b);
  const {a:xx,b:yx,c:xy,d:yy,e:tx,f:ty}=m.inverse();
  const layer=svg('g',{'data-tape':letters?'run':'start',transform:'matrix('+[xx,yx,xy,yy,tx,ty].join(' ')+')','pointer-events':'none'});
  group.append(layer);
  const add=(name,attrs,label)=>layer.append(svg(name,attrs,label));
  const color='#a7420e';
  const line=(stroke,width)=>add('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke,'stroke-width':width});
  line('#fff',5);line(color,2.4);
  const box=board.getBoundingClientRect();
  const label=(x,y,value,tag=false)=>{
    const width=tag?20:14+value.length*7.4;
    x=Math.max(box.left+width/2+2,Math.min(box.right-width/2-2,x));
    y=Math.max(box.top+12,Math.min(box.bottom-12,y));
    add('rect',{x:x-width/2,y:y-10,width,height:20,rx:tag?10:5,fill:tag?color:'#fff',stroke:tag?'#fff':color});
    add('text',{x,y:y+4,fill:tag?'#fff':color,'text-anchor':'middle','font-size':12,'font-weight':700},value);
  };
  for(const [i,p] of [a,b].entries()){
    if(letters&&len>=26)label(p.x,p.y,i?'B':'A',true);
    else{
      // Keep both references legible on a short run at room-fit zoom.
      if(letters&&len>.1){
        const shift=(i?1:-1)*19/len;
        const x=p.x+(b.x-a.x)*shift,y=p.y+(b.y-a.y)*shift;
        add('line',{x1:p.x,y1:p.y,x2:x,y2:y,stroke:color,'stroke-width':1.5,'stroke-dasharray':'3 2'});
        label(x,y,i?'B':'A',true);
      }
      add('circle',{cx:p.x,cy:p.y,r:4,fill:color,stroke:'#fff','stroke-width':1.5});
    }
  }
  if(len<.1)return;
  if(len>38){
    const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len,back=letters?11:4;
    const tip={x:b.x-dx*back,y:b.y-dy*back};
    add('path',{d:'M'+(tip.x-8*dx-4*dy)+' '+(tip.y-8*dy+4*dx)+' L'+tip.x+' '+tip.y+
      ' L'+(tip.x-8*dx+4*dy)+' '+(tip.y-8*dy-4*dx),fill:'none',stroke:color,'stroke-width':2});
  }
  const vertical=Math.abs(a.y-b.y)>Math.abs(a.x-b.x);
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  if(text)label(x+(vertical?(x>box.right-95?-1:1)*(12+text.length*3.7):0),
    y+(vertical?0:y<box.top+40?24:-24),text);
}
function paintInk(){
  board.querySelector('.ink-preview')?.remove();
  const group=svg('g',{class:'ink-preview'}),scale=planScale();
  function mark(type,attrs,text){
    const el=svg(type,attrs);
    if(text)el.textContent=text;
    group.append(el);
  }
  $('inkGaps').replaceChildren();
  $('inkHint').classList.remove('needs-check');
  $('inkHint').textContent=ink.settingStart?'Check the highlighted start on the plan. Change either distance if needed.':
    ink.edit?(ink.edit.index&&ink.edit.leg.angle!==ink.legs[ink.edit.index-1].angle?
      'Measure from the previous pipe edge (A) to the next edge or end (B). The bend is included.':
      'Measure from A to the next pipe edge or end B.'):
    ink.legs.at(-1)?.toWall?'End attached to wall.':
    !ink.start?'Drag from the start, or tap the start and then the end.':
    ink.sketching?'Keep drawing · Tap an estimated length to measure it.':
    ink.legs.length?'Tap the next direction or tap a wall.':'Tap where this part ends.';
  const locating=ink.settingStart;
  if(locating){
    const {w,offsets}=ink.anchor;
    $('inkConfirmStart').disabled=!offsets.every(o=>Number.isFinite(o.gap));
    $('inkStart').querySelector('strong').textContent='Start at W'+(w.index+1)+(offsets[1].gap===0?' · Touching wall':'');
    if($('inkConfirmStart').disabled){inkWarning('Enter both distances. Use 0 for a touching edge.');return;}
  }
  let tip=ink.start,legs=ink.hover?.legs??ink.legs;
  const sketch=!!ink.hover||ink.edit&&!$('inkNumber').value&&ink.edit.index===legs.length;
  if(ink.edit&&$('inkNumber').value)legs=inkCandidate(val('inkNumber'));
  else if(sketch&&ink.edit)legs=inkCandidate(ink.edit.leg.value);
  try{
    if(legs.length){
      const chain=inkChain(legs,ink.hover?.anchor??ink.anchor);
      const current=chain.find(o=>o.uid===legs[ink.edit?.index??legs.length-1].uid);
      const {gaps,fit}=obstacleClearances(ink.walls,features(),current);
      for(const g of gaps){
        const edit=!ink.hover&&g.end&&!ink.existing?.items.has(current.uid)&&current===chain.at(-1)&&g.side===['Right','Bottom','Left','Top'][legs.at(-1).angle/90];
        const cell=document.createElement(edit?'button':'span');
        if(edit){
          cell.type='button';cell.onclick=()=>openInkGap(g,legs,current);
          cell.setAttribute('aria-label','Edit '+viewSide(g.side,pose)+' end gap, '+liveMeasure(g.mm));
        }
        const label=document.createElement('small');label.textContent=viewSide(g.side,pose);cell.style.order=viewOrder(g.side,pose);
        cell.append(label,Number.isFinite(g.mm)?gapReading(g.mm):'–');$('inkGaps').append(cell);
        if(g.end&&!locating&&!ink.edit)mark('line',{x1:g.start.x,y1:g.start.y,x2:g.end.x,y2:g.end.y,stroke:'#45847a','stroke-width':1.2,'stroke-dasharray':'4 4','vector-effect':'non-scaling-stroke'});
      }
      if(fit?.outside)inkWarning('This run crosses the room boundary. Check the distance or start.');
      else if(locating){ /* Keep the start instruction until the user accepts it. */ }
      else if(legs.at(-1).toWall&&current===chain.at(-1)){
        const side=['Right','Bottom','Left','Top'][legs.at(-1).angle/90];
        const wall=gaps.find(g=>g.side===side)?.wall;
        const name=wall==null?'wall':'W'+(wall+1);
        $('inkHint').replaceChildren(ink.hover?'Release to attach to ':'Attached to ',name+' · '+
          liveMeasure(routeTapeLength(current.route)));
      }
      else if(legs.at(-1).contact&&current===chain.at(-1)){
        $('inkHint').textContent=(ink.hover?'Release at ':'Fits to ')+featureName(legs.at(-1).contact)+' · '+liveMeasure(routeTapeLength(current.route));
      }
      else if(ink.hover&&!ink.sketching)$('inkHint').textContent='Release to enter length.';
      if(!ink.defaults.heightReading&&ink.defaults.drop==null&&current.heightReading)
        $('inkHint').textContent+=' · Same height · '+heightDistance(current.heightReading.from,current.kind,false)+' '+
          liveMeasure(toFirstEdgeMm(current.kind,current.heightReading.from,current.heightReading.mm,ink.width));
      const paths=geometry(steps(),chain,roomDetails(actions).slab).paths;
      for(const p of paths.filter(p=>p.feature)){
        const index=legs.findIndex(o=>o.uid===p.feature.uid);
        const highlight=ink.edit&&laptopWorkspace.matches||sketch&&!legs.at(-1).toWall&&!legs.at(-1).contact;
        const color=p.feature===current&&highlight?'#b26120':'#147467';
        mark('path',{d:scenePath(p),fill:color,'fill-opacity':.21,stroke:color,'stroke-width':2,'vector-effect':'non-scaling-stroke',
          ...(index>=0?{'data-leg':index}:{})});
      }
      tip=inkTip(chain);
      const w=ink.walls[current.wall],world=p=>along(w,p.x,p.y);
      if(locating){
        const [a,b]=ink.anchor.offsets;
        const corner=along(w,0,0),edge=along(w,a.gap,0),start=along(w,a.gap,b.gap);
        inkDimension(group,corner,edge,liveMeasure(Math.abs(a.gap)),false);
        inkDimension(group,edge,start,liveMeasure(Math.abs(b.gap)),false);
        tip=null;
      }else if(ink.edit||!ink.hover&&current.route.toWall){
        const [a,b]=routeTapePoints(chain,chain.indexOf(current)).map(world);
        inkDimension(group,a,b,sketch?'':liveMeasure(routeTapeLength(current.route)),true);
        tip=null;
      }
    }
  }catch(err){inkWarning(err.message);}
  if(tip)mark('circle',{cx:tip.x,cy:tip.y,r:5/scale,fill:legs.at(-1)?.toWall||legs.at(-1)?.contact?'#147467':'#f9b736',stroke:'#513e1e','stroke-width':1/scale});
}
$('inkEntry').onsubmit=e=>{e.preventDefault();acceptInk();};
$('inkDetails').ontoggle=()=>{
  const runs=$('inkLegs');
  if($('inkDetails').open){runs.scrollTop=runs.scrollHeight;runs.scrollLeft=runs.scrollWidth;}
};
$('inkNumber').oninput=()=>{if(ink.edit)ink.edit.typed=true;paintInk();};
$('inkWall').onclick=()=>acceptInk(true);
$('inkBack').onclick=cancelInkEntry;
function travelInk(forward){
  if(ink.settingStart){if(!forward)resetInkStart();return;}
  if(ink.edit){if(!forward)cancelInkEntry();return;}
  const target=ink.history.travel(forward,ink.snapshot);
  if(!target)return;
  Object.assign(ink,structuredClone(target),{snapshot:target,hover:null,press:null});
  if(!target.anchor)ink.anchor=null;
  if(!target.start)ink.start=null;
  refreshInk();
}
$('inkUndo').onclick=()=>travelInk(false);
$('inkRedo').onclick=()=>travelInk(true);
$('inkDone').onclick=finishInk;
$('inkCancel').onclick=cancelInk;

// The witness lines extend the visible straight sides past the curved part.
const edgeTapeGuide=`<details id="edgeTapeGuide">
  <summary>Where do I measure?</summary>
  <svg viewBox="0 0 300 206" role="img" aria-label="Example of two turns. Measure start to the near side, the gap between facing sides, then the far side to the end.">
    <g fill="none">
      <path d="M16 53H79A30 30 0 0 1 109 83V123A30 30 0 0 0 139 153H284" stroke="#14665b" stroke-width="26"/>
      <path d="M16 53H79A30 30 0 0 1 109 83V123A30 30 0 0 0 139 153H284" stroke="#d4ece6" stroke-width="23"/>
      <path d="M16 27V65M97 27V89M46 65H79M46 141H139M121 115V182M284 141V182" stroke="#52706a" stroke-dasharray="3 3"/>
      <path d="M16 27H97M16 22V32M97 22V32 M46 65V141M41 65H51M41 141H51 M121 182H284M121 177V187M284 177V187" stroke="#a14a13" stroke-width="2"/>
    </g>
    <g fill="#74380e" font-size="13" font-weight="600">
      <text x="16" y="16">Start to edge</text>
      <text x="36" y="103" transform="rotate(-90 36 103)" text-anchor="middle">Gap</text>
      <text x="202" y="200" text-anchor="middle">Edge to end</text>
    </g>
    <text x="148" y="82" font-size="13" fill="#19483d">Two-turn example</text>
  </svg>
  <p class="hint">Line up with the straight sides. Keep the tape straight across each gap, even where the pipe curves.</p>
</details>`;

// Keep the entire route editable on one sheet. Store ordinary linked sections,
// so undo, downstream edits, drawings and older devices share one format.
function routeRows(w,root,update){
  const list=$('chainRows'),bar=$('chainBar'),rows=[];
  const automatic=()=>$('autoTurns').checked&&$('routeShape').value==='straight'&&!$('routeEndWidth').value;
  const edges=()=>automatic()&&!$('centreTape').checked;
  let lastMode=edges();
  const read=()=>rows.map(({uid,turn,input,level,corner})=>corner?{uid,turn,corner,value:null}:{
    uid,turn,value:inputMm(input),toWall:input.dataset.toWall==='true',level:level.value.trim()?
      toBottomMm($('routeKind').value,$('routeReading').querySelector('.height-from').value,inputMm(level),inputMm($('routeWidth'))):null
  });
  function refresh(){
    $('undoLeg').hidden=!rows.length;
    const auto=automatic(),turns=rows.some(r=>r.turn);
    $('autoTurns').disabled=turns;
    $('routeShape').disabled=turns&&auto;
    $('routeEndWidth').disabled=turns&&auto;
    $('autoTurns').parentElement.hidden=$('routeShape').value!=='straight'||!!$('routeEndWidth').value;
    const edge=edges();
    $('edgeTapeGuide').hidden=!edge;
    $('centreTape').parentElement.hidden=!auto;
    $('turnHelp').textContent=edge?'Measure straight to the near edge of the next run, or to the end. Bends are estimated.':
      auto?'Measure to the point where the two centre lines would meet. Curves are estimated.':'Enter each straight part up to the curve, then the inside radius.';
    function legLabel(input,index){
      const sides=(rows[index-1]?.corner?1:0)+(rows[index+1]?.corner?2:0);
      const width=val('routeWidth');
      if(lastMode!==edge&&sides&&width>0&&inputMm(input)>0){
        const converted=inputMm(input)+(edge?-1:1)*edgeAllowance(width,sides);
        put(input,converted>0?converted:'');
      }
      const name=edge?(sides===0?'Start to edge or end':sides===1?'Edge to next edge or end':edgeLabel(sides)):
        auto?'To next corner or end':'Straight length';
      input.closest('label').firstChild.textContent=name+' ('+unitName()+')';
    }
    legLabel($('routeLength'),-1);
    let direction=$('routeDirection').value==='angle'?roomAngle(val('routeAngle'),pose):Number($('routeDirection').value);
    const name=a=>directionName(a);
    for(const [i,r] of rows.entries()){
      if(r.turn)direction+=90*r.turn;
      if(r.corner)r.row.textContent=(name(direction)??(r.turn*pose.sign>0?'Turn right':'Turn left'))+' · Auto bend';
      if(!r.turn)legLabel(r.input,i);
    }
    lastMode=edge;
    for(const b of bar.querySelectorAll('[data-turn]')){
      const turn=Number(b.dataset.turn);
      if(turn)b.textContent=(auto&&name(direction+90*turn))||(turn*pose.sign<0?'↰ Left':'↱ Right');
    }
    $('form').querySelector('[type=submit]').textContent=rows.length?'Save route ('+(1+rows.length)+')':'Save route';
    const ref=$('routeReading').querySelector('.height-from').value;
    const key=(pipeKinds.has($('routeKind').value)?'pipe:':'')+(ref==='beam'?'beam:'+$('routeReading').querySelector('.height-beam').value:ref);
    for(const r of rows){
      if(r.corner)continue;
      const hints=r.row.querySelector('.reading-tools');
      if(hints)hints.hidden=!!r.input.value||hints.dataset.kind!==$('routeKind').value||Number(hints.dataset.width)!==val('routeWidth');
      if(r.reference!==key){
        if(r.reference!=null)r.values.set(r.reference,captureReading(r.level));
        restoreReading(r.level,r.values.get(key));
        r.reference=key;
      }
      r.label.textContent=heightDistance(ref,$('routeKind').value);
    }
    const last=rows.at(-1);
    const attached=(last?.input??$('routeLength')).dataset.toWall==='true';
    $('toWall').textContent=attached?'Detach end':'To wall';
    stop.hidden=attached||!features().length||!last&&($('routeShape').value!=='straight'||!!$('routeEndWidth').value);
    message.textContent='';
    for(const button of bar.querySelectorAll('[data-turn]'))button.disabled=attached;
    $('toWall').hidden=!!last?.turn||(!last&&($('routeShape').value!=='straight'||!!$('routeEndWidth').value));
  }
  function append(turn){
    const row=document.createElement('div'),uid=objectId({});
    if(turn&&automatic()){
      row.className='auto-elbow';
      list.append(row);
      rows.push({uid,turn,row,corner:true});
      return;
    }
    row.className='chain-row';
    row.innerHTML='<label>'+(turn?(turn*pose.sign<0?'↰ Left':'↱ Right')+' · inside radius':'Straight length')+' ('+unitName()+')<input type="text" autocomplete="off" required data-length data-min-mm="0.01"></label>'+
      '<button type="button" class="change-level" aria-expanded="false">Height</button>'+
      '<label hidden><span></span><input type="text" autocomplete="off" data-length data-min-mm="0"></label>';
    const [input,level]=row.querySelectorAll('input'),toggle=row.querySelector('button');
    toggle.onclick=()=>{
      const open=level.parentElement.hidden;
      level.parentElement.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
      toggle.textContent=open?'Same height':'Height';
      level.required=open;
      if(open)level.focus();else{level.value='';update();}
    };
    if(turn){
      const previous=rows.findLast(r=>r.turn)?.input??$('routeRadius');
      if(inputMm(previous)>0){
        const same=document.createElement('button');same.type='button';same.className='same-radius';
        same.textContent='Same radius';
        same.onclick=()=>{
          if(!(inputMm(previous)>0))return;
          put(input,inputMm(previous));update();
          const next=rows[rows.findIndex(r=>r.uid===uid)+1];
          if(next)next.input.focus();
        };
        row.prepend(same);
      }
    }
    if(turn){
      const history=features().slice().reverse().filter(o=>o.kind===$('routeKind').value&&o.route?.turn&&o.route.width===val('routeWidth'));
      const recent=rows.findLast(r=>r.turn)?.input;
      const options=history.filter(o=>!recent||o.route.radius!==inputMm(recent)).map(o=>[o.route.radius,o.approximate]);
      const width=val('routeWidth');
      if(width>0)options.unshift([width,false,pipeKinds.has($('routeKind').value)?'R = diameter':'R = width']);
      const choices=suggestValues(input,options,$('routeEstimate'),'R');
      if(choices){
        row.append(choices);
        choices.dataset.kind=$('routeKind').value;
        choices.dataset.width=val('routeWidth');
      }
    }
    input.addEventListener('input',()=>{delete input.dataset.toWall;});
    setKeypad(input);setKeypad(level);list.append(row);
    rows.push({uid,turn,row,input,level,values:new Map(),label:row.querySelector('span')});
    return input;
  }
  for(const b of bar.querySelectorAll('[data-turn]'))b.onclick=()=>{
    const turn=Number(b.dataset.turn);
    let focus=append(turn);
    if(turn){const next=append(0);focus??=next;}
    update();focus.focus();bar.scrollIntoView({block:'nearest'});
  };
  const undone=[];
  const redoLeg=choiceButton('Redo',()=>{
    const chunk=undone.pop();if(!chunk)return;
    for(const r of chunk){list.append(r.row);rows.push(r);}
    redoLeg.hidden=!undone.length;update();
  });
  redoLeg.hidden=true;$('undoLeg').after(redoLeg);
  bar.addEventListener('click',e=>{
    if(e.target.closest('[data-turn],#toWall')){undone.length=0;redoLeg.hidden=true;}
  });
  $('undoLeg').onclick=()=>{
    if(!rows.length)return;
    const chunk=rows.splice(rows.at(-2)?.turn?-2:-1);
    for(const r of chunk)r.row.remove();
    undone.push(chunk);redoLeg.hidden=false;
    update();
  };
  const stop=choiceButton('To object',()=>{
    try{
      const first=root(),sections=read();
      const input=rows.at(-1)?.input??$('routeLength');
      const last=sections.at(-1);
      if(last)last.value=first.route.width*2;else first.route.length=1;
      const r=routeChain(first,sections,wallsFor(steps())).at(-1).route;
      const target=routeStop(wallsFor(steps()),features(),w,r);
      const length=target.mm+routeTapeLength(r)-r.length;
      put(input,length);
      if(target.object.approximate)$('routeEstimate').checked=true;
      update();
      message.textContent='Fitted to '+featureName(target.object)+' #'+(target.index+1)+' · '+measure(length)+'. Fixed length after saving.';
    }catch(err){$('error').textContent=err.message;}
  });
  stop.id='toObject';
  const message=document.createElement('output');message.className='hint';
  bar.after(stop,message);
  message.setAttribute('aria-live','polite');
  $('toWall').onclick=()=>{
    try{
      const input=rows.at(-1)?.input??$('routeLength');
      if(input.dataset.toWall==='true')delete input.dataset.toWall;
      else{
        input.dataset.toWall='true';
        try{
          const end=routeChain(root(),read(),wallsFor(steps())).at(-1);
          put(input,routeTapeLength(end.route));
        }catch(err){delete input.dataset.toWall;throw err;}
      }
      update();
    }catch(err){$('error').textContent=err.message;}
  };
  $('flushStart').onclick=()=>{put($('routeAcross'),0);$('routeAcross').dispatchEvent(new Event('input',{bubbles:true}));};
  return {read,refresh,edges,endInput:()=>rows.at(-1)?.input??$('routeLength')};
}

// Untouched offsets follow the tapped point. Once a tape reading is
// entered, hold that face fixed even when the width is entered later.
function routeStartTape(w,start,editing){
  const inputs=[$('routeAlong'),$('routeAcross')],touched=new Set();
  const axes=['x','y'],anchor=$('routeAnchor');
  let pads=[0,0],wasEdge;
  inputs.forEach((el,i)=>{
    el.addEventListener('input',()=>touched.add(el));
    directionControls.get(el).addEventListener('input',()=>{if(!touched.has(el)){
      // A direction choice alone is not a confirmed distance.
      start={...start,[axes[i]]:startFromEdge(inputMm(el),pads[i])};
    }});
  });
  const read=()=>Object.fromEntries(inputs.map((el,i)=>[axes[i],startFromEdge(inputMm(el),pads[i])]));
  function refresh(edge){
    const angle=$('routeDirection').value==='angle'?roomAngle(val('routeAngle'),pose):Number($('routeDirection').value);
    const width=val('routeWidth');
    const next=edge&&width>0&&Number.isFinite(angle)?startFaceOffsets(angle-w.angle,width):[0,0];
    const prev=read();
    const names=['Along W'+(w.index+1),'From W'+(w.index+1)];
    inputs.forEach((el,i)=>{
      const from=axes[i],fixed=touched.has(el);
      const center=fixed?prev[from]:start[from];
      // A saved start face can straddle the reference line after a move.
      // Keep its exact position instead of snapping it on reopen.
      if(editing&&Math.abs(start[from])+1e-7<next[i])next[i]=0;
      if(!fixed||wasEdge!==edge){
        const gap=Math.max(0,Math.abs(center)-next[i]);
        put(el,Number.isFinite(gap)?gap:'',2);
        if(center<0||Object.is(center,-0))directionControls.get(el).value='-1';
      }
      el.closest('label').firstChild.textContent=names[i]+(next[i]?' to near edge':' to start')+' ('+unitName()+')';
    });
    pads=next;wasEdge=edge;
    const hint=anchor.querySelector('p');
    hint.textContent=edge?width>0?'Use the nearest edge of the start face. Enter 0 where it touches the wall.':'Set the width first to see the edge gaps.':
      'Measure to the centre of the start face.';
    if(edge&&editing&&width>0&&startFaceOffsets(angle-w.angle,width).some((v,i)=>v>pads[i])){
      hint.textContent='The start crosses the reference line. Use the centre for the crossing distance.';
    }
    anchor.querySelector('strong').textContent='W'+(w.index+1)+' · '+(inputs.every(el=>Number.isFinite(inputMm(el)))?'Start set':'Check start');
  }
  return {read,refresh};
}
function beginRoute(parent=null,kind='Duct',defaults=null){
  if(parent){routeForm(parent,null);return;}
  resetPlacement();
  choosePoint('Tap where the duct or pipe starts.',p=>{
    if(!p)return;
    const w=nearestWall(p);if(!w)return false;
    routeForm(null,null,{wall:w.index,start:toOffsets(w,p),kind,defaults});
  });
}
$('routeTool').onclick=()=>beginRoute();
$('nextSection').onclick=()=>beginRoute(activeObject());
function routeForm(parent,original,anchor,initialShape='straight'){
  const shortcut=initialShape;
  if(['branch','reduce'].includes(initialShape))initialShape='straight';
  const old=original?.route;
  if(old?.parent)parent=features().find(f=>f.uid===old.parent);
  const wall=original?.wall??parent?.wall??anchor.wall;
  const w=wallsFor(steps())[wall];
  const kinds=[...routeKinds];
  const inherited=original||parent||anchor?.defaults;
  const quick=!parent&&!original;
  let chainUI,startTape;
  const useEdges=()=>chainUI?.edges()??(old?.edgeTape===true&&$('routeShape').value==='straight');
  const initialAngle=old?(parent?old.relativeAngle:old.angle+w.angle):0;
  const directions=parent?[[0,'Straight ahead'],[90,handed('Right turn','Left turn')[0]],[-90,handed('Right turn','Left turn')[1]],[180,'Back']]:[0,90,180,270].map(a=>[a,directionName(a)]);
  const html=clearancePreview+'<label>Service<select id="routeKind"></select></label>'+
    (parent?'<label>Connection<select id="junction"><option value="end">Continue from end</option><option value="branch">Join along this section</option></select></label>'+number('station','Distance from start to branch (mm)',0,false):'<section id="routeAnchor"><strong>Set the start with a tape</strong><p class="hint">From the start of W'+(wall+1)+', measure along the wall, then square across to the centre of the duct or pipe.</p>'+number('routeAlong','Along the wall (mm)',0,false)+signedInput('routeAcross','Across the wall (mm)')+'<p class="hint">Save confirms the position shown on the plan.</p></section><p class="hint">Crossings stay separate. Use Continue / branch to join sections.</p>')+
    '<label>Section<select id="routeShape"><option value="straight">Straight run</option><option value="right">Rounded right bend · 90°</option><option value="left">Rounded left bend · 90°</option></select></label>'+
    '<label>Direction<select id="routeDirection"></select></label>'+signedInput('routeAngle','Angle clockwise (degrees)')+
    number('routeLength','Length along centre (mm)',.01,false)+number('routeRadius','Inside bend radius (mm)',.01,false)+number('routeWidth','Width or pipe diameter (mm)',.01)+number('routeEndWidth','Width at other end, if different (mm)',.01,false)+
    '<label>AC duct shape<select id="routeSection"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>'+number('routeDepth','Thickness, top to bottom (mm)',.01,false)+number('routeLocalSlab','Local floor to slab, if different (mm)',.01,false)+
    '<label id="unknownTurn"><input type="checkbox" id="bendUnknown"> Bend size still to measure</label><section id="routeHeights"><div id="routeReading"></div></section>';
  const routeMeasures={routeWidth:'width',routeDepth:'depth',routeLength:'length',routeEndWidth:'endWidth',
    routeRadius:'radius',routeLocalSlab:'localSlab',routeAlong:'along',routeAcross:'across',station:'station'};
  let read,nextShape=null;
  const uid=original?.uid||objectId({});
  const root=()=>{
    const shape=$('routeShape').value,custom=$('routeDirection').value==='angle';
    const angle=custom?(parent?val('routeAngle')*pose.sign:roomAngle(val('routeAngle'),pose)):Number($('routeDirection').value);
    const station=parent&&$('junction').value==='branch'?val('station'):null;
    if(parent && $('junction').value==='branch'&&!(Number.isFinite(station)&&station>=0&&station<=routeLength(parent.route)))throw Error('Enter the branch distance along the section.');
    const start=parent?parent.route.start:startTape.read();
    if(!Number.isFinite(start.x+start.y))throw Error('Check the two start distances.');
    const route={start,angle:angle-w.angle,width:val('routeWidth'),length:shape==='straight'?val('routeLength'):null,
      turn:shape==='straight'?0:shape==='right'?1:-1,radius:shape==='straight'?null:val('routeRadius'),unknownBend:!$('unknownTurn').hidden&&$('bendUnknown').checked,
      ...(parent?{parent:parent.uid,relativeAngle:angle,station}:{} )};
    if(useEdges()){
      route.edgeTape=true;
      if(old?.edgeSides){
        if(!(route.length>0))throw Error('Enter a positive edge gap.');
        route.length+=edgeAllowance(route.width,old.edgeSides);
      }
    }
    if(old?.cornerLength!=null)route.cornerLength=route.length;
    if(old?.cornerBend){
      route.cornerBend=true;
      route.autoBend=!$('routeRadius').value.trim();
      route.radius=route.autoBend?old.radius:val('routeRadius')-route.width/2;
    }
    if(shape==='straight'&&$('routeLength').dataset.toWall==='true')route.toWall=true;
    if(shape==='straight'&&$('routeEndWidth').value&&$('routeKind').value==='Duct'&&$('routeSection').value==='rect')route.endWidth=val('routeEndWidth');
    const f=applyHeight({...original,type:'feature',kind:$('routeKind').value,wall,route,positionSource:parent?'connected section':'measured offsets'},read());
    if(f.kind==='Duct'){f.section=$('routeSection').value;f.depth=f.section==='round'?route.width:$('routeDepth').value?val('routeDepth'):null;}
    f.approximate=$('routeEstimate').checked;
    if(f.kind==='Duct'||$('routeLocalSlab').value||original?.localSlab)f.localSlab=$('routeLocalSlab').value?val('routeLocalSlab'):null;
    useArea(f,$('routeLocalSlab'));
    const tape={level:fieldUnit(routeMm)};
    for(const [id,key] of Object.entries(routeMeasures))if($(id)?.value)tape[key]=fieldUnit($(id));
    saveTapeUnits(f,tape);
    f.uid=uid;
    assertHeightReference(f,original,features());
    return f;
  };
  const candidate=()=>{
    const first=root();
    const staged=chainUI?routeChain(first,chainUI.read(),wallsFor(steps())):[first];
    if(chainUI&&staged.at(-1).route.toWall)put(chainUI.endInput(),routeTapeLength(staged.at(-1).route));
    const next=rebuildActions(replaceObject(original,staged[0]).concat(staged.slice(1)));
    const saved=quick?next.slice(-staged.length):[next.find(a=>a.uid===uid)];
    if(original&&saved[0].route.toWall)put($('routeLength'),routeTapeLength(saved[0].route));
    return {next,f:saved.at(-1),earlier:saved.slice(0,-1)};
  };
  openForm(original?'Edit route section':parent?'Continue or branch':'Start duct or pipe',html+'<label class="inline-check"><input type="checkbox" id="routeEstimate"> Section includes sketch estimates</label><p class="hint route-preview" id="formGuides" aria-live="polite"></p>',()=>{
    const {next,f,earlier}=candidate(),follow=nextShape;
    for(const section of [...earlier,f])requireSiteMeasurements(section,roomDetails(actions).slab,features());
    confirmPipeHeights([...earlier,f]);
    actions=next;
    queueMicrotask(()=>{inspected=features().find(o=>o.uid===f.uid);if(follow)routeForm(inspected,null,null,follow);else draw();});
  });
  const [rightBend,leftBend]=handed('Rounded right bend · 90°','Rounded left bend · 90°');
  $('routeShape').options[1].text=rightBend;
  $('routeShape').options[2].text=leftBend;
  const actionsBar=document.createElement('div');actionsBar.className='route-next';
  if(!original){
    const title=document.createElement('strong');title.textContent='Save and add';actionsBar.append(title);
    for(const [shape,label] of [['straight','Straight run'],['left',handed('Right bend','Left bend')[1]],['right',handed('Right bend','Left bend')[0]],['branch','Branch'],['reduce','Change width']]){
      const b=document.createElement('button');b.type='button';b.dataset.nextShape=shape;b.textContent=label;
      b.onclick=()=>{nextShape=shape;$('form').requestSubmit();nextShape=null;};actionsBar.append(b);
    }
    $('form').querySelector('.bar').prepend(actionsBar);
  }
  const kind=$('routeKind');for(const k of kinds)kind.add(new Option(catalogue[k].label,k));kind.value=inherited?.kind||anchor?.kind||'Duct';kind.disabled=!!inherited;
  for(const [value,label] of directions)$('routeDirection').add(new Option(label,String(value)));
  $('routeDirection').add(new Option('Measured angle','angle'));
  $('routeDirection').value=directions.some(([a])=>a===initialAngle)?String(initialAngle):'angle';
  if(!parent){
    const start=old?.start??anchor.start;
    const axes=wallDirections(w);
    directed($('routeAlong'),...axes[0]);directed($('routeAcross'),...axes[1]);
    put($('routeAlong'),start.x);put($('routeAcross'),start.y);
    // A tapped start may fall before the wall's first corner.
    delete $('routeAlong').dataset.minMm;
    startTape=routeStartTape(w,start,!!original);
  }
  $('routeAngle').value=parent?initialAngle*pose.sign:screenDirection(initialAngle);
  if(old?.toWall){
    $('routeLength').dataset.toWall='true';
    const note=document.createElement('small');note.textContent='Calculated to wall. Type a measured length to detach.';
    $('routeLength').after(note);
  }
  $('routeLength').addEventListener('input',()=>{delete $('routeLength').dataset.toWall;});
  put($('routeDepth'),inherited?.depth??'');$('routeSection').value=inherited?.section||'rect';
  put($('routeWidth'),old?.width??parent?.route.endWidth??parent?.route.width??anchor?.defaults?.width??'');
  put($('routeEndWidth'),old?.endWidth??'');
  if(parent&&!old&&shortcut==='branch')$('routeDirection').value='90';
  put($('routeLength'),old&&!old.turn?routeTapeLength(old):anchor?.defaults?.length??'');
  put($('routeRadius'),old?.cornerBend?(old.autoBend?'':old.radius+old.width/2):old?.radius??'');
  if(old?.cornerLength!=null||old?.cornerBend){
    $('routeShape').disabled=true;
    if(parent){$('junction').disabled=true;$('routeDirection').disabled=true;}
    $('routeWidth').readOnly=true;
    if(old.cornerBend){
      const radius=$('routeRadius');
      radius.closest('label').firstChild.textContent=measureLabel('Curve start to corner (mm)');
      radius.placeholder='Automatic';
      radius.closest('label').after(words('p','Optional. Measure straight from where the pipe starts curving to the point where the two centre lines would meet. Leave blank for an estimated bend.'));
    }else $('routeLength').parentElement.firstChild.textContent=measureLabel(old.edgeSides?edgeLabel(old.edgeSides)+' (mm)':'Distance between corners or ends (mm)');
  }
  $('routeShape').value=old?.turn===1?'right':old?.turn===-1?'left':initialShape;
  if(parent){$('junction').value=shortcut==='branch'||old?.station!=null?'branch':'end';put($('station'),old?.station??'');}
  $('bendUnknown').checked=old?.unknownBend??true;
  put($('routeLocalSlab'),inherited?.localSlab??'');$('routeEstimate').checked=!!inherited?.approximate;
  $('routeHeights').append($('routeLocalSlab').closest('label'));
  areaPicker($('routeLocalSlab'),inherited);
  read=mountReading($('routeReading'),inherited?.heightReading??(inherited?.drop!=null?{from:'slab',mm:inherited.drop}:null),original,kind.value,$('routeWidth'));
  const routeMm=$('routeReading').querySelector('.height-mm');
  for(const [id,key] of Object.entries(routeMeasures))restoreUnit($(id),savedUnits(inherited)[key]);
  const update=()=>{
    routeMm.required=needsBottom(kind.value);
    const depth=$('routeDepth');
    if(original){
      const diameter=pipeKinds.has(kind.value)||kind.value==='Duct'&&$('routeSection').value==='round';
      const caption=$('routeWidth').closest('label').firstChild;
      const title=diameter?'Outside diameter':'Width';
      if(caption.nodeType===3&&englishText(caption)!==title)caption.textContent=title;
    }
    depth.required=kind.value==='Duct'&&$('routeSection').value==='rect';
    depth.disabled=!depth.required;
    depth.closest('label').hidden=!depth.required;
    $('routeReading').querySelector('.reading-label').textContent=heightDistance($('routeReading').querySelector('.height-from').value,kind.value);
    const straight=$('routeShape').value==='straight';
    if(!straight||$('routeEndWidth').value)delete $('routeLength').dataset.toWall;
    chainUI?.refresh();
    startTape?.refresh(useEdges());
    $('routeLocalSlab').closest('label').hidden=kind.value!=='Duct'&&!$('routeLocalSlab').value&&!slabAreas(features()).size;$('routeSection').closest('label').hidden=kind.value!=='Duct';
    $('routeEndWidth').closest('label').hidden=old?.cornerLength!=null||!straight||kind.value!=='Duct'||$('routeSection').value!=='rect';
    $('routeLength').closest('label').hidden=!straight;$('routeRadius').closest('label').hidden=straight;
    $('routeLength').required=straight;
    $('routeRadius').required=!straight&&!old?.cornerBend;
    $('routeAngle').required=$('routeDirection').value==='angle';
    if(parent)$('station').required=$('junction').value==='branch';
    $('routeAngle').closest('label').hidden=$('routeDirection').value!=='angle';
    if(parent)$('station').closest('label').hidden=$('junction').value!=='branch';
    $('unknownTurn').hidden=!parent||!straight||$('junction').value==='branch'||$('routeDirection').value==='0';
    if(quick&&(!$('routeWidth').value||!$(straight?'routeLength':'routeRadius').value)){
      $('clearanceMap').replaceChildren();$('bendDetail').setAttribute('hidden','');
      $('mapReadings').textContent='';$('formGuides').textContent='';return;
    }
    try{
      const {f,earlier}=candidate();
      if(!earlier.length)formClearances(f,original);
      else{
        const walls=wallsFor(steps()),objects=features();
        const {gaps}=obstacleClearances(walls,objects,f);
        renderClearanceMap(f,original,gaps,earlier);
        const warnings=earlier.flatMap((o,i)=>objectWarnings(walls,objects,o,roomDetails(actions)).map(m=>'Section '+(i+1)+' · '+m));
        $('formGuides').textContent=displayMeasures(warnings.join(' / '))+' '+guideText(gaps,f);
      }
      $('error').textContent='';
    }
    catch(err){$('clearanceMap')?.replaceChildren();$('bendDetail')?.setAttribute('hidden','');$('mapReadings').textContent='';$('formGuides').textContent=err.message;}
  };
  if(quick){
    const fields=$('fields');
    const pair=(...ids)=>{
      const line=document.createElement('div');line.className='pair';
      line.append(...ids.map(id=>$(id).closest('label')));return line;
    };
    const start=$('routeAnchor');
    $('routeAlong').required=$('routeAcross').required=true;
    const ends=nearbyEnds(wallsFor(steps()),features(),along(w,anchor.start.x,anchor.start.y),20/planScale());
    const join=document.createElement('div');join.className='reading-tools';
    for(const {f,index} of ends.filter(e=>visibleLayer(e.f.kind)).slice(0,3)){
      const connect=choiceButton('Continue '+featureName(f)+' #'+(index+1),()=>{
        sheet.close();routeForm(f,null);
      });
      connect.dataset.join=index;join.append(connect);
    }
    const flush=document.createElement('button');flush.id='flushStart';flush.type='button';
    flush.textContent='Start on wall · zero gap';
    $('routeAcross').closest('label').after(flush);
    const refs=document.createElement('details');
    refs.innerHTML='<summary>Use a measured wall length as the gap</summary>';
    const shortcuts=document.createElement('div');shortcuts.className='reading-tools';
    wallsFor(steps()).forEach(wall=>{
      if(wall.derived||wall.rise||wall.siteLength!=null)return;
      const button=choiceButton('W'+(wall.index+1)+' · '+measure(wall.length),()=>{
        if(wall.approximate)$('routeEstimate').checked=true;
        const input=$('routeAcross');
        put(input,(Number(directionControls.get(input)?.value)||1)*wall.length);
        input.dispatchEvent(new Event('input',{bubbles:true}));refs.open=false;
      });
      button.dataset.wallGap=wall.length;shortcuts.append(button);
    });
    if(shortcuts.childElementCount){refs.append(shortcuts);flush.after(refs);}
    const settings=document.createElement('details');settings.id='routeOptions';
    settings.innerHTML='<summary>More route options</summary><label class="inline-check"><input type="checkbox" id="centreTape"> Use centre measurements</label>';
    settings.append($('routeShape').closest('label'),$('routeEndWidth').closest('label'),actionsBar);
    const mode=document.createElement('div');
    mode.className='turn-mode';
    mode.innerHTML='<label class="inline-check"><input type="checkbox" id="autoTurns" checked> Auto bends</label><p id="turnHelp" class="hint"></p>'+edgeTapeGuide;
    const sequence=document.createElement('section');sequence.id='routeSequence';
    sequence.innerHTML='<div id="chainRows"></div><div id="chainBar">'+
      '<button type="button" data-turn="-1">↰ Left</button><button type="button" data-turn="0">+ Straight</button><button type="button" data-turn="1">↱ Right</button>'+
      '<button type="button" id="toWall">To wall</button><button type="button" id="undoLeg">Undo last</button></div>'+
      '<p class="hint">Choose the next direction. Width and height carry forward.</p>';
    const widthLabel=$('routeWidth').closest('label');
    const main=pair('routeWidth','routeDirection');
    const updateWidth=()=>{
      const round=pipeKinds.has(kind.value)||kind.value==='Duct'&&$('routeSection').value==='round';
      widthLabel.firstChild.textContent=(round?'Outside diameter':'Width')+' ('+unitName()+')';
      wrap(round);
    };
    for(const el of [kind,$('routeSection')])el.addEventListener('input',updateWidth);
    $('routeEstimate').parentElement.lastChild.textContent=' Route includes estimated measurements';
    const first=pair('routeDepth','routeLength');
    const type=pair('routeKind','routeSection');
    const preview=fields.querySelector('.clearance-preview');
    // Keep the optional local override after the required start and level.
    const local=$('routeLocalSlab').closest('label');
    if(!slabAreas(features()).size&&!$('routeLocalSlab').value)start.append(local);
    const estimate=$('routeEstimate').closest('label');
    fields.replaceChildren(...(join.childElementCount?[join]:[]),type,main,$('routeAngle').closest('label'),first,$('routeRadius').closest('label'),$('routeHeights'),start,mode,sequence,preview,
      $('formGuides'),estimate,settings,$('unknownTurn'));
    const wrap=wrapMeasure($('routeWidth'),main);
    updateWidth();
    $('title').textContent='Duct or pipe route';
    const refreshSizes=()=>{
      main.querySelectorAll('.reading-tools').forEach(el=>el.remove());
      const buttons=suggestValues($('routeWidth'),previousSizes(kind.value,'width'),$('routeEstimate'),pipeKinds.has(kind.value)?'Same Ø':'Same width');
      if(buttons)main.append(buttons);
    };
    kind.addEventListener('input',refreshSizes);refreshSizes();
    chainUI=routeRows(w,root,update);
  }
  if(original){
    const label=id=>$(id)?.closest('label');
    const main=[label('routeWidth'),label('routeDepth'),label('routeLength'),label('routeRadius')];
    if(old.endWidth!=null)main.push(label('routeEndWidth'));
    if($('junction')?.value==='branch')main.push(label('station'));
    main.push($('routeReading'));
    if(original.localSlab!=null)main.push(label('routeLocalSlab'));
    foldPlacement(main);
  }
  $('fields').oninput=update;update();
  watchMeasurements($('form'),()=>{
    const service=kind.value,section=$('routeSection').value;
    requireSiteMeasurements({kind:service,section,heightReading:read(),route:{width:val('routeWidth')},
      depth:service==='Duct'&&section==='rect'?val('routeDepth'):null,
      localSlab:$('routeLocalSlab').value?val('routeLocalSlab'):null
    },roomDetails(actions).slab,features());
    if(!parent&&!Object.values(startTape.read()).every(Number.isFinite))throw Error('Check the two start distances.');
  });
  if(quick){
    const first=$('routeWidth').value?$('routeLength'):$('routeWidth');
    first.focus({preventScroll:true});$('fields').scrollTop=0;
  }
  if(parent&&!original){const entry=$(shortcut==='branch'?'station':shortcut==='reduce'&&!$('routeEndWidth').closest('label').hidden?'routeEndWidth':initialShape==='straight'?'routeLength':'routeRadius');entry.focus();entry.select();}
  if(original){
    $('remove').hidden=false;$('remove').onclick=()=>removeSiteObject(original);
  }
}

draw();
if(localDemo==='sunrooof'&&plannerRoot&&!$('planNow').hidden)showPlan();
let resizeFrame=0;
const resizeBoard=()=>{
  if(resizeFrame)return;
  resizeFrame=requestAnimationFrame(()=>{
    resizeFrame=0;draw();
    if(pinch&&touches.size===2)anchorPinch();
  });
};
let boardWidth=board.clientWidth,boardHeight=board.clientHeight;
new ResizeObserver(()=>{
  const w=board.clientWidth,h=board.clientHeight;
  if(w===boardWidth&&h===boardHeight)return;
  boardWidth=w;boardHeight=h;
  if(w&&h)resizeBoard();
}).observe(board);
document.fonts?.ready.then(()=>{labelWidths.clear();resizeBoard();});

async function prepareOffline(){
  const status=$('offlineStatus');
  if(!('serviceWorker' in navigator)){
    status.textContent='Offline reload unavailable';
    return;
  }
  try{
    const registration=await navigator.serviceWorker.register('./offline-worker.js',{updateViaCache:'none'});
    const worker=registration.installing;
    if(worker)worker.addEventListener('statechange',()=>{
      if(worker.state==='redundant'&&!registration.active)status.textContent='Offline setup failed';
    });
    const ready=await navigator.serviceWorker.ready;
    const voices=()=> (navigator.serviceWorker.controller||ready.active)?.postMessage({type:'cache-guides'});
    navigator.serviceWorker.addEventListener('controllerchange',voices);
    window.addEventListener('online',voices);
    $('guideSettings').addEventListener('click',voices);
    voices();
    const update=()=>{status.textContent=navigator.onLine?'Offline ready':'Working offline';};
    update();window.addEventListener('online',update);window.addEventListener('offline',update);
  }catch{status.textContent='Offline reload unavailable';}
}
const evidence=siteMedia({
  skip:skipSiteMedia,
  selectedObject:()=>!placement&&!unsaved&&inspected&&features().includes(inspected)?inspected:null,
  editPoint:point=>{
    if(roomDetails(actions).ept?.includes(point)&&currentCopy())openKitchen({point:point.id});
    else alert(roomText('Room changed. Reopen the room.','कमरा बदल गया है। इसे दोबारा खोलें।'));
  },
  preview:previewWithoutUploads,
  owner:workspaceId,
  remote:()=>cloud?.media,
  cachedRole:()=>roomStore.getItem('site-role'),
  context(){
    return {id:temporary?null:workspaceId?JSON.parse(savedRaw)?.sync?.id:key,name:currentName(),pose,
      objects:features(),walls:wallsFor(steps()),slab:roomDetails(actions).slab,details:roomDetails(actions)};
  },
  prepare(id,f){
    if(unsaved||!currentCopy()||!roomReadable||!id||id!==(workspaceId?JSON.parse(savedRaw)?.sync?.id:key))
      throw Error('Save the current room first.');
    if(!f||f.uid)return;
    if(!features().includes(f)&&!roomDetails(actions).ept?.includes(f))throw Error('Reopen the current room.');
    // Legacy objects get a permanent link on first capture. Preserve verified
    // measurements and the approved layout for this identity-only write.
    const details=roomDetails(actions),walls=wallsFor(steps()),objects=features();
    const confirmed=details.confirmed===surveyRevision(walls,objects,details);
    const prior=actions;
    try{
      objectId(f);
      if(confirmed)updateSurvey({confirmed:surveyRevision(walls,objects,details)});
      saveWithHistory(JSON.parse(savedRaw)?.post);
      cloud?.schedule();
    }catch(error){actions=prior;delete f.uid;throw error;}
  }
});
// Install the device PIN before waiting on any external SDK.
const localPrivacy=suffix?null:screenLock(roomStore);
if(localPrivacy)localPrivacy.whenUnlocked().then(()=>recoverObject());
else recoverObject();
prepareOffline();
// Guest drawing does not depend on authentication code. Protected rooms
// remain behind the staff gate until connect() verifies this session.
function loadCloudSDK(){
  if(window.supabase?.createClient)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src='./vendor/supabase/supabase-2.121.0.js';
    tag.async=true;tag.onload=resolve;tag.onerror=reject;
    document.head.append(tag);
  });
}
if(suffix)$('cloud').hidden=true;
else Promise.all([import('./cloud.js'),loadCloudSDK()]).then(([{connect}])=>{
  cloud=connect({
    uid:workspaceId,store:roomStore,firstKey,roomsKey,temporary,privacy:localPrivacy,
    roleChanged:role=>{
      $('finishWord').hidden=!steps().length||role==='designer';
      $('reviewWord').hidden=!steps().length||role!=='designer';
      $('designerMeasure').hidden=role!=='designer'||$('planNow').hidden||sketching;
      updateSurveyBadge(currentGuide());
      if(deliveryOpen())queueMicrotask(refreshDelivery);
    },
    startMedia:()=>evidence.online(),
    accessUntil:expires=>{
      $('staffExpiry').textContent=roomText('Reconnect by ','पहुँच की अगली जाँच के लिए इस समय तक इंटरनेट जोड़ें · ')+new Date(expires).toLocaleString(document.documentElement.lang==='hi'?'hi-IN':'en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
      $('staffExpiry').hidden=false;
    },
    current:()=>key,
    localProblem:()=>saveProblem||unsaved||!currentCopy(),
    canUpdate:()=>!hasPointWork(key)&&!roomStore.getItem(routeKey())&&!roomStore.getItem(recoveryKey())&&!postPlan&&!placement&&!ink&&!drag&&!preview&&!saveProblem&&
      !document.querySelector('dialog[open]:not(#workspace)')&&currentCopy(),
    backup(name,data){
      const measurement=JSON.parse(roomFile(name,data.actions));
      const draft=data.post?.format==='sunrooof-measured-post-v1';
      const copy=draft?{...data.post,measurement,status:'draft'}:measurement;
      const filename=name.replace(/[^\p{L}\p{N} ._-]/gu,'_')+(draft?' - pending post.json':' - pending.field.json');
      downloadBlob(new Blob([JSON.stringify(copy)],{type:'application/json'}),filename);
    },
    editing:()=>!!document.querySelector('dialog[open]:not(#workspace)'),
    busy:()=>unsaved||changedPlacement()||headEdit||outletEdit||ink?.start||pickAnchor,
    syncMedia:evidence.sync,
    acknowledge(k,old,raw){if(key===k&&savedRaw===old)savedRaw=raw;evidence.sync();},
    open(k,name){
      const added=!rooms.some(r=>r.key===k);
      if(added)rooms.push({key:k,name});
      try{switchRoom(k,true);}catch(e){if(added)rooms.pop();throw e;}
    }
  });
  if(!workspaceId&&!temporary)evidence.online();
  if(openWhenReady&&!workspaceId&&!temporary)$('cloud').click();
}).catch(()=>{$('cloud').textContent='Cloud offline';$('cloud').onclick=()=>{$('status').textContent='Cloud unavailable. Back up local work and reload.';}});

function updateSurvey(change){
  const details=roomDetails(actions),next={...details,...change};
  const before=roomHeight(details),after=roomHeight(next);
  let content=actions.filter(a=>a.type!=='survey');
  // Finish validating all windows before replacing any part of the drawing.
  if(before?.ref!==after?.ref||before?.mm!==after?.mm)
    content=content.map(a=>a.type==='feature'?windowAfterHeightChange(a,before,after):a);
  actions=content.concat(next);
}
function hasPointWork(k){
  try{return !!roomStore.getItem(k+':ept-work');}catch{return false;}
}
function fieldChecks(walls,objects,details,hostKey=key){
  const checks=surveyChecks(walls,objects,details);
  if(hasPointWork(hostKey))checks.unshift({blocking:true,target:'ept',text:'Finish or discard the unfinished point.'});
  for(const c of details.connections||[]){
    const peer=findPeer(c,hostKey,objects);
    if(!peer||!peer.valid)
      checks.push({target:'connections',blocking:true,text:'Check the opposite wall in '+c.room+'. '+(peer?'Its measurements changed.':'Linked survey unavailable or ambiguous on this device.')});
  }
  return checks;
}
function confirmInventory(){
  const walls=wallsFor(steps()),objects=features(),details=roomDetails(actions);
  if(!roomHeight(details)){$('roomDetails').click();focusCorrection('heightRef');return;}
  const entries=[
    ['Boundary and openings',walls.length+' walls · '+objects.filter(o=>gapTypes.has(o.kind)).length+' openings'],
    ['Beams, columns and stairs',objects.filter(o=>catalogue[o.kind].group==='Structure').length+' structural items'],
    ['AC, pipes and fixtures',objects.filter(o=>catalogue[o.kind].group==='Services').length+' service items'],
    ['Ceiling and room height',heightSummary(details)+' · '+objects.filter(o=>catalogue[o.kind].group==='Ceiling').length+' ceiling or other items'],
    ['Wall views, sides and connections',(kitchenViews(walls,objects,details).length+(details.elevations||[]).length)+' front views · '+(details.connections||[]).length+' shared walls']
  ];
  const count=kind=>objects.filter(f=>f.kind===kind).length;
  const hi=document.documentElement.lang==='hi';
  entries[0][1]+=' · '+count('Door')+(hi?' दरवाज़े · ':' doors · ')+count('Window')+(hi?' खिड़कियाँ':' windows');
  entries[1][1]+=' · '+count('Beam')+(hi?' बीम · ':' beams · ')+count('Column')+(hi?' खंभे':' columns');
  entries[2][1]+=' · '+objects.filter(f=>pipeKinds.has(f.kind)&&!f.route?.autoBend).length+(hi?' पाइप के हिस्से':' pipe sections');
  if(kitchenMode(details)){
    const pts=details.ept||[],total=pts.filter(p=>circular(p.type)).length;
    const perWall=walls.filter(w=>!w.rise).map(w=>'W'+(w.index+1)+' × '+pts.filter(p=>p.wall===w.index).length);
    const wallCount=new Set(pts.filter(p=>!p.surface).map(p=>p.wall)).size;
    for(const [surface,label] of [['floor',hi?'फ़र्श':'Floor'],['ceiling',hi?'छत':'Ceiling']]){
      const n=pts.filter(p=>p.surface===surface).length;
      if(n)perWall.push(label+' × '+n);
    }
    entries.push(['Kitchen · electrical and plumbing',(hi?
      (pts.length-total)+' बॉक्स · '+total+' गोल पॉइंट · '+wallCount+' दीवारें':
      (pts.length-total)+' boxes · '+total+' round points · '+wallCount+' walls')+
      (perWall.length?' · '+perWall.join(' · '):'')]);
  }
  const bends=objects.filter(f=>f.route?.autoBend);
  if(bends.length)entries.splice(3,0,['I checked the space around all estimated bends',
    bends.length+' automatic turns. If a curve needs correction, tap the bend and enter the distance from the start of the curve to the corner.']);
  openForm('Check against the site','<p>Check each group on site. If the count is 0, make sure nothing is missing. Go back to add missing items.</p>'+
    entries.map(([title,count])=>'<label class="inventory-line"><input type="checkbox" required><span>'+title+'<small>'+count+'</small></span></label>').join(''),()=>{
      if(!walls.length)throw Error('Measure a wall first.');
      updateSurvey({confirmed:surveyRevision(walls,objects,details)});

    });
  $('form').querySelector('[type=submit]').textContent='Confirm room';
}
$('inventory').onclick=()=>correctFromGuide({target:'confirm'});

$('purpose').onchange=()=>{
  const purpose=$('purpose').value;
  if(purpose==='sunroof'&&roomDetails(actions).ept?.length){
    $('purpose').value=roomDetails(actions).purpose||'both';
    alert('This room has EPT points. Choose Both to keep them with ceiling panels.');return;
  }
  checkpoint(structuredClone(actions));updateSurvey({purpose});persist();
};
function editDestination(f){
  openForm('Door destination',destinationInput('editDestination'),()=>{
    const value=$('editDestination').value.trim();
    if(!value||features().some(o=>o!==f&&o.kind==='Door'&&o.destination?.toLowerCase()===value.toLowerCase()))
      throw Error('Give this door a different destination.');
    f.destination=value;
  });
  $('editDestination').required=true;$('editDestination').value=f.destination||'';
}
function openKitchen(initial={}){
  const walls=wallsFor(steps()),details=roomDetails(actions);
  if(!roomHeight(details)&&!hasPointWork(key)){
    editRoomHeight();
    sheet.addEventListener('close',()=>{if(roomHeight(roomDetails(actions))&&!unsaved)openKitchen(initial);},{once:true});
    return;
  }
  const roomKey=key,work=pointWork(roomStore,key);
  const revision=()=>surveyRevision(walls,features(),roomDetails(actions));
  editPoints({walls,objects:features(),scene:getScene(),details,initial,measure,put,attachFieldUnit,inputMm,fieldUnit,setEntryUnit,
    work,revision,temporary,
    photo:skipSiteMedia()||temporary?null:point=>evidence.point(point),
    restoreField(input,entry){
      if(!Object.hasOwn(units,entry.unit)||typeof entry.text!=='string')throw Error('Check the size and gaps.');
      setEntryUnit(input,entry.unit);input.value=entry.text;
      prefilled.set(input,entry);validateLength(input);
    },
    preview:!walls.length||distance(walls.at(-1).end,origin)>=1e-6?null:(wall,ept)=>showRoomPreview({eptWall:wall,ept}),
    onFinish:openCad=>{
      draw();
      if(guideReturn)return resumeGuide();
      if(openCad&&roomKey===key){
        showSurveyGuide();
        $('handoffDxf').focus({preventScroll:true});
        $('cadDrawings').scrollIntoView({block:'center'});
      }
    },
    save:ept=>{
      if(!work.current()||roomKey!==key||!roomReadable||unsaved||!currentCopy())throw Error('Room changed. Reopen the room.');
      const change={ept,purpose:details.purpose==='kitchen'?'kitchen':'both'};
      validateKitchen(change);
      checkpoint(structuredClone(actions));updateSurvey(change);persist();
      if(unsaved)throw Error(saveProblem);
      return roomDetails(actions);
    }});
}
$('eptOpen').onclick=()=>openKitchen();
function renderFront(container,view){
  const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
  chart.setAttribute('viewBox',[-40,-40,view.length+80,view.height+80].join(' '));
  chart.setAttribute('aria-label','Wall front from the marked start');
  const legend=document.createElement('ol');
  for(const [i,path] of frontPaths(view).entries()){
    const edge=document.createElementNS(chart.namespaceURI,path.closed?'polygon':'polyline');
    edge.setAttribute('points',path.points.map(p=>p.x+','+p.y).join(' '));
    edge.setAttribute('vector-effect','non-scaling-stroke');
    chart.append(edge);
    if(!i)continue;
    const f=view.items[i-1],a=path.points[0],b=path.points.at(path.closed?2:1);
    const tag=document.createElementNS(chart.namespaceURI,'text');
    tag.setAttribute('x',(a.x+b.x)/2);tag.setAttribute('y',(a.y+b.y)/2);
    tag.setAttribute('style','font-size:'+Math.max(view.length,view.height)*.042+'px');
    tag.textContent=i;chart.append(tag);
    legend.append(words('li',f.label+' · '+measure(f.left)+' from start, '+measure(f.bottom)+' above floor · '+
      (f.shape==='box'?measure(f.width)+' × '+measure(f.height):'to '+measure(f.width)+' across, '+measure(f.height)+' above floor')));
  }
  container.replaceChildren(words('strong','W'+(view.wall+1)+' · '+measure(view.length)+' × '+measure(view.height)+' · '+(view.datum||'site')+' floor'),chart,legend);
  if(view.pending)container.append(words('p','Check · '+view.pending));
}
function frontEditor(wallIndex,manual=false){
  const walls=wallsFor(steps()),details=roomDetails(actions),all=details.elevations||[];
  const wall=walls[wallIndex]||walls.find(w=>!w.rise);
  if(!wall||wall.rise)return;
  const review=wallReviewKey(walls,features(),details);
  if(review&&!manual){
    const face=kitchenViews(walls,features(),details)[0];
    openForm('Check wall elevation','<strong id="checkFaceSize"></strong><div class="front-chart" id="frontPreview"></div>'+
      '<div id="checkPoints"></div><label class="inline-check"><input type="checkbox" id="verifyFront" required>I checked the height, openings and all points on this wall.</label>'+
      '<button id="manualFront" type="button">Add a separate manual front view</button>',()=>{
      if(!$('verifyFront').checked||review!==wallReviewKey(wallsFor(steps()),features(),roomDetails(actions)))
        throw Error('Check the generated wall elevation and confirm the fittings.');
      updateSurvey({eptFrontChecked:review});
    });
    $('checkFaceSize').textContent='W1 · '+measure(face.wallLength)+' × '+measure(face.wallHeight)+' · '+heightReferences[face.ref];
    drawElevation($('frontPreview'),face,face.points,measure);
    for(const p of face.points)$('checkPoints').append(words('p',pointCode(p)+' · '+p.label+' · '+p.side+' '+measure(p.gap)+' · '+p.vertical+' '+measure(p.offset)));
    $('verifyFront').checked=review===details.eptFrontChecked;
    $('manualFront').onclick=()=>frontEditor(wall.index,true);
    return;
  }
  const source=all.find(v=>v.wall===wall.index);
  openForm('Wall front view','<label>Measured face<select id="frontWall"></select></label>'+
    '<p class="hint" id="frontHelp"></p><label>Measure from<select id="frontDatum"><option value="finished">Finished floor</option><option value="raw">Raw floor</option></select></label>'+
    number('frontHeight','Height above floor (mm)',.01)+'<div class="front-chart" id="frontChart"></div><div id="frontRows"></div>'+
    '<div class="front-actions"><button type="button" id="addBox">＋ Fitting / opening</button><button type="button" id="addRun">＋ Pipe / line</button></div><label>Still to measure<input id="frontPending" maxlength="300" placeholder="Leave blank when complete"></label>',()=>{
    const v=read();
    updateSurvey({eptFrontChecked:undefined,elevations:all.filter(view=>view.wall!==v.wall).concat(v)});
  });
  for(const w of walls.filter(w=>!w.rise)){
    const opt=new Option('W'+(w.index+1)+' · '+measure(w.length)+(all.some(v=>v.wall===w.index)?' · saved':''),w.index);
    $('frontWall').add(opt);
  }
  $('frontWall').value=wall.index;
  const activeWall=()=>walls[Number($('frontWall').value)];
  const read=()=>validateElevation({datum:$('frontDatum').value,pending:$('frontPending').value.trim(),wall:activeWall().index,length:activeWall().length,height:val('frontHeight'),
    items:Array.from($('frontRows').children,row=>{
      const [label,...dims]=row.querySelectorAll('input');
      const [left,bottom,width,height]=dims.map(inputMm);
      return {label:label.value.trim(),shape:row.dataset.shape,left,bottom,width,height};
    })});
  function refresh(){
    try{
      const view=read(),host=$('frontChart');
      renderFront(host,view);
      const face=kitchenViews(walls,features(),details).find(v=>v.wall===view.wall);
      if(face?.points.length){
        const preview=document.createElement('div'),overlay=manualOverlay(face,view);
        const combined={...face,fittings:overlay.fittings};
        drawElevation(preview,combined,face.points,measure);
        if(overlay.separateFront){
          host.append(words('p','Different floor or dimensions. Check the two views separately.'),preview);
        }else{
          host.querySelector('svg').replaceWith(preview);
          preview.before(words('small','Facing the wall from inside · manual fittings in purple'));
        }
      }
      $('error').textContent='';
    }
    catch(err){$('frontChart').textContent=err.message;}
  }
  function add(shape,f){
    const row=document.createElement('fieldset'),run=shape==='run';
    row.dataset.shape=shape;row.className='front-row';
    row.innerHTML='<label>Name<input maxlength="60" required></label><div class="pair"></div>';
    row.querySelector('input').value=f?.label??(run?'Pipe':'');
    const labels=['From wall start','Above floor',...(run?['End from start','End above floor']:['Width','Height'])];
    labels.forEach((text,i)=>{
      const label=words('label',text+' ('+unitName()+')'),input=document.createElement('input');
      input.dataset.length='';input.dataset.minMm='0';input.required=true;
      if(f)put(input,[f.left,f.bottom,f.width,f.height][i]);
      label.append(input);row.querySelector('div').append(label);
    });
    row.append(choiceButton('Remove',()=>{$('frontWall').disabled=true;row.remove();refresh();}));
    $('frontRows').append(row);
    if(!f){row.querySelector('input').focus();refresh();}
  }
  function load(view){
    const w=activeWall(),d=wallDirections(w)[0];
    $('frontHelp').textContent='Start at the '+d[1].toLowerCase()+' end of W'+(w.index+1)+' on the plan. Measure '+d[0].toLowerCase()+'. Use one run per pipe segment.';
    $('frontDatum').value=view?.datum||'finished';$('frontPending').value=view?.pending||'';
    $('frontRows').replaceChildren();put($('frontHeight'),view?.height??(details.scope==='wall'?roomHeight(details)?.mm:null)??'');
    for(const f of view?.items||[])add(f.shape,f);
    $('remove').hidden=!view;
    $('remove').onclick=()=>{
      checkpoint(structuredClone(actions));updateSurvey({elevations:all.filter(v=>v!==view)});sheet.close();persist();
    };
    refresh();
  }
  $('frontWall').onchange=()=>load(all.find(v=>v.wall===activeWall().index));
  $('fields').oninput=e=>{if(e.target.id!=='frontWall')$('frontWall').disabled=true;refresh();};
  $('addBox').onclick=()=>{$('frontWall').disabled=true;add('box');};
  $('addRun').onclick=()=>{$('frontWall').disabled=true;add('run');};
  load(source);
}
$('frontView').onclick=()=>frontEditor();
window.addEventListener('afterprint',()=>{
  const notes=$('options').querySelector('[data-print-open]');
  if(notes){notes.open=false;delete notes.dataset.printOpen;}
});
window.addEventListener('beforeprint',()=>{
  const notes=$('options').querySelector('.post-notes:not([open])');
  if(notes){notes.dataset.printOpen='';notes.open=true;}
  $('frontPrint').replaceChildren();
  printKitchen($('frontPrint'),kitchenViews(wallsFor(steps()),features(),roomDetails(actions)));
  printSurfaces($('frontPrint'),wallsFor(steps()),roomDetails(actions));
  for(const v of roomDetails(actions).elevations||[]){
    const chart=document.createElement('div');chart.className='front-chart';renderFront(chart,v);$('frontPrint').append(chart);
  }
});

function findPeer(c,hostKey=key,hostFeatures=features()){
  const found=[];
  for(const r of rooms.filter(r=>r.key!==hostKey)){
    try{
      const a=decodeDraft(roomStore.getItem(r.key)).actions;
      const link=roomDetails(a).connections?.find(link=>link.id===c.id);
      if(!link)continue;
      const w=wallsFor(a.filter(o=>o.type==='wall'))[link.wall];
      const valid=w&&!w.rise&&Math.abs(w.length-c.length)<.001&&link.openings===sharedOpenings(a,link.wall)&&
        mirroredOpenings(a,link.wall,w.length).every(f=>hostFeatures.some(o=>o.wall===c.wall&&o.kind===f.kind&&Math.abs(o.run-f.run)<.001&&o.span===f.span&&o.height==f.height&&o.sill==f.sill&&o.topDrop==f.topDrop))&&
        hostFeatures.filter(f=>f.wall===c.wall&&gapTypes.has(f.kind)).length===JSON.parse(link.openings).length;
      found.push({r,valid});
    }catch{/* Unreadable rooms cannot confirm a shared measurement. */}
  }
  return found.length===1?found[0]:null;
}
function mirroredOpenings(objects,index,length){
  return objects.filter(o=>o.wall===index&&gapTypes.has(o.kind)).map(o=>{
    const run=Math.max(0,length-o.run-o.span);
    return {type:'feature',kind:o.kind,wall:0,run,span:o.span,height:o.height,sill:o.sill,...(o.kind==='WallCutout'?{topDrop:o.topDrop}:{}),
      anchorEnd:'start',anchorDistance:run,positionSource:o.positionSource,approximate:o.approximate};
  });
}
function connectionForm(){
  const walls=wallsFor(steps()),details=roomDetails(actions),links=details.connections||[];
  openForm('Shared walls','<div id="peers"></div><p>Start an adjoining room with the same wall and mirrored openings. Use only when both faces share the same endpoints. Changes are checked separately.</p><label>Shared wall<select id="sharedWall"></select></label><label>New room name<input id="peerName" maxlength="64" required></label>'+heightFields(),()=>{
    const w=walls[Number($('sharedWall').value)],name=newRoomName($('peerName').value.trim());
    if(!name||!w)throw Error('Select a straight wall and enter a room name.');
    if(!roomReadable||unsaved||!currentCopy())throw Error('Save this room before linking it.');
    const id=objectId({}),next={key:'field-room-'+id,name},first=[{type:'wall',length:w.length,angle:(w.angle+180)%360,rise:0,approximate:w.approximate},...mirroredOpenings(features(),w.index,w.length)];
    first.push({type:'survey',site:details.site,...readRoomHeight(),connections:[{room:currentName(),wall:0,id,length:w.length,openings:sharedOpenings(first,0)}]});
    const raw=draftRecord({actions:first});decodeDraft(raw);
    const previous=actions,old=savedRaw;
    updateSurvey({connections:links.concat({wall:w.index,id,room:name,length:w.length,openings:sharedOpenings(features(),w.index)})});
    const parent=draftRecord({actions,timeline:packHistory(surveyHistory,new EditHistory())},savedRaw);decodeDraft(parent);
    try{
      roomStore.setItem(next.key,raw);roomStore.setItem(key,parent);savedRaw=parent;
      rooms.push(next);switchRoom(next.key);
    }catch(err){
      actions=previous;savedRaw=old;rooms=rooms.filter(r=>r!==next);
      roomStore.removeItem(next.key);
      if(roomStore.getItem(key)===parent)roomStore.setItem(key,old);
      throw err;
    }
  });
  for(const w of walls.filter(w=>!w.rise&&!links.some(link=>link.wall===w.index)))$('sharedWall').add(new Option('W'+(w.index+1)+' · '+measure(w.length),w.index));
  for(const l of links){
    const peer=findPeer(l);
    const row=words('div','W'+(l.wall+1)+' · '+(peer?.r.name||l.room)+' · '+(peer?.valid?'Matching':'Check opposite face'));
    if(peer)row.append(choiceButton('Open',()=>{sheet.close();switchRoom(peer.r.key);}));
    row.append(choiceButton('Unlink here',()=>{
      checkpoint(structuredClone(actions));updateSurvey({connections:links.filter(x=>x!==l)});sheet.close();persist();
    }));
    $('peers').append(row);
  }
  $('form').querySelector('[type=submit]').textContent='Start adjoining room';
}
$('connections').onclick=connectionForm;

$('stairSteps').onclick=()=>{
  const stair=placement?.original||activeObject();
  if(!stair||stair.kind!=='Stair')return;
  const old=stair.stairs;
  openForm('Stair flight','<p>Use a separate footprint for each flight or landing. The arrow points uphill.</p>'+
    '<label>Uphill direction<select id="uphill"></select></label><div class="pair"><label>Equal treads<input type="number" min="1" max="200" required id="stairCount"></label>'+
    number('stairRise','Rise per step (mm)',.01)+'</div><p id="stairHint"></p>',()=>{
      const next={...stair,stairs:{direction:$('uphill').value,count:Number($('stairCount').value),rise:val('stairRise')}};
      addFeature(wallsFor(steps()),features().filter(f=>f!==stair),next);
      actions=replaceObject(stair,next);inspected=next;
    });
  const pts=footprint(wallsFor(steps())[stair.wall],stair);
  for(const [key,a,b] of [['along',0,1],['back',1,0],['across',0,3],['return',3,0]]){
    const angle=Math.atan2(pts[b].y-pts[a].y,pts[b].x-pts[a].x);
    const direction=['Right →','Down right ↘','Down ↓','Down left ↙','Left ←','Up left ↖','Up ↑','Up right ↗'][Math.round(screenDirection(angle*180/Math.PI)/45)%8];
    $('uphill').add(new Option(direction+' · '+measure(distance(pts[a],pts[b])),key));
  }
  $('uphill').value=old?.direction||'along';$('stairCount').value=old?.count??'';put($('stairRise'),old?.rise);
  const hint=()=>{
    const n=Number($('stairCount').value),length=['along','back'].includes($('uphill').value)?stair.span:stair.width;
    $('stairHint').textContent=n>0?'Calculated tread depth · '+measure(length/n):'';
  };
  $('fields').oninput=hint;hint();
  if(old){
    $('fields').append(choiceButton('Remove treads and keep footprint',()=>{
      const next={...stair};delete next.stairs;
      checkpoint(structuredClone(actions));actions=replaceObject(stair,next);inspected=next;sheet.close();persist();
    }));
  }
};

$('zones').onclick=()=>{
  const details=roomDetails(actions);
  openForm('Ceiling levels','<p>Record a separate shape at every change of height. Use the same floor reference for all readings.</p><div id="zoneList"></div>',()=>false);
  const list=$('zoneList');
  for(const [name,a] of slabAreas(features()))list.append(choiceButton(name+' · '+measure(a.mm)+' · '+a.count+' linked',()=>editArea(name,a)));
  list.append(choiceButton(heightSummary(details),()=>{sheet.close();$('roomDetails').click();}));
  for(const [i,f] of features().entries()){
    if(!['SunkenSlab','Ceiling','Channel','Cove'].includes(f.kind)&&f.localSlab==null)continue;
    const h=bottomHeight(f,details.slab,features());
    const source=f.upperLevel??f.localSlab??details.slab;
    list.append(choiceButton((i+1)+' · '+featureName(f)+' · '+(source?'slab '+measure(source):'slab unknown')+
      (h!=null?' · bottom '+measure(h):' · bottom unknown'),()=>{sheet.close();featureForm(f.kind,f);}));
  }
  list.append(choiceButton('＋ Sunken slab',()=>{sheet.close();makeTool('SunkenSlab').click();}));
  list.append(choiceButton('＋ New ceiling zone',()=>{
    sheet.close();outlineForm();
    $('outlineKind').value='Ceiling';$('outlineKind').dispatchEvent(new Event('change'));
    $('outlineName').placeholder='e.g. Lower ceiling by entrance';$('outlineName').focus();
  }));
  $('form').querySelector('[type=submit]').textContent='Done';
};

// Convert a straight measured run in place, keeping both centreline endpoints.
// Choosing the starting end lets a technician continue in either direction.
$('connectRoute').onclick=()=>{
  const source=placement?.original||activeObject(),wall=wallsFor(steps())[source.wall];
  const [a,b,c,d]=footprint(wall,{...source,mitres:undefined}),mid=(p,q)=>({x:(p.x+q.x)/2,y:(p.y+q.y)/2});
  const first=mid(a,d),second=mid(b,c);
  const horizontal=Math.abs(second.x-first.x)>=Math.abs(second.y-first.y);
  const forward=horizontal?second.x>first.x:second.y>first.y;
  const ends=horizontal?['Left','Right']:['Top','Bottom'];
  if(!forward)ends.reverse();
  openForm('Continue as a route','<p>The existing run will become a measured route. Its ends will stay at their current positions when a wall changes.</p><label>Continue from<select id="continueEnd"><option value="end">'+ends[1]+' end</option><option value="start">'+ends[0]+' end</option></select></label>',()=>{
    const reverse=$('continueEnd').value==='start';
    const from=reverse?second:first,to=reverse?first:second;
    const uid=source.uid||objectId({});
    const f={...source,uid,fitWall:false,freeRun:false,rotation:0,route:{
      start:toOffsets(wall,from),angle:Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI-wall.angle,
      width:distance(a,d),length:distance(a,b),turn:0}};
    delete f.mitres;delete f.followFaces;
    if(source.fitWall)f.positionSource=source.clearanceMeasured?'measured offsets':'placed on plan';
    actions=rebuildActions(replaceObject(source,f));
    queueMicrotask(()=>{inspected=features().find(o=>o.uid===uid);beginRoute(inspected);});
  });
};

// Area membership is explicit. Nearby rooms can have the same height and
// changing a reading for one object detaches it from its old area.
function areaPicker(input,source){
  if(!input)return;
  const areas=slabAreas(features()),wrap=document.createElement('div');
  wrap.className='reading-tools area-picker';
  const use=(name,mm)=>{
    put(input,mm);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dataset.area=name;
    refresh();
  };
  const refresh=()=>{
    const mm=inputMm(input);
    wrap.replaceChildren();
    if(input.dataset.area){
      wrap.append(choiceButton(input.dataset.area+' · '+measure(mm)+' ×',()=>use('','')));
      return;
    }
    if(mm>0){
      let i=1;while(areas.has('Area '+i))i++;
      wrap.append(choiceButton('Save as Area '+i,()=>use('Area '+i,inputMm(input))));
    }
    for(const [name,a] of areas){
      const button=choiceButton(name+' · '+measure(a.mm),()=>use(name,a.mm));
      button.dataset.slab=a.mm;wrap.append(button);
    }
  };
  const label=input.closest('label');
  label.after(wrap);
  if(source?.slabArea&&source.localSlab===inputMm(input))input.dataset.area=source.slabArea;
  input.addEventListener('input',()=>{delete input.dataset.area;refresh();});
  refresh();
}
function useArea(f,input,old){
  const name=input?.dataset.area;
  if(name&&f.localSlab>0)f.slabArea=name;
  else if(old?.slabArea&&old.localSlab===f.localSlab)f.slabArea=old.slabArea;
  else delete f.slabArea;
}
function editArea(name,area){
  sheet.close();
  openForm(name,number('areaMm','Floor to slab (mm)',.01)+'<p class="hint">Updates all '+area.count+' linked objects. Independent floor readings stay unchanged.</p>',()=>{
    actions=rebuildActions(resizeArea(actions,name,val('areaMm')));
  });
  put($('areaMm'),area.mm);
}

// Values are offered only on an explicit tap. Approximate sources must not
// turn into measured dimensions just because they were used twice.
function suggestValues(input,options,estimate,caption='Same'){
  if(!input)return;
  const wrap=document.createElement('div');wrap.className='reading-tools';
  const used=new Set();
  for(const [mm,uncertain,source] of options){
    if(!Number.isFinite(mm)||mm<=0||used.has(mm))continue;
    used.add(mm);
    const prefix=(source?source+' · ':caption+' ')+(uncertain?'≈ ':'');
    const b=choiceButton(prefix+measure(mm),()=>{
      if(uncertain&&estimate)estimate.checked=true;
      put(input,mm);input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    b.dataset.caption=prefix;
    b.dataset.reuse=mm;wrap.append(b);
    if(used.size===8)break;
  }
  if(!used.size)return;
  const show=()=>{wrap.hidden=!!input.value.trim()||input.disabled||input.closest('label').hidden;};
  input.addEventListener('input',show);input.closest('label').after(wrap);show();
  return wrap;
}
function previousSizes(kind,field){
  const options=[];
  for(const o of features().slice().reverse()){
    if(o.kind!==kind||o.pointOnly||o.route?.turn)continue;
    if(o.edgePipe){
      if(field==='width')options.push([Number(edgePipeSize(o).diameter.toFixed(8)),o.approximate]);
      continue;
    }
    let w=o.route?.width??(o.freeRun?distance(o.outline[0],o.outline[3]):o.width);
    if(gapTypes.has(kind))w=o.span;
    if(o.outline&&!o.freeRun&&!o.route)continue;
    if(field==='width')options.push([w,o.approximate]);
    else if(!o.outline&&!o.fitWall)options.push([o.span,o.approximate]);
    if(['Other','Column','AC'].includes(kind)&&!o.outline)options.push([field==='width'?o.span:w,o.approximate]);
  }
  // Offer other measured plan sizes as labelled shortcuts, never as defaults.
  // For a free run, width on the tape is perpendicular to its centreline.
  if(!gapTypes.has(kind)&&!roundKinds.has(kind)&&(!narrowWorkspace.matches||field==='width')){
    for(const o of features().slice().reverse()){
      if(o.kind===kind||o.pointOnly||gapTypes.has(o.kind)||roundKinds.has(o.kind)||
          o.outline&&!o.route&&!o.freeRun||o.route?.turn)continue;
      const width=o.route?.width??(o.freeRun?distance(o.outline[0],o.outline[3]):o.width);
      if(width>0)options.push([Number(width.toFixed(8)),o.approximate,catalogue[o.kind].label]);
    }
  }
  return options;
}

// Add two tape spans or subtract a recess without leaving the survey.
// Keep the two operands on the wall for reuse, never infer an offset from
// coincidentally matching numbers.
function tapeMath(input){
  const box=document.createElement('details');
  box.className='tape-math';
  box.innerHTML='<summary>Add or subtract two readings</summary><div class="pair">'+
    number('partA','First (mm)',.01,false)+number('partB','Second (mm)',.01,false)+'</div>'+
    '<div class="reading-tools"><button type="button" data-op="1">Add</button><button type="button" data-op="-1">Subtract</button></div><output></output>';
  input.closest('label').after(box);
  const error=box.querySelector('output');
  const clearParts=()=>{put($('partA'),'');put($('partB'),'');error.textContent='';};
  box.querySelector('.reading-tools').append(choiceButton('Clear',clearParts));
  const history=steps().flatMap(s=>s.parts?.map(mm=>[mm,s.approximate])||[]);
  const pair=box.querySelector('.pair');
  for(const el of [$('partA'),$('partB')]){
    setKeypad(el);
    el.addEventListener('input',()=>{error.textContent='Tap Add or Subtract to apply.';});
  }
  const choices=document.createElement('div');choices.className='reading-tools';
  const recent=steps().flatMap((s,i)=>s.parts?.map((v,j)=>[v,'W'+(i+1)+(j?'b':'a'),s.approximate])||[[s.length,'W'+(i+1),s.approximate]]);
  const selected=()=>!$('partA').value?$('partA'):$('partB');
  for(const [v,src,approx] of recent){
    const b=choiceButton(src+' · '+measure(v),()=>{
      const el=selected();put(el,v);
      if(approx)$('approximate').checked=true;
      el.dispatchEvent(new Event('input',{bubbles:true}));
    });
    b.dataset.caption=src+' · ';b.dataset.part=v;choices.append(b);
  }
  pair.after(choices);
  let stored;
  input.addEventListener('input',()=>{stored=null;});
  for(const b of box.querySelectorAll('[data-op]'))b.onclick=()=>{
    const a=val('partA'),c=val('partB'),op=Number(b.dataset.op);
    const value=a+c*op;
    if(!(a>0&&c>0&&value>0)){error.textContent='Enter two positive measurements with a positive result.';return;}
    put(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));
    stored={parts:[a,c],operator:op};
    box.open=false;clearParts();
  };
  if(input.id==='mm'){
    const reuse=suggestValues(input,history,$('approximate'),'Use part');
    if(reuse)box.prepend(reuse);
  }
  return ()=>stored;
}

// Edit a grille against one duct section. Until Save the survey is untouched.
function outletDialog(title,html,submit,label='Apply'){
  resetMeasurementGate($('outletForm'));
  $('outletTitle').textContent=title;
  $('outletFields').innerHTML=html;
  $('outletFields').querySelectorAll('input').forEach(setKeypad);
  $('outletError').textContent='';
  $('applyOutlet').textContent=label;
  $('outletForm').onsubmit=e=>{
    e.preventDefault();
    try{submit();$('outletSheet').close();}
    catch(err){$('outletError').textContent=err.message;}
  };
  $('outletSheet').showModal();
}
$('dismissOutlet').onclick=()=>$('outletSheet').close();
$('addOutlet').onclick=()=>outletSize(placement?.original||inspected);
$('outletSize').onclick=()=>outletSize(outletEdit.host,outletEdit.current);
function outletSize(host,current){
  const walls=wallsFor(steps()),frame=ductFrame(walls,host);
  if(!frame){
    $('guideLevel').textContent='Tap a straight duct section between bends. The width must be constant.';
    return;
  }
  const faces=[['a','Side outlet · '+viewSide(frame.a,pose)+' edge'],['b','Side outlet · '+viewSide(frame.b,pose)+' edge'],['bottom','Underneath · facing down']];
  outletDialog('AC outlet',
    '<label>Mount on<select id="outletMount">'+faces.map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select></label>'+
    number('outletLength','Length along duct (mm)',.01)+number('outletDepth','Projection (mm)',.01)+
    number('outletDrop','Extra drop below duct (mm)',0,false)+'<p class="hint" id="mountHint"></p>',()=>{
      const face=$('outletMount').value,length=val('outletLength'),depth=val('outletDepth');
      const drop=face==='bottom'&&$('outletDrop').value.trim()?val('outletDrop'):0;
      if(!(length>0&&depth>0&&drop>=0))throw Error('Enter the measured dimensions.');
      const o={face,length,depth,drop,tapeUnits:{length:fieldUnit($('outletLength')),depth:fieldUnit($('outletDepth')),drop:fieldUnit($('outletDrop'))},fromEnd:current?.fromEnd??false,
        across:face==='bottom'?current?.across??null:null,offset:current?.offset??Math.max(0,(frame.L-length)/2),checked:current?.checked??false};
      // Keep both measured anchors. Show a conflict instead of silently centring.
      if(current&&face!==current.face)o.checked=false;
      validateOutlets(walls,{...host,outlets:[o]});
      if(current){outletEdit.current=o;paintOutlet();}
      else editOutlet(host,-1,o);
    },current?'Apply':'Place on duct');
  const select=$('outletMount');
  restoreUnit($('outletLength'),current?.tapeUnits?.length);
  restoreUnit($('outletDepth'),current?.tapeUnits?.depth);
  restoreUnit($('outletDrop'),current?.tapeUnits?.drop);
  if(current)select.value=current.face;
  else if(outletIssue(walls,features(),roomDetails(actions).slab,host,{face:'a',offset:0,length:frame.L,depth:1,drop:0}))select.value='b';
  select.onchange=()=>{
    const under=select.value==='bottom';
    $('outletDepth').parentElement.firstChild.textContent=measureLabel(under?'Width across duct (mm)':'How far it sticks out (mm)');
    $('outletDrop').required=under;
    $('outletDrop').disabled=$('outletDrop').closest('label').hidden=!under;
    $('mountHint').textContent=under?'Centred across the duct. Enter 0 if flush.':'Measure from the duct edge to the outer face of the grille.';
  };
  select.onchange();
  if(current){
    put($('outletLength'),current.length);put($('outletDepth'),current.depth);
    if(current.face==='bottom')put($('outletDrop'),current.drop);
  }
  watchMeasurements($('outletForm'));
}
// Fittings have their own temporary edit, committed to the room by Save.
function watchFitting(){
  if(headPress||outletPress)return;
  const editor=headEdit||outletEdit;
  if(!editor)return;
  const {h,projection,pointHost,x,y,position,current,index}=editor;
  const next=structuredClone({h,projection,pointHost,x,y,position,current,index});
  if(editor.snapshot&&JSON.stringify(next)!==JSON.stringify(editor.snapshot))editor.history.push(editor.snapshot);
  editor.snapshot=next;
  const prefix=headEdit?'head':'outlet';
  $(prefix+'Undo').disabled=!editor.history.past.length;
  $(prefix+'Redo').disabled=!editor.history.future.length;
}
function travelFitting(forward){
  const editor=headEdit||outletEdit;
  if(!editor||headPress||outletPress)return;
  const target=editor.history.travel(forward,editor.snapshot);
  if(!target)return;
  Object.assign(editor,structuredClone(target),{snapshot:target});
  if(outletEdit)$('removeOutlet').hidden=$('copyOutlet').hidden=editor.index<0;
  draw();
}
for(const id of ['outlet','head']){
  $(id+'Undo').onclick=()=>travelFitting(false);
  $(id+'Redo').onclick=()=>travelFitting(true);
}
function fittingTools(id,editing){
  const dock=$(id);
  let toggle=dock.querySelector('.fitting-tools');
  if(!toggle){
    toggle=choiceButton('',()=>setExpanded(!dock.classList.contains('fitting-expanded')));
    toggle.className='fitting-tools';
    dock.append(toggle);
  }
  function setExpanded(expanded){
    dock.classList.toggle('fitting-expanded',expanded);
    toggle.setAttribute('aria-expanded',String(expanded));
    toggle.textContent=expanded?'Show measurements only':'Position & more tools';
  }
  toggle.hidden=!editing;
  setExpanded(!editing);
}
function editOutlet(host,index,current=host.outlets[index]){
  const walls=wallsFor(steps()),frame=ductFrame(walls,host);
  if(!frame||!current||!features().includes(host))return;
  resetPlacement();
  const locked=[toolPalette,...document.querySelectorAll('.heading,.registers,#options,.plan-view-controls,.plan-actions,#desktopDrawing,#sketchBar')].filter(el=>!el.inert);
  locked.forEach(el=>el.inert=true);
  outletEdit={history:new EditHistory(),host,index,current:{...current},walls,frame,locked};
  inspected=host;
  fittingTools('outletDock',index>=0);
  $('outletDock').hidden=false;
  $('removeOutlet').hidden=index<0;
  $('copyOutlet').hidden=index<0;
  draw();
  if(!$('outletDock').getClientRects().length)return;
  $('outletDock').scrollIntoView({block:'nearest',behavior:'instant'});
}
function outletCandidate(remove=false,confirm=false){
  const {host,index}=outletEdit;
  const current=confirm?{...outletEdit.current,checked:true}:outletEdit.current;
  const outlets=[...(host.outlets||[])];
  if(remove)outlets.splice(index,1);
  else if(index<0)outlets.push(current);
  else outlets[index]=current;
  const next={...host,outlets};
  if(!outlets.length)delete next.outlets;
  return next;
}
function leaveOutlet(commit,remove=false){
  const {host,locked,walls}=outletEdit;
  let next=host;
  if(commit){
    try{
      next=outletCandidate(remove,true);
      if(!remove){
        const problem=outletIssue(walls,features(),roomDetails(actions).slab,host,outletEdit.current);
        if(problem)throw Error(problem);
      }
      addFeature(walls,features().filter(f=>f!==host),next);
      const updated=replaceObject(host,next);
      checkpoint(structuredClone(actions));actions=updated;
    }catch(err){$('outletWarning').textContent=err.message;return;}
  }
  locked.forEach(el=>el.inert=false);
  outletEdit=null;outletPress=null;
  $('outletDock').hidden=true;
  inspected=next;
  if(commit)persist();else draw();
  resumeGuide();
}
$('saveOutlet').onclick=()=>leaveOutlet(true);
$('removeOutlet').onclick=()=>leaveOutlet(true,true);
$('cancelOutlet').onclick=()=>leaveOutlet(false);
$('copyOutlet').onclick=()=>{
  const {host,current,frame}=outletEdit;
  const copy={...current,fromEnd:false,checked:false};
  const occupied=host.outlets.filter(o=>o.face===copy.face).map(o=>outletBox(frame,o)).sort((a,b)=>a.x-b.x);
  const starts=[0,...occupied.map(b=>b.right)],ends=[...occupied.map(b=>b.x),frame.L];
  const gaps=starts.map((x,i)=>({x,space:ends[i]-x})).sort((a,b)=>b.space-a.space);
  if(gaps[0].space<copy.length){
    $('outletWarning').textContent='No free length on this face. Use + Outlet for a different size or face.';return;
  }
  copy.offset=gaps[0].x+(gaps[0].space-copy.length)/2;
  outletEdit.index=-1;outletEdit.current=copy;
  $('removeOutlet').hidden=$('copyOutlet').hidden=true;
  paintOutlet();
};
function outletGap(which){
  const {frame,current:o}=outletEdit,box=outletBox(frame,o);
  const across=which==='across',end=which==='end';
  const name=viewSide(across?frame.a:end?frame.end:frame.start,pose);
  const limit=across?frame.W-o.depth:frame.L-o.length;
  outletDialog(name+' gap',number('outletDistance','Edge to edge (mm)')+
    '<p class="hint">From the '+name.toLowerCase()+' '+(across?'edge':'end')+' of this duct section. Maximum '+measure(limit)+'.</p>'+
    (across?'<button type="button" id="resetAcross">Centre across duct</button>':''),()=>{
      const mm=val('outletDistance');
      if(!(mm>=0&&mm<=limit+1e-6))throw Error('Enter a gap from 0 to '+measure(limit)+'.');
      if(across)o.across=mm;
      else Object.assign(o,{fromEnd:end,offset:mm,checked:true});
      paintOutlet();
    });
  if(across)$('resetAcross').onclick=()=>{o.across=null;$('outletSheet').close();paintOutlet();};
  put($('outletDistance'),Math.max(0,across?box.y:end?box.endGap:box.x));
  $('outletDistance').select();
}
$('outletStart').onclick=()=>outletGap('start');
$('outletEnd').onclick=()=>outletGap('end');
$('outletFace').onclick=()=>{
  const o=outletEdit.current;
  if(o.face==='bottom'){outletGap('across');return;}
  o.face=o.face==='a'?'b':'a';o.checked=false;paintOutlet();
};
$('outletCentre').onclick=()=>{
  const {frame,current:o}=outletEdit;
  Object.assign(o,{offset:Math.max(0,(frame.L-o.length)/2),fromEnd:false,checked:true});
  paintOutlet();
};
function pressOutlet(e){
  const hit=e.target.closest('[data-outlet]');
  const opening=!outletEdit;
  if(opening&&!hit)return false;
  const transform=planWorld.getScreenCTM().inverse();
  const finger=new DOMPoint(e.clientX,e.clientY).matrixTransform(transform);
  if(opening){
    if(ink||pickAnchor||tool||pickingRun||sketchKind||changedPlacement()||board.dataset.mode==='pan')return false;
    const host=hit.dataset.object==='draft'?placement?.original:features()[Number(hit.dataset.object)];
    if(!host?.outlets)return false;
    editOutlet(host,Number(hit.dataset.outlet));
  }
  if(!outletEdit)return false;
  const {frame,current:o}=outletEdit;
  const gap=e.target.closest('[data-outlet-gap]')?.dataset.outletGap;
  if(gap){outletGap(gap);return true;}
  const p=frame.project(finger),box=outletBox(frame,o);
  const grab=opening||!!e.target.closest('[data-outlet-draft]');
  if(!grab&&(p.x<0||p.x>frame.L||p.y<0||p.y>frame.W))return true;
  outletPress={transform,id:e.pointerId,x:e.clientX,y:e.clientY,delta:grab?p.x-box.x:o.length/2,grab};
  if(e.pointerType!=='touch')board.setPointerCapture(e.pointerId);
  if(!grab)moveOutlet(e);
  return true;
}
function moveOutlet(e){
  const press=outletPress;
  if(!press||press.id!==e.pointerId)return;
  if(press.grab&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<3)return;
  press.grab=false;
  const {frame,current:o}=outletEdit;
  const max=Math.max(0,frame.L-o.length);
  const finger=new DOMPoint(e.clientX,e.clientY).matrixTransform(press.transform);
  const x=frame.project(finger).x-press.delta;
  const snap=Math.min(max/6,6/planScale());
  const offset=x<=snap?0:x>=max-snap?max:Math.abs(x-max/2)<=snap?max/2:Math.min(max,Math.round(x));
  Object.assign(o,{offset,fromEnd:false,checked:false});
  paintOutlet();
}
function paintOutlet(){
  watchFitting();
  const {host,current:o,frame,walls}=outletEdit;
  const box=outletBox(frame,o),under=o.face==='bottom',at=frame.at;
  const slab=roomDetails(actions).slab,h=bottomHeight(host,slab,features());
  let warning=outletIssue(walls,features(),slab,host,o);
  try{validateOutlets(walls,outletCandidate());}catch(err){warning=err.message;}
  $('saveOutlet').disabled=!!warning;
  $('outletWarning').textContent=displayMeasures(warning);
  const gaps=faceGuides(walls,{points:box.points});
  for(const [i,g] of gaps.entries()){
    $('outletWalls').children[i+1].textContent=viewSide(g.side,pose)+'\n'+(g.end?liveMeasure(g.mm):'—');
  }
  if(outletEdit.index>=0)$('copyOutlet').disabled=!!warning||JSON.stringify(o)!==JSON.stringify(host.outlets[outletEdit.index]);
  $('outletName').textContent=under?'Underneath':'Side · '+frame[o.face];
  $('outletFace').textContent=under?viewSide(frame.a,pose)+' · '+liveMeasure(box.y):'Flip side';
  $('outletStart').textContent=viewSide(frame.start,pose)+' gap · '+liveMeasure(Math.max(0,box.x));
  $('outletEnd').textContent=viewSide(frame.end,pose)+' gap · '+liveMeasure(Math.max(0,box.endGap));
  $('outletInfo').textContent=measure(o.length)+' × '+measure(o.depth)+(under&&o.drop?' · Drop '+measure(o.drop):'')+
    (h==null?'':' · '+measure(h-o.drop)+(under?' above floor':' duct bottom'))+'\nDrag along duct or tap a gap to set it.';
  board.querySelector('#outletOverlay')?.remove();
  const layer=svg('g',{id:'outletOverlay'});
  const add=(type,attrs,text)=>layer.append(svg(type,attrs,text));
  const scale=planScale(),mid=box.y+o.depth/2;
  const color=warning?'#b34830':'#00685e';
  const line=(a,b,attrs)=>add('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:color,
    'vector-effect':'non-scaling-stroke','pointer-events':'none',...attrs});
  for(const [key,from,to] of [['start',0,box.x],['end',box.right,frame.L]]){
    line(at(from,mid),at(to,mid),{'stroke-width':1.6,'stroke-dasharray':'4 3'});
    const end=key==='start'?0:frame.L;
    line(at(end,mid-5/scale),at(end,mid+5/scale),{'stroke-width':2});
    const p=at((from+to)/2,mid),label=liveMeasure(Math.max(0,to-from)),width=label.length*7+12;
    if((to-from)*scale>width+4){
      add('rect',{x:p.x-width/2/scale,y:p.y-11/scale,width:width/scale,height:22/scale,rx:7/scale,fill:color,'data-outlet-gap':key,cursor:'pointer'});
      add('text',{class:'dimension-value',x:p.x,y:p.y+4/scale,'font-size':12/scale,'font-weight':600,'text-anchor':'middle',fill:'#fff','pointer-events':'none'},label);
    }
  }
  add('path',{d:scenePath({points:box.points,closed:true}),fill:warning?'#ffd6c8':'#ffdb64',stroke:color,
    'stroke-width':2.5,'vector-effect':'non-scaling-stroke','data-outlet-draft':'',cursor:'grab'});
  for(const [a,b] of box.slats)line(a,b,{'stroke-width':1.5});
  line(at(box.x,mid),at(box.right,mid),{'stroke-width':24,stroke:'transparent','pointer-events':'stroke','data-outlet-draft':'',cursor:'grab'});
}

// Fire survey. The marker records a measured point, never a coverage radius.
$('addHead').onclick=()=>headForm(placement?.original||inspected);
$('headDetails').onclick=()=>headForm(headEdit.host,headEdit.h);
$('headCancel').onclick=()=>finishHead(false);
$('headSave').onclick=()=>finishHead(true);
$('headRemove').onclick=()=>finishHead(true,true);
$('headFlip').onclick=()=>{headEdit.h.facing*=-1;paintHead();};
function headForm(host,current){
  const walls=wallsFor(steps()),pipe=['FirePipe','Beam'].includes(host?.kind);
  const frame=pipe&&sprinklerFrame(walls,host);
  if(pipe&&!frame){
    $('guideLevel').textContent='Select the straight part of the pipe between bends, or use Sprinkler to mark a separate head.';return;
  }
  const beam=host?.kind==='Beam';
  const legacy=current&&!['sidewall','pendent'].includes(current.type);
  const options=(legacy?'<option disabled value="'+current.type+'">Saved · '+headNames[current.type]+'</option>':'')+
    '<option value="sidewall">Side · out from a face</option><option value="pendent">Hanging · from above</option>';
  const mount=pipe?'<label>Connection<select id="headMount"><option value="0">Direct on '+(beam?'beam':'pipe')+'</option><option value="-1">'+viewSide(frame.a,pose)+' face</option><option value="1">'+viewSide(frame.b,pose)+' face</option></select></label>'+
    number('headOffset',(beam?'Beam face':'Pipe edge')+' to head centre (mm)',0,false):number('wallProjection','Wall to head centre (mm)',0,false);
  outletDialog(beam?'Beam sprinkler':pipe?'Pipe sprinkler':'Sprinkler','<label>Sprinkler type<select id="headType">'+options+'</select></label>'+mount+
    number('headLevel','Floor to head (mm)',.01)+'<p class="hint" id="headHint"></p>',()=>{
    const type=$('headType').value,branch=pipe?Number($('headMount').value):0;
    const projection=!pipe&&type==='sidewall'?val('wallProjection'):0;
    if(!Number.isFinite(projection)||projection<0)throw Error('Enter the wall to head distance. Use 0 for a flush head.');
    const offset=branch?val('headOffset'):0;
    const level=$('headLevel').value.trim()?val('headLevel'):null;
    if(!(offset>=0&&Number.isFinite(offset)))throw Error('Enter the distance from the face to the sprinkler centre.');
    if(!(Number.isFinite(level)&&level>0))throw Error('Enter the height above the floor.');
    const h={...current,type,level,branch,offset,facing:beam&&branch?branch:(current?.facing??1),checked:current?.checked??false};
    h.tapeUnits={level:fieldUnit($('headLevel')),offset:fieldUnit($(pipe?'headOffset':'wallProjection'))};
    if(!current&&pipe)Object.assign(h,{station:frame.L/2,fromEnd:false});
    if(!current){editHead(host,-1,h);headEdit.projection=projection;return;}
    if(type!==current.type||branch!==current.branch||offset!==current.offset)h.checked=false;
    if(type!==current.type&&((type==='upright')!==(current.type==='upright')||(type==='concealed')!==(current.type==='concealed'))&&level===current.level&&level!=null&&$('headLevel').value===prefilled.get($('headLevel'))?.text&&!$('headLevel').dataset.entered)
      throw Error('Height reference changed. Enter the new reading, or clear it to check later.');
    if(!pipe){
      if(type==='sidewall'&&headEdit.projection!==projection){
        h.checked=false;
        const f=headEdit.pointHost;
        if(f&&type===current.type){
          f.gap=projection;
          headEdit.position=along(walls[f.wall],f.run,f.side*projection);
        }
      }
      headEdit.projection=projection;
    }
    headEdit.h=h;
    if(!pipe&&type!==current.type&&headEdit.position){
      headEdit.x=headEdit.y=false;
      placeIndependent(headEdit.position);
    }
    paintHead();
  },current?'Apply':beam?'Place on beam':pipe?'Place on pipe':'Place on plan');
  const type=$('headType'),level=$('headLevel');
  restoreUnit(level,current?.tapeUnits?.level);
  restoreUnit($(pipe?'headOffset':'wallProjection'),current?.tapeUnits?.offset);
  if(!pipe&&current?.type==='sidewall')put($('wallProjection'),headEdit?.projection);
  type.value=current?.type??(beam?'sidewall':'pendent');
  if(pipe){
    const sel=$('headMount');sel.value=String(current?.branch||0);
    sel.onchange=()=>{
      $('headOffset').required=sel.value!=='0';
      $('headOffset').disabled=$('headOffset').closest('label').hidden=sel.value==='0';
    };
    sel.onchange();
    if(current?.branch)put($('headOffset'),current.offset);
  }
  type.onchange=()=>{
    if(!pipe){
      $('wallProjection').required=type.value==='sidewall';
      $('wallProjection').disabled=$('wallProjection').closest('label').hidden=type.value!=='sidewall';
    }
    if(beam){
      const sel=$('headMount'),side=type.value==='sidewall';
      sel.parentElement.hidden=!side;
      sel.options[0].disabled=side;
      const outward=[1,-1].find(branch=>!sprinklerIssue(walls,host,{type:'sidewall',branch,offset:1,station:frame.L/2,facing:branch},null));
      sel.value=side?String(current?.branch||outward||1):'0';
      sel.onchange();
    }
    const target=type.value==='upright'?'top of head':type.value==='concealed'?'cover plate':'lowest point';
    level.parentElement.firstChild.textContent=measureLabel('Floor to '+target+' (mm)');
    $('headHint').textContent=(beam?'Slide along the beam. ':pipe?'Slide along this pipe. ':type.value==='sidewall'?'Tap a wall. For a beam, select the beam first and tap + Sprinkler. ':'Tap the head centre on the plan. ')+(type.value==='pendent'?productNote:'');
    if(type.value==='concealed'&&roomHeight(roomDetails(actions))?.ref==='ceiling'&&!level.value)
      level.placeholder='Ceiling '+measure(roomHeight(roomDetails(actions)).mm);
  };
  level.oninput=()=>{level.dataset.entered='yes';};
  put(level,current?.level);type.onchange();
  watchMeasurements($('outletForm'),()=>{
    requireSiteMeasurements({kind:'Sprinkler',sprinklers:[{level:val('headLevel')}]},roomDetails(actions).slab);
  });
}
function editHead(host,index,h=host.sprinklers[index]){
  const walls=wallsFor(steps()),pipe=['FirePipe','Beam'].includes(host?.kind);
  if(host&&!features().includes(host))return;
  resetPlacement();
  const locked=[toolPalette,...document.querySelectorAll('.heading,.registers,#options,.plan-view-controls,.plan-actions,#desktopDrawing,#sketchBar')].filter(el=>!el.inert);
  locked.forEach(el=>el.inert=true);
  headEdit={history:new EditHistory(),walls,host,index,h:{...h},locked,pipe,frame:pipe?sprinklerFrame(walls,host):null};
  if(!pipe&&host){
    headEdit.projection=h.type==='sidewall'?host.gap:0;
    headEdit.pointHost={...host};
    headEdit.x=headEdit.y=h.checked;
    headEdit.position=sprinklerMark(walls,host,h).p;
  }
  if(pipe)inspected=host;
  fittingTools('headDock',index>=0);
  $('headDock').hidden=false;
  $('headRemove').hidden=index<0;
  $('headRepeat').hidden=!pipe||index<0;
  draw();
  $('headDock').scrollIntoView({block:'nearest',behavior:'instant'});
}
function placeIndependent(point){
  const e=headEdit,w=nearestWall(point);
  if(!w)return;
  const {run,offset}=projectPoint(w,point),isWall=e.h.type==='sidewall';
  const area=e.walls.reduce((s,w)=>s+w.start.x*w.end.y-w.start.y*w.end.x,0);
  const f={kind:'Sprinkler',type:'feature',pointOnly:true,span:0,width:0,wall:w.index,
    run:Math.max(0,Math.min(w.length,run)),side:isWall?(area<0?-1:1):offset<0?-1:1,gap:isWall?(e.projection??0):Math.abs(offset)};
  if(Math.abs(run-f.run)>1e-6&&!isWall){
    // A stepped boundary can make the nearest corner miss the projection.
    // Try another wall so an independent head stays exactly where it was tapped.
    const other=e.walls.filter(a=>!a.rise).map(a=>({a,...projectPoint(a,point)}))
      .filter(t=>t.run>=0&&t.run<=t.a.length).sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset))[0];
    if(other)Object.assign(f,{wall:other.a.index,run:other.run,gap:Math.abs(other.offset),side:other.offset<0?-1:1});
  }
  e.position=along(e.walls[f.wall],f.run,f.side*f.gap);
  e.pointHost=f;
}
function headCandidate(remove=false,extra=[],h=headEdit.h){
  const {host,pipe,pointHost,index}=headEdit;
  if(!pipe)return remove||!pointHost?null:{...pointHost,sprinklers:[h],positionSource:h.checked?'measured offsets':'placed on plan'};
  const next={...host,sprinklers:[...(host.sprinklers||[])]};
  if(remove)next.sprinklers.splice(index,1);
  else if(index===-1)next.sprinklers.push(h);
  else next.sprinklers[index]=h;
  next.sprinklers.push(...extra);
  if(!next.sprinklers.length)delete next.sprinklers;
  return next;
}
function finishHead(commit,remove=false,extra=[]){
  const {host,pipe,locked,walls}=headEdit;
  let next=host;
  if(commit){
    try{
      const h={...headEdit.h,checked:true};
      next=headCandidate(remove,extra,h);
      if(!remove&&!next)throw Error('Tap a location on the plan first.');
      if(next)addFeature(walls,features().filter(f=>f!==host),next);
      if(!remove)for(const item of [h,...extra]){
        if(!(item.level>0))throw Error('Enter the height above the floor.');
        if(!item.checked)throw Error('Check the sprinkler position on site.');
        const problem=sprinklerIssue(walls,next,item,roomDetails(actions).slab);
        if(problem)throw Error(problem);
      }
      const updated=next?replaceObject(host,next):actions.filter(a=>a!==host);
      checkpoint(structuredClone(actions));actions=updated;
    }catch(err){if(extra.length)throw err;$('headWarning').textContent=err.message;return;}
  }
  locked.forEach(el=>el.inert=false);
  headEdit=null;headPress=null;$('headDock').hidden=true;
  inspected=pipe?next:null;
  if(commit)persist();else draw();
  resumeGuide();
}
$('headRepeat').onclick=()=>{
  const {frame,h}=headEdit;
  outletDialog(headEdit.host?.kind==='Beam'?'Repeat on beam':'Repeat on pipe','<label>Additional heads<input type="number" min="1" max="100" step="1" id="headCount" value="1" required></label>'+
    number('headSpacing','Centre to centre (mm)',.01)+
    '<label>Direction<select id="headDirection"><option value="1">Towards '+viewSide(frame.end,pose).toLowerCase()+'</option><option value="-1">Towards '+viewSide(frame.start,pose).toLowerCase()+'</option></select></label><p class="hint">Same type, connection and height. Verify equal spacing on site.</p>',()=>{
      const n=Number($('headCount').value),gap=val('headSpacing');
      if(!(gap>0&&Number.isInteger(n)&&n>0&&n<=100))throw Error('Enter a positive spacing and 1 to 100 heads.');
      const sign=Number($('headDirection').value)*(h.fromEnd?-1:1);
      finishHead(true,false,Array.from({length:n},(_,i)=>({...h,checked:true,station:h.station+sign*gap*(i+1)})));
    },'Save & repeat');
};
function headDistance(end){
  const e=headEdit,{frame,h,pipe,pointHost,walls}=e;
  const w=pipe?null:walls[pointHost.wall],max=pipe?frame.L:w.length;
  const a=pipe?(h.fromEnd?max-h.station:h.station):pointHost.run;
  outletDialog('Set position',number('headDistance','From '+(pipe?viewSide(end?frame.end:frame.start,pose).toLowerCase()+(e.host.kind==='Beam'?' beam end':' pipe end'):end?'wall end':'wall start')+' to centre (mm)'),()=>{
    const mm=val('headDistance');
    if(!(mm>=0&&mm<=max+1e-6))throw Error('Choose a distance up to '+measure(max)+'.');
    if(pipe)Object.assign(h,{station:mm,fromEnd:end});
    else{pointHost.run=end?max-mm:mm;e.position=along(w,pointHost.run,pointHost.side*pointHost.gap);}
    h.checked=true;paintHead();
  });
  put($('headDistance'),Math.max(0,end?max-a:a));$('headDistance').select();
}
$('headStart').onclick=()=>headDistance(false);
$('headEnd').onclick=()=>headDistance(true);
function setHeadWallGap(g){
  const e=headEdit;
  outletDialog(viewSide(g.side,pose)+' wall gap',number('wallToHead','Wall to head centre (mm)'),()=>{
    const mm=val('wallToHead');
    if(!(Number.isFinite(mm)&&mm>=0))throw Error('Enter the measured wall distance.');
    const p={...e.position},axis=['Left','Right'].includes(g.side)?'x':'y';
    p[axis]=g.end[axis]+(['Left','Top'].includes(g.side)?mm:-mm);
    const check=faceGuides(e.walls,{points:[p],center:p,radius:0}).find(a=>a.side===g.side);
    if(!check?.end||Math.abs(check.mm-mm)>.005||check.wall!==g.wall)throw Error('This crosses a wall. Recheck the distance.');
    const old=e.pointHost,oldPos=e.position;
    placeIndependent(p);
    if(distance(e.position,p)>.005){e.pointHost=old;e.position=oldPos;throw Error('Choose a point opposite a straight wall.');}
    e[axis]=true;e.h.checked=!!(e.x&&e.y);
    paintHead();
  });
  put($('wallToHead'),g.mm);$('wallToHead').select();
}
function pressHead(evt){
  const hit=evt.target.closest('[data-head-index]'),opening=!headEdit;
  if(opening&&(!hit||outletEdit||ink||pickAnchor||tool||pickingRun||sketchKind||changedPlacement()||board.dataset.mode==='pan'))return false;
  const transform=planWorld.getScreenCTM().inverse(),finger=new DOMPoint(evt.clientX,evt.clientY).matrixTransform(transform);
  if(opening){
    const f=hit.dataset.object==='draft'?placement?.original:features()[Number(hit.dataset.object)];
    if(!f?.sprinklers)return false;
    editHead(f,Number(hit.dataset.headIndex));
  }
  const e=headEdit;
  if(!e)return false;
  const gap=evt.target.closest('[data-head-end]');
  if(gap){headDistance(gap.dataset.headEnd==='1');return true;}
  const grab=opening||evt.target.closest('[data-head-draft]');
  const p=grab?sprinklerMark(e.walls,headCandidate(),e.h).p:finger;
  headPress={transform,id:evt.pointerId,x:evt.clientX,y:evt.clientY,dx:p.x-finger.x,dy:p.y-finger.y,grab:!!grab};
  if(evt.pointerType!=='touch')board.setPointerCapture(evt.pointerId);
  if(!grab)moveHead(evt);
  return true;
}
function moveHead(evt){
  const pr=headPress,e=headEdit;
  if(!pr||pr.id!==evt.pointerId)return;
  if(pr.grab&&Math.hypot(evt.clientX-pr.x,evt.clientY-pr.y)<3)return;
  pr.grab=false;
  const finger=new DOMPoint(evt.clientX,evt.clientY).matrixTransform(pr.transform);
  const point={x:finger.x+pr.dx,y:finger.y+pr.dy};
  if(e.pipe){
    e.h.station=Math.min(e.frame.L,Math.max(0,Math.round(e.frame.project(point).x)));
    e.h.fromEnd=false;
  }else placeIndependent(point);
  e.h.checked=false;e.x=e.y=false;paintHead();
}
function drawHeadSymbol(layer,mark,h,scale,object,index,draft=false){
  const {p,base,facing}=mark;
  const tags=draft?{'data-head-draft':''}:{'data-head-index':index,'data-object':object};
  const color=draft?'#872d1b':'#b72820';
  if(base)layer.append(svg('line',{x1:base.x,y1:base.y,x2:p.x,y2:p.y,stroke:color,'stroke-width':3/scale,...tags}));
  const group=svg('g',{...tags,transform:'translate('+p.x+' '+p.y+') scale('+(1/scale)+')',cursor:'grab',
    'aria-label':headLabel(h)+' sprinkler'});
  layer.append(group);
  const add=(name,attrs,text)=>group.append(svg(name,{'pointer-events':'none',...attrs},text));
  if(facing!=null)add('path',{d:'M10 0H30M24 -5L30 0L24 5',stroke:color,'stroke-width':2,fill:'none',transform:'rotate('+facing+')'});
  add('circle',{r:11,fill:draft?'#ffe180':'#fff8ee',stroke:color,'stroke-width':2});
  if(h.type==='concealed')add('circle',{r:14,stroke:color,fill:'none','stroke-width':1.5});
  add('text',{transform:labelTransform(0,pose),'font-size':13,'font-weight':700,x:0,y:4.5,'text-anchor':'middle',fill:color},headLabel(h)[0]);
  group.append(svg('circle',{r:16,fill:'transparent',...tags}));
}
function pathsCrowdHeadLabel(p,width,scale){
  return features().some(f=>f.sprinklers?.some((h,i)=>{
    if(f===headEdit.host&&i===headEdit.index)return false;
    const mark=sprinklerMark(headEdit.walls,f,h);
    return mark&&Math.abs(p.x-mark.p.x)*scale<width/2+17&&Math.abs(p.y-mark.p.y)*scale<29;
  }));
}
function paintHead(){
  watchFitting();
  const e=headEdit,{h,pipe,walls,frame}=e,next=headCandidate(),wall=!pipe&&h.type==='sidewall';
  const mark=next&&sprinklerMark(walls,next,h),scale=planScale();
  board.querySelector('#headOverlay')?.remove();
  const layer=svg('g',{id:'headOverlay'});
  const line=(a,b)=>layer.prepend(svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#9d4030',
    'stroke-width':1.4/scale,'stroke-dasharray':4/scale+' '+4/scale,'pointer-events':'none'}));
  let warning='';
  if(next){
    try{validateSprinklers(walls,next);warning=sprinklerIssue(walls,next,h,roomDetails(actions).slab);}
    catch(err){warning=err.message;}
  }
  $('headName').textContent=headLabel(h)+' sprinkler';
  $('headSave').disabled=!mark||!!warning||!(h.level>0);
  $('headWarning').textContent=displayMeasures(warning);
  $('headFlip').hidden=h.type!=='sidewall'||e.host?.kind==='Beam';
  $('headFlip').textContent='Flip arrow';
  $('headRepeat').disabled=$('headSave').disabled;
  $('headEnds').hidden=!(mark&&(pipe||wall));
  $('headWalls').replaceChildren();
  $('headSummary').textContent=!mark?(wall?'Tap a wall to attach the sprinkler.':'Tap the head centre on the plan.'):
    (pipe?(h.branch?viewSide(h.branch<0?frame.a:frame.b,pose)+' edge to centre '+measure(h.offset):next.kind==='Beam'?'Below beam':'Direct on pipe'):wall?'W'+(next.wall+1)+' · '+measure(next.gap)+' out':'Separate head')+
    (h.level==null?' · Height pending':' · '+(h.type==='upright'?'Top':h.type==='concealed'?'Plate':'Bottom')+' '+measure(h.level)+' above floor');
  if(h.type==='pendent')$('headSummary').textContent+=' · Classical only';
  if(!mark)return;
  const {p}=mark;
  if(pipe||wall){
    const w=walls[next.wall],a=pipe?mark.station:next.run,b=(pipe?frame.L:w.length)-a;
    const y=pipe?frame.project(p).y:0;
    const start=pipe?frame.at(0,y):along(w,0,next.side*next.gap),end=pipe?frame.at(frame.L,y):along(w,w.length,next.side*next.gap);
    const dir=pipe?[frame.start,frame.end]:Math.abs(end.x-start.x)>=Math.abs(end.y-start.y)?
      (end.x>=start.x?['Left','Right']:['Right','Left']):(end.y>=start.y?['Top','Bottom']:['Bottom','Top']);
    const ref=pipe?(next.kind==='Beam'?'beam':'pipe'):'W'+(next.wall+1);
    $('headStart').textContent=viewSide(dir[0],pose)+' · '+ref+' end\n'+liveMeasure(Math.max(0,a));
    $('headEnd').textContent=viewSide(dir[1],pose)+' · '+ref+' end\n'+liveMeasure(Math.max(0,b));
    if(pipe&&h.branch||wall&&next.gap){line(start,p);line(p,end);}
    // Label the measured end when there is enough space, including on tilted runs.
    for(const [endPt,mm] of [[start,a],[end,b]]){
      const label=liveMeasure(Math.max(0,mm)),width=label.length*7+12;
      if(mm*scale<width+36)continue;
      const mid={x:(endPt.x+p.x)/2,y:(endPt.y+p.y)/2};
      if(pathsCrowdHeadLabel(mid,width,scale))continue;
      const attrs={'data-head-end':endPt===end?1:0,cursor:'pointer'};
      layer.append(svg('rect',{...attrs,x:mid.x-width/2/scale,y:mid.y-11/scale,width:width/scale,height:22/scale,rx:7/scale,fill:'#873424'}));
      layer.append(svg('text',{...attrs,x:mid.x,y:mid.y+4/scale,'font-size':12/scale,'font-weight':600,'text-anchor':'middle',fill:'#fff'},label));
    }
  }
  const profile={center:p,points:[p],radius:0};
  if(wall&&!next.gap){profile.openingWall=walls[next.wall];profile.winding=next.side;}
  const caption=document.createElement('span');
  caption.textContent=pipe||wall?'Wall to centre':'Wall to centre · tap a gap to edit';
  $('headWalls').append(caption);
  for(const g of faceGuides(walls,profile)){
    const edit=!pipe&&!wall&&!!g.end;
    const btn=document.createElement(edit?'button':'span');
    btn.textContent=viewSide(g.side,pose)+'\n'+(g.end?liveMeasure(g.mm):'—');
    if(edit){btn.type='button';btn.onclick=()=>setHeadWallGap(g);}
    $('headWalls').append(btn);
    if(g.end)line(p,g.end);
  }
  drawHeadSymbol(layer,mark,h,scale,null,null,true);
}

function beamReadingTitle(from='slab'){
  return from==='slab'?'Beam depth · Slab to bottom':heightDistance(from,'Beam',false);
}
function beamAlternative(){
  const original=placement.original;
  // A separately measured floor check must not be replaced by a calculation.
  if(original.underside!=null&&beamReading(original).from!=='floor')return null;
  const current='measuredHeight' in placement?placement.measuredHeight:beamReading(original);
  const slab=lastValid?.localSlab??original.localSlab??roomDetails(actions).slab;
  return oppositeBeamReading(current??{from:'slab'},slab);
}
function showBeamAlternative(){
  const button=$('beamReference'),alt=beamAlternative();
  button.hidden=!alt;
  if(!alt)return;
  button.textContent=alt.from==='floor'?'Use floor':'Use beam depth from slab';
  if(alt.mm!=null)button.append(words('span',formatLength(alt.mm,fieldUnit($('tap_levelMm')||$('tap_p_drop')))));
}
function switchBeamReference(){
  const next=beamAlternative();
  if(!next)return;
  placement.measuredHeight=next;
  put($('p_underside'),next.from==='floor'?next.mm:null);
  put($('p_drop'),next.from==='slab'?next.mm:null);
  refreshPlacement();
  ($('tap_levelMm')||$('tap_p_drop'))?.focus();
}
$('beamTools').onclick=()=>{
  placement.more=!placement.more;
  if(!placement.more)$('placementDetails').open=false;
  draw();
};
function showObjectEditor(active,missing){
  const tools=$('beamTools');
  tools.hidden=!active;
  document.body.classList.toggle('editing-object',active);
  document.body.classList.toggle('object-readings',active&&!placement.more);
  if(!active)return;
  tools.setAttribute('aria-expanded',String(!!placement.more));
  tools.textContent=placement.more?'Show measurements only':'Position & more tools';
  if(placement.more)return;
  if(lastValid&&(!needsPosition(lastValid)||planPositionReady()))$('positionHelp').hidden=true;
  $('guideObject').textContent=featureName(placement.original)+' · W'+(placement.w.index+1);
  const field=$('tap_levelMm')||$('tap_p_drop');
  const activeReading=placement.measuredHeight??beamReading(placement.original);
  const invalid=placement.kind!=='Beam'?'':!(val('pWidth')>0)?'Enter the beam width.':
    $('mode').value==='custom'&&!(val('pSpan')>0)?'Enter the beam length.':
    !(inputMm(field)>0)&&['floor','slab'].includes(activeReading.from)?
      (field.id==='tap_p_drop'?'Enter the beam depth.':'Enter the height from the floor.'):'';
  if(invalid)$('guideLevel').textContent=invalid;
  else if(!lastValid)$('guideLevel').textContent=$('placeError').textContent||'Check the dimensions below to calculate gaps.';
  else if(!missing&&!$('guideLevel').classList.contains('needs-check')&&!lastValid.tapeReading)
    $('guideLevel').textContent='';
}
// Compact measurement row, backed by the same inputs and validation as the
// placement form. Keep the focused input in the DOM on every preview update.
function showTapSizes(editingObject){
  const row=$('tapSizes');
  row.hidden=!placement||!!printView||!!pickAnchor||!!headEdit||!!outletEdit;
  if(row.hidden){row.replaceChildren();delete row.dataset.signature;return;}
  const full=$('mode')?.value==='full';
  const pairs=placement.gap&&placement.kind!=='WallCutout'?[['pSpan','Opening'],['p_height',kitchenRoom()&&placement.kind==='Door'?'Door height / Lintel':'Height'],['p_sill',kitchenRoom()?'Floor to bottom / Sill':'Sill above floor']].filter(([id])=>$(id)):placement.kind==='WallCutout'?[['pSpan','Length'],['p_height','Height'],['p_topDrop','Top drop']]:
    [['pSpan',placement.gap?'Opening':'Length'],['pWidth',pipeKinds.has(placement.kind)||placement.round?'Diameter':'Width'],
    ['p_drop',placement.kind==='SunkenSlab'?'Drop':lastValid?.heightReading?.from==='sunken'?'Main slab to bottom':'Slab to bottom']].filter(([id])=>$(id));
  if(placement.kind==='Duct'&&$('ductSection')?.value!=='round')pairs.push(['p_depth','Thickness']);
  if(fullHeightKinds.has(placement.kind)&&!$('p_height')?.disabled)pairs.push(['p_height','Floor to top']);
  // Keep the active tape reference in the compact editor. A floor reading
  // must never look like an empty slab-drop field.
  const source=placement.original||sizes?.vertical;
  // Clearing the slab reading keeps the same field mounted while the user types.
  const reading='measuredHeight' in placement?
    placement.measuredHeight??(placement.kind==='Beam'?{from:'slab'}:null):
    editingObject||placement.kind==='Beam'?beamReading(source):sizes?.heightReading;
  const levelIndex=pairs.findIndex(([id])=>id==='p_drop');
  if(placement.pipeReference&&levelIndex>=0){
    pairs[levelIndex][1]=heightDistance(placement.pipeReference.from,placement.kind,false);
  }else if(reading&&reading.from!=='slab'){
    const level=['levelMm',({floor:'Floor to bottom',beam:'Below beam',sunken:'Below sunken slab'})[reading.from]];
    if(levelIndex<0)pairs.push(level);else pairs[levelIndex]=level;
  }else if(placement.kind==='AC')pairs.push(['levelMm','Slab to bottom']);
  if(editingObject){
    const {kind,more,sillReference}=placement;
    const roundDuct=kind==='Duct'&&$('ductSection').value==='round';
    const linked=fullHeightKinds.has(kind)?$('p_heightFull')?.checked:!!source.roomLevel&&!('measuredHeight' in placement);
    const from=placement.pipeReference?.from??reading?.from??'slab';
    const height=kind==='Beam'?beamReadingTitle(from):heightDistance(from,kind,false);
    const titles=Object.fromEntries(inputLevels(kind).map(([key,title])=>['p_'+key,title]));
    if(sillReference)titles.p_sill=heightReferences[sillReference]+' to top of window';
    if(kind==='Duct')titles.p_depth='Thickness';
    titles.pSpan=kind==='WallCutout'?'Length along wall':placement.gap?'Opening width':'Length';
    titles.pWidth=pipeKinds.has(kind)||roundDuct?'Outside diameter':placement.round?'Diameter':'Width';
    titles.p_drop=titles.levelMm=height;
    pairs.length=0;
    if(placement.sameSides&&!more)titles.pWidth='Width · Square';
    for(const id of objectReadings(source,{full,more,from,roundDuct,linked,square:placement.sameSides}))pairs.push([id,titles[id]]);
  }
  if(placement.sillReference&&!editingObject){
    const sill=pairs.find(([id])=>id==='p_sill');
    if(sill)sill[1]=heightReferences[placement.sillReference]+' to top of window';
  }
  if(placement.gap&&(!editingObject||placement.more)){
    const gaps=[['nearGap',$('startLabel').textContent],['farGap',$('endLabel').textContent]];
    if(/^(Right|Bottom)/.test(gaps[0][1]))gaps.reverse();
    pairs.push(...gaps);
  }
  else if(!editingObject||placement.more){
    if(!full)pairs.push(['pos','From corner']);
    pairs.push(['clear','Gap to wall']);
  }
  const imperial=['ft-in','ft','in'].includes(measureUnit);
  row.classList.toggle('imperial',imperial);
  // These are display mirrors only. Never write the rounded preview into
  // the real measurement, even if the surveyor simply focuses and leaves it.
  const displaySize=(input,id)=>{
    const auto=id==='pSpan'&&$('mode')?.value==='full';
    if(id==='levelMm'){
      put(input,reading?.mm,editingObject?tapeDigits(fieldUnit(input)):8);
      input.title=input.value;
      return;
    }
    if(['nearGap','farGap','pos','clear'].includes(id)){
      const field=$(id);
      input.placeholder=field.placeholder;
    }
    let mm=auto?lastValid?.span:inputMm($(id));
    if(offsetPlacement()){
      if(id==='clear'&&!placement.clearanceEntered)mm=lastValid.gap;
      if(id==='pos'&&!placement.startEntered)mm=lastValid.run;
    }
    if(Number.isFinite(mm)){
      put(input,mm,input.dataset.entryUnit&&!editingObject?8:tapeDigits(fieldUnit(input)));
      input.title=input.value;
    }else input.title=input.value=auto?'':$(id).value;
  };
  const signature=placement.kind+unitName()+editingObject+!!placement.more+pairs.map(p=>p.join()).join()+[reading?.from,reading?.beam,reading?.slabId].join();
  if(row.dataset.signature!==signature){
    row.dataset.signature=signature;row.replaceChildren();
    for(const [id,title] of pairs){
      const label=document.createElement('label'),input=document.createElement('input');
      if(placement.gap&&['nearGap','farGap'].includes(id)&&id===pairs.at(-2)?.[0])label.className='first-corner-gap';
      label.textContent=title+' ('+unitName()+')';input.id='tap_'+id;input.dataset.object=catalogue[placement.kind]?.label||'';
      input.autocomplete='off';input.setAttribute('aria-label',label.textContent);
      input.inputMode=['mm','cm','m','in'].includes(measureUnit)&&!$('fullKeyboard').checked?'decimal':'text';
      if(id==='p_sill'&&placement.sillReference)input.dataset.sillRef=placement.sillReference;
      const tapeKey=tapeUnitKey[id];
      if(tapeKey){
        const unit=placement.tapeUnits?.[tapeKey];
        if(Object.hasOwn(units,unit))setEntryUnit(input,unit);
        input.addEventListener('entry-unit',()=>{
          placement.tapeUnits[tapeKey]=fieldUnit(input);
          if(lastValid)saveTapeUnits(lastValid,placement.tapeUnits);
          if(editingObject&&placement.kind==='Beam'&&tapeKey==='level')showBeamAlternative();
        });
      }
      input.onfocus=()=>input.select();
      input.onblur=()=>{if(placement&&$(id))displaySize(input,id);};
      input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}};
      input.oninput=()=>{
        if(tapeKey)placement.tapeUnits[tapeKey]=fieldUnit(input);
        if(id==='levelMm'){
          const source=reading??{from:'slab'};
          placement.measuredHeight={...source,mm:input.value.trim()?inputMm(input):null};
          placement.dirty=true;
          refreshPlacement();return;
        }
        const field=$(id),value=input.value;
        if(id==='pSpan'&&$('mode')?.value==='full'){
          if(!value.trim())return;
          $('mode').value='custom';
          $('mode').dispatchEvent(new Event('input',{bubbles:true}));
        }
        const mm=inputMm(input);
        if(Number.isFinite(mm))put(field,mm);
        else field.value=value;
        field.dispatchEvent(new Event('input',{bubbles:true}));
      };
      label.append(input);row.append(label);
    }
    if($('placementCeilingRole')){
      const label=document.createElement('label'),select=$('placementCeilingRole').cloneNode(true);
      label.textContent='Ceiling use';select.id='tapCeilingRole';select.value=$('placementCeilingRole').value;
      select.onchange=()=>{
        $('placementCeilingRole').value=select.value;
        $('placementCeilingRole').dispatchEvent(new Event('input',{bubbles:true}));
      };
      label.append(select);row.append(label);
    }
    if($('windowPane')){
      const label=document.createElement('label'),select=$('windowPane').cloneNode(true);
      label.textContent='Window style';select.id='tapPane';select.value=$('windowPane').value;
      select.onchange=()=>{
        $('windowPane').value=select.value;
        $('windowPane').dispatchEvent(new Event('input',{bubbles:true}));
      };
      label.append(select);row.append(label);
    }
    if($('doorSwing')){
      const label=document.createElement('label'),select=$('doorSwing').cloneNode(true);
      if(kitchenRoom()||placement.original?.destination){
        row.insertAdjacentHTML('beforeend',destinationInput('tapDestination'));
        const dest=$('tapDestination');
        dest.oninput=()=>{$('doorDestination').value=dest.value;placement.dirty=true;refreshPlacement();};
      }
      label.textContent='Door symbol';select.id='tapSwing';select.value=$('doorSwing').value;
      select.onchange=()=>{
        $('doorSwing').value=select.value;
        $('doorSwing').dispatchEvent(new Event('input',{bubbles:true}));
      };
      label.append(select);row.append(label);
    }
    if(editingObject&&placement.kind==='Beam'){
      const swap=choiceButton('',switchBeamReference);
      swap.id='beamReference';row.append(swap);
    }
    if($('mode')&&(!editingObject||placement.more)){
      const fit=choiceButton('Auto-fit',()=>{
        if(lastValid?.rotation===90&&lastValid.kind==='Beam')return turnPlacement(true);
        $('mode').value='full';$('orient').value='wall';
        $('mode').dispatchEvent(new Event('input',{bubbles:true}));
      });
      fit.id='tapAuto';row.append(fit);
    }
  }
  for(const [id] of pairs){
    const input=$('tap_'+id);
    if(editingObject&&tapeUnitKey[id]){
      const unit=placement.tapeUnits?.[tapeUnitKey[id]];
      if(Object.hasOwn(units,unit)&&fieldUnit(input)!==unit)setEntryUnit(input,unit);
    }
    if(input!==document.activeElement)displaySize(input,id);
    input.placeholder=id==='p_drop'&&!editingObject&&!placement.pipeReference&&lastValid?measureValue(measuredBeamDrop(lastValid,roomDetails(actions).slab,features())):'';
  }
  if(editingObject&&placement.kind==='Beam')showBeamAlternative();
  if($('tapPane'))$('tapPane').value=$('windowPane').value;
  if($('tapCeilingRole'))$('tapCeilingRole').value=$('placementCeilingRole').value;
  if($('tapDestination')&&$('tapDestination').value!==$('doorDestination').value)$('tapDestination').value=$('doorDestination').value;
  if($('tapSwing'))$('tapSwing').value=$('doorSwing').value;
  if($('tapAuto')){
    $('tapAuto').setAttribute('aria-pressed',String(full));
    $('tapAuto').textContent=full?'✓ Auto':'Auto-fit';
    $('tapAuto').title=full?'Length follows the walls. Type a length to lock it.':'Fit both ends to the walls';
  }
}
function measureValue(mm){
  if(!Number.isFinite(mm))return '';
  return measureUnit==='mm'?String(Number(mm.toFixed(2))):formatLength(mm,measureUnit,4);
}
function openTappedFeature(f,compact=true){
  featureForm(f.kind,f,compact);
  if(!sheet.open)return;
  // Cancel leaves the selected section available for continuing a route.
  if(f.outline||f.kind==='WallFace'){inspected=f;draw();}
  if(!canTrim(f))return;
  const cut=choiceButton('Cut / split',()=>{
    sheet.close();inspected=f;draw();$('cutRun').click();
  });
  cut.id='editCut';
  const fields=$('fields'),refresh=fields.oninput;
  if($('editExtras'))$('editExtras').append(cut);
  else fields.prepend(cut);
  fields.oninput=e=>{
    cut.disabled=true;cut.textContent='Save changes before cutting';
    refresh?.call(fields,e);
  };
}
function canTrim(f){
  return !!f&&runKinds.has(f.kind)&&f.route?.endWidth==null&&!f.pointOnly&&(!f.outline||f.freeRun||f.route)&&!!straightFrame(wallsFor(steps()),f);
}
function drawRunHandles(walls,f,scale){
  const frame=straightFrame(walls,f);
  if(!frame||frame.L*scale<38)return;
  for(const [end,x] of [['start',0],['end',frame.L]]){
    const p=frame.at(x,frame.W/2);
    const g=svg('g',{'data-run-end':end,cursor:'grab','aria-label':'Resize '+end});
    g.append(svg('circle',{cx:p.x,cy:p.y,r:17/scale,fill:'transparent'}));
    g.append(svg('circle',{cx:p.x,cy:p.y,r:6/scale,fill:'#fff',stroke:'#087561','stroke-width':2.5/scale}));
  }
}
function resizeRunEnd(e){
  const r=resizeDrag,f=r.feature,walls=wallsFor(steps()),frame=straightFrame(walls,f);
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(r.inverse);
  const delta=frame.project(p).x-frame.project(r.pt).x;
  if(!r.started&&Math.abs(delta)/Math.hypot(r.inverse.a,r.inverse.b)<4)return;
  r.started=true;
  const start=r.end==='start'?Math.round(delta):0;
  const end=r.end==='end'?frame.L+Math.round(delta):frame.L;
  try{
    const next=runPiece(walls,f,start,end);
    for(const k of ['outlets','sprinklers'])if(next[k]?.length!==f[k]?.length)
      throw Error('Move the fitting before shortening this end.');
    if(obstacleClearances(walls,features(),next,placement.original).fit?.outside)
      throw Error('End is outside the room. Drag back inside.');
    $('mode').value='custom';
    put($('pSpan'),next.span);put($('pos'),next.run);put($('clear'),next.gap);
    placement.dirty=true;placement.trimmed=next;placement.sketchedSize=true;
    delete placement.aligned;
    r.invalid=false;refreshPlacement();
  }catch(err){r.invalid=true;$('guideLevel').textContent=err.message;}
}

$('trimCancel').onclick=()=>$('trimSheet').close();
$('trimForm').onsubmit=e=>e.preventDefault();
$('cutRun').onclick=()=>{
  const f=activeObject(),original=placement?placement.original:f;
  if(!canTrim(f))return;
  try{requireSiteMeasurements(f,roomDetails(actions).slab,features());}
  catch(err){$('guideLevel').textContent=err.message;$('heightTool').click();return;}
  const walls=wallsFor(steps()),frame=straightFrame(walls,f),target=$('trimTarget'),dialog=$('trimSheet');
  const deps=original?heightDependants(original):[];
  const choices=[null];
  target.replaceChildren(new Option('Point or distance','0'));
  for(const other of features()){
    if(other===original||other===f||!visibleLayer(other.kind))continue;
    const cut=crossingCut(walls,f,other);
    if(!cut)continue;
    target.add(new Option(featureName(other)+' · '+measure(cut.lengths[0])+' from '+viewSide(frame.start,pose).toLowerCase(),String(choices.length)));
    choices.push(cut);
  }
  $('trimSummary').textContent=featureName(f)+' · '+measure(frame.L)+' · '+viewSide(frame.start,pose)+' to '+viewSide(frame.end,pose).toLowerCase();
  $('trimFrom').textContent='From '+viewSide(frame.start,pose).toLowerCase()+' end ('+unitName()+')';
  const field=$('trimValue');setKeypad(field);put(field,frame.L/2);
  let estimated=true;
  function update(){
    const list=$('trimChoices'),cross=choices[Number(target.value)];
    $('trimManual').hidden=!!cross;
    $('trimError').textContent='';list.replaceChildren();
    $('trimNote').textContent=cross?'Remove the crossing width. The other object stays in place.':
      (estimated?'Suggested cut · Type a measured distance for an exact cut.':'Distance along the centre line.');
    try{
      const cut=cross||splitRun(walls,f,val('trimValue'));
      const refs=deps.map(dep=>{
        const label=document.createElement('label');
        label.textContent=featureName(dep)+' height follows';
        const select=document.createElement('select');
        select.add(new Option('Choose piece for split',''));
        cut.names.forEach((name,i)=>select.add(new Option(name,String(i))));
        label.append(select);list.append(label);return select;
      });
      const commit=which=>{
        try{
          commitCut(actions.slice(),cut,original,which,deps,refs,!cross&&estimated,dialog);
        }catch(err){$('trimError').textContent=err.message;}
      };
      const labels=cut.names.map((name,i)=>name+' · '+measure(cut.lengths[i]));
      list.append(choiceButton('Split · Keep both',()=>commit(null)));
      labels.forEach((text,i)=>list.append(choiceButton('Keep '+text,()=>commit(i))));
    }catch(err){$('trimError').textContent=err.message;}
  }
  target.onchange=update;
  field.oninput=()=>{estimated=false;update();};
  $('trimPoint').onclick=()=>{
    dialog.close();
    choosePoint('Tap the cut position on the highlighted run',pt=>{
      if(pt){
        const {x,y}=frame.project(pt);
        if(x<=0||x>=frame.L||y< -20/planScale()||y>frame.W+20/planScale()){
          $('guideLevel').textContent='Tap between the two ends.';return false;
        }
        put(field,Math.round(x));estimated=true;
      }
      update();dialog.showModal();
    });
  };
  update();dialog.showModal();
};

readingNavigation($('fields'),phoneEntries,$('fields'));
readingNavigation($('tapSizes'),()=>[...$('tapSizes').querySelectorAll('input:not(:disabled)')],$('tapSizes'));
installGuidance(attachFieldUnits);
installDictation($,()=>unitName(),text=>{
  if(tool||placement||pickingRun||ink||pickAnchor||headEdit||outletEdit||postPlan||sketchKind)throw Error('Finish the current edit.');
  const walls=wallsFor(steps()),objects=features(),slab=roomDetails(actions).slab;
  const run=resolveRun(parseRun(text,measureUnit),walls,pose,slab);
  const f=addFeature(walls,objects,fitRunFaces(walls,run));
  requireSiteMeasurements(f,slab,objects);
  if(obstacleClearances(walls,objects,f).fit?.outside)throw Error('The run crosses a wall.');
  return ()=>{
    resetPlacement();
    const w=walls[f.wall];
    hiddenLayers.delete(layerFor(f.kind));showLayers();
    sizes={width:f.width,span:f.span,mode:'full',round:f.section==='round',vertical:{drop:f.drop,depth:f.depth}};
    startPlacement(f.kind,along(w,f.run+f.span/2,f.side*(f.gap+f.width/2)),null,null,w);
    placement.clearanceEntered=true;
    put($('clear'),f.gap);refreshPlacement();
    board.scrollIntoView({block:'nearest'});
  };
});

// Orbit is independent of 2D rotation, saved dimensions and undo history.
import {preparePreviewRoom,startPreview} from './room-preview.js';
function warmRoomPreview(){
  if(navigator.connection?.saveData)return;
  void preparePreviewRoom(features()).catch(()=>{}); // Retry or use basic 3D on open.
}
for(const event of ['pointerenter','focus','pointerdown'])
  $('room3d').addEventListener(event,warmRoomPreview,{once:true});
$('room3d').onclick=()=>{
  const walls=wallsFor(steps()),height=roomHeight(roomDetails(actions));
  // A pending anchor picker needs its original form intact when it returns.
  const hint=!walls.length?'Draw a room first to see it in 3D.':
    distance(walls.at(-1).end,origin)>=1e-6?'Join the last wall to the first corner to see the room in 3D.':
    pickAnchor&&!height?'Finish picking a point before entering the room height.':'';
  if(hint){
    $('before3dHint').textContent=hint;
    $('before3d').showModal();
    return;
  }
  if(height)return showRoomPreview();
  openForm('Room height',heightFields(),()=>{
    updateSurvey(readRoomHeight());
    return {afterSave:showRoomPreview};
  },{preserveEdit:true});
  keepSurfaceReadings();
  $('fields').oninput=()=>{$('error').textContent='';};
  $('form').querySelector('[type=submit]').textContent='Save & view 3D';
};
// Optional illustrations live in this tab only. Never write images into a
// survey, and never reuse one after measurements, finish or placements change.
const roomSnapshots=new Map();
function viewSignature(records,units,frame){
  const origin=frame.origin??frame.world({x:0,y:0});
  return JSON.stringify([records,origin.x,origin.y,frame.angle,units.map(u=>[u.family,u.code,u.finish,u.x,u.y,u.w,u.h,!!u.rotated])]);
}
function quoteView(room,records,units,frame){
  const shot=roomSnapshots.get(room);
  return shot?.signature===viewSignature(records,units,frame)?{url:shot.url,panorama:shot.panorama,daylight:shot.daylight}:null;
}
async function restoredPreview(post,details,walls,objects){
  if(post.review||post.pendingFit)throw Error('Review layout');
  const [geo,engine,catalog,rules,view,panels,bars]=await Promise.all([import('./placement.js'),plannerModule('engine'),
    plannerData('catalog'),plannerData('rules'),import('./product-view.js'),plannerModule('panel-geometry'),plannerModule('planner-interactions')]);
  const frame=geo.measuredFrame(walls,objects,details,details.approved?.wall);
  const s=geo.readPostSelection(post,frame,catalog,!!details.approved);
  if(s.stale||!s.restore?.length)throw Error('Review layout');
  Object.assign(frame,{regions:s.regions,underBeams:s.underBeams,underDucts:true});
  const units=s.restore.map(u=>geo.exactProduct(catalog,engine,u,{x:u.x+u.w/2,y:u.y+u.h/2}));
  if(!geo.sameSelection(s.restore,units)||geo.placementIssues(frame,units,engine.params(rules)).length)
    throw Error('Review layout');
  const {top}=geo.layoutLevel(frame,units);
  if(geo.layoutHeight(frame,units,top,units.map(u=>catalog.designs.find(d=>d.code===u.family).installationDrop),s.minimum).reason)
    throw Error('Review height');
  return Object.assign(view.productView(panels,bars)(frame,units,catalog),{underBeams:s.underBeams,minimum:s.minimum,
    slab:geo.layoutSlab(frame,units,details.slab),top});
}
let roomViewTicket=0;
async function showRoomPreview(resume){
  const dialog=$('preview3d'),details=roomDetails(actions),height=roomHeight(details);
  if(!height)return;
  const ticket=++roomViewTicket,room=key,raw=savedRaw,records=actions;
  let design=postPlan&&preview?.group?.isConnected?preview:null;
  const post=!postPlan&&roomReadable&&!unsaved&&raw?JSON.parse(raw)?.post:null;
  $('roomStale').hidden=true;
  if(post&&!post.cleared&&plannerRoot){
    try{design=await restoredPreview(post,details,steps(),features());}
    catch{if(ticket===roomViewTicket)$('roomStale').hidden=false;}
    if(ticket!==roomViewTicket||room!==key||raw!==savedRaw||records!==actions||postPlan||sheet.open)return;
  }
  if(dialog.open||resume?.ept&&!$('kitchenSheet').open)return;
  dialog.chosenObject=null;
  const options={selection:a=>{dialog.chosenObject=a;},measure,resume:resume?.pose?resume:null,ceiling:!!postPlan&&!!design};
  if(resume?.ept)options.eptWall=resume.eptWall;
  if(design&&!resume?.ept){
    const units=design.panels3d.map(p=>p.unit);
    const signature=viewSignature(actions,units,design);
    options.alternatives=(postPlan?.views||[]).filter(v=>viewSignature(actions,v.units,design)!==signature).slice(0,12);
    options.attached=!!quoteView(room,actions,units,design);
    options.attach=(url,panorama,daylight)=>{
      if(!url)roomSnapshots.delete(room);
      else roomSnapshots.set(room,{signature,url,panorama,daylight});
    };
  }
  if(!resume?.ept&&!placement&&!pickAnchor&&!tool&&!pickingRun&&!outletEdit&&!headEdit&&!ink&&!sketchKind){
    options.jump=(a,edit,pose)=>{
      dialog.close();
      if(postPlan)closePlan();
      preferredMode='select';selectedWall=a.f?null:a.wall.index;inspected=a.f||null;
      draw();
      if(!edit){board.focus({preventScroll:true});return;}
      if(a.outlet!=null)return editOutlet(a.f,a.outlet);
      if(a.head!=null)return editHead(a.f,a.head);
      const heightOnly=a.f&&pipeHeightIssue(a.f,details.slab,features());
      const editor=heightOnly?$('heightSheet'):sheet;
      if(heightOnly)$('heightTool').click();
      else if(a.f)openTappedFeature(a.f);else editSelectedWall();
      if(editor.open)editor.addEventListener('close',()=>requestAnimationFrame(()=>{
        if(room!==key||sheet.open||placement||tool||document.querySelector('dialog[open]')||!roomHeight(roomDetails(actions)))return;
        const same=!a.f||features()[a.index]?.kind===a.kind;
        showRoomPreview({pose,id:same?a.id:null});
      }),{once:true});
    };
  }
  $('previewSavedOnly').hidden=!!postPlan||!$('sketchBar').hidden;
  const fix=$('fixMissingHeight'),objects=features();
  const pipeIndex=objects.findIndex(f=>pipeHeightIssue(f,details.slab,objects));
  const index=pipeIndex>=0?pipeIndex:objects.findIndex(f=>!f.openSide&&(gapTypes.has(f.kind)?
    !(f.height>0)||f.kind==='Window'&&f.sill==null||f.kind==='WallCutout'&&f.topDrop==null:
    fullHeightKinds.has(f.kind)?!(f.height>0):needsBottom(f.kind)&&!f.sprinklers?.length&&!(bottomHeight(f,details.slab,objects)>0)));
  fix.hidden=index<0||!options.jump;
  fix.onclick=null;
  if(!fix.hidden){
    const f=objects[index];
    const issue=pipeHeightIssue(f,details.slab,objects),hi=document.documentElement.lang==='hi';
    const action=issue==='low'||issue==='invalid'?(hi?'ऊँचाई जाँचें':'Check height'):(hi?'ऊँचाई भरें':'Add height');
    const level=issue==='low'?' · '+measure(bottomHeight(f,details.slab,objects))+(hi?' फर्श से ऊपर':' above floor'):'';
    fix.textContent=action+' · '+featureName(f)+' · W'+(f.wall+1)+level;
    fix.onclick=()=>options.jump({f,index,id:'f'+index,kind:f.kind},true);
  }
  $('roomPreviewHeight').textContent=heightSummary(details);
  $('previewPending').hidden=!steps().some(w=>w.approximate)&&!features().some(f=>f.approximate);
  dialog.showModal();
  const scene=getScene();
  const fixtures=wallFixtures(scene.walls,objects,resume?.ept?{...details,ept:resume.ept}:details);
  startPreview(dialog,{...scene,fixtures},objects,height.mm,design,options);
}
