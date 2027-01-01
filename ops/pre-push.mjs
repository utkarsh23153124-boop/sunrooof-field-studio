// Test exactly the outgoing branch tips. Local edits never mask missing files.
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

const commits=new Set();
for(const line of readFileSync(0,'utf8').trim().split('\n')){
  if(!line)continue;
  const [,oid,ref]=line.split(' ');
  if(!ref?.startsWith('refs/heads/')||/^0+$/.test(oid))continue;
  if(!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(oid))throw Error('Invalid Git branch tip.');
  commits.add(oid);
}
const env={...process.env,npm_config_offline:'true'};
if(env.FIELD_BACKUP_ROOT)env.FIELD_BACKUP_ROOT=resolve(env.FIELD_BACKUP_ROOT);
for(const name of Object.keys(env)){
  if(/^(GIT_|SUPABASE_|VERCEL_|BLOB_|FIELD_SERVICE)/.test(name))delete env[name];
}
for(const oid of commits){
  const dir=mkdtempSync(join(tmpdir(),'survey-check-'));
  try{
    console.log('Checking outgoing commit locally',oid.slice(0,12));
    const tar=join(dir,'source.tar');
    execFileSync('git',['archive','--format=tar','--output='+tar,oid]);
    execFileSync('tar',['-xf',tar,'-C',dir]);
    const major=JSON.parse(readFileSync(join(dir,'package.json'),'utf8')).engines?.node;
    if(major!==process.versions.node.split('.')[0]+'.x')throw Error('Use the Node major specified in package.json.');
    const run=(args,cwd=dir)=>execFileSync('npm',args,{cwd,env,stdio:'inherit'});
    for(const root of [dir,join(dir,'ops')]){
      run(['ci','--offline','--include=dev','--ignore-scripts','--no-audit','--no-fund'],root);
    }
    run(['run','check:push']);
  }catch(error){
    console.error('Push stopped. Fix the local check and retry.',error.message);
    process.exitCode=1;
    break;
  }finally{rmSync(dir,{recursive:true,force:true});}
}
