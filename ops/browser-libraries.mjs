// Browser modules are shipped locally so a survey also works without coverage.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const file=name=>new URL(name,import.meta.url);
const source=name=>readFile(file('node_modules/'+name));
const version=async pkg=>JSON.parse(await source(pkg+'/package.json')).version;
const sdk=await version('@supabase/supabase-js');
const three=await version('three');
const sdkName='vendor/supabase/supabase-'+sdk+'.js';
const update=process.argv.includes('--write');
async function asset(name,bytes){
  const target=file('../'+name);
  if(update)await writeFile(target,bytes);
  else if(!(await readFile(target)).equals(Buffer.from(bytes)))throw Error('Library differs from the lockfile build: '+name);
}
const result=await build({
  stdin:{contents:await readFile(file('../vendor/three/exports.txt'),'utf8'),resolveDir:fileURLToPath(file('node_modules/three/build/'))},
  bundle:true,format:'esm',minify:true,write:false
});
await asset('vendor/three/three.js',result.outputFiles[0].contents);
await asset('vendor/three/LICENSE',await source('three/LICENSE'));
await asset(sdkName,await source('@supabase/supabase-js/dist/umd/supabase.js'));
await asset('vendor/supabase/LICENSE',await source('@supabase/supabase-js/LICENSE'));
for(const name of ['app.js','offline-worker.js','serve.py']){
  if(!(await readFile(file('../'+name),'utf8')).includes(sdkName))throw Error('Update the Supabase SDK path in '+name);
}
console.log('Browser libraries verified. Three.js '+three+', Supabase JS '+sdk);
