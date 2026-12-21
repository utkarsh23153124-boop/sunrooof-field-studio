// PRE rules with rates supplied only by a verified in-memory price file.
let gccPricebook,book;
export let countryPriceVersion,quotationCountries;
export function configure(data){
 book=data;gccPricebook=data.gcc;
 countryPriceVersion=gccPricebook.version;
quotationCountries=[{code:'IN',name:'India',currency:'INR'},...Object.entries(gccPricebook.countries).map(([code,p])=>({code,name:p.name,currency:p.currency}))];
}
export function countryProfile(country){
 if(country===undefined||country===null||country===''||country==='IN')return null;
 const profile=Object.hasOwn(gccPricebook.countries,country)?gccPricebook.countries[country]:null;
 if(!profile)throw new Error('Choose a supported quotation country.');
 return profile;
}
export function countryDefaults(country){const p=countryProfile(country);return p?{country,currency:p.currency,taxLabel:'VAT and duty',taxPercent:5,taxMode:'actual'}:{country:'IN',currency:'INR',taxLabel:'GST',taxPercent:18};}
// Each quotation console line is one marked area/room, not the project total.
export function indiaConsoleRate(quantity){return book.small[quantity-1]??null;}
export function countryUnitPrice(pricing,rates,product,line={}){
 const p=countryProfile(pricing.country);
 if(p)return p.rates[product];
 if(pricing.currency!=='INR')return undefined;
 const smallArea=line.kind!=='remote'&&/^(Classical|Modern|Fluted Minimalist) /.test(product)?indiaConsoleRate(line.quantity):null;
 return smallArea??rates[product];
}
export function installationCharge(country,consoles){
 const p=countryProfile(country);
 if(!p)return book.freight+Math.max(0,consoles-14)*book.step;
 // Minimum first slab also applies below 8 consoles, explicitly confirmed by owner.
 return Math.round((consoles<=40?p.installation[0]:consoles<=60?p.installation[1]:consoles<=80?p.installation[2]:consoles<=100?p.installation[3]:consoles*p.over100PerConsole)*100)/100;
}
export function quotationChargeLabel(q){return countryProfile(q.country)?'Installation & handling':'Freight, installation & handling';}
export function quotationNotices(q){
 if(!countryProfile(q.country))return [];
 return [['Freight','As per actuals'],...(q.taxMode==='actual'||q.taxLabel==='VAT and duty'?[]:[['Duty','Client’s scope']]),...(!q.gst&&q.taxMode!=='actual'?[[q.taxLabel||'VAT','Client’s scope']]:[])];
}
export function quotationMaster(master,pricing){
 if(!countryProfile(pricing.country))return master;
 return {...master,version:gccPricebook.version,source:gccPricebook.source,rates:countryProfile(pricing.country).rates,
  terms:[...gccPricebook.terms,'Duty and VAT are in the client’s scope unless explicitly included above. Rates are subject to applicability at delivery.',...gccPricebook.bank],scope:gccPricebook.scope,steps:gccPricebook.steps};
}
