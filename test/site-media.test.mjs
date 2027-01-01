import test from 'node:test';
import assert from 'node:assert/strict';
import {targets,checklist,prepareFile,videoContainer} from '../site-media.js';
import {upload,download,partSize,maxBytes,mediaReader} from '../media-store.js';
import {wallsFor} from '../model.js';
import {rectangleWalls} from '../curves.js';

const walls=wallsFor(rectangleWalls(6000,5000));
const plan=objects=>targets({walls,objects,slab:3200});
const beam=(uid,gap=500)=>({uid,type:'feature',kind:'Beam',wall:0,span:6000,width:300,run:0,gap,side:1,drop:250});
test('photos follow the actual object, not the displayed number',()=>{
  const a=beam('a'),b=beam('b',2300),door={...beam('c'),kind:'Door',span:1000,height:2200};
  const items=plan([door,a,b]);
  assert.deepEqual(items.map(i=>i.label),['Beam 1','Beam 2','Door 1']);
  const rows=[{target:items[0].key,kind:'photo',fingerprint:items[0].fingerprint},
    {target:items[1].key,kind:'audio',fingerprint:items[1].fingerprint},{kind:'video',target:'room',fingerprint:'video:frame-v1'}];
  assert.equal(checklist(items,rows).missing[0].key,'object:b');
  assert.equal(checklist(items,rows).video,true);
  assert.equal(checklist(plan([b]),rows).done,0);
  assert.equal(checklist(plan([b,a]),rows).done,1);
  assert.equal(checklist(plan([beam('a',340)]),rows).done,0);
  assert.equal(checklist(plan([{...a,drop:290}]),rows).done,0);
});
test('invalid and oversize files are rejected before storing',async()=>{
  await assert.rejects(prepareFile(new Blob([])));
  await assert.rejects(prepareFile({size:maxBytes+1,type:'video/mp4'}));
  await assert.rejects(prepareFile(new Blob(['<svg/>'],{type:'image/svg+xml'})));
  assert.equal((await prepareFile(new Blob(['raw'],{type:'audio/webm;codecs=opus'}))).kind,'audio');
});
test('interrupted video resumes, never publishes partial media, verifies bytes and recovers a lost receipt',async()=>{
  const blob=new Blob([new Uint8Array(partSize),'end'],{type:'video/mp4'});
  const item={id:'file',room_id:'room',owner:'owner',bytes:blob.size,blob,mime:blob.type};
  let published,stop=true;
  const data=new Map(),writes=[];
  const remote={
    async put(key,part){
      writes.push(key);
      if(data.has(key))throw Object.assign(Error('duplicate'),{statusCode:409});
      data.set(key,part);
      if(stop&&key.endsWith('/1'))throw Error('lost connection');
    },
    async get(key){return data.get(key);},
    async publish(row){
      if(published)throw Object.assign(Error('duplicate'),{code:'23505'});
      published={...row,created_by:'owner'};
    },
    async find(){return published;}
  };
  const progress=async hashes=>{item.hashes=hashes;};
  await assert.rejects(upload(item,remote,progress),/lost connection/);
  assert.equal(published,undefined);
  assert.equal(item.hashes.length,1);
  stop=false;
  await upload(item,remote,progress);
  assert.deepEqual(writes,['room/owner/file/0','room/owner/file/1','room/owner/file/1']);
  assert.ok(!('blob' in published)&&!('owner' in published));
  assert.deepEqual(await upload(item,remote,progress),published);
  const downloaded=await download(published,remote);
  assert.equal(downloaded.size,blob.size);
  assert.equal(await downloaded.slice(partSize).text(),'end');
  data.set('room/owner/file/1',new Blob(['bad']));
  await assert.rejects(download(published,remote),/Incomplete/);
});
test('text notes publish without creating a storage object',async()=>{
  const result=await upload({owner:'surveyor',note:'Closer to wall',bytes:0},{publish:async()=>{}});
  assert.deepEqual(result.hashes,[]);
});

