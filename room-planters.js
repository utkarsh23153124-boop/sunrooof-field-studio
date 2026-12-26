// Decorative hanging planters for the Green client view only. Work in the
// same local coordinates as the GR grille, before the room rotation.
import * as T from './vendor/three/three.js';

const tau=2*Math.PI;
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const polar=(a,r,h)=>vector(Math.cos(a)*r,h,Math.sin(a)*r);

// Pick actual crossbars, including on rotated and legacy catalogue sizes.
// Reserve the centre of large panels for an unobstructed view of the light.
export function planterAnchors(panel,multiple=false){
  const {unit:u,lines}=panel;
  if(u.family!=='GR'||!lines?.length)return [];
  const anchors=[],wide=u.w>=u.h;
  const count=!multiple&&Math.max(u.w,u.h)>2000?2:1;
  const bars=lines.map(({from:[x,z],to:[a,b]})=>({x:(x+a)/2,z:(z+b)/2,alongX:x!==a}))
    .filter(p=>Math.min(p.x-u.x,u.x+u.w-p.x,p.z-u.y,u.y+u.h-p.z)>=207);
  for(let i=0;i<count;i++){
    const end=multiple ? .47 : count===1 ? .34 : i ? .77 : .23;
    const side=multiple ? .48 : i ? .68 : .32;
    const score=p=>Math.hypot(p.x-u.x-u.w*(wide?end:side),p.z-u.y-u.h*(wide?side:end));
    const pick=bars.reduce((best,p)=>!best||score(p)<score(best)?p:best,null);
    if(pick&&anchors.every(a=>Math.hypot(a.x-pick.x,a.z-pick.z)>810))anchors.push(pick);
  }
  return anchors;
}

// Two draw calls per planter. Use vertex colours for leaf veins, growth,
// occlusion beneath the canopy and the fine fluting on the ceramic.
function surface(){
  const points=[],tints=[],indices=[];
  function vertex(p,c,value=1){
    tints.push(c.r*value,c.g*value,c.b*value);
    return points.push(p.x,p.y,p.z)/3-1;
  }
  function quad(a,b,c,d){indices.push(a,b,d,d,b,c);}
  function join(a,b){
    for(let j=1;j<a.length;j++)quad(a[j-1],a[j],b[j],b[j-1]);
  }
  function lathe(profile,colour,flute=0){
    const n=flute?108:40;
    let prev;
    for(const [r,h,tone] of profile){
      const row=[];
      for(let i=0;i<=n;i++){
        const a=i*tau/n,rib=flute*Math.cos(27*a);
        row.push(vertex(polar(a,r+rib,h),colour,tone*(1+rib*.08)));
      }
      if(prev)join(prev,row);
      prev=row;
    }
  }
  function tube(path,r,colour,n=5){
    let prev;
    const side=path.at(-1).clone().sub(path[0]);
    const axis=Math.abs(side.z)>Math.abs(side.x)+Math.abs(side.y)?vector(1,0,0):vector(0,0,1);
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
    geo.setIndex(indices);geo.computeVertexNormals();
    return geo;
  }
  return {vertex,join,lathe,tube,build};
}
export function ceramic(){
  const g=surface(),white=new T.Color('#fffdf5');
  g.lathe([[0,-145,.6],[62,-145,.66],[73,-142,.88],[81,-132,.97],[90,-103,1],
    [100,-20,1],[100,-10,.91],[98,-4,.84],[93,-4,.68],[91,-26,.52]],white,1.25);
  g.lathe([[98,-13,.86],[103,-10,1],[103,-2,1],[101,1,1.12],[92,1,1],[91,-16,.62]],white);
  return g.build();
}

