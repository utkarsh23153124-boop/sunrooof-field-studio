// Decorative hanging planters for Green panels in both 3D modes. Work in the
// same local coordinates as the GR grille, before the room rotation.
import * as T from './vendor/three/three.js';

import {texture} from './room-finishes.js';

const tau=2*Math.PI;
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const polar=(a,r,h)=>vector(Math.cos(a)*r,h,Math.sin(a)*r);

// Stagger baskets on real crossbars. Use the panel position as a stable
// seed so a client's before/after, saved view and tour always match.
export function planterAnchors({unit:u,lines},multiple=false){
  if(u.family!=='GR'||!lines?.length)return [];
  const rand=random(Math.round(u.x*31+u.y*73+u.w*101+u.h*167));
  const candidates=lines.map(({from:[x,z],to:[a,b]})=>{
    const t=.29+.42*rand();
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    return {x:clamp(x+t*(a-x),u.x+215,u.x+u.w-215),
      z:clamp(z+t*(b-z),u.y+215,u.y+u.h-215),alongX:x!==a,
      onBar:(p)=>p.x>=Math.min(x,a)&&p.x<=Math.max(x,a)&&p.z>=Math.min(z,b)&&p.z<=Math.max(z,b)};
  }).filter(p=>p.onBar(p));
  const anchors=[],count=Math.min(10,Math.max(1,Math.round(u.w*u.h/(multiple?1430000:1230000))));
  while(anchors.length<count){
    let pick,score=-1;
    for(const p of candidates){
      const gap=Math.min(...anchors.map(a=>Math.hypot(a.x-p.x,a.z-p.z)));
      if(gap<665)continue;
      const rank=rand()*.48+Math.min(gap,1420)/1420;
      if(rank>score){score=rank;pick=p;}
    }
    if(!pick)break;
    const {x,z,alongX}=pick;
    anchors.push({x,z,alongX});
  }
  return anchors;
}

// Assign one basket per unit before adding extras on large layouts.
export function gardenLayout(panels){
  const green=panels.filter(p=>p.unit.family==='GR');
  const lists=green.map(p=>planterAnchors(p,green.length>2));
  const layout=new Map(),placed=[];
  for(let i=0;lists.some(list=>i<list.length)&&placed.length<16;i++){
    for(const [j,list] of lists.entries()){
      const point=list[i];
      if(!point||placed.some(p=>Math.hypot(p.x-point.x,p.z-point.z)<605))continue;
      if(!layout.has(green[j]))layout.set(green[j],[]);
      layout.get(green[j]).push(point);placed.push(point);
      if(placed.length>=16)break;
    }
  }
  return layout;
}

// Batch each basket into three reusable meshes (liner, hardware, foliage).
// Colour the leaves and darken the inside of the rim at the vertices.
function surface(withUV=false){
  const points=[],tints=[],indices=[],uv=[];
  function vertex(p,c,value=1,u=0,v=0){
    if(withUV)uv.push(u,v);
    tints.push(c.r*value,c.g*value,c.b*value);
    return points.push(p.x,p.y,p.z)/3-1;
  }
  function quad(a,b,c,d){indices.push(a,b,d,d,b,c);}
  function join(a,b){
    for(let j=1;j<a.length;j++)quad(a[j-1],a[j],b[j],b[j-1]);
  }
  function lathe(profile,colour,n=48){
    let prev;
    for(const [r,h,tone] of profile){
      const row=[];
      for(let i=0;i<=n;i++){
        const a=i*tau/n;
        row.push(vertex(polar(a,r,h),colour,tone));
      }
      if(prev)join(prev,row);
      prev=row;
    }
  }
  function tube(path,r,colour,n=5,normal){
    let prev;
    const side=path.at(-1).clone().sub(path[0]);
    const axis=normal??(Math.abs(side.z)>Math.abs(side.x)+Math.abs(side.y)?vector(1,0,0):vector(0,0,1));
    path.forEach((p,i)=>{
      const dir=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize();
      const u=dir.clone().cross(axis).normalize(),v=dir.clone().cross(u);
      const row=[];
      for(let k=0;k<=n;k++){
        const a=k*tau/n;
        row.push(vertex(p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a)),colour));
      }
      if(prev)join(prev,row);
      prev=row;
    });
  }
  function build(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    if(withUV)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    return geo;
  }
  return {vertex,join,lathe,tube,build};
}
// Rounded coir liner with a rolled lip and a recessed nursery pot. The
// rim is the local origin. All dimensions here are illustrative, in mm.
const bowl=t=>[148*Math.sin(t),-142*Math.cos(t)];
const riseFor=seed=>[355,432,388][seed%3];
const circle=(n,point)=>Array.from({length:n+1},(_,i)=>point(tau*i/n));
export function basket(moving=false){
  const g=surface(),white=new T.Color('#fffaf1');
  const profile=Array.from({length:17},(_,i)=>[...bowl(i*Math.PI/32),.79+.21*i/16]);
  profile.push([147,4,1.07],[143,7,1.14],[138,6,1],[134,2,.8],[129,-23,.5],[115,-40,.32]);
  g.lathe(profile,white,moving?24:64);
  const geo=g.build(),pos=geo.attributes.position,uv=[];
  // Map a disc over the bowl, preserving fibres across the underside.
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot(x,z);
    const t=Math.atan2(r,-pos.getY(i));
    const scale=r>0 ? .29*t/r : 0;
    uv.push(.5+x*scale,.5+z*scale);
  }
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return geo;
}

