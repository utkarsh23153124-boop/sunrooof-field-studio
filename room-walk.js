// Floor-space motion in survey millimetres. Looking up never changes speed.
import {closestFacePoint} from './model.js';
import {walkable,blocksWalking} from './room-inspect.js';

export function floorMotion(model){
  const edges=[...model.plan.walls,...model.items.filter(i=>blocksWalking(i.kind)).flatMap(i=>i.edges)];
  function nearest(p){
    let gap=Infinity,point;
    for(const edge of edges){
      const q=closestFacePoint(edge,p),d=Math.hypot(q.x-p.x,q.y-p.y);
      if(d<gap){gap=d;point=q;}
    }
    return {gap,point};
  }
  return function advance(eye,az,side,forward){
    const s=Math.sin(az),c=Math.cos(az);
    const count=Math.ceil(Math.hypot(side,forward)/32);
    if(!count)return;
    const dx=(side*c-forward*s)/count,dy=(-side*s-forward*c)/count;
    // Short steps prevent tunnelling. Project onto the wall tangent to slide
    // along angled walls and columns instead of sticking on contact.
    const radius=Math.min(145,nearest({x:eye.x,y:eye.z}).gap);
    for(let i=0;i<count;i++){
      const p={x:eye.x+dx,y:eye.z+dy};
      if(!walkable(model,p))break;
      const {gap,point}=nearest(p);
      if(gap<radius&&gap>0){
        p.x=point.x+(p.x-point.x)*radius/gap;
        p.y=point.y+(p.y-point.y)*radius/gap;
        if(nearest(p).gap<radius-.001||!walkable(model,p))break;
      }
      eye.x=p.x;eye.z=p.y;
    }
  };
}

export function stickVector(x,y){
  const d=Math.hypot(x,y);
  const scale=d>.09?Math.min(1,(d-.09)/.91)/d:0;
  return [x*scale,y*scale];
}

const keys={KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0],
  ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
export function walkInput(dialog,bind,active,request){
  const stick=dialog.querySelector('#walkStick'),knob=stick.querySelector('i');
  const down=new Set();
  let id,box,side=0,forward=0,vx=0,vy=0,last=0;
  function release(){
    id=undefined;side=forward=0;
    knob.style.transform='';stick.classList.remove('held');
  }
  function stop(){
    release();down.clear();last=vx=vy=0;
  }
  function point(e){
    const r=box.width/2;
    [side,forward]=stickVector((e.clientX-box.left-r)/(.64*r),(box.top+r-e.clientY)/(.64*r));
    knob.style.transform='translate('+side*r*.6+'px,'+(-forward*r*.6)+'px)';
    request();
  }
  bind(stick,'pointerdown',e=>{
    if(id!=null||e.button!==0||!active())return;
    e.preventDefault();id=e.pointerId;stick.setPointerCapture(id);
    box=stick.getBoundingClientRect();stick.classList.add('held');point(e);
  });
  bind(stick,'pointermove',e=>{if(e.pointerId===id)point(e);});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    bind(stick,event,e=>{if(e.pointerId===id)release();});
  bind(stick,'contextmenu',e=>e.preventDefault());
  bind(dialog,'keydown',e=>{
    if(!active()||!keys[e.code]||e.ctrlKey||e.metaKey||e.altKey||
      e.target.closest('select,input,textarea,[contenteditable]'))return;
    e.preventDefault();down.add(e.code);request();
  });
  bind(window,'keyup',e=>down.delete(e.code));
  bind(window,'blur',stop);
  bind(document,'visibilitychange',stop);
  bind(dialog,'focusin',e=>{if(e.target.matches('select,input,textarea'))stop();});
  return {stop,step(now,move){
    if(!active()){if(last||id!=null||down.size)stop();return false;}
    let x=side,y=forward;
    for(const k of down){x+=keys[k][0];y+=keys[k][1];}
    if(!x&&!y&&!vx&&!vy){last=0;return false;}
    const dt=last?Math.min(.06,(now-last)/1000):1/60;
    last=now;
    const speed=1380/Math.max(1,Math.hypot(x,y));
    const ease=1-Math.exp(-dt*(x||y?14:24));
    vx+=(speed*x-vx)*ease;vy+=(speed*y-vy)*ease;
    if(!x&&!y&&Math.hypot(vx,vy)<8){last=vx=vy=0;return false;}
    move(vx*dt,vy*dt);
    return true;
  }};
}
