// Rotation is placement only. x/y/w/h remain the unrotated frame and catalogue
// millimetres never change. All transforms pivot at the marked area's centre.
export const areaAngle=a=>Number.isFinite(a?.angle)?Math.round((((a.angle%360)+540)%360-180)*1e6)/1e6:0;
export const areaCentre=a=>a.pivot||{x:a.x+a.w/2,y:a.y+a.h/2};
export function rotatePoint(p,angle,pivot={x:0,y:0}) {
  const t=angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t),x=p.x-pivot.x,y=p.y-pivot.y;
  return {x:pivot.x+x*c-y*s,y:pivot.y+x*s+y*c};
}
export const areaPoint=(p,a,inverse=false)=>areaAngle(a)?rotatePoint(p,(inverse?-1:1)*areaAngle(a),areaCentre(a)):{...p};
export const areaTransform=a=>{const c=areaCentre(a);return `rotate(${areaAngle(a)} ${c.x} ${c.y})`;};
export const rectCorners=r=>[{x:r.x,y:r.y},{x:r.x+r.w,y:r.y},{x:r.x+r.w,y:r.y+r.h},{x:r.x,y:r.y+r.h}];
export function pointBounds(points) {const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};}
export const areaBounds=a=>areaAngle(a)?pointBounds(rectCorners(a).map(p=>areaPoint(p,a))):{x:a.x,y:a.y,w:a.w,h:a.h};
export function areaContains(a,p){p=areaPoint(p,a,true);return p.x>=a.x&&p.y>=a.y&&p.x<=a.x+a.w&&p.y<=a.y+a.h;}
export function areaFits(a,b){const r=areaBounds(a),e=1e-6;return r.x>=b.x-e&&r.y>=b.y-e&&r.x+r.w<=b.x+b.w+e&&r.y+r.h<=b.y+b.h+e;}
export function areasOverlap(a,b,tolerance=.5) {
  const aa=rectCorners(a).map(p=>areaPoint(p,a)),bb=rectCorners(b).map(p=>areaPoint(p,b));
  for(const poly of [aa,bb])for(let i=0;i<2;i++){
    const q=poly[i],r=poly[i+1],len=Math.hypot(r.x-q.x,r.y-q.y),axis={x:-(r.y-q.y)/len,y:(r.x-q.x)/len};
    const project=points=>points.map(p=>p.x*axis.x+p.y*axis.y),ap=project(aa),bp=project(bb);
    if(Math.min(Math.max(...ap),Math.max(...bp))-Math.max(Math.min(...ap),Math.min(...bp))<=tolerance)return false;
  }return true;
}
// Re-centre a resized local frame without shifting its opposite world edge.
export function rotatedResize(old,next){if(!areaAngle(old))return next;const centre=areaPoint(areaCentre(next),old);return {...next,x:centre.x-next.w/2,y:centre.y-next.h/2,angle:areaAngle(old)};}
// A product's page rectangle carries the parent's pivot, never its own centre.
export function areaRect(rect,area,room){const r={x:area.x+rect.x*area.w/room.L,y:area.y+rect.y*area.h/room.W,w:rect.w*area.w/room.L,h:rect.h*area.h/room.W};return areaAngle(area)?{...r,angle:areaAngle(area),pivot:areaCentre(area)}:r;}
// SVG export is in local millimetres. Conjugating the page rotation preserves
// exact alignment even for old drawings calibrated differently on the two axes.
export function roomRotation(area,room){
  const t=areaAngle(area)*Math.PI/180,c=Math.cos(t),s=Math.sin(t),kx=area.w/room.L,ky=area.h/room.W;
  const a=c,b=s*kx/ky,cc=-s*ky/kx,d=c,cx=room.L/2,cy=room.W/2;
  const e=cx-a*cx-cc*cy,f=cy-b*cx-d*cy;
  return {transform:`matrix(${a} ${b} ${cc} ${d} ${e} ${f})`,point:p=>({x:a*p.x+cc*p.y+e,y:b*p.x+d*p.y+f})};
}
export const rotatedRoomBounds=(bounds,area,room)=>areaAngle(area)?pointBounds(rectCorners(bounds).map(roomRotation(area,room).point)):bounds;
