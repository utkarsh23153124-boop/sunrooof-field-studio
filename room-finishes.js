// Local CC0 samples with procedural fallbacks. Keep these decorative maps out of survey geometry.
import * as T from './vendor/three/three.js';

import {samples} from './room-samples.js';
function sample(name){
  const map=new T.CanvasTexture(samples.get(name));
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
export function linen(){
  if(!samples.has('rough_linen'))return null;
  const map=sample('rough_linen');
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1.5,5);
  return map;
}
export function veneer(){
  if(!samples.has('white_oak_veneer')){
    const map=timber();map.center.set(.5,.5);map.rotation=Math.PI/2;return map;
  }
  return sample('white_oak_veneer');
}

export function texture(n,paint){
  const c=document.createElement('canvas');c.width=c.height=n;
  paint(c.getContext('2d'),n);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
function noise(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function grain(ctx,n,strength){
  const rand=noise(115),data=ctx.getImageData(0,0,n,n);
  for(let i=0;i<data.data.length;i+=4){
    const d=(rand()-.5)*strength;
    for(let j=0;j<3;j++)data.data[i+j]+=d;
  }
  ctx.putImageData(data,0,0);
}
function wash(ctx,x,y,w,h,from,to){
  const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,from);g.addColorStop(1,to);
  ctx.fillStyle=g;ctx.fillRect(x,y,w||ctx.canvas.width,h||ctx.canvas.height);
}
// Vary the grain within each board. All cameras see the same grain and seams.
export function timber(planks=false){
  if(planks&&samples.has('oak_wood_planks')){
    const paint=(ctx,n)=>{
      ctx.save();
      ctx.filter='saturate(44%) brightness(104%)';
      ctx.drawImage(samples.get('oak_wood_planks'),0,0,n,n);
      ctx.restore();
      ctx.fillStyle='#e0d8ce42';ctx.fillRect(0,0,n,n);
    };
    const map=texture(512,paint);
    map.userData.refine=()=>{
      const c=document.createElement('canvas');
      c.width=c.height=1024;paint(c.getContext('2d'),1024);
      return c;
    };
    map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1/1200,1/1200);return map;
  }
  if(!planks&&samples.has('white_oak_veneer')){
    return texture(512,(ctx,n)=>{
      ctx.fillStyle='#f2e3d3';ctx.fillRect(0,0,n,n);
      ctx.globalAlpha=.4;ctx.drawImage(samples.get('white_oak_veneer'),0,0,n,n);
    });
  }
  const n=planks?1024:512,random=noise(849),rows=planks?12:1;
  const map=texture(n,(c,n)=>{
    c.fillStyle='#826c53';c.fillRect(0,0,n,n);
    for(let j=0;j<rows;j++){
      const h=n/rows,y=j*h,L=planks?n*.66:n;
      for(let x=planks?-random()*L:0;x<n;x+=L){
        const tone=Math.round(random()*18);
        c.save();c.beginPath();c.rect(x,y,L-(planks?.86:0),h-(planks?.9:0));c.clip();
        c.fillStyle=planks?'rgb('+(196+tone)+','+(165+tone)+','+(126+tone)+')':'#e9d6bf';
        c.fillRect(x,y,L,h);
        const wave=random()*5+2,scale=70+random()*80;
        for(let k=0;k<h*2;k++){
          const v=random()*h,off=random()*5;
          c.beginPath();
          for(let a=0;a<=L+8;a+=8)c.lineTo(x+a,y+v+wave*Math.sin(a/scale+v*.03)+Math.sin(a*.04+off)*.65);
          c.strokeStyle=random()>.46?'#592e1015':'#fffddf22';c.lineWidth=random()*1.4;c.stroke();
        }
        c.restore();
      }
    }
    grain(c,n,planks?13:9);
  });
  if(planks){map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1/2450,1/2450);map.anisotropy=4;}
  return map;
}
export function plasterMap(){
  return texture(512,(c,n)=>{
    c.fillStyle='#fffcf8';c.fillRect(0,0,n,n);
    if(samples.has('white_plaster_02')){
      c.globalAlpha=.105;
      c.fillStyle=c.createPattern(samples.get('white_plaster_02'),'repeat');c.fillRect(0,0,n,n);
      c.globalAlpha=1;
    }
    wash(c,0,0,0,n,'#87654108','#6c584527');
    for(const s of [0,n]){
      const sign=s?-1:1;
      wash(c,s,0,sign*95,0,'#62483022','#62483000');
      wash(c,s,0,sign*16,0,'#56362028','#56362000');
      wash(c,0,s,0,sign*66,'#5a45251d','#5a452500');
      wash(c,0,s,0,sign*12,'#5a452535','#5a452500');
    }
    grain(c,n,5);
  });
}
// Share a single equirectangular landscape across the entire room.
export function windowMap(){
  if(samples.has('sunny_vondelpark')){
    const source=samples.get('sunny_vondelpark');
    const preview=document.createElement('canvas');
    preview.width=1024;preview.height=512;
    preview.getContext('2d').drawImage(source,0,0,preview.width,preview.height);
    const map=new T.CanvasTexture(preview);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    map.userData.refine=()=>source;
    map.wrapS=T.RepeatWrapping;map.userData.panorama=true;return map;
  }
  return texture(512,(c,n)=>{
    const rand=noise(7822),sky=c.createLinearGradient(0,0,0,n);
    for(const [t,color] of [[0,'#8dbde5'],[.48,'#e4f4fd'],[.7,'#fffdeb'],[1,'#d8dfcb']])
      sky.addColorStop(t,color);
    c.fillStyle=sky;c.fillRect(0,0,n,n);
    const canopy=document.createElement('canvas');
    canopy.width=canopy.height=n;
    const leaves=canopy.getContext('2d');
    for(let layer=0;layer<3;layer++){
      const palette=[['#b2cbc2','#d8e4d2','#edebc7'],['#84a690','#b4c485','#d7e49c'],['#466f65','#78944c','#bbce6f']][layer];
      const height=[.63,.8,.99][layer];
      for(let x=-45;x<n+50;x+=28){
        const y=n*(height+.07*Math.sin(x/70+layer*2)+.09*rand()-.19*(2*x/n-1)**4);
        leaves.fillStyle=palette[0];leaves.fillRect(x,y+16,30,n);
        for(let i=0;i<65;i++){
          const dx=(rand()-.5)*65,dy=(rand()-.5)*61;
          leaves.fillStyle=palette[Math.max(0,Math.min(2,Math.floor(2.4*rand()-dy/28)))];
          leaves.beginPath();leaves.arc(x+dx,y+dy,3+rand()*11,0,Math.PI*2);leaves.fill();
        }
      }
      c.filter='blur('+[10,7,4][layer]+'px)';
      c.drawImage(canopy,-5,-5,n+10,n+10);c.filter='none';
      leaves.clearRect(0,0,n,n);
    }
    const haze=c.createRadialGradient(190,278,6,190,278,305);
    haze.addColorStop(0,'#fffff7c4');haze.addColorStop(1,'#edf6ff2a');
    c.fillStyle=haze;c.fillRect(0,0,n,n);
    for(const edge of [0,n])wash(c,edge,0,edge?-14:14,0,'#21394352','#25394300');
    grain(c,n,3);
  });
}

