// One per signed-in tab. No room contents, paths or account data leave this module.
export function syncHealth(now=()=>performance.now()){
  let queuedSince=null,conflicts=0,failed=0,saved=0,lastMs=null,retries=0,uploaded=0;
  const waiting=new Set();
  return {
    queue(pending){
      if(pending)queuedSince??=now();
      else queuedSince=null;
    },
    async save(send){
      const start=now();
      try{
        const result=await send();
        if(result)saved++;else conflicts++;
        return result;
      }catch(error){failed++;throw error;}
      finally{lastMs=Math.max(0,Math.round(now()-start));}
    },
    // Only failed file identifiers are held until their next attempt.
    file(id,state){
      if(state==='attempt'&&waiting.delete(id))retries++;
      if(state==='pending')waiting.add(id);
      if(state==='sent'){waiting.delete(id);uploaded++;}
    },
    report(){
      return {saved,failed,conflicts,retries,uploaded,lastMs,
        waitingSeconds:queuedSince===null?0:Math.max(0,Math.floor((now()-queuedSince)/1000))};
    }
  };
}

export function syncSummary(stats,hi){
  const {saved,failed,conflicts,retries,uploaded,lastMs,waitingSeconds}=stats;
  const last=lastMs===null?'—':lastMs+' ms';
  return (hi?[
    'कमरे सेव हुए '+saved,'कोशिशें विफल '+failed,'अलग कॉपी मिली '+conflicts,
    'पिछली कोशिश '+last,'कतार में काम '+waitingSeconds+' सेकंड से',
    'फ़ाइलें भेजीं '+uploaded,'दोबारा कोशिश '+retries
  ]:[
    'Room saves '+saved,'Failed attempts '+failed,'Conflicts '+conflicts,
    'Last attempt '+last,'Queue active '+waitingSeconds+' s',
    'Files sent '+uploaded,'Upload retries '+retries
  ]).join(' · ');
}
