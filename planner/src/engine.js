import { obstacleDistance } from './obstacle-tools.js';
// Sunrooof layout engine — pure and deterministic, no DOM. The browser app and the node tests
// both import this file. Sizes only ever come from the catalogue; nothing here guesses a size.
//
// Coordinates are mm inside the room: x runs along the room length L, y along the width W,
// origin at the top-left inner wall corner. Every unit is placed by its OUTER size (catalogue
// size + bottom moulding), so the wall/portion/column gaps are measured to what is actually seen.
//
// How a layout is built:
//   1. Usable area = room minus the wall gap on all four sides.
//   2. Every column/beam is inflated by the column gap. Each one is either kept out of the
//      portions along x (it sits in a vertical gap), along y (a horizontal gap), or neither
//      (then any portion touching it is dropped).
//   3. Along each axis, the free stretches are filled with a row of catalogue lengths separated
//      by at least the portion gap (1-D problem, solved exhaustively).
//   4. The x-row and the y-row form a grid of portions. Because every design's sizes are the full
//      columns x rows product, any grid cell maps to a real catalogue size.
//   5. Layouts are scored and the best one per design is returned, with runners-up.

const EPS = 1e-6;

export function params(rules) {
  const p = Object.fromEntries(rules.rules.map(r => [r.param, r.value]));
  for (const k of ['wallGap', 'portionGap', 'obstacleGap', 'wardrobeGap']) {
    if (!Number.isFinite(p[k]) || p[k] < 0) throw new Error(`Invalid or missing ${k}: use a finite non-negative gap.`);
  }
  return { ...p, maxK: rules.search?.maxPortionsPerAxis ?? 4, rank: rules.ranking };
}

const obstacleGap = (o, p) => o.gap ?? (o.kind === 'Wardrobe' ? p.wardrobeGap : p.obstacleGap);
const validBox = o => o && ['x','y','w','h'].every(k => Number.isFinite(o[k])) && o.w >= 0 && o.h >= 0;

// `regions` (mm, inside the room) are the areas the Sunrooof may go in: the one the drawing marks, or
// any number of boxes the designer draws. Each is planned on its own and the results are put
// together, so one option can hold a Sunrooof in every area. The wall gap always applies as well, so
// each area is intersected with the room minus that gap. `region` is the single-area form.
// A finish may have its own finished outline (Green: wooden and painted differ by a few mm).
export const outerOf = (size, colour) => size.outerByColour?.[colour] || size.outer;
// The catalogue as it is built in the chosen finishes; the first colour of a design is its default.
export function finishCatalog(catalog, colours = {}) {
  return { ...catalog, designs: catalog.designs.map(d => {
    if (!d.sizes.some(s => s.outerByColour)) return d;
    const colour = d.colours.some(c => c.code === colours?.[d.code]) ? colours[d.code] : d.colours[0].code;
    return { ...d, sizes: d.sizes.map(s => ({ ...s, outer: outerOf(s, colour) })) };
  }) };
}

