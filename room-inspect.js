// Measured solids are independent of material thickness and ornamental geometry.
import {along, bottomHeight, pipeHeightIssue, gapTypes, pipeKinds, featureName, footprint, obstacleClearances,serviceDiameter} from './model.js';
import {containsPoint, edgeGap} from './curves.js';
import {segmentPoints,shape,outline,crossing} from './footprints.js';
export {outline,slice,crossing} from './footprints.js';
import {beamClearance,ductSideGap,defaultMinimum} from './placement.js';
import {ductClearance} from './guides.js';
const finite=Number.isFinite;
const eps=.00001;
function elevation(f,plan,objects,h){
  const k=f.kind,base=f.localSlab??f.upperLevel??plan.slab;
  if(gapTypes.has(k)){
    const lo=k==='Window'?f.sill:k==='WallCutout'?(finite(f.topDrop)&&f.height>0?h-f.topDrop-f.height:null):0;
    return {lo,hi:finite(lo)&&f.height>0?lo+f.height:null,opening:true};
  }
  if(['Column','Partition','Wardrobe'].includes(k))return {lo:0,hi:f.height??(f.roomLevel==='full'?h:null)};
  if(['Pool','Stair','Lift','WallFace'].includes(k))return {zone:true};
  const lo=bottomHeight(f,plan.slab,objects);
  const diameter=pipeKinds.has(k)||k==='Duct'&&f.section==='round'?serviceDiameter(f):null;
  const depth=diameter??f.depth;
  const hi=finite(lo)&&depth>0?lo+depth:['Beam','Girder','SunkenSlab'].includes(k)?base:null;
  const mismatch=finite(lo)&&((finite(f.underside)&&Math.abs(lo-f.underside)>.005)||
    (finite(f.drop)&&finite(base)&&Math.abs(base-lo-f.drop)>.005));
  return {lo,hi,diameter,mismatch};
}
function diagnose(item,h){
  const {f,lo,hi,zone,opening,kind,wall}=item;
  if(opening&&wall.rise)return 'Curved opening · check plan';
  if(f?.openSide)return '';
  if(zone)return 'Plan only';
  if(item.mismatch)return 'Check height references';
  if(!finite(lo))return opening?'Check opening measurements':'Measure bottom height';
  if(lo<0||lo>h+eps||finite(hi)&&(hi>h+eps||hi<lo))return 'Check height';
  if(!finite(hi))return opening||['Column','Partition','Wardrobe'].includes(kind)?'Measure height':'Depth unknown';
  return '';
}
export function inspectRoom(plan,objects,h,design){
  const items=[],issues=[],byFeature=new Map(),byPath=new Map();
  const add=(data,points)=>{
    const item={...data,...shape(points),checks:[]};
    items.push(item);return item;
  };
  for(const wall of plan.walls){
    add({id:'w'+wall.index,label:'W'+(wall.index+1),kind:'Wall',wall,lo:0,hi:h,approx:wall.approximate},segmentPoints(wall));
  }
  const paths=new Map(plan.paths.filter(p=>p.feature&&p.headIndex==null&&p.outletIndex==null&&p.layer===p.feature.kind).map(p=>[p.feature,p]));
  for(const [index,f] of objects.entries()){
    const wall=plan.walls[f.wall],path=paths.get(f),kind=f.kind;
    const pts=gapTypes.has(kind)?[along(wall,f.run),along(wall,f.run+f.span)]:path?outline(path):footprint(wall,f);
    const item=add({id:'f'+index,label:featureName(f)+' #'+(index+1),kind,f,index,wall,approx:f.approximate||f.positionSource==='placed on plan',
      curved:!!(path?.bulges||path?.radius),...elevation(f,plan,objects,h)},pts);
    item.pipeIssue=pipeHeightIssue(f,plan.slab,objects);
    item.reason=item.pipeIssue==='low'?'Check low pipe height':diagnose(item,f.localSlab??f.upperLevel??h);
    if(item.pipeIssue==='invalid'&&!item.reason)item.reason='Check height';
    if(item.reason==='Depth unknown'&&['Fan','Detector','AC','Grille'].includes(kind))item.reason='Fixture depth unknown';
    if(kind==='Sprinkler'&&f.sprinklers?.length){
      item.lo=f.sprinklers[0].level;item.hi=null;item.reason=finite(item.lo)?'':'Measure bottom height';
    }
    byFeature.set(f,item);
    if(path)byPath.set(path,item);
  }
  for(const path of plan.paths){
    const {feature:f,headIndex:i,outletIndex:j}=path,host=byFeature.get(f);
    if(!host)continue;
    if(i!=null&&path.headPoint){
      const head=f.sprinklers[i];
      const item=f.kind==='Sprinkler'?host:add({id:host.id+'h'+i,label:'Sprinkler '+(i+1)+' · '+host.label,kind:'Sprinkler',
        host,f,index:host.index,head:i,lo:head.level,hi:null,reason:finite(head.level)?'':'Measure bottom height',approx:!head.checked},path.points);
      item.head=i;item.sprinkler=true;byPath.set(path,item);
    }
    if(j!=null&&path.closed){
      const outlet=f.outlets[j],lo=finite(host.lo)?host.lo-outlet.drop:null;
      const item=add({id:host.id+'o'+j,label:'Outlet '+(j+1)+' · '+host.label,kind:'Outlet',host,f,index:host.index,outlet:j,
        approx:!outlet.checked,lo,hi:outlet.face==='bottom'?host.lo:null,reason:!finite(lo)?'Measure bottom height':outlet.face!=='bottom'?'Depth unknown':''},path.points);
      byPath.set(path,item);
    }
  }
  for(const [index,panel] of (design?.panels3d??[]).entries()){
    const {unit:u,drop}=panel,t=design.angle*Math.PI/180;
    const points=[[0,0],[u.w,0],[u.w,u.h],[0,u.h]].map(([a,b])=>({x:design.origin.x+(u.x+a)*Math.cos(t)-(u.y+b)*Math.sin(t),
      y:design.origin.y+(u.x+a)*Math.sin(t)+(u.y+b)*Math.cos(t)}));
    const lo=design.top==null&&finite(design.slab)&&drop>0?design.slab-drop:null;
    add({id:'p'+index,label:u.code+' · '+(index+1),kind:'SUNROOOF',panel,lo,hi:design.top,
      reason:lo==null?'Confirm finished height':'Catalogue drop',approx:true},points);
  }
  const report=(a,b,point,status,why,mm,limit)=>{
    const issue={a,b,point,status,why,mm,limit};issues.push(issue);a.checks.push(issue);b?.checks.push(issue);
  };
  const solids=items.filter(a=>a.points.length>2&&!a.opening&&!a.zone&&a.kind!=='Wall'&&!a.sprinkler);
  for(const a of solids){
    if(a.panel){
      const min=design.minimum??defaultMinimum;
      if(finite(a.lo)&&a.lo<min)report(a,null,a,'bad','Below minimum height',min-a.lo,min);
      if(finite(a.hi)&&a.hi<=min)report(a,null,a,'bad','Below minimum height',min-a.hi,min);
      for(const head of items.filter(o=>o.sprinkler&&containsPoint(a.edges,{x:o.cx,y:o.cy})))
        report(a,head,{x:head.cx,y:head.cy},'review','Sprinkler review');
    }
    for(const b of solids){
      if(a===b)break;
      if(a.host===b||b.host===a||a.f&&a.f===b.f&&(!a.host||!b.host))continue;
      const point=crossing(a,b);
      const duct=a.panel&&['Duct','Outlet'].includes(b.kind);
      if(!point){
        if(duct&&Math.max(a.x-b.X,b.x-a.X,a.y-b.Y,b.y-a.Y)<ductSideGap){
          let gap=Infinity;
          for(const e of a.edges)for(const other of b.edges)gap=Math.min(gap,edgeGap(e,other));
          if(gap+eps<ductSideGap)report(a,b,null,'bad','Side gap',gap,ductSideGap);
        }
        continue;
      }
      if(a.panel&&!b.panel){
        const beam=b.kind==='Beam',limit=beam?beamClearance:duct?ductClearance:0;
        if(beam&&!design.underBeams){report(a,b,point,'bad','Under-beam placement off');continue;}
        if(finite(b.lo)&&finite(a.hi)){
          const gap=b.lo-a.hi;
          report(a,b,point,gap+eps<limit?'bad':'review','Proposed top gap',gap,limit);
        }else report(a,b,point,'review','Check vertical clearance');
        continue;
      }
      if(a.panel||![a.lo,a.hi,b.lo,b.hi].every(finite)||a.reason||b.reason){
        report(a,b,point,'review','Check vertical clearance');continue;
      }
      const gap=Math.max(a.lo-b.hi,b.lo-a.hi),overlap=Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo);
      const uncertain=a.approx||b.approx||a.curved||b.curved||a.diameter||b.diameter;
      // Round profiles use their limiting envelope. Never certify a clearance from an estimate.
      if(overlap>eps){
        if(['Beam','Column','Girder','SunkenSlab'].includes(a.kind)&&['Beam','Column','Girder','SunkenSlab'].includes(b.kind))continue;
        report(a,b,point,uncertain?'review':'bad',uncertain?'Possible overlap':'Overlap',overlap);
      }else report(a,b,point,uncertain?'review':'clear','Vertical gap',Math.max(0,gap));
    }
  }
  for(const item of items){
    item.checks.sort((a,b)=>['bad','review','clear'].indexOf(a.status)-['bad','review','clear'].indexOf(b.status));
    item.status=item.checks[0]?.status==='bad'?'bad':item.reason||item.approx?'review':item.checks[0]?.status;
  }
  return {items,issues,byFeature,byPath,plan,objects,h,design};
}
export function wallDistances(model,item){
  if(!item?.f||item.host||item.opening||item.zone||item.sprinkler)return [];
  return obstacleClearances(model.plan.walls,model.objects,item.f).gaps.filter(g=>g.end&&finite(g.mm)&&g.mm>=0);
}
export const blocksWalking=kind=>['Column','Partition','Wardrobe','Lift','Stair','Pool'].includes(kind);
export function walkable(model,point){
  if(!containsPoint(model.plan.walls,point))return false;
  return !model.items.some(a=>blocksWalking(a.kind)&&containsPoint(a.edges,point));
}