const wireLength=seed=>seed%2?358:310;
export function hangingGarden(seed){
  const g=surface();
  let state=seed+184;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const greens=['#246044','#448042','#7ba443','#357444','#659d52','#9abb55'].map(c=>new T.Color(c));
  const bronze=new T.Color('#8d6835'),stem=new T.Color('#50733a');
  const rise=wireLength(seed);
  g.lathe([[0,-10,1],[94,-10,1]],new T.Color('#3b3020'));
  g.lathe([[97,-15,.56],[102,-14,1],[102,-9,1],[98,-8,1.2]],bronze);
  // Three suspension wires meet at the loop around the actual grille rod.
  for(let j=0;j<3;j++){
    const a=j*tau/3+.4;
    g.tube([polar(a,101,-11),vector(0,rise-26,0)],3.35,bronze,7);
  }
  const hook=Array.from({length:25},(_,i)=>vector(0,rise+13*Math.cos(tau*i/24),13*Math.sin(tau*i/24)));
  g.tube(hook,2.8,bronze,7);
  g.tube([vector(0,rise-31,0),vector(0,rise-11,0)],4,bronze);
  // Fold each blade along the midrib and bend its tip under gravity.
  function blade(root,a,length,pitch,tone){
    const colour=greens[Math.floor(rand()*greens.length)];
    const width=length*(.29+.12*rand()),curl=rand()*.2;
    const u=polar(a,1,0),v=polar(a+Math.PI/2,1,0);
    const across=vector(-Math.cos(a)*Math.sin(pitch),Math.cos(pitch),-Math.sin(a)*Math.sin(pitch));
    let prev;
    for(const t of [0,.15,.36,.57,.8,1]){
      const mid=root.clone().addScaledVector(u,length*(Math.cos(pitch)*t+curl*t*t));
      mid.y+=length*(t*Math.sin(pitch)+.21*Math.sin(Math.PI*t)-.32*t*t);
      const half=width*Math.pow(Math.sin(Math.PI*t),.73)*(1.2-.48*t);
      const row=[-1,-.44,0,.44,1].map(k=>{
        const p=mid.clone().addScaledVector(v,half*k).addScaledVector(across,half*(.38*Math.abs(k)+.14*k));
        return g.vertex(p,colour,(k===0?1.38:k<0?.86:1.06)*tone*(.62+.56*t));
      });
      if(prev)g.join(prev,row);
      prev=row;
    }
  }
  for(let i=0;i<37;i++){
    const a=i*2.39996+rand()*.38,t=i/37;
    const base=polar(a,17+t*65,-10),root=polar(a,28+t*70,10+rand()*32+(1-t)*46);
    g.tube([base,root],1.8,stem);
    blade(root,a+rand()*.75-.375,65+rand()*48,1.17-t*1.62,.86+rand()*.36);
  }
  for(let j=0;j<7;j++){
    const a=tau*j/7+seed*.6,extent=115+rand()*142+(j===0?100:0);
    const vine=[polar(a,61,-9),polar(a,88,29)];
    for(let i=0;i<=9;i++){
      const t=i/9,dir=a+.18*Math.sin(5*t+j);
      const p=polar(dir,112+23*Math.sin(Math.PI*t)+9*t,14-t*extent);
      vine.push(p);
      blade(p,dir+(i%2?1:-1)*(.56+rand()*.65),79-t*30+rand()*14,-.39-rand()*.62,.93+rand()*.28);
    }
    g.tube(vine,1.75,stem);
  }
  return g.build();
}
export function addPlanter(draw,parent,anchor,rodHeight,seed){
  const g=new T.Group();parent.add(g);
  const plant=draw.map('garden-'+seed,()=>hangingGarden(seed));
  const rise=wireLength(seed);
  g.position.set(anchor.x,rodHeight-rise,anchor.z);g.rotation.y=anchor.alongX?0:Math.PI/2;
  // Double-sided leaves. The compact local Three bundle omits DoubleSide (2).
  const foliage=draw.map('leaf-material',()=>new T.MeshStandardMaterial({
    side:2,vertexColors:true,roughness:.66
  }));
  const pot=draw.map('ceramic-material',()=>new T.MeshStandardMaterial({
    color:'#f6ecd9',side:2,vertexColors:true,roughness:.56
  }));
  draw.mesh(g,plant,foliage);
  draw.mesh(g,draw.map('pot',ceramic),pot);
  g.visible=false;
  g.userData.planter=pot;
  return g;
}
