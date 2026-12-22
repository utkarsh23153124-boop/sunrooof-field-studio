// Publish only Field Studio and the geometry subset of the planner.
// The private quotation endpoint runs separately. No price book or client files here.
import {lessons} from './measurement-lessons.js';
import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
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
// Ship the same complete offline voice pack on every deployment.
const clips=[];
for(const name of Object.keys(lessons))for(const lang of ['en','hi']){
  const path='voice/'+name+'-'+lang+'.m4a';
  if(!existsSync(path))throw new Error('Missing voice recording: '+path);
  // Never pair a revised measurement with an outdated spoken instruction.
  const transcript=path.slice(0,-4)+'.txt';
  if(!existsSync(transcript)||read(transcript)!==lessons[name][lang==='hi'?2:1])
    throw new Error('Regenerate the local voice guide for '+name+' ('+lang+') before building.');
  mkdirSync('dist/voice',{recursive:true});
  copyFileSync(path,'dist/'+path);
  hash.update(readFileSync(path));clips.push(path);
}
const config={clips,revision:hash.digest('hex'),assets:planner.map(p=>'/'+p)};
writeFileSync('dist/index.html',clips.length?html.replace('<html lang="en"', '<html lang="en" data-guide-audio'):html);
writeFileSync('dist/offline-worker.js','self.fieldPlanner = '+JSON.stringify(config)+';\n'+worker);
