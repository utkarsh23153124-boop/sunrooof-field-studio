// PDF internal bands: Classical rafters 150 mm, Minimalist separators 25 mm,
// Modern (GR) separators 40 mm. These are fixed in either orientation.
// Classical has two consoles within each framed bay; other designs frame each console.
export function panels(u) {
  const paired = u.code.startsWith('CL');
  const cols = paired ? u.cols / 2 : u.cols;
  const nx = u.rotated ? u.rows : cols, ny = u.rotated ? cols : u.rows;
  // Openings are fixed per family and the perimeter is whatever the finished outline leaves:
  // CL bays 800x1200 and MI 376x1176 inside 59 mm, GR 360x1161 inside 70 mm (wooden) or
  // 66.5 mm (painted). These follow from the PDF outline series and labelled bands; they are
  // inferred drawing geometry, not separately labelled machining sizes.
  // Do not use legacy catalogue-to-outer allowances as visible border widths.
  const band = paired ? 150 : u.code.startsWith('MI') ? 25 : 40;
  const [across, along] = paired ? [800, 1200] : u.code.startsWith('MI') ? [376, 1176] : [360, 1161];
  let w = u.rotated ? along : across, h = u.rotated ? across : along;
  let mx = (u.w - nx*w - (nx-1)*band) / 2, my = (u.h - ny*h - (ny-1)*band) / 2;
  // An outline from an earlier catalogue revision keeps the previous 50 mm reconstruction.
  if (!(mx > 0 && mx <= 100 && my > 0 && my <= 100)) {
    mx = my = 50;
    w = (u.w - 2*mx - (nx-1)*band) / nx; h = (u.h - 2*my - (ny-1)*band) / ny;
  }
  return Array.from({length:nx}, (_,i) => Array.from({length:ny}, (_,j) => ({
    x:u.x+mx+i*(w+band), y:u.y+my+j*(h+band), w, h, paired, rotated:u.rotated,
  }))).flat();
}

// Two separately moulded consoles share each bay. Profile width is a visual
// proportion from the CAD, not a manufacturer-confirmed machining dimension.
export function classicalConsoles(u) {
  if (!u.code.startsWith('CL')) return [];
  return panels(u).flatMap(bay => [0,1].map(i => {
    const outer=u.rotated
      ? {...bay,y:bay.y+i*bay.h/2,h:bay.h/2}
      : {...bay,x:bay.x+i*bay.w/2,w:bay.w/2};
    const inset=Math.min(outer.w,outer.h)*.05;
    return {outer,glass:{x:outer.x+inset,y:outer.y+inset,w:outer.w-2*inset,h:outer.h-2*inset,rotated:u.rotated}};
  }));
}
