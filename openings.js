// Opening graphics are annotations. Never feed a door sweep into collision,
// measurement, snapping, pricing or area calculations.
export const openingKinds=new Set(['Door','Window','Opening','WallCutout']);
export const paneStyles={plain:'Standard',sliding:'Sliding',panel:'Panel',french:'French'};
export const doorStyles={
  auto:'Swing · schematic',start:'Start hinge · inward',end:'End hinge · inward',
  startOut:'Start hinge · outward',endOut:'End hinge · outward',
  double:'Double · inward',doubleOut:'Double · outward',sliding:'Sliding',plain:'Opening only'
};
// Until a drawing turns a corner, use the first wall-mounted object's
// side to keep the extra wall line and opening symbols outside its face.
export function wallWinding(walls,notes=[]){
  const first=walls[0];
  if(first&&!first.rise&&walls.every(w=>!w.rise&&Math.abs(w.angle-first.angle)%360<1e-8)){
    for(const {feature:f} of notes){
      if(f&&!openingKinds.has(f.kind)&&!f.outline&&!f.rotation&&f.width>0&&Math.abs(f.side)===1)return f.side;
    }
  }
  return walls.reduce((sum,w)=>sum+w.start.x*w.end.y-w.start.y*w.end.x,0)<0?-1:1;
}
export function openingSymbols(walls,notes,spacing=55){
  const inward=wallWinding(walls,notes);
  const paths=[];
  for(const {feature:f} of notes){
    if(!f||!openingKinds.has(f.kind)||f.kind==='Opening')continue;
    const w=walls[f.wall];
    if(!w||w.rise||!(f.span>0))continue;
    const x=(w.end.x-w.start.x)/w.length,y=(w.end.y-w.start.y)/w.length;
    const at=(s,t=0)=>({x:w.start.x+x*(f.run+s)-y*t*inward,y:w.start.y+y*(f.run+s)+x*t*inward});
    const line=(a,b,bulge=0)=>paths.push({layer:f.kind,feature:f,points:[a,b],bulge,symbol:true});
    const span=f.span,d=f.kind==='WallCutout'?spacing:Math.min(spacing,span*.22);
    for(const s of [0,span])line(at(s),at(s,-d));
    if(f.kind==='WallCutout'){
      // Hatch only the wall band. The measured length stays on the inside face.
      const depth=d;
      line(at(0),at(span));
      line(at(0,-depth),at(span,-depth));
      const count=Math.max(1,Math.min(120,Math.round(span/(depth*1.35))));
      for(let i=0;i<count;i++){
        const x=(i+.5)*span/count,step=Math.min(depth,span/count);
        line(at(x-step/2),at(x+step/2,-depth));
      }
      continue;
    }
    if(f.kind==='Window'){
      if(f.pane==='sliding'){
        for(const [a,b,t] of [[0,.55,.26],[.45,1,.74]]){
          line(at(a*span,-t*d),at(b*span,-t*d));
          const end=a===0?b:a;
          line(at(end*span,-(t-.22)*d),at(end*span,-(t+.22)*d));
        }
        continue;
      }
      if(f.pane==='panel'||f.pane==='french'){
        for(const k of f.pane==='panel'?[1/3,2/3]:[.5])line(at(span*k),at(span*k,-d));
        if(f.pane==='french')for(const dir of [1,-1]){
          const hinge=dir===1?0:span;
          line(at(hinge),at(hinge,span/2));
          line(at(hinge,span/2),at(span/2),dir*inward*Math.tan(Math.PI/8));
        }
      }
      for(const k of [.26,.74])line(at(0,-k*d),at(span,-k*d));
      for(const s of [d*.44,span-d*.44])line(at(s),at(s,-d));
      continue;
    }
    const style=Object.hasOwn(doorStyles,f.swing)?f.swing:'auto';
    if(style==='plain')continue;
    if(style==='sliding'){
      line(at(0,-d*.3),at(span*.54,-d*.3));
      line(at(span*.46,-d*.7),at(span,-d*.7));
      continue;
    }
    const sign=style.endsWith('Out')?-1:1;
    const pair=style.startsWith('double'), r=pair?span/2:span;
    for(const dir of pair?[1,-1]:[style.startsWith('end')?-1:1]){
      const s=dir===1?0:span,tip=at(s,sign*r);
      line(at(s),tip);
      line(tip,at(s+dir*r),dir*sign*inward*Math.tan(Math.PI/8));
    }
  }
  return paths;
}
export function withSymbols(scene){
  if(scene.paths.some(p=>p.symbol))return scene;
  const walls=scene.walls||[],points=walls.flatMap(w=>[w.start,w.end]);
  if(!points.length)return scene;
  const extent=k=>Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]));
  const size=Math.max(extent('x'),extent('y'),1),n=scene.notes.filter(v=>v.feature).length;
  const spacing=Math.min(size/90,1.35*size/(n>22?138:n>10?112:88));
  return {...scene,paths:scene.paths.concat(openingSymbols(walls,scene.notes,spacing))};
}

