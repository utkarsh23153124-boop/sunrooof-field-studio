import {countryProfile, countryUnitPrice, installationCharge, countryPriceVersion} from './country-pricing.js';
// September 2026 quotation rules. Currency arithmetic is rounded to two decimal places.
export const money = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const commercialMoney = (n, code = 'INR') => new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-AE', {style:'currency', currency:code, minimumFractionDigits:0, maximumFractionDigits:2}).format(n);
export const quotationTaxLabel = q => q.gst === false ? `${q.taxLabel || 'GST'} not applied` : `${q.taxLabel || 'GST'} @ ${q.taxPercent ?? 18}%`;
export const quotationTaxRows = q => q.taxMode === 'actual' ? [[q.taxLabel || 'GST','As per actual']] : !q.country || q.gst ? [[quotationTaxLabel(q),q.tax]] : [];
export function commercialSettings({country, currency, taxPercent, taxLabel, taxMode} = {}) {
  const profile=countryProfile(country);
  currency=currency===undefined?(profile?.currency??'INR'):currency;
  if(profile&&currency!==profile.currency||country==='IN'&&currency!=='INR')throw new Error('Currency does not match the selected country.');
  if (!['INR','AED','SAR','QAR','OMR','BHD','KWD'].includes(currency)) throw new Error('Choose a supported currency.');
  taxPercent = taxPercent === undefined ? (currency !== 'INR' ? 5 : 18) : taxPercent;
  taxLabel = taxLabel ?? (currency !== 'INR' ? 'VAT' : 'GST');
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100 || Math.round(taxPercent * 100) / 100 !== taxPercent) throw new Error('Enter a tax rate from 0 to 100, with up to two decimal places.');
  if (taxMode !== undefined && !['actual','calculated'].includes(taxMode)) throw new Error('Choose a valid tax treatment.');
  if (!['GST','VAT','VAT and duty','Tax'].includes(taxLabel)) throw new Error('Choose GST, VAT or Tax.');
  return {currency,taxPercent,taxLabel,...(taxMode?{taxMode}:{}),...(profile?{country}: {})};
}
export function productName(design, finish) {
  const family = { CL: 'Classical', GR: 'Modern', MI: 'Fluted Minimalist' }[design];
  const suffix = { WH: 'White', TK: family === 'Classical' ? 'Wood - Teak' : 'Wooden - Teak', TG: 'Grey', BZ: 'Bronze' }[finish];
  if (!family || !suffix) throw new Error('This design/finish has no approved September price.');
  return `${family} ${suffix}`;
}
export function discountFrom(gross, mode, value) {
  value = Number(value);
  if (!Number.isFinite(gross) || gross < 0 || !Number.isFinite(value) || value < 0) throw new Error('Enter a valid positive Wellness Courtesy.');
  if (mode !== 'amount' && mode !== 'percent') throw new Error('Unknown Wellness Courtesy type.');
  if (value > (mode === 'percent' ? 100 : gross)) throw new Error(mode === 'percent' ? 'Wellness Courtesy cannot exceed 100%.' : 'Wellness Courtesy cannot exceed the gross amount.');
  const amount = money(mode === 'amount' ? value : gross * value / 100);
  return { amount, percent: gross ? amount / gross * 100 : 0 };
}
export function freightSetting(value) {
  if (value == null || value.mode === 'auto') return { mode: 'auto' };
  if (value.mode !== 'manual' || !['string','number'].includes(typeof value.amount)) throw new Error('Choose Automatic or Manual charges.');
  const raw = String(value.amount).trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isSafeInteger(Math.round(Number(raw) * 100))) throw new Error('Enter charges of zero or more, with up to two decimal places.');
  return { mode: 'manual', amount: money(Number(raw)) };
}
export function commercialQuote(lines, rates, discount = { mode: 'percent', value: 0 }, { gst: gstInput, freight: freightInput, ...pricing } = {}) {
  const gst=pricing.taxMode==='actual'?false:gstInput===undefined?!countryProfile(pricing.country):gstInput;
  if (typeof gst !== 'boolean') throw new Error('GST selection must be on or off.');
  const settings = commercialSettings(pricing);
  const taxRate = gst ? settings.taxPercent / 100 : 0;
  if (!lines.length) throw new Error('Select at least one room.');
  const items = lines.map(l => {
    if (!Object.hasOwn(rates,l.product)) throw new Error(`Unknown product: ${l.product}`);
    const unitPrice = l.unitPrice !== undefined ? l.unitPrice : countryUnitPrice(settings,rates,l.product,l);
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice)) throw new Error(`Enter a unit price in ${settings.currency}: ${l.product}`);
    if (Math.round(unitPrice * 100) / 100 !== unitPrice) throw new Error(`Enter a unit price with up to two decimal places: ${l.product}`);
    if (!Number.isFinite(unitPrice) || !(unitPrice > 0) || !Number.isSafeInteger(l.quantity) || l.quantity < 1 || !Number.isSafeInteger(Math.round(unitPrice * l.quantity * 100))) throw new Error(`Missing price or invalid quantity: ${l.product}`);
    return { ...l, unitPrice, amount: money(unitPrice * l.quantity) };
  });
  const consoles = items.filter(l => l.kind !== 'remote').reduce((n,l) => n+l.quantity,0);
  if (!consoles) throw new Error('At least one console is required.');
  const gross = money(items.reduce((n,l) => n+l.amount,0));
  if (!Number.isSafeInteger(consoles) || !Number.isSafeInteger(Math.round(gross * 100))) throw new Error('Quotation total exceeds the supported amount.');
  const charge = freightSetting(freightInput);
  if (settings.currency !== 'INR' && !settings.country && charge.mode !== 'manual') throw new Error(`Enter freight, installation and handling charges in ${settings.currency}.`);
  const freight = charge.mode === 'manual' ? charge.amount : installationCharge(settings.country,consoles);
  let target = null;
  if (discount.mode === 'final') {
    const raw = String(discount.value).trim().replace(/,/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isSafeInteger(Math.round(Number(raw) * 100))) throw new Error('Enter a valid final price with up to two decimal places.');
    target = money(Number(raw));
    const min = money(freight + money(freight * taxRate));
    const max = money(gross + freight + money((gross + freight) * taxRate));
    if (target < min || target > max) throw new Error(`Final price must be between ${commercialMoney(min,settings.currency)} and ${commercialMoney(max,settings.currency)} including freight${gst ? ' and tax' : ', excluding tax'}.`);
  }
  const courtesy = target === null ? discountFrom(gross, discount.mode, discount.value)
    : discountFrom(gross, 'amount', Math.max(0, Math.min(gross, money(gross + freight - target / (1 + taxRate)))));
  const afterCourtesy = money(gross - courtesy.amount);
  const beforeTax = money(afterCourtesy + freight);
  const tax = money(beforeTax * taxRate);
  if (!Number.isSafeInteger(Math.round((beforeTax + tax) * 100))) throw new Error('Quotation total exceeds the supported amount.');
  const roundOff = target === null ? 0 : money(target - money(beforeTax + tax));
  // Keep legacy INR records byte-equivalent so an already prepared publication can resume.
  const metadata=settings.currency==='INR'&&settings.taxPercent===18&&settings.taxLabel==='GST'&&!settings.taxMode?{}:settings;
  return { ...metadata, items, consoles, remotes: items.filter(l => l.kind === 'remote').reduce((n,l) => n+l.quantity,0), gross, courtesy, afterCourtesy, freight, beforeTax, gst, tax, roundOff, total: target ?? money(beforeTax+tax), version: settings.country?countryPriceVersion:'2026-09-01' };
}
export function roomLine(row) {
  const quantity = row.lay.units.reduce((n,u) => {
    const s = row.design.sizes.find(s => s.code === u.code);
    if (!s) throw new Error('A selected product is no longer in the catalogue.');
    return n+s.consoles;
  },0);
  return { product: productName(row.design.code,row.colour.code), quantity, area: row.name, floor: row.floor || '', kind: 'console' };
}
