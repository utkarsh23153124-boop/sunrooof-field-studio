// Illustrative lighting scenes. No geographic or device schedule is inferred.
export const hours=[
  ['morning','9 AM','☀'],['day','3 PM','☀'],['sunset','6 PM','◒'],['night','9 PM','☾']
];
export function timeStrip(change,initial=1,tr=s=>s){
  const row=document.createElement('div');
  row.className='day-strip';
  row.setAttribute('role','group');
  row.setAttribute('aria-label',tr('Daylight preview'));
  const make=(label,click)=>{
    const button=document.createElement('button');
    button.type='button';button.textContent=label;button.onclick=click;row.append(button);
    return button;
  };
  let timer,index=initial;
  const buttons=hours.map(([key,label,sun],i)=>{
    const b=make(label,()=>select(i));
    b.dataset.time=key;
    const icon=document.createElement('span');
    icon.textContent=sun;icon.setAttribute('aria-hidden','true');b.prepend(icon);
    return b;
  });
  function mark(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    play.textContent=timer?'Ⅱ '+tr('Pause'):'▶ '+tr('Play');
    play.setAttribute('aria-pressed',String(!!timer));
  }
  function pause(){clearInterval(timer);timer=null;mark();}
  function select(i,auto=false){
    if(!auto)pause();
    index=i;mark();change(i);
  }
  const play=make('',()=>{
    if(timer)return pause();
    timer=setInterval(()=>select((index+1)%hours.length,true),2600);
    select(0,true);
  });
  mark();
  document.addEventListener('visibilitychange',pause);
  return {row,select,pause,dispose(){
    pause();document.removeEventListener('visibilitychange',pause);row.remove();
  }};
}