// Only remove a vertex when the reference frames are identical. Linked rooms,
// independent corner checks and measured front views need their original IDs.
export function straightJoin(actions,walls){
  const survey=actions.find(a=>a.type==='survey')||{};
  if(survey.approved||survey.checks?.length||survey.connections?.length||survey.elevations?.length||survey.ept?.length)return;
  const features=actions.filter(a=>a.type==='feature');
  if(features.some(a=>a.route||a.tapeReading||a.sprinklers?.length||a.outlets?.length))return;
  for(let i=walls.length-2;i>=0;i--){
    const a=walls[i],b=walls[i+1];
    if([a,b].some(w=>w.rise||w.parts||w.siteLength!=null||w.alignFirst||w.offsetX!=null||w.rectangle||w.approximate&&!w.sketched))continue;
    if(!b.derived&&(!!a.approximate!==!!b.approximate||!!a.sketched!==!!b.sketched))continue;
    if(a.derived||Math.abs((a.angle-b.angle)%360)>1e-9)continue;
    const attached=features.filter(f=>f.wall===i||f.wall===i+1);
    if(attached.some(f=>!openingKinds.has(f.kind)||f.fitWall))continue;
    return {index:i,length:a.length+b.length,parts:[a.length,b.length],closure:!!b.derived};
  }
}
export function joinWalls(actions,join){
  const {index,length,parts}=join;
  let at=-1;
  return structuredClone(actions).filter(a=>{
    if(a.type==='wall'){
      at++;
      if(at===index+1)return false;
      if(at===index)Object.assign(a,{length,parts,operator:1});
    }else if(a.type==='feature'){
      if(a.wall===index+1)a.run+=parts[0];
      if(a.wall>index)a.wall--;
      if(a.wall===index&&a.anchorDistance!=null)a.anchorDistance=a.anchorEnd==='end'?length-a.run-a.span:a.run;
    }else delete a.confirmed;
    return true;
  });
}

// The drawing still uses the precise geometry above. These are small picker icons.
export function openingPalette(kind){
  const options=kind==='Door'?
    [['auto','Single','M3 26V3A23 23 0 0 1 26 26'],['double','Double','M3 24V12A12 12 0 0 1 15 24A12 12 0 0 1 27 12V24'],['sliding','Sliding','M2 12H18M12 18H28M4 8L8 5M4 8L8 11'],['plain','Doorless','M3 9V21M27 9V21M5 15H8M11 15H14M17 15H20M23 15H25']]:
    [['plain','Standard','M3 10H27V20H3ZM3 15H27'],['sliding','Sliding','M2 12H18V15M12 15V18H28'],['panel','Panel','M2 9H28V21H2ZM11 9V21M19 9V21'],['french','French','M2 22V8H28V22ZM15 8V22M3 9L14 21M16 21L27 9']];
  const group=document.createElement('div');
  group.className='opening-palette';group.setAttribute('role','group');
  group.setAttribute('aria-label',kind==='Door'?'Door symbol':'Window style');
  group.dataset.style=options[0][0];
  for(const [style,label,path] of options){
    const b=document.createElement('button');
    b.type='button';b.dataset.style=style;
    b.setAttribute('aria-pressed',style===group.dataset.style);
    b.innerHTML='<svg aria-hidden="true" width="31" height="31" viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.6"><path d="'+path+'"/></svg>'+label;
    b.onclick=()=>{
      group.dataset.style=style;
      for(const other of group.children)other.setAttribute('aria-pressed',b===other);
    };
    group.append(b);
  }
  return group;
}
