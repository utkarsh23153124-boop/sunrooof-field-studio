// Each vertex indexes two parallel wall lines. Only the distances between
// these lines matter. A sample dimension is never a survey reading.
const shapes={
  Square:[[0,3600],[0,3600],'00 10 11 01'],
  Rectangle:[[0,4800],[0,3600],'00 10 11 01'],
  'L shape':[[0,2000,4800],[0,1800,3600],'00 20 21 11 12 02'],
  // From Kitchen Designer ui/builder.html ROOM_SHAPES. Store each shared
  // coordinate once so moving a side preserves the adjoining corners.
  Bay:[[0,1400,2800,4200],[0,900,3900],'01 11 10 20 21 31 32 02'],
  'U shape':[[0,1400,2800,4200],[0,2900,3900],'00 30 32 22 21 11 12 02'],
  Step:[[0,1200,3300,4800],[0,3360,6180],'00 20 21 31 32 12 11 01']
};
export const shapeNames=Object.keys(shapes);
export function template(name){
  const [x,y,order]=shapes[name];
  return {name,lines:[x.slice(),y.slice()],points:order.split(' ').map(pair=>[+pair[0],+pair[1]]),measured:[],open:[]};
}
export function shapeEdges(s){
  const at=p=>p.map((j,k)=>s.lines[k][j]);
  return s.points.map((a,i)=>{
    const b=s.points[(i+1)%s.points.length],axis=+(a[0]===b[0]),start=at(a),end=at(b);
    const change=end[axis]-start[axis];
    return {i,start,end,axis,a:a[axis],b:b[axis],track:a[1-axis],length:Math.abs(change),
      angle:90*axis+(change<0?180:0),open:s.open.includes(i)};
  });
}
export function shapeArea(s){
  return Math.abs(shapeEdges(s).reduce((v,{start:[x,y],end:[u,w]})=>v+x*w-y*u,0))/2;
}
export function rotateShape(s){
  const [x,y]=s.lines;
  return {...s,lines:[y.map(n=>-n).reverse(),x],points:s.points.map(([a,b])=>[y.length-1-b,a])};
}
// Connected lines have a known separation, including a side found by subtraction.
function connected(edges,known,axis,a){
  const group=new Set([a]);
  for(const p of group)for(const i of known){
    const e=edges[i];
    if(e.axis===axis&&(e.a===p||e.b===p))group.add(e.a===p?e.b:e.a);
  }
  return group;
}
export function pendingEdges(s){
  const edges=shapeEdges(s);
  return edges.filter(e=>!connected(edges,s.measured,e.axis,e.a).has(e.b));
}
export function resizeSide(s,index,length){
  if(!Number.isFinite(length)||length<.01)throw Error('Enter a positive length.');
  const edges=shapeEdges(s),e=edges[index],{axis,a,b}=e;
  const change=(length-e.length)*Math.sign(b-a);
  const same=i=>edges[i].axis===axis&&[a,b].includes(edges[i].a)&&[a,b].includes(edges[i].b);
  const known=s.measured.filter(i=>!same(i));
  const measured=[...known,index];
  if(s.name==='Square'&&s.lines[0].length===2&&s.lines[1].length===2){
    return {...s,lines:[[0,length],[0,length]],measured:[0,1]};
  }
  // Prefer keeping previously measured spans. Refuse to invert a notch.
  for(const groupMove of [true,false])for(const p of [b,a]){
    const moving=groupMove?connected(edges,known,axis,p):new Set([p]);
    if(moving.has(p===a?b:a))continue;
    const line=s.lines[axis].map((v,j)=>v+(moving.has(j)?(p===b?change:-change):0));
    if(line.some((v,j)=>!Number.isFinite(v)||j&&v-line[j-1]<.009999))continue;
    const next={...s,lines:s.lines.map((v,i)=>i===axis?line:v),measured};
    const revised=shapeEdges(next);
    next.measured=measured.filter(i=>i===index||Math.abs(revised[i].length-edges[i].length)<1e-6);
    return next;
  }
  if(Math.abs(a-b)===s.lines[axis].length-1){
    const line=s.lines[axis].map(v=>(v-s.lines[axis][0])*length/e.length);
    if(line.every((v,j)=>!j||v-line[j-1]>=.01))
      return {...s,lines:s.lines.map((v,i)=>i===axis?line:v),measured:[...known.filter(i=>edges[i].axis!==axis),index]};
  }
  throw Error('That would cross another wall. Change the outside length first.');
}
export function slideSide(s,index,delta){
  const {axis,track}=shapeEdges(s)[index],k=1-axis;
  const line=s.lines[k].slice();
  line[track]+=delta;
  if(line.some((v,j)=>!Number.isFinite(v)||j&&v-line[j-1]<.01))return s;
  const edges=shapeEdges(s);
  return {...s,name:s.name==='Square'?'Rectangle':s.name,lines:s.lines.map((v,i)=>i===k?line:v),
    measured:s.measured.filter(i=>edges[i].axis!==k||![edges[i].a,edges[i].b].includes(track))};
}
export function shapeActions(s){
  const edges=shapeEdges(s),pending=new Set(pendingEdges(s).map(e=>e.i));
  const walls=edges.map(e=>({type:'wall',angle:e.angle,length:e.length,rise:0,
    ...(edges.length===4?{rectangle:true}:{}),...(pending.has(e.i)?{approximate:true,sketched:true}:{}),fromShape:true}));
  const openings=edges.filter(e=>e.open).map(e=>({type:'feature',kind:'Opening',wall:e.i,span:e.length,run:0,
    openSide:true,anchorEnd:'start',anchorDistance:0,positionSource:'wall extent'}));
  return {walls,openings};
}