export function plan({ room, obstacles = [], region = null, regions = null, catalog: rawCatalog, colours = {}, rules, orientation = null, orientations = {}, equalCrossGaps = false }) {
  const catalog = finishCatalog(rawCatalog, colours);
  const p = { ...params(rules), orientation };
  const { L, W } = room;
  if (!(Number.isFinite(L) && Number.isFinite(W) && L > 0 && W > 0)) throw new Error('Room length and width must be finite and positive (mm)');

  if (obstacles.some(o => !validBox(o) || !Number.isFinite(obstacleGap(o,p)) || obstacleGap(o,p) < 0)) throw new Error('Invalid obstacle dimensions or gap.');
  if (![null, 'horizontal', 'vertical'].includes(orientation)) throw new Error('Invalid panel orientation.');
  if (!orientations || Object.values(orientations).some(v => !['horizontal','vertical'].includes(v))) throw new Error('Invalid design orientation.');
  const whole = { x0: p.wallGap, y0: p.wallGap, x1: L - p.wallGap, y1: W - p.wallGap };
  if (whole.x1 - whole.x0 <= 0 || whole.y1 - whole.y0 <= 0) {
    return { room, usable: null, options: [], messages: [`Room is too small: the ${p.wallGap} mm wall gap leaves no space.`] };
  }

  const asked = regions?.length ? regions : region ? [region] : [];
  if (asked.some(r => !validBox(r))) throw new Error('Invalid marked area dimensions.');
  const areas = asked.length
    ? asked.map(r => ({
        x0: Math.max(whole.x0, r.x), y0: Math.max(whole.y0, r.y),
        x1: Math.min(whole.x1, r.x + r.w), y1: Math.min(whole.y1, r.y + r.h),
      })).filter(a => a.x1 - a.x0 > 0 && a.y1 - a.y0 > 0)
    : [whole];
  if (!areas.length) {
    return { room, usable: null, options: [], messages: [`The marked area leaves no space once the ${Math.round(p.wallGap)} mm wall gap is kept.`] };
  }

  // each obstacle keeps its own gap when it carries one (a wardrobe needs more room than a column)
  const inflate = area => obstacles
    .map((o, i) => ({ o, g: obstacleGap(o, p), id: o.id ?? i + 1 }))
    .map(({ o, g, id }) => ({
      id,
      x0: o.x - g, x1: o.x + o.w + g,
      y0: o.y - g, y1: o.y + o.h + g,
    }))
    .filter(o => overlaps(o, area)); // a column outside this area constrains nothing in it

  const options = [];
  const messages = [];
  const usableArea = areas.reduce((t, a) => t + (a.x1 - a.x0) * (a.y1 - a.y0), 0);
  for (const design of catalog.designs) {
    const direction = {...p,orientation:orientation || orientations[design.code] || null};
    const perArea = areas.map(a => rankDesign(design, room, a, inflate(a), direction)).filter(list => list.length);
    if (!perArea.length) { messages.push(`${design.name}: no catalogue size fits this area.`); continue; }
    if (perArea.length < areas.length) messages.push(`${design.name}: nothing from the catalogue fits ${areas.length - perArea.length} of the areas.`);
    // Each area has its best few, so a combination is one pick per area. The best combination is the
    // option; the next ones are the alternatives, which is how a runner-up in one area gets offered.
    const seen = new Set();
    const ranked = mix(perArea)
      .map(parts => {
        const original = combine(parts, room, usableArea);
        if (!equalCrossGaps || areas.length !== 4 || parts.length !== 4) return original;
        // splitFour orders quadrants TL, TR, BL, BR. Move each group as a rigid
        // block toward the junction: catalogue dimensions and internal gaps stay intact.
        const aligned = parts.map((part, i) => {
          const a = areas[i], units = part.units;
          const x0 = Math.min(...units.map(u => u.x)), x1 = Math.max(...units.map(u => u.x + u.w));
          const y0 = Math.min(...units.map(u => u.y)), y1 = Math.max(...units.map(u => u.y + u.h));
          const dx = i % 2 ? a.x0 - x0 : a.x1 - x1;
          const dy = i >= 2 ? a.y0 - y0 : a.y1 - y1;
          return {...part, units: units.map(u => ({...u, x:u.x+dx, y:u.y+dy}))};
        });
        const candidate = combine(aligned, room, usableArea);
        // Real obstructions take precedence over visual alignment.
        return verify(candidate, room, obstacles, rules).length ? original : candidate;
      })
      .filter(layout => verify(layout, room, obstacles, rules).length === 0)
      .sort((a, b) => b.score - a.score)
      .filter(c => !seen.has(c.signature) && seen.add(c.signature));
    if (ranked.length) options.push({ ...ranked[0], alternatives: ranked.slice(1, 3) });
    else messages.push(areas.length > 1
      ? `${design.name}: marked areas overlap or are too close. Move them apart or use one area.`
      : `${design.name}: no layout keeps the required gaps here.`);
  }
  options.sort((a, b) => b.score - a.score);
  return { room, usable: areas.length === 1 ? areas[0] : null, areas, options, messages };
}

// Every way of taking one layout per area, most promising first. Capped as it goes, so a plan with
// several areas cannot multiply out into thousands of combinations.
function mix(perArea, cap = 24) {
  const total = parts => parts.reduce((t, x) => t + x.score, 0);
  let out = [[]];
  for (const list of perArea) {
    const next = [];
    for (const parts of out) for (const layout of list) next.push([...parts, layout]);
    next.sort((a, b) => total(b) - total(a));
    out = next.slice(0, cap);
  }
  return out;
}

