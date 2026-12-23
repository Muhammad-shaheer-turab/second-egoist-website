// Reads prices and offers from the Google Play Developer API and writes plans.json.
// The key (a Google service account, as JSON) comes from PLAY_SERVICE_ACCOUNT and is never written anywhere.
import crypto from 'node:crypto'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const APP = 'com.secondegoist', API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${APP}`;
const PRODUCTS = ['plus_lifetime', 'plus_yearly', 'plus_monthly', 'pack_themes'];
const num = m => m ? Number(m.units || 0) + (m.nanos || 0) / 1e9 : null;
const days = d => { const m = /^P(?:(\d+)W)?(?:(\d+)D)?$/.exec(d || ''); return m ? (m[1] || 0) * 7 + +(m[2] || 0) : 0; };

/** Google's answers in, our small file out. */
export function convert({ products = [], productOffers = [], subs = [], subOffers = [] }, today) {
  const out = { source: 'google-play', updated: today, prices: {}, trialDays: {}, offers: [] };
  const put = (id, region, price) => { if (price) (out.prices[region] ||= { currency: price.currencyCode })[id] = num(price); };
  for (const p of products) if (PRODUCTS.includes(p.productId)) for (const o of p.purchaseOptions || []) if (o.state === 'ACTIVE' && o.buyOption)
    for (const r of o.regionalPricingAndAvailabilityConfigs || []) if (r.availability === 'AVAILABLE') put(p.productId, r.regionCode, r.price);
  for (const s of subs) if (PRODUCTS.includes(s.productId)) for (const b of s.basePlans || []) if (b.state === 'ACTIVE') for (const r of b.regionalConfigs || []) put(s.productId, r.regionCode, r.price);
  for (const o of productOffers) {
    const d = o.discountedOffer; if (o.state !== 'ACTIVE' || !d || !PRODUCTS.includes(o.productId)) continue;
    const prices = {}, cuts = new Set();
    for (const r of o.regionalPricingAndAvailabilityConfigs || []) {
      const full = out.prices[r.regionCode]?.[o.productId]; if (full == null) continue;
      if (r.relativeDiscount) { prices[r.regionCode] = Math.round(full * (1 - r.relativeDiscount) * 100) / 100; cuts.add(Math.round(r.relativeDiscount * 100)); }
      else if (r.absoluteDiscount) { prices[r.regionCode] = Math.round((full - num(r.absoluteDiscount)) * 100) / 100; cuts.add(0); }
    }
    if (Object.keys(prices).length) out.offers.push({ product: o.productId, id: o.offerId, start: d.startTime, end: d.endTime, prices, ...(cuts.size === 1 && !cuts.has(0) ? { percent: [...cuts][0] } : {}) });
  }
  for (const o of subOffers) if (o.state === 'ACTIVE' && PRODUCTS.includes(o.productId)) for (const f of o.phases || []) if ((f.regionalConfigs || []).some(r => r.free)) out.trialDays[o.productId] = days(f.duration) * (f.recurrenceCount || 1);
  return out;
}

async function main() {
  const raw = process.env.PLAY_SERVICE_ACCOUNT;
  if (!raw) { console.log('PLAY_SERVICE_ACCOUNT is not set: plans.json stays as it is.'); return; }
  const key = JSON.parse(raw), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 });
  const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + crypto.sign('RSA-SHA256', Buffer.from(head), key.private_key).toString('base64url') }) });
  if (!t.ok) throw Error('Google refused the key: ' + t.status);
  const token = (await t.json()).access_token;
  async function list(url, field) {
    const all = []; let page = '';
    do {
      const r = await fetch(`${API}/${url}${page ? '?pageToken=' + encodeURIComponent(page) : ''}`, { headers: { authorization: 'Bearer ' + token } });
      if (!r.ok) throw Error(`${url}: ${r.status} ${(await r.text()).slice(0, 300)}`);
      const j = await r.json(); all.push(...(j[field] || [])); page = j.nextPageToken;
    } while (page);
    return all;
  }
  const [products, productOffers, subs, subOffers] = await Promise.all([list('oneTimeProducts', 'oneTimeProducts'), list('oneTimeProducts/-/purchaseOptions/-/offers', 'oneTimeProductOffers'), list('subscriptions', 'subscriptions'), list('subscriptions/-/basePlans/-/offers', 'subscriptionOffers')]);
  const next = convert({ products, productOffers, subs, subOffers }, new Date().toISOString().slice(0, 10));
  if (!Object.keys(next.prices).length) { console.log('No active prices yet: plans.json stays as it is.'); return; }
  const old = JSON.parse(fs.readFileSync('plans.json', 'utf8')), same = JSON.stringify({ ...old, updated: 0 }) === JSON.stringify({ ...next, updated: 0 });
  if (same) { console.log('Nothing changed.'); return; }
  fs.writeFileSync('plans.json', JSON.stringify(next, null, 1) + '\n'); console.log(`${Object.keys(next.prices).length} countries, ${next.offers.length} offers.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch(e => { console.error(e.message); process.exit(1); });
