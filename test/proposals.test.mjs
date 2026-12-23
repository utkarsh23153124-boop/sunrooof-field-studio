import test from 'node:test';
import assert from 'node:assert/strict';
import {endpoint,snapshot} from '../api/proposals.js';
import {calculateOffer} from '../quotation.js';
import {configure} from '../quotation/country-pricing.js';
import {savedLayout} from '../quote-rooms.js';

function fixture(){
  const db=new Map();
  const store={
    get:async(k,o)=>{
      assert.equal(o.access,'private');assert.equal(o.useCache,false);
      const item=db.get(k);return item?{stream:item.body,blob:{etag:item.etag}}:null;
    },
    put:async(k,body,o)=>{
      assert.equal(o.access,'private');
      assert.equal(o.addRandomSuffix,false);
      assert.equal(o.ifMatch,db.get(k)?.etag);
      db.set(k,{body,etag:String(JSON.parse(body).version)});
    }
  };
  const api=endpoint(store,async req=>({id:req.headers.authorization}),async body=>({client:{name:body.name}}));
  return async(method,body={},user='one')=>{
    const res={setHeader(k,v){if(k==='Cache-Control')assert.match(v,/no-store/)},
      status(n){this.code=n;return this;},end(s){this.data=JSON.parse(s)}};
    await api({method,body,query:body,headers:{authorization:user}},res);
    return res;
  };
}
test('published snapshot is read-only, private to the link, and can be updated or disabled only by its owner',async()=>{
  const call=fixture();
  assert.equal((await call('GET',{id:'bad'})).code,400);
  assert.equal((await call('POST',{action:'create'},null)).code,403);
  const created=await call('POST',{action:'create',name:'Demo'});
  const {id,version}=created.data;
  assert.equal(version,1);
  assert.deepEqual((await call('GET',{id},null)).data,{client:{name:'Demo'}});
  assert.equal((await call('POST',{action:'info',id},'other')).code,403);
  assert.equal((await call('POST',{action:'disable',id,version},'other')).code,403);
  assert.deepEqual((await call('POST',{action:'update',name:'Updated',id,version})).data,{id,version:2});
  assert.equal((await call('POST',{action:'update',id,version})).code,409);
  assert.equal((await call('GET',{id})).data.client.name,'Updated');
  assert.equal((await call('POST',{action:'disable',id,version:2})).code,200);
  assert.equal((await call('GET',{id})).code,410);
  assert.equal((await call('POST',{id,action:'update',version:3})).code,410);
});
test('invalid room references rejected before fetching customer plans',async()=>{
  const ref={sync:{id:'00000000-0000-4000-8000-000000000000'}};
  for(const rooms of [[],[{}],[ref,ref],Array(31).fill(ref)]){
    await assert.rejects(snapshot({rooms,remotes:[]},{}),{httpCode:400});
  }
  for(const post of [undefined,{cleared:true},{review:true},{pendingFit:true}]){
    assert.throws(()=>savedLayout({post},{}),/layout/);
  }
});
test('two rooms with the same product keep separate small-room rates and a single installation charge',()=>{
  const book={master:{rates:{'Classical White':30,Remote:10},steps:[],terms:[],scope:[]},small:[60,45,45],freight:25,step:2,gcc:{countries:{}}};
  configure(book);
  const groups=[[{family:'CL',finish:'WH',code:'X'}]];
  const catalog={designs:[{code:'CL',sizes:[{code:'X',consoles:2}],colours:[{code:'WH'}]}]};
  const rooms=[{name:'Hall',floor:'1',groups},{name:'Kitchen',floor:'2',groups}];
  const {q,master}=calculateOffer(book,{country:'IN',tax:'included',mode:'percent'},rooms,catalog,[['Remote',1]]);
  assert.deepEqual(q.items.map(i=>[i.area,i.floor,i.amount]),[['Hall','1',90],['Kitchen','2',90],['','',10]]);
  assert.equal(q.freight,25);assert.equal(q.total,253.7);assert.equal(master.rates,undefined);
  assert.throws(()=>calculateOffer(book,{country:'IN'},rooms,catalog,[['Remote',-1]]));
});
