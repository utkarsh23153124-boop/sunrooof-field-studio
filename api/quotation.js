// Server only. Price files are never part of the static app or service worker.
import {gunzipSync} from 'node:zlib';
const origin='https://wbigfnfbsicctulpjawt.supabase.co';
const apikey='sb_publishable_-TaoJsZtS-pgxjn3I69-vQ_iCKFl3NR';
export default async function quotation(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vary','Authorization');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  const reject=code=>res.status(code).end('{}');
  if(req.method!=='GET')return reject(405);
  const authorization=req.headers.authorization;
  if(!/^Bearer [^\s]+$/.test(authorization||''))return reject(401);
  try{
    const options={headers:{apikey,authorization},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(9000)};
    const user=await fetch(origin+'/auth/v1/user',options);
    if(!user.ok)return reject(user.status>=500?503:401);
    const {email,email_confirmed_at}=await user.json();
    if(!email||!email_confirmed_at)return reject(403);
    const params=new URLSearchParams({select:'email,role,enabled',email:'eq.'+email.toLowerCase()});
    const response=await fetch(origin+'/rest/v1/field_staff?'+params,options);
    if(!response.ok)return reject(503);
    const [profile]=await response.json();
    if(!profile?.enabled||profile.role!=='admin'||profile.email!==email.toLowerCase())return reject(403);
    if(!process.env.FIELD_PRE_BOOK)return reject(503);
    res.status(200).end(gunzipSync(Buffer.from(process.env.FIELD_PRE_BOOK,'base64')));
  }catch{return reject(503);}
};
