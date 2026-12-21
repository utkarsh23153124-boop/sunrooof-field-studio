// Keep combinatorial catalogue search off the drawing thread. This worker
// receives a plain geometry snapshot, never a storage key or client file.
import {previewLayouts} from './placement.js';
self.onmessage=async({data:{frame,catalog,rules,config,engineUrl}})=>{
  try{
    if(new URL(engineUrl).origin!==self.location.origin)throw Error('Use the local planner engine.');
    const engine=await import(engineUrl);
    self.postMessage({result:previewLayouts(frame,catalog,rules,engine,config)});
  }catch(error){self.postMessage({error:error.message});}
};
