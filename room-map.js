// Reuse the measured wall polygons. Only the direction marker moves per frame.
export function roomMap(stage,model,bind,api,faceWall,backToRoom){
  const hi=document.documentElement.lang==='hi';
  const word=(en,hindi)=>hi?hindi:en;
  const root=document.createElement('div');
  root.id='roomNavigator';
  const button=(id,label,click)=>{
    const b=document.createElement('button');
    b.type='button';b.id=id;b.textContent=label;b.onclick=click;root.append(b);return b;
  };
  const toggle=button('roomMapToggle',word('Map','नक्शा'),()=>open(!expanded));
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
  const fold=document.createElementNS(icon.namespaceURI,'path');
  fold.setAttribute('d','M2 5 9 2 15 5 22 2 V19 L15 22 9 19 2 22Z M9 2V19 M15 5V22');
  icon.append(fold);
  const back=button('wallReturn',word('← Back','← वापस'),backToRoom);
  const map=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const info=document.createElement('span');
  info.id='walkStatus';info.setAttribute('role','status');
  const hint=word('Tap the floor to walk or a wall to face it','चलने के लिए फ़र्श छुएँ या सामने से देखने के लिए दीवार छुएँ');
  map.id='roomMiniMap';map.setAttribute('aria-label',hint);
  toggle.setAttribute('aria-controls',map.id);
  const panel=document.createElement('div');
  panel.className='mapPaper';
  const caption=document.createElement('span');caption.textContent=hint;
  panel.append(map,caption);root.append(panel);stage.append(root,info);
  let expanded=false,walking=false,timeout;
  const walls=model.items.filter(i=>i.kind==='Wall');
  const lo=k=>Math.min(...walls.map(w=>w[k])),hiEdge=k=>Math.max(...walls.map(w=>w[k]));
  const x=lo('x'),y=lo('y'),w=hiEdge('X')-x,h=hiEdge('Y')-y;
  const unit=Math.max(w,h,1)/250;
  map.setAttribute('viewBox',[x-20*unit,y-20*unit,w+40*unit,h+40*unit].join(' '));
  function svg(tag,attrs){
    const n=document.createElementNS(map.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    map.append(n);return n;
  }
  const points=pts=>pts.map(p=>p.x+','+p.y).join(' ');
  svg('polygon',{points:points(walls.flatMap(o=>o.points)),fill:'#e7f2eb'});
  for(const item of api.obstacles)svg('polygon',{points:points(item.points),fill:'#8d9c96'});
  const paths=[];
  const openings=model.items.filter(i=>i.opening&&!i.reason);
  for(const wall of walls){
    const id=wall.wall.index;
    const path=svg('polyline',{points:points(wall.points),fill:'none',stroke:'#33564e',
      'stroke-linejoin':'round','stroke-width':3,'vector-effect':'non-scaling-stroke','data-wall':id});
    paths.push(path);
    for(const gap of openings){
      if(gap.wall.index!==id)continue;
      const line={points:points(gap.points),fill:'none','pointer-events':'none','vector-effect':'non-scaling-stroke'};
      svg('polyline',{...line,stroke:'white','stroke-width':5});
      svg('polyline',{...line,stroke:gap.kind==='Window'?'#2588a5':'#bf7337','stroke-width':2,
        'stroke-dasharray':gap.kind==='Window'?'none':'4 3'});
    }
    svg('polyline',{points:points(wall.points),stroke:'transparent','stroke-width':24,
      'vector-effect':'non-scaling-stroke',fill:'none','data-wall':id});
    const mid=wall.points.length>2?wall.points[Math.floor(wall.points.length/2)]:{x:wall.cx,y:wall.cy};
    svg('text',{x:mid.x,y:mid.y,'text-anchor':'middle','dominant-baseline':'central',
      'font-size':unit*13,'font-weight':700,'data-wall':id}).textContent=wall.label;
  }
  const trail=svg('polyline',{id:'roomTrail',fill:'none',stroke:'#bd601c','stroke-width':unit*2,'stroke-dasharray':unit*4});
  const pointer=svg('g',{'pointer-events':'none'});
  for(const n of [svg('path',{d:'M0 0 L-28 -37 Q0 -54 28 -37 Z',fill:'#107b6840'}),
    svg('path',{d:'M0 -14 L10 9 L0 6 L-10 9 Z',fill:'#09604f',stroke:'white','stroke-width':2})])pointer.append(n);
  function open(next){
    expanded=next;
    root.classList.toggle('expanded',next);
    toggle.setAttribute('aria-expanded',String(next));
    toggle.textContent=next?word('Close map','नक्शा बंद करें'):word('Map','नक्शा');
    toggle.prepend(icon);
    api.redraw();
    if(next)api.cancelTrip();
  }
  open(false);
  map.onclick=e=>{
    if(!expanded){open(true);return;}
    const target=e.target.closest('[data-wall]');
    if(target){
      open(false);
      faceWall(walls[Number(target.dataset.wall)]);
      return;
    }
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());
    if(api.visit(pt))open(false);
  };
  bind(stage.closest('dialog'),'cancel',e=>{
    if(expanded){e.preventDefault();open(false);}
  });
  bind(stage.closest('dialog'),'pointerdown',e=>{
    if(expanded&&!root.contains(e.target))open(false);
  });
  function message(text){
    clearTimeout(timeout);
    info.textContent=text;info.hidden=!text;
    if(text)timeout=setTimeout(()=>{info.hidden=true;},2400);
  }
  message('');
  return {
    path(path){
      trail.setAttribute('points',path?points(path):'');
      if(path)message('');
    },
    blocked(){message(word('No clear path. Tap open floor.','रास्ता बंद है। खाली फ़र्श पर छुएँ।'));},
    update(inside,eye,az,wall,hide){
      if(hide&&expanded)open(false);
      if(root.hidden!==hide)root.hidden=hide;
      if(hide)return;
      if(walking!==inside){walking=inside;root.classList.toggle('walking',inside);}
      if(back.hidden!==(wall==null))back.hidden=wall==null;
      if(!expanded&&!inside&&wall==null)return;
      if(pointer.style.display!==(inside?'':'none'))pointer.style.display=inside?'':'none';
      if(inside)pointer.setAttribute('transform','translate('+eye.x+' '+eye.z+') rotate('+(-az*180/Math.PI)+') scale('+unit*(expanded?1:1.6)+')');
      if(expanded)paths.forEach((p,i)=>p.setAttribute('stroke',wall===i?'#c35b1b':'#33564e'));
    },
    dispose(){clearTimeout(timeout);info.remove();root.remove();}
  };
}
