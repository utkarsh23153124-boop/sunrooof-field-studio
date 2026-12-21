// Run locally against the authorised PRE checkout. Never write the price file into the public tree.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [pre,dest]=process.argv.slice(2);
if(!pre||!dest||resolve(dest).startsWith(resolve(import.meta.dirname)+sep))throw Error('Provide a PRE checkout and private destination outside Field Studio.');
const preModule=name=>import(pathToFileURL(resolve(pre,'src',name+'.js')));
const {gccPricebook:gcc}=await preModule('gcc-pricebook');
const {indiaConsoleRate,installationCharge}=await preModule('country-pricing');
const master=JSON.parse(readFileSync(resolve(pre,'data/september-2026.json')));
delete master.source;
const data=JSON.stringify({master,gcc:{...gcc,source:undefined},small:[1,2,3].map(indiaConsoleRate),
  freight:installationCharge('IN',14),step:installationCharge('IN',15)-installationCharge('IN',14)});
const digest=createHash('sha256').update(data).digest('hex');
writeFileSync(dest,data,{mode:0o600});
writeFileSync(resolve(import.meta.dirname,'quotation/revision.js'),"export const revision='"+digest+"';\n");
