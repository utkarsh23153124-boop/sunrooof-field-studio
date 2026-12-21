// Obstacle geometry stays in room millimetres; the UI exposes centre coordinates.
export function circularBeam(beam, diameter, room) {
  if (!Number.isFinite(diameter) || diameter <= 0 || diameter > Math.min(room.L, room.W)) {
    throw new Error('Enter a diameter above zero that fits inside the room.');
  }
  const cx = beam.x + beam.w / 2, cy = beam.y + beam.h / 2;
  const vertical = beam.direction === 'vertical';
  const span = beam.shape === 'circle' ? (vertical ? room.W : room.L) : (vertical ? beam.h : beam.w);
  const w = vertical ? diameter : span, h = vertical ? span : diameter;
  return { ...beam, kind: 'Beam', shape: 'cylinder', direction: vertical ? 'vertical' : 'horizontal', w, h,
    x: Math.max(0, Math.min(room.L - w, cx - w / 2)),
    y: Math.max(0, Math.min(room.W - h, cy - h / 2)), stick: {}, px: undefined };
}

export function centredObstacle(kind, room, thickness = 304.8) {
  const w = kind === 'Beam' ? room.L : thickness;
  const h = kind === 'Beam' ? thickness : room.W;
  return { kind, x: (room.L - w) / 2, y: (room.W - h) / 2, w, h };
}

// Changing direction starts a centred, wall-to-wall beam on the new room axis.
export function fitBeamDirection(beam, direction, room) {
  const wasVertical = beam.direction === 'vertical' || (!beam.direction && beam.h > beam.w);
  const thickness = wasVertical ? beam.w : beam.h;
  const vertical = direction === 'vertical';
  const w = vertical ? thickness : room.L;
  const h = vertical ? room.W : thickness;
  return { ...beam, direction, x: (room.L - w) / 2, y: (room.W - h) / 2, w, h, stick: {}, px: undefined };
}

export function splitBeamsAtColumns(items) {
  const columns = items.filter(c => c.kind === 'Column');
  return items.flatMap(beam => {
    if (beam.kind !== 'Beam' || beam.shape === 'circle') return [beam];
    const horizontal = beam.direction ? beam.direction === 'horizontal' : beam.w >= beam.h;
    const start = horizontal ? beam.x : beam.y;
    const end = start + (horizontal ? beam.w : beam.h);
    const cuts = columns.filter(c => c.x < beam.x + beam.w && c.x + c.w > beam.x && c.y < beam.y + beam.h && c.y + c.h > beam.y)
      .map(c => horizontal ? c.x + c.w / 2 : c.y + c.h / 2)
      .filter(p => p > start + .5 && p < end - .5);
    const points = [start, ...new Set(cuts.sort((a, b) => a - b)), end];
    if (points.length === 2) return [beam];
    return points.slice(0, -1).map((p, i) => ({ ...beam, direction: horizontal ? 'horizontal' : 'vertical', id: i === 0 ? beam.id : undefined, px: undefined, stick: {},
      ...(horizontal ? { x: p, w: points[i + 1] - p } : { y: p, h: points[i + 1] - p }) }));
  });
}

export function obstacleDistance(a, b) {
  if (b.shape === 'circle') {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const x = Math.max(a.x, Math.min(cx, a.x + a.w));
    const y = Math.max(a.y, Math.min(cy, a.y + a.h));
    return Math.hypot(cx - x, cy - y) - b.w / 2;
  }
  return Math.max(b.x - a.x - a.w, a.x - b.x - b.w, b.y - a.y - a.h, a.y - b.y - b.h);
}

// Resize from a fixed opposite edge. Wardrobes retain their supporting wall.
export function resizeObstacle(start, handle, dx, dy, room) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const min = 10;
  let l=start.x, r=l+start.w, t=start.y, b=t+start.h;
  if (start.shape === 'circle') {
    const cx=l+start.w/2, cy=t+start.h/2;
    const change = handle==='e' ? dx : handle==='w' ? -dx : handle==='s' ? dy : -dy;
    const d=clamp(start.w+2*change,min,2*Math.min(cx,cy,room.L-cx,room.W-cy));
    return {...start,x:cx-d/2,y:cy-d/2,w:d,h:d,stick:{},px:undefined};
  }
  if(handle.includes('w') && start.wall!=='left') l=clamp(l+dx,0,r-min);
  if(handle.includes('e') && start.wall!=='right') r=clamp(r+dx,l+min,room.L);
  if(handle.includes('n') && start.wall!=='top') t=clamp(t+dy,0,b-min);
  if(handle.includes('s') && start.wall!=='bottom') b=clamp(b+dy,t+min,room.W);
  const c={...start,x:l,y:t,w:r-l,h:b-t,stick:{},px:undefined};
  if(start.kind==='Wardrobe') {
    const flat=['top','bottom'].includes(start.wall);
    c.len=flat?c.w:c.h; c.depth=flat?c.h:c.w;
    c.stick=flat?{y:start.wall}:{x:start.wall};
  }
  return c;
}
