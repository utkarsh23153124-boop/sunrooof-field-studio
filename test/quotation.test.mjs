import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import handler from '../api/quotation.js';
import {verifyBook,quoteLines} from '../quotation.js';
import {configure} from '../quotation/country-pricing.js';
import {commercialQuote} from '../quotation/commercial.js';

test('quotation checks an enabled admin via the signed-in user and never caches the file',async()=>{
 const old=globalThis.fetch,key=process.env.FIELD_PRE_BOOK;
 try{
  process.env.FIELD_PRE_BOOK=gzipSync('{"fixture":1}').toString('base64');
  const email='test@example.invalid';
  const jwt=aal=>'test.'+Buffer.from(JSON.stringify({sub:'fixture',session_id:'session',aal})).toString('base64url')+'.fixture';
  for(const [token,role,enabled,code] of [[false,'admin',true,401],['aal2','designer',true,403],['aal2','admin',false,403],['aal1','admin',true,403],['aal2','admin',true,200]]){
    const headers={};
    globalThis.fetch=async url=>Response.json(url.includes('auth/v1')?{id:'fixture',email,email_confirmed_at:'yes'}:[{email,role,enabled}]);
    const res={setHeader:(k,v)=>headers[k]=v,status(n){this.code=n;return this},end(value){this.body=String(value)}};
    await handler({method:'GET',headers:{authorization:token?'Bearer '+jwt(token):''}},res);
    assert.equal(res.code,code);
    assert.equal(res.body,code===200?'{"fixture":1}':'{}');
    assert.match(headers['Cache-Control'],/no-store/);
  }
 }finally{
  globalThis.fetch=old;
  if(key===undefined)delete process.env.FIELD_PRE_BOOK;else process.env.FIELD_PRE_BOOK=key;
 }
});
test('reject changed price file',async()=>{await assert.rejects(verifyBook('{}'),/approved/)});
test('per-area rates, remote, freight and tax stay separate',()=>{
 const master={rates:{'Classical White':30,Remote:10}};
 configure({small:[60,45,45],freight:25,step:2,gcc:{countries:{}}});
 const u={family:'CL',finish:'WH',code:'X'},catalog={designs:[{code:'CL',sizes:[{code:'X',consoles:2}],colours:[{code:'WH'}]}]};
 const lines=quoteLines([[u],[u]],catalog,'Demo','2');
 const separate=commercialQuote([...lines,{kind:'remote',product:'Remote',quantity:1}],master.rates);
 assert.equal(separate.gross,190);assert.equal(separate.total,253.7);
 const combined=quoteLines([[u,u]],catalog,'Demo','2');
 assert.equal(commercialQuote(combined,master.rates).gross,120);
 assert.throws(()=>commercialQuote(combined,{}));
 assert.throws(()=>quoteLines([[{...u,finish:'bad'}]],catalog,'Demo','2'));
});
