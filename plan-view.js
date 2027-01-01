// Reflections are relative to the screen, after the room's quarter turn.
// The room, survey history and export axes always stay in measured coordinates.
export function viewPose(rotation=0,flipX=false,flipY=false){
  const sign=flipX===flipY?1:-1;
  return {rotation,flipX,flipY,sign,offset:sign*rotation+(flipX?180:0)};
}
export function changeView({rotation,flipX,flipY},action){
  if(action==='horizontal')return viewPose(rotation,!flipX,flipY);
  if(action==='vertical')return viewPose(rotation,flipX,!flipY);
  // A quarter turn swaps the screen axes, even when already mirrored.
  return viewPose((rotation+(action==='reverse'?270:90))%360,flipY,flipX);
}
export function viewTransform({rotation,flipX,flipY},cx=0,cy=0){
  return `translate(${cx} ${cy}) scale(${flipX?-1:1} ${flipY?-1:1}) rotate(${rotation}) translate(${-cx} ${-cy})`;
}
const degrees=a=>((a%360)+360)%360;
export const screenAngle=(angle,pose)=>degrees(pose.offset+pose.sign*angle);
export const roomAngle=(angle,pose)=>degrees(pose.sign*(angle-pose.offset));

export function viewBoxFor(camera,pan,zoom,angle){
  const cx=camera.x+pan.x,cy=camera.y+pan.y;
  const w=(angle%180?camera.height:camera.width)/zoom;
  const h=(angle%180?camera.width:camera.height)/zoom;
  return {cx,cy,box:[cx-w/2,cy-h/2,w,h]};
}
export function screenScale(matrix){
  return matrix?Math.hypot(matrix.a,matrix.b):0;
}
export function panBy(start,x,y,{rotation,flipX,flipY}){
  if(flipX)x=-x;
  if(flipY)y=-y;
  if(rotation===90)return {x:start.x+y,y:start.y-x};
  if(rotation===180)return {x:start.x-x,y:start.y-y};
  if(rotation===270)return {x:start.x-y,y:start.y+x};
  return {x:start.x+x,y:start.y+y};
}
// Correct the glyphs locally, keeping the label and its hit box on the line.
export function readableAngle(angle,pose,parentAngle=0){
  const screen=screenAngle(angle+parentAngle,pose);
  return screen>=89.99999&&screen<269.99999?angle+180:angle;
}
export function labelTransform(angle,pose,parentAngle=0){
  return 'rotate('+readableAngle(angle,pose,parentAngle)+')'+(pose.sign<0?' scale(1 -1)':'');
}
export function viewSide(side,pose){
  const sides=['Right','Bottom','Left','Top'];
  const index=sides.indexOf(side);
  return index<0?side:sides[screenAngle(index*90,pose)/90];
}
export function viewOrder(side,pose){
  return ['Left','Right','Top','Bottom'].indexOf(viewSide(side,pose));
}

// Reserve space for EPT captions in plan coordinates. Only the caption moves.
// Keep the code upright after mirroring and put neighbouring codes in lanes.
export function wallPointLabel(at,angle,winding,code,scale,pose,boxes){
  const a=angle*Math.PI/180, nx=-winding*Math.sin(a), ny=winding*Math.cos(a);
  const halfWidth=(code.length*4.3+3)/scale,halfHeight=9/scale;
  const [dx,dy]=pose.rotation%180?[halfHeight,halfWidth]:[halfWidth,halfHeight];
  const extent=Math.abs(nx)*dx+Math.abs(ny)*dy;
  let best;
  for(let lane=0;lane<6;lane++){
    const distance=extent+10/scale+lane*(2*extent+3/scale);
    for(const shift of [0,-1,1]){
      const step=shift*(Math.abs(nx)*dy+Math.abs(ny)*dx+4/scale);
      const x=at.x+nx*distance+ny*step,y=at.y+ny*distance-nx*step;
      const box={left:x-dx,right:x+dx,top:y-dy,bottom:y+dy};
      const count=boxes.reduce((n,b)=>n+Number(box.left<b.right&&box.right>b.left&&box.top<b.bottom&&box.bottom>b.top),0);
      if(!best||count<best.count)best={x,y,box,count};
      if(!count)return best;
    }
  }
  return best;
}
