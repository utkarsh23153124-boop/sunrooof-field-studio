import {gunzipSync} from 'node:zlib';
const origin='https://wbigfnfbsicctulpjawt.supabase.co';
const apikey='sb_publishable_-TaoJsZtS-pgxjn3I69-vQ_iCKFl3NR';
export function reject(status,message){throw Object.assign(Error(message),{httpCode:status});}
export async function admin(req){
  const authorization=req.headers.authorization;
  if(!/^Bearer [^\s]+$/.test(authorization||''))reject(401);
  const options={headers:{apikey,authorization},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)};
  const user=await fetch(origin+'/auth/v1/user',options);
  if(!user.ok)reject(user.status>=500?503:401);
  const {id,email,email_confirmed_at}=await user.json();
  if(!id||!email||!email_confirmed_at)reject(403);
  // Auth has verified this exact bearer token. Never accept client-supplied
  // role/assurance headers. RLS also checks live staff and session status.
  let claims;
  try{claims=JSON.parse(Buffer.from(authorization.split('.')[1],'base64url').toString());}
  catch{reject(401);}
  if(claims?.sub!==id||claims.aal!=='aal2'||!claims.session_id)reject(403);
  const read=async(table,params)=>{
    const response=await fetch(origin+'/rest/v1/'+table+'?'+new URLSearchParams(params),options);
    if(!response.ok)reject(503);
    return response.json();
  };
  const [profile]=await read('field_staff',{select:'email,role,enabled',email:'eq.'+email.toLowerCase()});
  if(!profile?.enabled||profile.role!=='admin'||profile.email!==email.toLowerCase())reject(403);
  return {id,read};
}
export function rates(){
  if(!process.env.FIELD_PRE_BOOK)reject(503);
  return gunzipSync(Buffer.from(process.env.FIELD_PRE_BOOK,'base64'));
}