// Tangential offset aims the illustrative sun towards the room, including
// when a window sits in a corner. The direction is independent of the camera.
export function daylightDirection(windows){
  const main=windows.reduce((a,b)=>!a||a.area<b.area?b:a,null);
  if(!main)return null;
  const {nx,nz,offset}=main;
  const slope=offset<0?.43:-.43;
  return new T.Vector3(nx-nz*slope,.84,nz+nx*slope).normalize();
}
// A luminous diffuser with a narrow warm reveal. The flutes run parallel
// to the long edge and are softened by mipmaps in distant views.
export function lightMap(mode,pattern){
  const map=texture(512,(c,n)=>{
    const sky=c.createRadialGradient(n*.36,n*.34,0,n*.48,n*.48,n*.74);
    const colours=mode==='off'?['#a6a6a1','#898b88','#616461']:
      mode==='golden'?['#fffef3','#ffe4b3','#ed9954']:['#fffffd','#ecf7ff','#a3cbea'];
    colours.forEach((colour,i)=>sky.addColorStop([0,.59,1][i],colour));
    c.fillStyle=sky;c.fillRect(0,0,n,n);
    if(mode!=='off'){
      // Diffusion is strongest down the middle of the opal pane.
      wash(c,0,0,0,n,mode==='day'?'#81b4ed33':'#f6994633','#ffffff00');
      // Soft opal scatter across the lit face with a warmer trailing edge.
      const bloom=c.createRadialGradient(.36*n,.63*n,0,.36*n,.63*n,.52*n);
      bloom.addColorStop(0,'#fffef5b0');bloom.addColorStop(1,'#fffef500');
      c.fillStyle=bloom;c.fillRect(0,0,n,n);
      grain(c,n,4);
    }
    if(pattern!=='plain'){
      c.save();
      if(pattern==='across')c.transform(0,1,1,0,0,0);
      for(let x=0;x<n;x+=8){
        c.fillStyle='#65514130';c.fillRect(x,0,2,n);
        c.fillStyle='#fff9eb99';c.fillRect(x+3,0,3,n);
      }
      c.restore();
    }
    for(const x of [0,n]){
      const edge=(x?-1:1)*48;
      wash(c,x,0,edge,0,mode==='day'?'#46688942':'#80573440','#80573400');
      wash(c,0,x,0,edge*.56,mode==='day'?'#46688942':'#80573440','#80573400');
    }
  });
  map.anisotropy=4;return map;
}
export function sillStone(){
  return samples.has('Marble001')?sample('Marble001'):null;
}
export function stone(type){
  const tile=type==='tile',name=tile?'interior_tiles':'Marble001';
  if(samples.has(name)){
    const map=sample(name),span=tile?1900:2150;
    map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1/span,1/span);return map;
  }
  const map=texture(1024,(c,n)=>{
    c.fillStyle=type==='tile'?'#ccc7bf':'#f0eee9';c.fillRect(0,0,n,n);
    const rand=noise(37);
    if(type==='marble')for(let i=0;i<21;i++){
      const v=rand()*n;
      for(let k=0;k<10;k++){
        c.strokeStyle=k?'#967e6910':'#86745e21';c.lineWidth=k?rand()*4:.9;
        let off=0;c.beginPath();
        for(let x=0;x<=n;x+=3){
          off+=(rand()-.5)*3;
          const y=v+off+Math.sin(x/129+i)*60+Math.sin(x/21+i)*9;
          c.lineTo(x,y);
        }
        c.stroke();
      }
    }
    grain(c,n,type==='tile'?16:8);
    c.lineWidth=3;c.strokeStyle='#908a81';c.strokeRect(0,0,n,n);
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1/1050,1/1050);return map;
}