function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function coir(){
  const rand=random(175);
  return texture(512,(ctx,n)=>{
    ctx.fillStyle='#926039';ctx.fillRect(0,0,n,n);
    for(const [color,count] of [['#3f241a',9000],['#da9951',6500],['#ffdc96',2300]]){
      ctx.strokeStyle=color;ctx.globalAlpha=.48;
      for(let i=0;i<count;i++){
        const x=n*rand(),y=n*rand(),a=rand()*tau,len=5+30*rand();
        const u=Math.cos(a)*len,v=Math.sin(a)*len,k=rand()-.5;
        ctx.lineWidth=.45+rand()*1.3;
        ctx.beginPath();ctx.moveTo(x,y);
        ctx.quadraticCurveTo(x+u*.5-v*k,y+v*.5+u*k,x+u,y+v);ctx.stroke();
      }
    }
  });
}

// Wire cradle, three chains with alternating link planes, and a hook
// perpendicular to the crossbar. The whole assembly rotates with that bar.
export function hanger(seed,moving=false){
  const g=surface(),rise=riseFor(seed),metal=new T.Color('#37352e'),up=vector(0,1,0);
  for(let j=0;j<12;j++){
    const a=tau*j/12;
    const rib=Array.from({length:13},(_,i)=>{
      const [r,y]=bowl(.21+(Math.PI/2-.21)*i/12);
      return polar(a,r*1.012,y*1.012);
    });
    g.tube(rib,2.4,metal,5,polar(a+Math.PI/2,1,0));
  }
  for(const t of [.21,.65,1.11,Math.PI/2]){
    const [r,y]=bowl(t);
    g.tube(circle(moving?24:48,a=>polar(a,r*1.016,y*1.016)),t>1.5?3.8:2.4,metal,5,up);
  }
  const hub=vector(0,rise-28,0);
  for(let j=0;j<3;j++){
    const a=j*tau/3,start=polar(a,150,0),dir=hub.clone().sub(start),len=dir.length();
    // At walking distance individual 4 mm links are subpixel.
    if(moving){g.tube([start,hub],3,metal,5);continue;}
    const count=Math.round(len/26),step=len/count;
    dir.normalize();
    const cross=polar(a+Math.PI/2,1,0),other=dir.clone().cross(cross);
    for(let i=0;i<count;i++){
      const mid=start.clone().addScaledVector(dir,(i+.5)*step),side=i%2?cross:other;
      g.tube(circle(8,t=>mid.clone().addScaledVector(dir,step*.62*Math.cos(t))
        .addScaledVector(side,6*Math.sin(t))),1.95,metal,4,i%2?other:cross);
    }
  }
  g.tube(circle(18,a=>vector(0,rise+11*Math.cos(a),11*Math.sin(a))),3,metal,6,vector(1,0,0));
  g.tube([hub,vector(0,rise-10,0)],4,metal);
  return g.build();
}

