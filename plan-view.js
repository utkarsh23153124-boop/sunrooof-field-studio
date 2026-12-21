// Measurements always use the original room axes. Only the camera turns.
export function viewBoxFor(camera,pan,zoom,angle){
  const cx=camera.x+pan.x,cy=camera.y+pan.y;
  const w=(angle%180?camera.height:camera.width)/zoom;
  const h=(angle%180?camera.width:camera.height)/zoom;
  return {cx,cy,box:[cx-w/2,cy-h/2,w,h]};
}
export function screenScale(matrix){
  return matrix?Math.hypot(matrix.a,matrix.b):0;
}
export function panBy(start,x,y,angle){
  if(angle===90)return {x:start.x+y,y:start.y-x};
  if(angle===180)return {x:start.x-x,y:start.y-y};
  if(angle===270)return {x:start.x-y,y:start.y+x};
  return {x:start.x+x,y:start.y+y};
}
// Preserve the dimension line and its hit box when its text would invert.
export function readableAngle(angle,rotation){
  const screen=((angle+rotation)%360+360)%360;
  return screen>=89.99999&&screen<269.99999?angle+180:angle;
}
export function viewSide(side,rotation){
  const sides=['Top','Right','Bottom','Left'];
  const index=sides.indexOf(side);
  return index<0?side:sides[(index+rotation/90)%4];
}
export function viewOrder(side,rotation){
  return ['Left','Right','Top','Bottom'].indexOf(viewSide(side,rotation));
}