// Put one layout per area together into the single layout the page shows.
function combine(parts, room, usableArea) {
  if (parts.length === 1) return parts[0];
  const units = parts.flatMap(x => x.units);
  const area = units.reduce((t, u) => t + u.w * u.h, 0);
  const bx0 = Math.min(...units.map(u => u.x)), bx1 = Math.max(...units.map(u => u.x + u.w));
  const by0 = Math.min(...units.map(u => u.y)), by1 = Math.max(...units.map(u => u.y + u.h));
  return {
    design: parts[0].design, designCode: parts[0].designCode,
    rotated: parts.every(x => x.rotated),
    units,
    score: parts.reduce((t, x) => t + x.score, 0),
    consoles: units.reduce((t, u) => t + u.consoles, 0),
    coverage: area / usableArea,
    roomCoverage: area / (room.L * room.W),
    dropped: parts.reduce((t, x) => t + x.dropped, 0),
    wallGaps: { left: bx0, right: room.L - bx1, top: by0, bottom: room.W - by1 },
    signature: units.map(u => u.code).sort().join('+'),
  };
}

function rankDesign(design, room, usable, obs, p) {
  const colsSet = uniqueLengths(design.sizes, s => s.outer.colsSide, s => s.cols);
  const rowsSet = uniqueLengths(design.sizes, s => s.outer.rowsSide, s => s.rows);
  const sizeAt = new Map(design.sizes.map(s => [`${s.cols}x${s.rows}`, s]));
  const usableArea = (usable.x1 - usable.x0) * (usable.y1 - usable.y0);

  const top = []; // best few, distinct by the set of sizes used
  const consider = layout => {
    const sig = layout.signature;
    const i = top.findIndex(t => t.signature === sig);
    if (i >= 0) { if (top[i].score >= layout.score) return; top.splice(i, 1); }
    top.push(layout);
    top.sort((a, b) => b.score - a.score);
    if (top.length > 3) top.pop();
  };

  for (const rotated of (p.orientation === 'vertical' ? [false] : p.orientation === 'horizontal' ? [true] : [false, true])) {
    const xs = rotated ? rowsSet : colsSet;
    const ys = rotated ? colsSet : rowsSet;
    const cache = new Map();
    const axis = (name, mask) => {
      const key = name + mask;
      if (!cache.has(key)) {
        const [lo, hi] = name === 'x' ? [usable.x0, usable.x1] : [usable.y0, usable.y1];
        const forbidden = obs.filter((_, i) => mask & (1 << i)).map(o => name === 'x' ? [o.x0, o.x1] : [o.y0, o.y1]);
        cache.set(key, axisCandidates(lo, hi, forbidden, name === 'x' ? xs : ys, p.portionGap, p.maxK));
      }
      return cache.get(key);
    };

    // Exact pruning: a layout's score can never exceed its covered area / usable area, and the
    // candidates are sorted by length, so once that bound can't beat the current 3rd best we stop.
    const bar = () => (top.length < 3 ? -Infinity : top[2].score);
    const maxScore = p.rank.coverage / usableArea;
    for (const [xMask, yMask] of assignments(Math.min(obs.length, 5))) {
      const xs = axis('x', xMask), ys = axis('y', yMask);
      if (!ys.length) continue;
      for (const X of xs) {
        if (X.total * ys[0].total * maxScore <= bar()) break;
        for (const Y of ys) {
          if (X.total * Y.total * maxScore <= bar()) break;
          const layout = buildLayout(X, Y, rotated, sizeAt, design, room, usableArea, obs, p, bar());
          if (layout) consider(layout);
        }
      }
    }
  }
  return top;
}

// Each obstacle goes to x, y, or neither: every (xMask, yMask) pair with no shared bit.
function* assignments(n) {
  const total = 3 ** n;
  for (let c = 0; c < total; c++) {
    let xMask = 0, yMask = 0, v = c;
    for (let i = 0; i < n; i++) {
      const d = v % 3; v = Math.floor(v / 3);
      if (d === 1) xMask |= 1 << i;
      if (d === 2) yMask |= 1 << i;
    }
    yield [xMask, yMask];
  }
}