// Use the actual room outline for the wall-to-ceiling contact shadows.
// ShapeGeometry UVs are in plan mm with the second axis negated.
export function ceilingMap(floor,panels,light=false){
  const xs=floor.map(p=>p.x),zs=floor.map(p=>p.y);
  const x0=Math.min(...xs),z0=Math.min(...zs);
  const span=Math.max(1,Math.max(...xs)-x0,Math.max(...zs)-z0);
  const map=texture(512,(ctx,n)=>{
    ctx.fillStyle=light?'#000000':'#fffefa';ctx.fillRect(0,0,n,n);
    const trace=pts=>{
      ctx.beginPath();
      for(const p of pts)ctx.lineTo((p.x-x0)*n/span,(p.y-z0)*n/span);
      ctx.closePath();
    };
    // Bake diffuse bounce into the holed ceiling itself. The halo follows
    // each real outline, without a second offset plane in the room.
    if(light){
      ctx.fillStyle='#fff';
      for(const blur of [Math.min(150,1050*n/span),Math.min(40,225*n/span)]){
        ctx.shadowColor=blur>40?'#ffffffcc':'#ffffff72';ctx.shadowBlur=blur;
        for(const {points} of panels){trace(points);ctx.fill();}
      }
      return;
    }
    // Soft reflected light at the rim, with a fine contact line at the wall.
    for(const {points} of panels){
      trace(points);
      ctx.shadowColor='#67473248';ctx.shadowBlur=18;
      ctx.fillStyle='#ffecd0';ctx.fill();
      ctx.shadowColor='#59422994';ctx.shadowBlur=4;ctx.fill();
    }
    trace(floor);
    // A slim stepped border follows the perimeter of the finished ceiling.
    ctx.lineJoin='round';
    for(const [width,color] of [[150,'#bba890'],[136,'#fffdf6'],[56,'#d7cabc'],[48,'#fffdf8']]){
      ctx.strokeStyle=color;ctx.lineWidth=width*n/span;ctx.shadowBlur=0;ctx.stroke();
    }
    ctx.shadowColor='#37241866';ctx.strokeStyle='#58463543';ctx.lineWidth=2;
    ctx.shadowBlur=22;ctx.stroke();ctx.shadowBlur=5;ctx.stroke();
    grain(ctx,n,4);
  });
  map.repeat.set(1/span,1/span);
  map.offset.set(-x0/span,1+z0/span);
  return map;
}

