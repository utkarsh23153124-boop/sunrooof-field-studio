// Optional offline voice pack for local tests on macOS. Only fixed instructions are spoken.
import {lessons} from './measurement-lessons.js';
import {execFileSync} from 'node:child_process';
import {mkdirSync,statSync,existsSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
// For the bilingual neural pack use the local environment with the Kokoro
// dependencies installed. Only the short AAC files go into the app.
import {resolve} from 'node:path';
const modelDir=process.env.FIELD_VOICE_MODEL_DIR&&resolve(process.env.FIELD_VOICE_MODEL_DIR);
process.chdir(import.meta.dirname);
if(modelDir){
  execFileSync(process.env.PYTHON||'python3',['render-local-voice.py',modelDir,...process.argv.slice(2)],{
    input:JSON.stringify(lessons),stdio:['pipe','inherit','inherit']
  });
  process.exit(0);
}
mkdirSync('voice',{recursive:true});
for(const [key,entry] of Object.entries(lessons)){
  for(const [lang,voice,index] of [['hi','Lekha',2],['en','Rishi',1]]){
    const file='voice/'+key+'-'+lang;
    if(existsSync(file+'.m4a')&&existsSync(file+'.txt')&&readFileSync(file+'.txt','utf8')===entry[index])continue;
    execFileSync('say',['-v',voice,'-r',lang==='hi'?'162':'165','-o',file+'.aiff',entry[index]]);
    if(statSync(file+'.aiff').size<12000)throw Error('Empty speech for '+file);
    execFileSync('afconvert',['-f','m4af','-d','aac','-b','40000',file+'.aiff',file+'.m4a']);
    unlinkSync(file+'.aiff');
    writeFileSync(file+'.txt',entry[index]);
  }
  console.log(key);
}
