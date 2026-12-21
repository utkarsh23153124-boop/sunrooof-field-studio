import {areaAngle,areaBounds} from './area-rotation.js';
// Pure geometry shared by the planner's pointer and keyboard interactions.
export function classicalGlazingBars(q) {
  // Fill the physical strips between the CAD's paired boundary lines. The
  // profile width remains schematic; this does not add to the console size.
  const short=q.rotated?q.h:q.w,long=q.rotated?q.w:q.h;
  const width=short*.025;
  const bars=[{x:short/2-width/2,y:0,w:width,h:long},
    ...[.25,.5,.75].map(t=>({x:0,y:long*t-width/2,w:short,h:width}))];
  return bars.map(b=>q.rotated
    ? {x:q.x+long-b.y-b.h,y:q.y+b.x,w:b.h,h:b.w}
    : {x:q.x+b.x,y:q.y+b.y,w:b.w,h:b.h});
}

export function classicalGrid(q) {
  // Each individual console: two columns, four rows, fine double-line bars.
  // Centre joins between consoles are their meeting mouldings, not a solid bar.
  const point=(x,y)=>q.rotated
    ? [q.x+q.w-y,q.y+x]
    : [q.x+x,q.y+y];
  const short=q.rotated?q.h:q.w,long=q.rotated?q.w:q.h;
  const halfGap=short*.0125; // schematic bar profile; no CAD machining width supplied
  const segments=[];
  for(const offset of [-halfGap,halfGap]) {
    segments.push({from:point(short/2+offset,0),to:point(short/2+offset,long)});
    for(const y of [.25,.5,.75])segments.push({from:point(0,y*long+offset),to:point(short,y*long+offset)});
  }
  return segments;
}

export function recommendationOrientations(options = [], previous = {}) {
  const result = {...previous};
  for (const option of options) result[option.designCode] = option.rotated ? 'horizontal' : 'vertical';
  return result;
}

export function clipBox(rect, bounds) {
  const x = Math.max(rect.x,bounds.x), y = Math.max(rect.y,bounds.y);
  return {x,y,w:Math.max(0,Math.min(rect.x+rect.w,bounds.x+bounds.w)-x),h:Math.max(0,Math.min(rect.y+rect.h,bounds.y+bounds.h)-y)};
}

export function drawingCrop(drawing,focus,page,rotation=0) {
  const crop=focus && focus.page===page ? focus : {x:0,y:0,w:drawing.w,h:drawing.h};
  const {x,y,w,h}=crop;
  const rotated=rotation===90?{x:drawing.h-y-h,y:x,w:h,h:w}
    :rotation===180?{x:drawing.w-x-w,y:drawing.h-y-h,w,h}
    :rotation===270?{x:y,y:drawing.w-x-w,w:h,h:w}:{x,y,w,h};
  return {crop,rotated};
}

// The copy remains a value: pasting cannot mutate the source room or clipboard.
// Position is in drawing pixels; physical dimensions and packed units stay exact.
export function pastedSunroof(copy, point, scale, bounds) {
  if (!copy?.marks?.area || !Number.isFinite(scale) || scale <= 0) throw new Error('Set a reference scale before pasting.');
  const sourceScale = copy.areaScale;
  if (!Number.isFinite(sourceScale) || sourceScale <= 0) throw new Error('Copy a calibrated Sunrooof area.');
  const ratio = sourceScale / scale, original = copy.marks.area;
  const area = {x:point.x,y:point.y,w:original.w*ratio,h:original.h*ratio,...(areaAngle(original)?{angle:areaAngle(original)}:{})};
  const footprint=areaBounds(area);
  if (footprint.w > bounds.w || footprint.h > bounds.h) throw new Error('The copied Sunrooof does not fit here. Choose a larger room.');
  // Keep the whole area visible when the pointer is near the right/bottom edge.
  area.x+=Math.max(bounds.x,Math.min(footprint.x,bounds.x+bounds.w-footprint.w))-footprint.x;
  area.y+=Math.max(bounds.y,Math.min(footprint.y,bounds.y+bounds.h-footprint.h))-footprint.y;
  const next = structuredClone(copy);
  next.wallGaps=[]; // New placement needs its own wall anchors.
  const transform = r => r ? {...r,x:area.x+(r.x-original.x)*ratio,y:area.y+(r.y-original.y)*ratio,w:r.w*ratio,h:r.h*ratio} : null;
  next.marks = {...next.marks,area,rawArea:transform(next.marks.rawArea),regionPx:transform(next.marks.regionPx)};
  next.areaScale = scale;
  next.live = true; next.optionsDismissed = false; next.hiddenView = null;
  return next;
}