// Scores the X x Y grid with plain numbers first; unit objects are only built for a layout that
// beats `bar` (the current 3rd best), since almost every candidate loses.
function buildLayout(X, Y, rotated, sizeAt, design, room, usableArea, obs, p, bar = -Infinity) {
  const keep = [];
  let dropped = 0, area = 0, bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  const keys = new Set();
  for (const sx of X.segs) {
    const x0 = sx.start, x1 = sx.start + sx.len;
    for (const sy of Y.segs) {
      const y0 = sy.start, y1 = sy.start + sy.len;
      let hit = false;
      for (const o of obs) {
        if (o.x0 < x1 - EPS && x0 < o.x1 - EPS && o.y0 < y1 - EPS && y0 < o.y1 - EPS) { hit = true; break; }
      }
      const key = rotated ? `${sy.n}x${sx.n}` : `${sx.n}x${sy.n}`;
      if (hit || !sizeAt.has(key)) { dropped++; continue; }
      keep.push(sx, sy, key);
      keys.add(key);
      area += sx.len * sy.len;
      if (x0 < bx0) bx0 = x0; if (x1 > bx1) bx1 = x1;
      if (y0 < by0) by0 = y0; if (y1 > by1) by1 = y1;
    }
  }
  const count = keep.length / 3;
  if (!count) return null;

  const offCentre = Math.abs(bx0 - (room.L - bx1)) / room.L + Math.abs(by0 - (room.W - by1)) / room.W;
  const r = p.rank;
  const coverage = area / usableArea;
  const score = r.coverage * coverage
    - r.perExtraPortion * (count - 1)
    - r.perExtraDistinctSize * (keys.size - 1)
    - r.offCentre * offCentre
    - r.perDroppedPortion * dropped;
  if (score <= bar) return null;

  const units = [];
  for (let i = 0; i < keep.length; i += 3) {
    const [sx, sy, key] = [keep[i], keep[i + 1], keep[i + 2]];
    const size = sizeAt.get(key);
    units.push({
      code: size.code, design: design.name, cols: size.cols, rows: size.rows, consoles: size.consoles, rotated,
      x: sx.start, y: sy.start, w: sx.len, h: sy.len,
      catalogue: rotated
        ? { w: size.catalogue.rowsSide, h: size.catalogue.colsSide }
        : { w: size.catalogue.colsSide, h: size.catalogue.rowsSide },
    });
  }

  return {
    design: design.name, designCode: design.code, rotated, units, score,
    consoles: units.reduce((s, u) => s + u.consoles, 0),
    coverage, roomCoverage: area / (room.L * room.W), dropped,
    wallGaps: { left: bx0, right: room.L - bx1, top: by0, bottom: room.W - by1 },
    signature: (rotated ? 'R:' : '') + units.map(u => u.code).sort().join('+'),
  };
}

// 1-D: fill [lo, hi] minus forbidden intervals with rows of lengths from `sizes`,
// at least `gap` apart. Returns the best combinations, positioned.
export function axisCandidates(lo, hi, forbidden, sizes, gap, maxK, keep = 30) {
  // A forbidden stretch narrower than the portion gap would let the rows either side of it sit
  // closer than that gap, so it is widened about its centre before the free stretches are cut.
  const blocked = mergeIntervals(forbidden).map(([a, b]) => b - a < gap ? [(a + b - gap) / 2, (a + b + gap) / 2] : [a, b]);
  const sections = subtract(lo, hi, mergeIntervals(blocked));
  const perSection = sections.map(([a, b]) => ({ a, b, seqs: sectionSeqs(b - a, sizes, gap, maxK) }));

  let combos = [{ parts: [], total: 0, count: 0 }];
  for (const sec of perSection) {
    const next = [];
    for (const c of combos) for (const s of sec.seqs) {
      next.push({ parts: [...c.parts, s], total: c.total + s.total, count: c.count + s.items.length });
    }
    next.sort((m, n) => n.total - m.total || m.count - n.count);
    combos = next.slice(0, keep);
  }

  return combos.filter(c => c.count > 0).map(c => {
    const segs = [];
    c.parts.forEach((s, i) => {
      const { a, b } = perSection[i];
      const used = s.total + Math.max(0, s.items.length - 1) * gap;
      let at = a + (b - a - used) / 2; // centre the group in its free stretch
      for (const it of symmetric(s.items)) { segs.push({ start: at, len: it.len, n: it.n }); at += it.len + gap; }
    });
    return { segs, total: c.total };
  });
}

