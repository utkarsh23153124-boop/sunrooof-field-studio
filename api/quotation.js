import {observeResponse} from '../server/monitor.js';
import {admin,rates} from '../server/access.js';
export default async function quotation(req,res){
  observeResponse('quotation',res);
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vary','Authorization');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='GET')return res.status(405).end('{}');
  try{
    await admin(req);
    const file=rates();
    res.status(200).end(file);
  }catch(e){res.status(e.httpCode||503).end('{}');}
}
