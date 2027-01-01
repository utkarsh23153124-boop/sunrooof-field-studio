import {observeResponse} from '../server/monitor.js';
import {get,put} from '@vercel/blob';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {admin,rates,reject} from '../server/access.js';
import {calculateOffer,verifyBook} from '../quotation.js';
import {configure,quotationCountries} from '../quotation/country-pricing.js';
import {savedLayout,planTitle} from '../quote-rooms.js';
import * as engine from '../planner/src/engine.js';
import {validateHandoff} from '../planner/src/post-handoff.js';

const catalog=JSON.parse(readFileSync(new URL('../planner/data/catalog.json',import.meta.url)));
const rules=JSON.parse(readFileSync(new URL('../planner/data/rules.json',import.meta.url)));
const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
const path=id=>'offers/'+id+'.json';
const string=(s,n)=>{
  if(typeof s!=='string'||s.length>n)reject(400);
  return s.trim();
};
export function proposalImage(name,image,panorama,daylight){
  const jpeg=(data,limit)=>typeof data==='string'&&data.length<=limit&&data.startsWith('data:image/jpeg;base64,/9j/')&&
    /^[a-zA-Z0-9+/]+=*$/.test(data.slice(23));
  if(!jpeg(image,1500000))reject(400,'Check the plan image.');
  const result={name,after:image};
  if(panorama!==undefined){
    if(!jpeg(panorama,720000))reject(400,'Check the 360° view.');
    result.panorama=panorama;
  }
  if(daylight!==undefined){
    const {frames,index,open}=daylight??{};
    if(!Array.isArray(frames)||![8,16].includes(frames.length)||!Number.isInteger(index)||index<0||index>3||
      typeof open!=='boolean'||open&&frames.length!==16||!frames.every(f=>jpeg(f,960000/frames.length)))
      reject(400,'Check the daylight preview.');
    result.daylight={frames,index,open};
  }
  return result;
}
export async function snapshot(body,account){
  const {rooms,remotes}=body;
  if(!Array.isArray(rooms)||!rooms.length||rooms.length>30||!Array.isArray(remotes)||remotes.length>20)reject(400);
  const ids=rooms.map(r=>r?.sync?.id);
  if(!ids.every(uuid)||new Set(ids).size!==ids.length)reject(400);
  const client={};
  for(const [key,len] of Object.entries({name:80,mobile:28,email:100,address:180,city:60,zone:60,number:50,country:8,mode:10,tax:10,discount:32,freight:32}))
    client[key]=string(body.client?.[key]??'',len);
  client.date=new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
  if(!client.name||!['amount','percent','final'].includes(client.mode)||
    !['included',client.country==='IN'?'off':'actual'].includes(client.tax))reject(400);
  const book=await verifyBook(rates().toString());
  configure(book);
  if(!quotationCountries.some(c=>c.code===client.country))reject(400);
  const images=[],layouts=[];
  // Read through the caller's account. No service or database admin key is used.
  for(let i=0;i<rooms.length;i+=4){
    const rows=await account.read('field_rooms',{select:'id,revision,mutation,document',id:'in.('+ids.slice(i,i+4).join(',')+')'});
    for(const {name,floor,image,panorama,daylight,sync} of rooms.slice(i,i+4)){
      const r=rows.find(v=>v.id===sync.id);
      if(!r||sync.pending||r.revision!==sync.revision||r.mutation!==sync.mutation)
        reject(409,'A drawing changed. Sync and preview the quotation again.');
      if(!string(name,100))reject(400,'Check the room name.');
      let groups;
      try{({groups}=savedLayout(r.document,{catalog,rules,engine,validateHandoff}));}
      catch{reject(409,'Check the saved layout in '+name+' and preview again.');}
      layouts.push({groups,name,floor:string(floor,32)});
      images.push(proposalImage(planTitle([floor,name].filter(Boolean).join(' · '),groups),image,panorama,daylight));
    }
  }
  let offer;
  try{offer=calculateOffer(book,client,layouts,catalog,remotes);}catch{reject(400,'Check the prices and quantities.');}
  if(!isDeepStrictEqual(JSON.parse(JSON.stringify(offer.q)),body.expected))
    reject(409,'Prices or quantities changed. Preview the quotation again.');
  const result={client,images,...offer};
  if(Buffer.byteLength(JSON.stringify(result))>4200000)reject(400,'Select fewer rooms or remove a 3D preview.');
  return result;
}
export function endpoint(store={get,put},authenticate=admin,build=snapshot){
  return async function proposals(req,res){
    observeResponse('proposals',res);
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const send=(code,v)=>res.status(code).end(JSON.stringify(v));
    try{
      const read=req.method==='GET';
      if(!read&&req.method!=='POST')reject(405);
      const account=read?null:await authenticate(req);
      if(!read&&!account.id)reject(403);
      const {action,id:old,version:prev}=read?{}:req.body||{};
      if(!read&&!['create','update','disable','info'].includes(action))reject(400);
      const id=read?req.query.id:action==='create'?randomUUID():old;
      if(!uuid(id))reject(400);
      const options={access:'private',addRandomSuffix:false,contentType:'application/json'};
      let version=1;
      if(action!=='create'){
        const file=await store.get(path(id),{access:'private',useCache:false});
        if(!file)reject(404);
        const record=await new Response(file.stream).json();
        if(!record.offer)reject(410,'This link has been disabled.');
        if(read)return send(200,record.offer);
        if(record.owner!==account.id)reject(403);
        if(action==='info')return send(200,{id,version:record.version,date:record.offer.client.date,name:record.offer.client.name});
        if(record.version!==prev||!file.blob.etag)reject(409,'The link changed. Check the latest version.');
        options.ifMatch=file.blob.etag;version=prev+1;
      }
      const offer=action==='disable'?null:await build(req.body,account);
      await store.put(path(id),JSON.stringify({version,owner:account.id,offer}),options);
      send(200,{id,version});
    }catch(e){
      const code=e.httpCode||(e.name==='BlobPreconditionFailedError'?409:503);
      send(code,{error:e.httpCode&&e.message||undefined});
    }
  };
}
export default endpoint();
