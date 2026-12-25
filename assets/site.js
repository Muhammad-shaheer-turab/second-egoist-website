{
const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
// Plans and offers. The numbers come from plans.json, in the visitor's currency where we know it.
const names = { plus_lifetime: 'Plus, lifetime', plus_yearly: 'Plus, yearly', plus_monthly: 'Plus, monthly', pack_themes: 'Theme pack' };
let P = window.PLANS;
const money = (v, c) => { try { return new Intl.NumberFormat(navigator.language || 'en', { style: 'currency', currency: c }).format(v); } catch (e) { return c + ' ' + v; } };
const country = c => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(c); } catch (e) { return c; } };
const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const running = () => (P.offers || []).filter(o => Date.parse(o.start) <= Date.now() && Date.parse(o.end) > Date.now());
let here = '';
function best(id) {
  const l = P.prices[here], full = l && l[id]; if (full == null) return null;
  let r = { full, now: full };
  for (const o of running()) if (o.product === id) { const n = o.prices && o.prices[here] != null ? o.prices[here] : o.percent ? full * (1 - o.percent / 100) : full; if (n < r.now) r = { full, now: n, end: o.end }; }
  return r;
}
function draw() {
  const cur = (P.prices[here] || {}).currency;
  for (const el of all('[data-price]')) {
    const b = best(el.dataset.price); el.textContent = '';
    if (!b) { el.textContent = 'See Google Play'; continue; }
    if (b.now < b.full) { const s = document.createElement('s'); s.textContent = money(b.full, cur); el.append(s, ' '); }
    const v = document.createElement(el.hasAttribute('data-plain') ? 'span' : 'b'); v.textContent = money(b.now, cur); el.append(v, el.dataset.unit || '');
    if (b.end) { const m = document.createElement('small'); m.textContent = 'until ' + date(b.end); el.append(m); }
  }
  const t = $('#trial'), n = (P.trialDays || {}).plus_yearly; if (t) t.textContent = n ? `The first ${n} days are free. Cancel before they end and you pay nothing.` : 'Pay year by year.';
  const note = $('#pnote'); if (note) note.textContent = P.source === 'google-play' ? `From Google Play, ${date(P.updated)}.` : 'Planned launch prices. Google Play will show the price in your currency.';
  const box = $('#offers'); if (!box) return; box.textContent = '';
  const add = (h, p) => { const a = document.createElement('article'), x = document.createElement('h2'), y = document.createElement('p'); x.textContent = h; y.textContent = p; a.append(x, y); box.append(a); };
  const on = running();
  for (const o of on) { const b = best(o.product); add(`${names[o.product] || o.product}${o.percent ? ': ' + o.percent + '% off' : ''}`, `${o.name ? o.name + '. ' : ''}${b && b.now < b.full ? money(b.now, cur) + ' instead of ' + money(b.full, cur) + '. ' : ''}Until ${date(o.end)}.`); }
  if (!on.length) add('No discount right now', window.LIVE ? 'Look in again around the holidays. The Plus screen in the app shows every offer as well.' : 'Second Egoist is not in Google Play yet. The first offers will appear here after the launch.');
  if (n) add(`Always: ${n} days of Plus for free`, `The yearly plan starts with ${n} free days${window.LIVE ? '' : ' from launch day'}. Cancel in Google Play before they end and it costs nothing.`);
}
function setup() {
  const s = $('#country'), codes = Object.keys(P.prices).sort((a, b) => country(a).localeCompare(country(b)));
  const guess = ((navigator.language || '').split('-')[1] || '').toUpperCase();
  here = P.prices[here] ? here : P.prices[guess] ? guess : P.prices.US ? 'US' : codes[0];
  if (s) { s.textContent = ''; for (const c of codes) { const o = document.createElement('option'); o.value = c; o.textContent = country(c); s.append(o); } s.value = here; s.onchange = () => { here = s.value; draw(); }; }
  draw();
}
if (P && ($('#country') || $('#offers'))) {
  setup();
  const u = window.FRESH || (location.protocol.startsWith('http') && !document.body.classList.contains('embed') ? 'plans.json' : '');
  if (u) fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (j && j.prices && JSON.stringify(j) !== JSON.stringify(P)) { P = j; setup(); for (const el of all('[data-price]')) el.classList.add('fresh'); } }).catch(() => {});
}
// The little page that can be edited.
const demo = $('#demo');
if (demo) {
  const h = $('#d-h'), p = $('#d-p'), ad = $('#d-ad'), t = [h.textContent, p.textContent], cols = ['', '#c2255c', '#5f3dc4', '#2b8a3e']; let c = 0;
  for (const e of [h, p]) { e.addEventListener('paste', ev => { ev.preventDefault(); document.execCommand('insertText', false, ev.clipboardData.getData('text/plain')); }); e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); e.blur(); } }); }
  demo.addEventListener('click', e => {
    const d = e.target.dataset.d;
    if (d === 'big') h.classList.toggle('big'); else if (d === 'col') h.style.color = cols[c = (c + 1) % cols.length];
    else if (d === 'ad') { ad.hidden = !ad.hidden; e.target.textContent = ad.hidden ? 'Show the banner' : 'Hide the banner'; }
    else if (e.target.id === 'd-undo') { h.textContent = t[0]; p.textContent = t[1]; h.className = ''; h.style.color = ''; c = 0; ad.hidden = false; $('[data-d=ad]').textContent = 'Hide the banner'; }
  });
}
// Contact: nothing is sent from here, the visitor's own email app opens.
const form = $('#form');
if (form) form.addEventListener('submit', e => {
  e.preventDefault();
  const a = document.createElement('a'), to = form.dataset.to; a.target = '_top';
  a.href = `mailto:${to}?subject=${encodeURIComponent('Second Egoist: ' + $('#topic').value)}&body=${encodeURIComponent($('#msg').value + ($('#who').value ? '\n\n' + $('#who').value : ''))}`;
  a.click(); $('#sent').textContent = `Your email app should be open now. If not, write to ${to}.`;
});
// Blog inside Google Sites: every post is in the page already.
const list = $('#list');
if (list && $('.read')) {
  const show = id => { list.hidden = !!id; for (const a of all('.read')) a.hidden = a.id !== id; scrollTo(0, id ? list.parentElement.offsetTop - 20 : 0); };
  document.addEventListener('click', e => { if (e.target.dataset.post) show(e.target.dataset.post); else if ('back' in e.target.dataset) show(''); });
}
const menu = $('.menu'); if (menu) document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
}