test('late cloud lists cannot hide, duplicate or re-queue a completed upload',async()=>{
  const receipt={id:'photo',room_id:'a',created_by:'one',captured_at:'2026-12-29'};
  for(const response of [[],[receipt],null]){
    let queue=[{...receipt,owner:'one',blob:new Blob(['photo'])}];
    const reader=mediaReader('one',async()=>{
      queue=[];
      reader.sent({...receipt,id:'other-room',room_id:'b'});
      reader.sent({...receipt,id:'other-user',created_by:'two'});
      reader.sent(receipt);
      if(!response)throw Error('offline');
      return response;
    },async()=>queue);
    const updates=[];
    await reader.read('a',(...args)=>updates.push(args));
    assert.equal(updates[0][0][0].owner,'one');
    assert.deepEqual(updates[1],[[receipt],false,!response]);
  }
});
test('concurrent gallery and checklist reads share only overlapping receipts',async()=>{
  const list=Promise.withResolvers();
  const reader=mediaReader('one',()=>list.promise,async()=>[]);
  const seen=[];
  const read=()=>reader.read('a',(items,checking)=>{if(!checking)seen.push(items.length);});
  const both=[read(),read()];
  reader.sent({id:'note',room_id:'a',created_by:'one',captured_at:'2026-12-29'});
  list.resolve([]);
  await Promise.all(both);
  await read();
  assert.deepEqual(seen,[1,1,0]);
});
test('incomplete video containers fail before reaching storage or the browser player',async()=>{
  for(const type of ['video/mp4','video/quicktime','video/webm']){
    await assert.rejects(prepareFile(new Blob(['bad'],{type})),/Incomplete/);
  }
  const box=(name,length,extended=false)=>{
    const bytes=Buffer.alloc(extended?17:9);
    bytes.writeUInt32BE(extended?1:length);bytes.write(name,4);
    if(extended)bytes.writeUInt32BE(length,12);
    return bytes;
  };
  const movie=box('moov',9);
  const mp4=(...parts)=>new Blob(parts,{type:'video/mp4'});
  for(const length of [0,9])assert.equal(await videoContainer(mp4(movie,box('mdat',length))),true);
  assert.equal(await videoContainer(mp4(movie,box('mdat',17,true))),true);
  for(const bad of [mp4(movie),mp4(movie,box('mdat',10)),mp4(movie,box('mdat',18,true)),
    mp4(movie,box('mdat',9),'tail'),mp4(box('moov',2),box('mdat',9))]){
    assert.equal(await videoContainer(bad),false);
  }
});
test('an unreadable recording cannot complete the room, a replacement can',()=>{
  const clip={id:'old',target:'room',kind:'video'};
  const failed=new Map([['old',false]]);
  assert.equal(checklist([],[clip],failed).video,false);
  assert.equal(checklist([],[clip,{...clip,id:'new',fingerprint:'video:frame-v1'}],failed).video,true);
});

test('legacy video metadata needs a playback check before it completes the room',()=>{
  const files=[{kind:'video',id:'old',target:'room',fingerprint:''}];
  assert.equal(checklist([],files).video,false);
  assert.equal(checklist([],files).unverified,true);
  assert.equal(checklist([],files,new Map([['old',true]])).video,true);
});

test('incomplete queued media cannot be acknowledged or published',async()=>{
  const item={id:'file',room_id:'room',owner:'owner',kind:'photo',bytes:6,blob:new Blob(['abc'])};
  let writes=0;
  const remote={put:async()=>writes++,publish:async()=>writes++};
  for(const bytes of [6,2,-1,0,NaN,maxBytes+1]){
    await assert.rejects(upload({...item,bytes},remote),/Incomplete/);
  }
  assert.equal(writes,0);
});
test('a duplicate note receipt must match the note and its site object',async()=>{
  const note={id:'note',room_id:'room',owner:'owner',bytes:0,kind:'note',note:'Beam on W1',target:'B1'};
  const receipt={...note,created_by:note.owner,hashes:[]};
  const remote={publish:async()=>{throw Object.assign(Error('duplicate'),{code:'23505'});},
    find:async()=>receipt};
  assert.equal((await upload(note,remote)).note,note.note);
  for(const change of [{note:'Beam on W3'},{target:'B2'},{kind:'photo'}])
    await assert.rejects(upload({...note,...change},remote));
});
