// A single plane has eight degrees of freedom. Four corresponding corners
// register the measured ceiling bounds to a photo without editing the plan.
export function projection(points){
  for(let i=0;i<4;i++){
    const a=points[i],b=points[(i+1)%4],c=points[(i+2)%4];
    if(!((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>.0008))return null;
  }
  const [a,b,c,d]=points;
  const dx=a.x-b.x+c.x-d.x,dy=a.y-b.y+c.y-d.y;
  const det=(b.x-c.x)*(d.y-c.y)-(d.x-c.x)*(b.y-c.y);
  const g=(dx*(d.y-c.y)-dy*(d.x-c.x))/det,h=((b.x-c.x)*dy-(b.y-c.y)*dx)/det;
  return [b.x*(1+g)-a.x,d.x*(1+h)-a.x,a.x,b.y*(1+g)-a.y,d.y*(1+h)-a.y,a.y,g,h,1];
}
export function inverse([a,b,c,d,e,f,g,h,i]){
  return [e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d];
}
export function project(m,x,y){
  const z=m[6]*x+m[7]*y+m[8];
  return {x:(m[0]*x+m[1]*y+m[2])/z,y:(m[3]*x+m[4]*y+m[5])/z};
}

export function sitePhoto(file,stamp,tr){
  const dialog=document.createElement('dialog');dialog.className='site-photo';
  const add=(tag,label,parent=dialog)=>{
    const node=document.createElement(tag);node.textContent=tr(label);parent.append(node);return node;
  };
  const head=add('div','');head.className='studio-row';
  add('strong','Site photo',head);
  add('button','Close',head).onclick=()=>dialog.close();
  const hint=add('p','Drag the four dots to the ceiling corners. Use a photo showing the whole ceiling.');
  const pad=add('div','');pad.className='photo-pad';
  const canvas=add('canvas','',pad),ctx=canvas.getContext('2d');
  const row=add('div','');row.className='studio-row';
  const rotate=add('button','Rotate',row),reset=add('button','Reset',row),save=add('button','Save image',row);
  add('small','Local only · Visual estimate. Check the plan for measurements.');
  const img=new Image(),url=URL.createObjectURL(file);
  const ink=stamp.getContext('2d').getImageData(0,0,stamp.width,stamp.height).data;
  let turn=0,points,frame;
  function draw(full=false){
    frame=null;
    const scale=Math.min(1,(full?2048:900)/Math.max(img.naturalWidth,img.naturalHeight));
    const w=canvas.width=Math.max(1,Math.round(img.naturalWidth*scale)),h=canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.style.aspectRatio=w+'/'+h;
    pad.style.width='min(100%, '+(w/h*49)+'dvh)';
    ctx.drawImage(img,0,0,w,h);
    const output=ctx.getImageData(0,0,w,h),data=output.data;
    const m=inverse(projection(points.map((_,i)=>points[(i+turn)%4])));
    const xs=points.map(p=>p.x*w),ys=points.map(p=>p.y*h);
    const x0=Math.floor(Math.min(...xs)),x1=Math.ceil(Math.max(...xs)),y1=Math.ceil(Math.max(...ys));
    for(let y=Math.floor(Math.min(...ys));y<y1;y++)for(let x=x0;x<x1;x++){
      const p=project(m,(x+.5)/w,(y+.5)/h);
      if(!(p.x>=0&&p.x<1&&p.y>=0&&p.y<1))continue;
      const i=(Math.floor(p.y*stamp.height)*stamp.width+Math.floor(p.x*stamp.width))*4,a=ink[i+3]/255;
      if(!a)continue;
      for(let k=0;k<3;k++)data[(y*w+x)*4+k]=data[(y*w+x)*4+k]*(1-a)+ink[i+k]*a;
    }
    ctx.putImageData(output,0,0);
    if(full){
      ctx.fillStyle='#15382dcc';ctx.fillRect(0,h-32,w,32);
      ctx.fillStyle='white';ctx.font='14px system-ui';ctx.fillText('SUNROOOF   /   Photo preview · Indicative placement',10,h-11,w-20);
    }else{
      ctx.strokeStyle='#ffc940';ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.beginPath();
      points.forEach(p=>ctx.lineTo(p.x*w,p.y*h));ctx.closePath();ctx.stroke();
    }
    dots.forEach((b,i)=>{b.style.left=points[i].x*100+'%';b.style.top=points[i].y*100+'%';});
  }
  function move(i,x,y){
    const clamp=n=>Math.min(1,Math.max(0,n)),next=points.slice();
    next[i]={x:clamp(x),y:clamp(y)};
    if(!projection(next))return;
    points=next;
    if(!frame)frame=requestAnimationFrame(()=>draw());
  }
  const dots=[1,2,3,4].map((n,i)=>{
    const b=add('button',String(n),pad);
    b.onpointerdown=e=>b.setPointerCapture(e.pointerId);
    b.onpointermove=e=>{
      if(!b.hasPointerCapture(e.pointerId))return;
      const r=canvas.getBoundingClientRect();
      move(i,(e.clientX-r.x)/r.width,(e.clientY-r.y)/r.height);
    };
    b.onkeydown=e=>{
      const delta={ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1],ArrowLeft:[-1,0]}[e.key];
      if(delta){e.preventDefault();move(i,points[i].x+delta[0]*.004,points[i].y+delta[1]*.004);}
    };
    return b;
  });
  reset.onclick=()=>{turn=0;points=[{x:.19,y:.13},{x:.81,y:.13},{x:.93,y:.69},{x:.07,y:.69}];draw();};
  rotate.onclick=()=>{turn=(turn+1)%4;draw();};
  save.onclick=()=>{
    draw(true);const a=document.createElement('a');a.download='SUNROOOF-photo.jpg';a.href=canvas.toDataURL('image/jpeg',.94);a.click();draw();
  };
  row.hidden=pad.hidden=true;
  document.body.append(dialog);dialog.showModal();
  dialog.onclose=()=>{cancelAnimationFrame(frame);URL.revokeObjectURL(url);dialog.remove();canvas.width=stamp.width=1;};
  img.onload=()=>{
    if(!dialog.open)return;
    row.hidden=pad.hidden=false;reset.onclick();
  };
  img.onerror=()=>{hint.textContent=tr('Choose a JPG or PNG photo.');};
  img.src=url;
}
