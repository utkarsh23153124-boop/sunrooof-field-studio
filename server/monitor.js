// Record a single completion per request. Never log URLs, headers or payloads.
export function observeResponse(route,res,emit=line=>console.info(line)){
  if(!res.once)return;
  const start=performance.now();
  let recorded=false;
  function finish(aborted){
    if(recorded)return;
    recorded=true;
    try{
      emit(JSON.stringify({event:'api_response',route,status:aborted?null:res.statusCode,
        aborted,ms:Math.max(0,Math.round(performance.now()-start))}));
    }catch{/* A log transport failure must not change the HTTP response. */}
  }
  res.once('finish',()=>finish(false));
  res.once('close',()=>finish(!res.writableFinished));
}
