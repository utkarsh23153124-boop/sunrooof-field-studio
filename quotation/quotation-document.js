import {quotationChargeLabel,quotationNotices} from './country-pricing.js';
import {clientName} from './client-name.js';
import { commercialMoney, quotationTaxRows } from './commercial.js';
export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let quotationLogo;
export async function prepareQuotationLogo() {
  if (quotationLogo) return;
  const image = new Image();
  image.src = new URL('../brand/proposal.png', import.meta.url).href;
  try { await image.decode(); } catch { throw new Error('The SUNROOOF logo could not load. Please retry the export.'); }
  const canvas = document.createElement('canvas');
  canvas.width = 1258; canvas.height = 200;
  canvas.getContext('2d').drawImage(image, image.naturalWidth * .12, image.naturalHeight * .41, image.naturalWidth * .786, image.naturalHeight * .125, 0, 0, canvas.width, canvas.height);
  quotationLogo = canvas;
}
function logoImage() {
  if (!quotationLogo) throw new Error('Prepare the SUNROOOF logo before exporting.');
  return quotationLogo;
}
export function quotationDocument(client, q, master, images = []) {
  const inr=n=>commercialMoney(n,q.currency);
  const e=escapeHtml;
  const totals=[['Gross Amount',q.gross],['Wellness Courtesy',q.courtesy.amount],['Total after Wellness Courtesy',q.afterCourtesy],[quotationChargeLabel(q),q.freight],...quotationNotices(q),['Total before Tax',q.beforeTax],...quotationTaxRows(q),...(q.roundOff ? [['Round-off',q.roundOff]] : []),['Grand Total',q.total]];
  return `<!doctype html><html><head><meta charset="utf-8"><title>Quotation — ${e(clientName(client))}</title><style>
  *{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#191919;margin:0;background:#fff}main{max-width:1000px;margin:auto;padding:38px}h1{font-size:38px;margin:0}h2{font-size:22px}p{line-height:1.5}.meta{overflow-wrap:anywhere;display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:24px 0}table{width:100%;border-collapse:collapse;margin:20px 0}th{background:#ee992f}th,td{border:1px solid #333;padding:10px;text-align:left}td.n{text-align:right;white-space:nowrap}.totals{width:60%;margin-left:auto}.totals tr:last-child{font-weight:bold;font-size:18px}.plans{display:grid;grid-template-columns:1fr;gap:18px}.plans img{width:100%;height:420px;object-fit:contain}figure{margin:0}li{margin:10px 0;line-height:1.5}.room{break-before:page}.muted{color:#666;font-size:12px}@media print{main{padding:0}tr,figure{break-inside:avoid}h2{break-after:avoid}@page{size:A4;margin:14mm}}@media screen and (max-width:650px){main{padding:20px}.meta,.plans{grid-template-columns:1fr}.totals{width:100%}table{font-size:11px}th,td{padding:6px}}
  main{overflow-wrap:anywhere}h2{break-after:avoid}
  @media print{
    main>h2:nth-of-type(3){break-before:page}body{font-size:13px}li{margin:7px 0;line-height:1.4;break-inside:avoid}
    .meta{margin:14px 0}h2{margin:14px 0 8px}.plans img{height:165mm}
    th{print-color-adjust:exact}ul,ol{padding-left:22px}
    table{margin:15px 0}th,td{padding:8px}
  }
  @media screen and (max-width:580px){
    main{padding:12px}h2{font-size:19px}.meta{gap:4px;margin:12px 0}
    main>table:first-of-type,main>table:first-of-type tbody,main>table:first-of-type tr{display:block}
    thead{display:none}main>table:first-of-type tr{border:1px solid #c6d6d1;border-radius:10px;overflow:hidden;margin-bottom:8px}
    main>table:first-of-type td{display:flex;justify-content:space-between;gap:8px;border:0;font-size:13px;text-align:right;padding:6px 10px}
    main>table:first-of-type td::before{content:attr(data-title);font-weight:bold;text-align:left}
    main>table:first-of-type td:nth-child(2){background:#f7ebdd}
    main>table:first-of-type td:empty,main>table:first-of-type td:first-child{display:none}
    .totals tr:last-child{font-size:14px}.plans img{height:auto}
  }
  </style></head><body><main><img alt="SUNROOOF" width="260" height="41" style="display:block;max-width:100%;height:auto" src="${logoImage().toDataURL('image/png')}"><p>Sunrooof Luminaries Pvt Ltd.</p><h2>Exclusive proposal for ${e(clientName(client))}</h2><div class="meta">${[['Date',client.date||new Date().toLocaleDateString('en-IN')],['Mobile',client.mobile],['Email',client.email],['Site address',client.address],['City',client.city],['Zone',client.zone]].filter(([,v])=>v).map(([k,v])=>`<div><b>${k}:</b> ${e(v)}</div>`).join('')}</div><table><thead><tr>${['S.No.','Design and Finish','Floor','Area','Unit Price','Qty','Total Price'].map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody>${q.items.map((l,i)=>`<tr><td>${i+1}</td><td data-title="Design">${e(l.product)}</td><td data-title="Floor">${e(l.floor)}</td><td data-title="Area">${e(l.area)}</td><td data-title="Unit price" class="n">${inr(l.unitPrice)}</td><td data-title="Qty">${l.quantity}</td><td data-title="Total" class="n">${inr(l.amount)}</td></tr>`).join('')}</tbody></table><table class="totals">${totals.map(([k,v])=>`<tr><td>${k}</td><td class="n">${typeof v==='number'?inr(v):e(v)}</td></tr>`).join('')}</table><p>Total consoles: ${q.consoles} · Total remotes: ${q.remotes}</p>${q.country?'':'<p>Rafters delivery: Within 60 days from Order Booking<br>Consoles delivery: Within 10 days after site dust free confirmation</p>'}<h2>Next steps</h2><ul>${master.steps.map(s=>`<li><b>${e(s.title)}</b> ${e(s.text)}</li>`).join('')}</ul><h2>Terms & Conditions</h2><ol>${master.terms.map(t=>`<li>${e(t)}</li>`).join('')}</ol><h2>Scope of work</h2><ul>${master.scope.map(t=>`<li>${e(t)}</li>`).join('')}</ul>${images.map(r=>`<section class="room"><h2>${e(r.name)}</h2><div class="plans"><figure><img src="${e(r.after)}"><figcaption>Proposed layout</figcaption></figure></div></section>`).join('')}<p class="muted">Pricing and terms: ${q.country?'GCC country price list':'September 2026'} · ${e(client.number || '')}</p></main></body></html>`;
}
