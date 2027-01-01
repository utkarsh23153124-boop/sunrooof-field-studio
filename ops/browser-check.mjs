// Real built worker + real Chrome in a fresh profile. No survey or login data.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {rectangleWalls} from '../curves.js';

const executablePath=[process.env.CHROME_PATH,process.env.PUPPETEER_EXECUTABLE_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(file=>file&&existsSync(file));
if(!executablePath)throw Error('Set CHROME_PATH to a local Chrome or Chromium executable.');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const {headers}=JSON.parse(readFileSync(resolve(root,'../vercel.json'),'utf8')).headers[0];
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.m4a':'audio/mp4',
  '.webmanifest':'application/manifest+json','.json':'application/json','.png':'image/png','.svg':'image/svg+xml',
  '.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg'};
const server=createServer((req,res)=>{
  try{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    const path=resolve(root,name);
    if(!path.startsWith(resolve(root)+sep))throw Error();
    const contents=readFileSync(path);
    for(const {key,value} of headers)res.setHeader(key,value);
    res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');
    res.end(contents);
  }catch{res.writeHead(404);res.end();}
});
await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/';
let browser;
try{
  browser=await puppeteer.launch({executablePath,args:[
    '--disable-background-networking','--disable-sync','--no-first-run',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ]});
  const p=await browser.newPage(),errors=[];
  p.setDefaultTimeout(20000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:1360,height:800});
  const visible=selector=>p.waitForSelector(selector,{visible:true});
  const click=async selector=>{await visible(selector);await p.click(selector);};
  const value=selector=>p.$eval(selector,e=>e.value);
  const write=(selector,n)=>p.$eval(selector,(el,v)=>{
    el.focus();el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));
  },String(n));
  const key='sunrooof-field-v1';
  const saved=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).actions,key);
  const reload=async()=>{await p.reload();await p.waitForSelector('#board>g');};
  await p.goto(url);
  await p.waitForSelector('#board>g');
  const actions=[...rectangleWalls(4600,3500),
    {type:'survey',site:'Local check',siteClient:'Sample',siteFloor:'2',slab:3000,purpose:'kitchen'},
    {type:'feature',kind:'Column',wall:0,run:850,side:1,gap:500,span:300,width:152.4,roomLevel:'full',
      height:3000,clearanceMeasured:true,tapeUnits:{width:'m',length:'cm'}}];
  await p.evaluate((k,actions)=>localStorage.setItem(k,JSON.stringify({actions,history:[]})),key,actions);
  await reload();
  await p.waitForFunction(()=>navigator.serviceWorker.controller&&window.supabase?.createClient);
  assert.equal(await p.evaluate(async()=>{
    const api=window.supabase.createClient(location.origin,'local-placeholder',
      {auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
    const {data,error}=await api.auth.getSession();
    return !error&&data.session===null&&typeof api.from('field_rooms').select('id').maybeSingle==='function';
  }),true);
  const [x,y]=await p.$eval('#board>g',g=>{
    const pt=new DOMPoint(1000,576).matrixTransform(g.getScreenCTM());return [pt.x,pt.y];
  });
  await p.mouse.click(x,y);
  await visible('#tap_pWidth');
  assert.equal(await value('#tap_pWidth'),'0.1524');
  await write('#tap_pSpan','');
  assert.ok(await p.$eval('#saveOnPlan',el=>el.disabled||!el.checkVisibility()));
  await write('#tap_pSpan',35);
  await click('#saveOnPlan');
  await p.waitForSelector('#saveOnPlan',{hidden:true});
  await reload();
  const col=(await saved()).find(a=>a.kind==='Column');
  assert.deepEqual([col.width,col.span,col.gap],[152.4,350,500]);
  console.log('PASS offline shell, SDK, missing size, mixed units and save/reopen');

  await click('#eptOpen');
  await visible('#kType');
  await p.select('#kType','appliance');
  await write('#kName','Oven');await write('#kGap',425);
  await write('#kOffset',625);await write('#kWidth',200);await write('#kHeight',140);
  await click('#kSide [data-ref=right]');
  await click('#kVertical [data-ref=top]');
  assert.equal(await value('#kGap'),'3975');
  assert.equal(await value('#kOffset'),'2235');
  await click('#kSave');await click('#kClose');
  await reload();
  const point=(await saved()).find(f=>f.type==='survey').ept[0];
  assert.deepEqual([point.label,point.gap,point.offset,point.height],['Oven',3975,2235,140]);
  console.log('PASS kitchen wall, opposite corner and top reference');

  await p.setOfflineMode(true);
  await reload();
  assert.deepEqual((await saved()).find(a=>a.kind==='Column'),col);
  await click('#room3d');
  await visible('#roomStage canvas');
  await p.waitForFunction(()=>[...document.querySelectorAll('#viewItems option')].some(o=>o.textContent.includes('Column')));
  assert.ok(await p.$eval('#roomStage canvas',c=>c.width>0&&c.height>0&&!!c.getContext('webgl2')));
  // Walk and wall inspection run offline and must leave measurements untouched.
  const original=await saved();
  await p.select('#viewItems','w0');
  await visible('#wallReturn');
  assert.match(await p.$eval('#wallFitting0',b=>b.textContent),/Left 425 mm.*Floor 625 mm/);
  // The first box is flush with W1. Reach it directly on the 3D elevation.
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  const box=await (await p.$('#roomCanvas')).boundingBox();
  const scale=Math.max(4740/box.width,3110/Math.max(.64*box.height,box.height-116))*1.07;
  await p.mouse.click(box.x+box.width/2+(525-2300)/scale,box.y+box.height/2+(1500-695)/scale);
  await visible('#wallFitting0[aria-pressed=true]');
  await click('#wallFront');
  await visible('#wallFitting0[aria-pressed=false]');
  await click('#wallFitting0');
  await visible('#wallFitting0[aria-pressed=true]');
  await click('#wallReturn');
  await p.waitForSelector('#roomDetail',{hidden:true});
  await click('#orbitInside');
  await visible('#roomNavigator.walking');
  await click('#roomMapToggle');
  const [mx,my]=await p.$eval('#roomMiniMap',map=>{
    const target=new DOMPoint(2250,1600).matrixTransform(map.getScreenCTM());
    return [target.x,target.y];
  });
  await p.mouse.click(mx,my);
  await p.waitForFunction(()=>{
    const arrow=document.querySelector('#roomMiniMap g');
    const position=arrow.transform.baseVal.getItem(0).matrix;
    return !document.querySelector('#roomTrail').getAttribute('points')&&Math.hypot(position.e-2250,position.f-1600)<24;
  });
  await click('#roomMapToggle');
  await click('#roomMiniMap text[data-wall="1"]');
  await visible('#wallReturn');
  assert.equal(await value('#viewItems'),'w1');
  await click('#wallReturn');
  await visible('#roomNavigator.walking');
  assert.deepEqual(await saved(),original);
  assert.deepEqual(errors,[]);
  console.log('PASS offline reload, WebGL 3D, wall fittings, map travel and return');
}finally{
  try{await browser?.close();}finally{server.close();server.closeAllConnections();}
}
