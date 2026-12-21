// Publish only Field Studio and the geometry subset of the planner.
// The private quotation endpoint runs separately. No price book or client files here.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {createHash} from 'node:crypto';
const read=file=>readFileSync(file,'utf8');
const worker=read('offline-worker.js');
const shell=JSON.parse(worker.match(/const assets\s*=\s*(\[.*?\])/s)[1].replaceAll("'",'"'));
const planner=['data/catalog.json','data/rules.json','vendor/pdf-lib/pdf-lib.esm.min.js',
  ...['engine','obstacle-tools','area-rotation','panel-geometry','planner-interactions','post-handoff','manual-room'].map(n=>'src/'+n+'.js')
].map(p=>'planner/'+p);
const html=read('index.html').replace('<html lang="en">','<html lang="en" data-planner-root="/planner/" data-geometry-only>');
if(!html.includes('data-geometry-only')||/"(price|prices|cost|rates)"\s*:/i.test(read('planner/data/catalog.json')))
  throw Error('Check planner assets before publishing.');
const hash=createHash('sha256').update(html).update(worker);
for(const file of [...shell,...planner,'quote.html','client-quote.js','planner/vendor/pdf-lib/LICENSE']){
  if(file==='index.html')continue;
  mkdirSync(dirname('dist/'+file),{recursive:true});
  copyFileSync(file,'dist/'+file);
  hash.update(file).update(readFileSync(file));
}
const config={revision:hash.digest('hex'),assets:planner.map(p=>'/'+p)};
writeFileSync('dist/index.html',html);
writeFileSync('dist/offline-worker.js','self.fieldPlanner = '+JSON.stringify(config)+';\n'+worker);