const points=(state,x,y,scale)=>shapeEdges(state).map(({start:[a,b]})=>[x+a*scale,y+b*scale].join(',')).join(' ');
function map(state,w,h){
  const [x,y]=state.lines;
  const scale=Math.min(w/(x.at(-1)-x[0]),h/(y.at(-1)-y[0]));
  return {x:(w-scale*(x.at(-1)+x[0]))/2,y:(h-scale*(y.at(-1)+y[0]))/2,scale};
}
export function fillShapes(pick,select,shortcut=false){
  for(const name of shapeNames){
    const state=template(name),{x,y,scale}=map(state,34,24),b=document.createElement('button');
    b.type='button';b.dataset[shortcut?'startShape':'shape']=name;
    b.innerHTML='<svg width="40" height="30" viewBox="-3 -3 40 30" aria-hidden="true"><polygon points="'+points(state,x,y,scale)+'"/></svg><span>'+name+'</span>';
    b.onclick=()=>select(name);
    pick.append(b);
  }
}

export function installShapes({initial='Rectangle',root,read,write,measure,unit,submit,error}){
  const find=selector=>root.querySelector(selector);
  const plan=find('.shape-plan'),input=find('input'),pick=find('.shape-pick');
  let s=template(initial),current=0,drag=null,dirty=false;
  const past=[],future=[];
  function replace(next,side=current){
    past.push({s,current});future.length=0;s=next;current=side;error.textContent='';draw();
  }
  function travel(from,to){
    if(!from.length)return;
    to.push({s,current});({s,current}=from.pop());error.textContent='';draw();
  }
  fillShapes(pick,name=>{if(name!==s.name)replace(template(name),0);});
  function preview(state){
    const {x,y,scale}=map(state,230,137);
    const X=n=>35+x+scale*n,Y=n=>24+y+scale*n;
    const pending=new Set(pendingEdges(state).map(e=>e.i));
    const paths=[],labels=[];
    for(const {i,start:[a,b],end:[c,d],angle,length,open} of shapeEdges(state)){
      const u=X(a),v=Y(b),r=X(c),t=Y(d),sel=current===i;
      const cx=(u+r)/2+Math.sign(d-b)*15,cy=(v+t)/2-Math.sign(c-a)*14;
      const color=sel?'#b35a13':open?'#65817b':'#184e44';
      const line='x1="'+u+'" y1="'+v+'" x2="'+r+'" y2="'+t+'"';
      paths.push('<line '+line+' stroke="'+color+'" stroke-width="'+(sel?5:3)+'" '+(open?'stroke-dasharray="5 4"':'')+'/><line data-edge="'+i+'" '+line+' stroke="transparent" stroke-width="17"/>');
      const label=measure(length),wide=label.length>8||Math.hypot(u-r,v-t)<61;
      labels.push('<g data-edge="'+i+'" transform="translate('+cx+' '+cy+') rotate('+(angle%180?-90:0)+')"><rect x="'+(wide?-14:-31)+'" width="'+(wide?28:62)+'" y="-11" height="22" rx="7" fill="'+(sel?'#a64b0b':'#fff')+'"/><text y="3.5" text-anchor="middle" font-size="10" fill="'+(sel?'white':pending.has(i)?'#93450e':'#184e44')+'">'+(wide?'W'+(i+1):label)+'</text></g>');
    }
    plan.innerHTML='<polygon points="'+points(state,x+35,y+24,scale)+'" fill="#e8f2ed"/>'+paths.join('')+labels.join('');
    find('.shape-area').textContent=Number((shapeArea(state)/1e6).toFixed(3))+' m²';
  }
  function draw(){
    dirty=false;
    const edges=shapeEdges(s),e=edges[current],pending=pendingEdges(s);
    preview(s);
    for(const b of pick.children)b.setAttribute('aria-pressed',b.dataset.shape===s.name);
    find('.shape-undo').disabled=!past.length;
    find('.shape-redo').disabled=!future.length;
    find('.shape-open').setAttribute('aria-pressed',e.open);
    find('.shape-open').textContent=e.open?'Restore wall':'Open side';
    find('.shape-status').textContent=pending.length?'Sample lengths · tap a side to measure':'All sides measured or calculated';
    find('.shape-id').textContent='W'+(current+1)+' ('+unit()+')';
    write(input,e.length);
    find('.shape-sides').innerHTML=edges.map(({i,open,length})=>'<button type="button" data-index="'+i+'" aria-pressed="'+(current===i)+'">W'+(i+1)+(open?' ⋯':'')+'<small>'+(pending.some(e=>e.i===i)?'≈ ':'')+measure(length)+'</small></button>').join('');
    submit.textContent=pending.length?'Save as sketch':'Draw room';
  }
  function apply(advance=false){
    if(!dirty&&!advance)return true;
    try{
      const next=resizeSide(s,current,read(input));
      replace(next,advance?(pendingEdges(next)[0]?.i??current):current);
      return true;
    }catch(e){error.textContent=e.message;return false;}
  }
  function select(i){
    if(!apply())return;
    current=i;draw();input.focus({preventScroll:true});input.select();
  }
  find('.shape-sides').onclick=evt=>{
    const b=evt.target.closest('[data-index]');if(b)select(+b.dataset.index);
  };
  input.oninput=()=>{dirty=true;error.textContent='';try{preview(resizeSide(s,current,read(input)));}catch{preview(s);}};
  input.onfocus=()=>input.select();
  input.onkeydown=evt=>{if(evt.key==='Enter'){evt.preventDefault();find('.shape-apply').click();}};
  find('.shape-apply').onclick=()=>{if(apply(true)&&pendingEdges(s).length){input.focus({preventScroll:true});input.select();}};
  find('.shape-rotate').onclick=()=>{if(apply())replace(rotateShape(s));};
  find('.shape-open').onclick=()=>{
    if(!apply())return;
    replace({...s,open:s.open.includes(current)?s.open.filter(i=>i!==current):[...s.open,current]});
  };
  find('.shape-undo').onclick=()=>travel(past,future);
  find('.shape-redo').onclick=()=>travel(future,past);
  plan.onpointerdown=evt=>{
    const target=evt.target.closest('[data-edge]');
    if(!target||drag||!evt.isPrimary||!apply())return;
    const i=+target.dataset.edge;
    plan.setPointerCapture(evt.pointerId);
    drag={id:evt.pointerId,i,x:evt.clientX,y:evt.clientY,scale:map(s,230,137).scale*plan.getScreenCTM().a};
  };
  plan.onpointermove=evt=>{
    if(!drag||drag.id!==evt.pointerId)return;
    const delta=shapeEdges(s)[drag.i].axis?evt.clientX-drag.x:evt.clientY-drag.y;
    if(Math.abs(delta)>6||drag.next){
      const move=Math.round(delta/drag.scale);
      drag.next=move?slideSide(s,drag.i,move):s;preview(drag.next);
    }
  };
  plan.onpointerup=evt=>{
    if(!drag||evt.pointerId!==drag.id)return;
    const {i,next}=drag;drag=null;
    if(next&&next!==s)replace(next,i);else select(i);
  };
  plan.onpointercancel=plan.onlostpointercapture=()=>{if(drag){drag=null;draw();}};
  draw();
  return {apply,draw,actions:()=>shapeActions(s)};
}

// Rebuild only templates whose outline is still orthogonal and closed.
// Independent sketches and subsequently tilted walls keep the usual editor.
export function resizeTemplate(walls,index,length){
  if(!walls.length||walls.some(w=>!w.fromShape||w.rise||w.angle%90||w.derived)||
      Math.hypot(walls.at(-1).end.x,walls.at(-1).end.y)>1e-6)return;
  const lines=['x','y'].map(k=>[...new Set(walls.map(w=>+w.start[k].toFixed(7)))].sort((a,b)=>a-b));
  const points=walls.map(w=>['x','y'].map((k,i)=>lines[i].indexOf(+w.start[k].toFixed(7))));
  const state={lines,points,open:[],measured:[]};
  const edges=shapeEdges(state);
  if(edges.some((e,i)=>Math.abs(e.length-walls[i].length)>1e-6))return;
  const next=resizeSide(state,index,length);
  return shapeEdges(next).map((e,i)=>Math.abs(e.length-walls[i].length)<1e-6?walls[i].length:e.length);
}