// Approximate broad light spill on the room finishes, in survey millimetres.
// This is a visual cue, never a lux calculation or a placement input.
// Only the room shell needs this shader. The catalogue and DXF stay untouched.
const MAX_SOURCES=8;
export function panelSources(design){
  if(!design)return [];
  const a=design.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return design.panels3d.map(({unit,drop})=>{
    const {x,y,w,h}=unit,cx=x+w/2,cz=y+h/2;
    return {
      pose:[design.origin.x+c*cx-s*cz,design.origin.y+s*cx+c*cz,c,s],
      size:new T.Vector3(w/2,h/2,design.top!=null?design.top-90:design.slab-drop)
    };
  }).sort((a,b)=>b.size.x*b.size.y-a.size.x*a.size.y).slice(0,MAX_SOURCES);
}

export function roomLight(){
  const uniforms={
    panelPose:{value:new Float32Array(MAX_SOURCES*4)},
    panelSize:{value:Array.from({length:MAX_SOURCES},()=>new T.Vector3())},
    panelCount:{value:0},panelTint:{value:new T.Color()},floorSheen:{value:0}
  };
  function bind(material,isFloor=false,finish){
    material.customProgramCacheKey=()=>isFloor?'studio-floor':'studio-wall';
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      if(finish){
        shader.uniforms.wallPattern=finish.map;
        shader.uniforms.patternScale=finish.scale;
        shader.fragmentShader='uniform sampler2D wallPattern; uniform float patternScale;\n'+
          shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            if(patternScale>0.0){
              vec3 point=cameraPosition-(vec4(vViewPosition,0.0)*viewMatrix).xyz;
              vec3 face=(vec4(normalize(vNormal),0.0)*viewMatrix).xyz;
              vec2 alongWall=vec2(dot(point.xz,vec2(face.z,-face.x)),point.y);
              diffuseColor.rgb*=texture2D(wallPattern,alongWall/patternScale).rgb;
            }
          `);
      }
      shader.fragmentShader=`
        uniform vec4 panelPose[${MAX_SOURCES}];
        uniform vec3 panelSize[${MAX_SOURCES}];
        uniform int panelCount;
        uniform vec3 panelTint;
        uniform float floorSheen;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(panelCount>0){
          vec3 pos=cameraPosition-(vec4(vViewPosition,0.0)*viewMatrix).xyz;
          vec3 N=(vec4(normal,0.0)*viewMatrix).xyz;
          float spill=0.0;
          float sheen=0.0;
          for(int i=0;i<${MAX_SOURCES};i++){
            if(i>=panelCount)break;
            vec4 p=panelPose[i];
            vec3 sz=panelSize[i];
            vec2 rel=pos.xz-p.xy;
            mat2 axes=mat2(p.z,-p.w,p.w,p.z);
            vec2 edge=max(abs(axes*rel)-sz.xy,vec2(0.0));
            float depth=sz.z-pos.y;
            float area=sz.x*sz.y;
            float falloff=area/(area+0.28*depth*depth+dot(edge,edge)+80000.0);
            float facing=smoothstep(-5.0,300.0,dot(N,vec3(-rel.x,depth,-rel.y)));
            spill+=falloff*falloff*facing*smoothstep(-210.0,535.0,depth);
            ${isFloor?`
            if(floorSheen>0.0 && N.y>0.8){
              vec2 mirror=rel+(pos.xz-cameraPosition.xz)*(depth/max(150.0,cameraPosition.y-pos.y));
              vec2 dist=abs(axes*mirror)-sz.xy;
              vec2 footprint=1.0-smoothstep(vec2(-460.0),vec2(460.0),dist);
              sheen+=footprint.x*footprint.y;
            }`:''}
          }
          outgoingLight+=panelTint*(diffuseColor.rgb*spill/(1.0+spill)+floorSheen*min(1.0,sheen));
        }
        #include <opaque_fragment>
      `);
    };
  }
  function update(sources,day,sheen,power=1){
    uniforms.panelCount.value=sources.length;
    uniforms.panelTint.value.set(day?'#d4ebff':'#ffbf78').multiplyScalar((day?.74:1.12)*power);
    uniforms.floorSheen.value=sheen;
    sources.forEach(({pose,size},i)=>{
      uniforms.panelPose.value.set(pose,i*4);uniforms.panelSize.value[i].copy(size);
    });
  }
  return {bind,update};
}

// Use wall-local metres for the finish so repeated motifs stay in register
// across the pieces above and below surveyed openings.
export function wallFinish(kind){
  const map=texture(512,(c,n)=>{
    c.fillStyle='#fff';c.fillRect(0,0,n,n);
    if(kind==='oak'){
      const random=noise(5621),oak=samples.get('white_oak_veneer');
      if(oak)c.drawImage(oak,0,0,n,n);
      for(let x=0;x<n;x+=64){
        c.globalAlpha=oak ? .22 : 1;
        c.fillStyle=random()>.5?'#b0825f':'#bd9674';c.fillRect(x,0,64,n);
        for(let j=0;j<160;j++){
          c.fillStyle=random()>.5?'#4d240c10':'#ffeace22';
          c.fillRect(x+random()*61,0,random()*2,n);
        }
        c.globalAlpha=1;wash(c,x,0,16,0,'#43200db5','#43200d00');
        c.fillStyle='#543521';c.fillRect(x,0,6,n);c.fillStyle='#f6d2a2';c.fillRect(x+61,0,3,n);
      }
    }else{
      c.fillStyle='#e7ddd0';c.fillRect(0,0,n,n);
      c.strokeStyle='#b6a689';c.lineWidth=2;
      for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
        const x=i*128,y=j*128;
        c.beginPath();c.moveTo(x,y-64);c.quadraticCurveTo(x,y,x+64,y);
        c.quadraticCurveTo(x,y,x,y+64);c.quadraticCurveTo(x,y,x-64,y);
        c.quadraticCurveTo(x,y,x,y-64);c.stroke();
      }
    }
    grain(c,n,9);
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}