// A shared, locally painted leaf surface. Texture coordinates follow each
// blade as it folds, including on the underside seen from the floor.
function veins(){
  const rand=random(612);
  return texture(128,(ctx,n)=>{
    const fill=ctx.createLinearGradient(0,0,n,0);
    for(const [i,c] of [[0,'#cdcfad'],[.44,'#f7f7da'],[.55,'#fffffb'],[1,'#d7dcca']])fill.addColorStop(i,c);
    ctx.fillStyle=fill;ctx.fillRect(0,0,n,n);
    for(let i=0;i<130;i++){
      ctx.fillStyle='rgba(255,255,190,.33)';
      ctx.beginPath();ctx.ellipse(rand()*n,rand()*n,rand()*2,rand()*6,rand(),0,tau);ctx.fill();
    }
    for(const sign of [-1,1])for(let i=0;i<8;i++){
      const y=17+i*15+rand()*4;
      ctx.beginPath();ctx.moveTo(64,y);ctx.quadraticCurveTo(64+sign*39,y-5,64+sign*62,y-28);
      ctx.strokeStyle='#97aa8066';ctx.lineWidth=2.4;ctx.stroke();
      ctx.strokeStyle='#ffffdb';ctx.lineWidth=1.1;ctx.stroke();
    }
    ctx.fillStyle='#ffffc0';ctx.fillRect(63,0,2,n);
    ctx.fillStyle='#ffffff';ctx.fillRect(0,n-5,5,5);
  });
}
export function hangingGarden(seed,moving=false){
  const g=surface(true);
  const rand=random(seed+184);
  const greens=['#37672c','#55953b','#88ad36','#417931','#74973e','#b5cb49'].map(c=>new T.Color(c));
  const stem=new T.Color('#597d34');
  g.lathe([[0,-18,1],[119,-18,1]],new T.Color('#372418'));
  g.lathe([[116,-38,.6],[122,-12,.8],[122,-7,1],[114,-7,1],[114,-20,.5]],new T.Color('#372f26'));
  const stations=moving?[0,.14,.43,.77,1]:[0,.055,.14,.26,.43,.61,.77,.91,1];
  const ribs=moving?[-1,0,1]:[-1,-.44,0,.44,1];
  // Fold each blade along the midrib and bend its tip under gravity.
  function blade(root,a,length,pitch,tone){
    const colour=greens[Math.floor(rand()*greens.length)];
    const width=length*(.35+.11*rand()),curl=rand()*.16,roll=(rand()-.5)*1.65;
    const u=polar(a,1,0),v=polar(a+Math.PI/2,1,0);
    const across=vector(-Math.cos(a)*Math.sin(pitch),Math.cos(pitch),-Math.sin(a)*Math.sin(pitch));
    let prev;
    for(const t of stations){
      const mid=root.clone().addScaledVector(u,length*(Math.cos(pitch)*t+curl*t*t));
      mid.y+=length*(t*Math.sin(pitch)+.14*Math.sin(Math.PI*t)-.27*t*t);
      const half=width*Math.pow(Math.sin(Math.PI*t),.59)*(1.4-.92*t);
      const twist=roll*(.55+t),cs=Math.cos(twist),sn=Math.sin(twist);
      const row=ribs.map(k=>{
        const fold=.22*Math.abs(k)+.09*k*k;
        const p=mid.clone().addScaledVector(v,half*(k*cs-fold*sn))
          .addScaledVector(across,half*(k*sn+fold*cs));
        // Round the two lobes either side of the petiole.
        p.addScaledVector(u,-half*.43*Math.sin(Math.PI*Math.abs(k))*Math.max(0,1-4*t));
        return g.vertex(p,colour,(k===0?1.3:k<0?.92:1.08)*tone*(.74+.52*t),(1+k)*.5,t);
      });
      if(prev)g.join(prev,row);
      prev=row;
    }
  }
  for(let i=0;i<37;i++){
    const a=i*2.39996+rand()*.38,t=i/37;
    const base=polar(a,17+t*85,-18),root=polar(a,40+t*91,24+rand()*42+(1-t)*58);
    g.tube([base,root],1.8,stem);
    blade(root,a+rand()*.75-.375,82+rand()*62,1.17-t*1.36,.86+rand()*.36);
  }
  for(let j=0;j<4;j++){
    const a=tau*j/4+seed*.6+rand()*.7,extent=j===0?350+seed*105+rand()*74:100+rand()*195;
    const vine=[polar(a,86,-18),polar(a,125,38)];
    for(let i=0;i<=9;i++){
      const t=i/9,dir=a+.32*Math.sin(5*t+j);
      const p=polar(dir,166+38*Math.sin(Math.PI*t)-12*t,22-t*extent);
      vine.push(p);
      blade(p,dir+(i%2?1:-1)*(.56+rand()*.65),98-t*36+rand()*18,-.39-rand()*.62,.93+rand()*.28);
    }
    g.tube(vine,1.75,stem);
  }
  return g.build();
}
export function addPlanter(draw,parent,anchor,rodHeight,seed){
  const g=new T.Group();parent.add(g);
  const plant=draw.map('garden-'+seed,()=>hangingGarden(seed));
  const rise=riseFor(seed);
  g.position.set(anchor.x,rodHeight-rise,anchor.z);g.rotation.y=anchor.alongX?0:Math.PI/2;
  // Double-sided leaves. The compact local Three bundle omits DoubleSide (2).
  const foliage=draw.map('leaf-material',()=>new T.MeshStandardMaterial({
    map:draw.map('veins',veins),side:2,vertexColors:true,roughness:.57
  }));
  const wire=draw.map('basket-wire',()=>new T.MeshStandardMaterial({
    side:2,vertexColors:true,roughness:.62,metalness:.28
  }));
  const liner=draw.map('coir',coir);
  const pot=draw.map('basket-material',()=>new T.MeshStandardMaterial({
    map:liner,side:2,vertexColors:true,roughness:.97
  }));
  // Build lighter meshes once per seed, only when the camera moves.
  draw.mesh(g,plant,foliage).userData.motion=()=>draw.map('moving-leaf-'+seed,()=>hangingGarden(seed,true));
  draw.mesh(g,draw.map('chain-'+seed,()=>hanger(seed)),wire).userData.motion=()=>draw.map('moving-wire-'+seed,()=>hanger(seed,true));
  draw.mesh(g,draw.map('liner',basket),pot).userData.motion=()=>draw.map('moving-liner',()=>basket(true));
  g.userData.planter=pot;
  g.userData.coir=liner;
  return g;
}

export function setPlanterFinish(g,finish){
  g.visible=finish!=='none';
  if(!g.visible)return;
  const material=g.userData.planter,liner=finish==='coir';
  const map=liner?g.userData.coir:null;
  if(material.map!==map){material.map=map;material.needsUpdate=true;}
  material.color.set(liner?'#ffffff':finish==='clay'?'#c9764d':'#f6ecd9');
  material.roughness=liner ? .97 : .61;
}
