// Offline only. The root must contain snapshot folders named *.field-backup.
import {readFile,readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verify} from './maintenance.mjs';

export async function backupHealth(root,{maxHours=24,now=Date.now()}={}){
  if(!root)throw Error('Set FIELD_BACKUP_ROOT to your local backup directory.');
  if(!Number.isFinite(maxHours)||maxHours<=0)throw Error('Invalid backup age limit.');
  let newest,partial=-Infinity;
  for(const entry of await readdir(root,{withFileTypes:true})){
    if(!entry.isDirectory()||!entry.name.endsWith('.field-backup'))continue;
    const dir=join(root,entry.name);
    let raw;
    try{raw=await readFile(join(dir,'manifest.json'),'utf8');}
    catch(error){
      if(error.code!=='ENOENT')throw error;
      partial=Math.max(partial,(await stat(dir)).mtimeMs);
      continue;
    }
    const created=Date.parse(JSON.parse(raw).created);
    if(!Number.isFinite(created)||created>now)throw Error('Check the backup date and device clock.');
    if(!newest||created>newest.created)newest={dir,created};
  }
  if(!newest)throw Error('No completed backup found.');
  if(partial>=newest.created)throw Error('A newer backup is incomplete.');
  const age=now-newest.created;
  if(age>maxHours*3600000)throw Error('The latest backup is too old.');
  const counts=await verify(newest.dir);
  if(counts.reviews===null)throw Error('Review coverage is missing.');
  return {verified:1,ageMinutes:Math.floor(age/60000),...counts};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {FIELD_BACKUP_ROOT:root,FIELD_BACKUP_MAX_HOURS:limit}=process.env;
  if(!root&&process.argv.includes('--if-configured'))console.log('Local backup folder not configured. Only synthetic recovery is tested.');
  else try{console.log(JSON.stringify(await backupHealth(root,{maxHours:Number(limit??24)})));}
  catch(error){console.error('Backup check failed.',error.code??(error instanceof SyntaxError?'Invalid manifest or records.':error.message));process.exitCode=1;}
}