// Every multiset of up to maxK lengths that fits in `len` (with gaps), best-filling first.
function sectionSeqs(len, sizes, gap, maxK, keep = 12) {
  const out = [{ items: [], total: 0 }];
  const sorted = [...sizes].sort((a, b) => b.len - a.len);
  const walk = (from, items, total) => {
    for (let i = from; i < sorted.length; i++) {
      const next = [...items, sorted[i]];
      const t = total + sorted[i].len;
      if (t + (next.length - 1) * gap > len + EPS) continue;
      out.push({ items: next, total: t });
      if (next.length < maxK) walk(i, next, t);
    }
  };
  walk(0, [], 0);
  out.sort((a, b) => b.total - a.total || a.items.length - b.items.length);
  return out.slice(0, keep);
}

// Largest in the middle, the rest mirrored outwards: [a,b,b] -> b a b.
function symmetric(items) {
  const res = [];
  [...items].sort((a, b) => b.len - a.len).forEach((it, i) => (i % 2 ? res.unshift(it) : res.push(it)));
  return res;
}

function uniqueLengths(sizes, len, n) {
  const m = new Map();
  for (const s of sizes) m.set(len(s), { len: len(s), n: n(s) });
  return [...m.values()];
}

function mergeIntervals(list) {
  const s = [...list].sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [a, b] of s) {
    if (out.length && a <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], b);
    else out.push([a, b]);
  }
  return out;
}

function subtract(lo, hi, merged) {
  const out = [];
  let at = lo;
  for (const [a, b] of merged) {
    if (b <= at) continue;
    if (a >= hi) break;
    if (a > at) out.push([at, Math.min(a, hi)]);
    at = Math.max(at, b);
  }
  if (at < hi) out.push([at, hi]);
  return out;
}

function overlaps(a, b) {
  return a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS;
}

// Independent rule check, deliberately not sharing code with the layout builder above.
// Returns a list of violations (empty = all rules hold).
export function verify(layout, room, obstacles, rules, regions = []) {
  const p = params(rules);
  const bad = [];
  if (![room.L, room.W].every(v => Number.isFinite(v) && v > 0)) return ['Invalid room dimensions.'];
  if (!Array.isArray(layout?.units) || layout.units.some(u => !validBox(u) || u.w <= 0 || u.h <= 0)) return ['Invalid panel dimensions or coordinates.'];
  if (obstacles.some(o => !validBox(o) || !Number.isFinite(obstacleGap(o,p)) || obstacleGap(o,p) < 0)) return ['Invalid obstacle dimensions or gap.'];
  const tol = 0.5; // mm, rounding
  const sep = (a, b) => Math.max(
    Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)),
    Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h)),
  );
  for (const u of layout.units) {
    if (regions.length && !regions.some(b => u.x >= b.x - tol && u.y >= b.y - tol && u.x + u.w <= b.x + b.w + tol && u.y + u.h <= b.y + b.h + tol)) bad.push(`${u.code}: outside its marked area`);
    const g = Math.min(u.x, u.y, room.L - (u.x + u.w), room.W - (u.y + u.h));
    if (g < p.wallGap - tol) bad.push(g < 0 ? `${u.code}: goes into a wall` : `${u.code}: only ${Math.round(g)} mm from a wall (needs ${Math.round(p.wallGap)})`);
    for (const o of obstacles) {
      const d = obstacleDistance(u, o);
      const g = obstacleGap(o, p), what = o.kind === 'Wardrobe' ? 'wardrobe' : 'column/beam';
      if (d < g - tol) bad.push(d < 0 ? `${u.code}: overlaps a ${what}` : `${u.code}: ${Math.round(d)} mm from ${what} (needs ${Math.round(g)})`);
    }
  }
  const us = layout.units;
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
    const d = sep(us[i], us[j]);
    if (d < p.portionGap - tol) bad.push(d < 0 ? `${us[i].code} and ${us[j].code}: overlap` : `${us[i].code} and ${us[j].code}: only ${Math.round(d)} mm apart (needs ${Math.round(p.portionGap)})`);
  }
  return bad;
}
