import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkMatches,siteIdentity} from '../field-flow.js';
import {wallPointLabel,viewPose} from '../plan-view.js';
import {purposes} from '../kitchen.js';
import {proposalTerm} from '../quotation.js';
import {quotationDocument} from '../quotation/quotation-document.js';
import {layoutPdf} from '../post-pdf.js';
import {geometry} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {lessons} from '../measurement-lessons.js';

const oldBrand=/sunro+f|सनरूफ|field studio/i;
test('blocking checks stay in the appropriate field filter and section',()=>{
  for(const [field,filter] of [['position','placement'],['offset','placement'],['approximate','estimates'],['drop','measurements']]){
    const item={field,blocking:true};
    for(const f of ['',filter,'blocking','W2'])assert.ok(checkMatches(item,f,'W2'));
    assert.ok(!checkMatches(item,'W3','W2'));
    assert.ok(!checkMatches({field},'blocking'));
    assert.ok(!checkMatches(item,filter==='placement'?'measurements':'placement'));
  }
});
test('site and floor identify similar rooms without changing user text',()=>{
  assert.equal(siteIdentity({},'Floor'),'');
  assert.equal(siteIdentity({siteClient:'A',site:'East',siteFloor:'0'},'Floor'),'A · East · Floor 0');
  assert.equal(siteIdentity({siteFloor:'मंज़िल २'},'मंज़िल'),'मंज़िल २');
  assert.equal(siteIdentity({siteFloor:'Ground floor'},'Floor'),'Ground floor');
});
test('the installable shell and both sets of guide scripts are neutral, keeping old room modes',()=>{
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual(Object.keys(purposes).sort(),['both','kitchen','sunroof']);
  assert.doesNotMatch([read('index.html'),read('quote.html'),JSON.stringify(manifest),...Object.values(purposes),
    ...Object.values(lessons).flatMap(row=>row.slice(1,3))].join('\n'),oldBrand);
  for(const {src} of manifest.icons)assert.ok(read('offline-worker.js').includes("'"+src+"'"));
  assert.doesNotMatch(read('offline-worker.js'),/brand\/(wordmark|proposal)\.png/);
});
test('adjacent EPT tags avoid existing labels across rotations and windings',()=>{
  for(const rotation of [0,90,180,270])for(const winding of [-1,1])for(const scale of [.06,.15,1]){
    const pose=viewPose(rotation,true,false),boxes=[];
    for(const [x,code] of [[0,'WI-2'],[18,'DR-3'],[19,'SW-4']]){
      const at=Object.freeze({x,y:0});
      const label=wallPointLabel(at,0,winding,code,scale,pose,boxes);
      assert.ok(label.y*winding>0);
      assert.equal(label.count,0);
      boxes.push(label.box);
    }
  }
});
test('quotation keeps client, product, price, terms and proposed plan with no company artwork',()=>{
  const q={items:[{product:'Classical White',unitPrice:1000,quantity:1,amount:1000}],gross:1000,courtesy:{amount:0},
    afterCourtesy:1000,beforeTax:1000,freight:0,tax:180,total:1180,consoles:1,remotes:1};
  const html=quotationDocument({name:'A & B'},q,{terms:['Test term'],scope:[],steps:[]},[{name:'Hall',after:'plan.png'}]);
  for(const token of ['A &amp; B','Classical White','1,180','Test term','plan.png'])assert.ok(html.includes(token));
  assert.doesNotMatch(html,oldBrand);
  assert.equal(html.match(/<img /g).length,1);
});
test('ceiling plan PDF opens with neutral metadata and the measured room name',async()=>{
  const lib=await import('../planner/vendor/pdf-lib/pdf-lib.esm.min.js');
  const room=geometry(rectangleWalls(4600,3500),[],3000);
  const scene={...room,title:'Hall',slab:3000,review:['Draft · Hall'],portions:[{unit:{code:'CL',finish:'WH',w:1200,h:1200},gaps:[]}]};
  const bytes=await layoutPdf(lib,scene,p=>'M '+p.points.map(v=>v.x+' '+v.y).join(' L '));
  const doc=await lib.PDFDocument.load(bytes);
  assert.ok(doc.getPageCount()>0);
  assert.match(doc.getTitle(),/^Hall/);
  assert.doesNotMatch(doc.getTitle(),oldBrand);
});

test('new boilerplate changes the references without touching banking or monetary terms',()=>{
  const clauses=['For Sunrooof ceilings, work around the sunrooof structure area',
    "The SUNROOOF doesn't come as standard with a remote",
    'Installation of SUNROOOF at the site. SUNROOOF will not arrange these items on their own',
    'Delay wherein Sunrooof is not responsible. 0.5% per week.'];
  const copy=clauses.map(proposalTerm);
  assert.doesNotMatch(copy.join(' '),oldBrand);
  assert.match(copy[3],/0\.5% per week/);
  assert.deepEqual(copy.map(proposalTerm),copy);
  const payee='SUNROOOF LIGHTING L.L.C';
  assert.equal(proposalTerm(payee),payee);
});
