#!/usr/bin/env node
/*
 * NSF 3D - בניית החנות הסטטית
 * קורא את data/products.json ומייצר:
 *   - shop/index.html            (כל המוצרים לפי קטגוריות)
 *   - shop/<slug>/index.html     (עמוד לכל מוצר פעיל, עם Product schema)
 *   - cart/index.html            (עגלה)
 *   - אריחי החנות בדף הבית (בין הסמנים STORE-TILES ב-index.html)
 * מוצר עם active:false (או שנמחק) - העמוד שלו לא נוצר והוא נעלם מכל מקום.
 * קטגוריה בלי מוצרים פעילים - האריח שלה לא מוצג. בלי מוצרים בכלל - כל הקטע בדף הבית נעלם.
 *
 * הרצה:  node scripts/build-store.js
 * מצב בדיקה (noindex) כברירת מחדל. לפרודקשן:  PREVIEW=0 node scripts/build-store.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://nsf3d.co.il';
const PREVIEW = process.env.PREVIEW !== '0';
const ROBOTS = PREVIEW ? 'noindex, nofollow' : 'index, follow';

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const write = (f, s) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SHIP_FEE = 60, FREE_FROM = 999; // תואם ל-store.js ולשאלות הנפוצות באתר
const imgOk = u => u && !/\.svg$/i.test(u); // פייסבוק/גוגל לא תומכים ב-SVG כתמונת שיתוף
const nis = n => Number(n).toLocaleString('en-US') + ' ₪';

const data = JSON.parse(read('data/products.json'));
const appJs = read('app.js');
const SALE_ON = /sale:\s*\{\s*enabled:\s*true/.test(appJs);

const products = data.products.filter(p => p.active !== false);
const cats = data.categories
  .slice().sort((a, b) => (a.order || 0) - (b.order || 0))
  .map(c => ({ ...c, products: products.filter(p => p.category === c.id) }))
  .filter(c => c.products.length);

// ───────── מחירים ─────────
function variantPrices(p) {
  return p.variants.map(v => ({ reg: v.priceRegular, sale: v.priceSale != null ? v.priceSale : null }));
}
function effective(x) { return SALE_ON && x.sale != null ? x.sale : x.reg; }
function minPrice(p) {
  return variantPrices(p).reduce((best, x) => (effective(x) < effective(best) ? x : best));
}
// מחזיר HTML של מחיר: אם יש מבצע - שני מצבים שמתחלפים לפי body.sale-on (כמו בשאר האתר)
function priceHtml(x, from) {
  const pre = from ? '<span class="p-from">החל מ-</span>' : '';
  if (x.sale == null) return `<span class="p-now">${pre}${nis(x.reg)}</span>`;
  return `<span class="price-regular p-now">${pre}${nis(x.reg)}</span>` +
    `<span class="price-sale">${pre}<s class="sale-old">${nis(x.reg)}</s> <b class="sale-new">${nis(x.sale)}</b></span>`;
}

// ───────── קליפים משותפים מתוך index.html ─────────
const idx = read('index.html');
const headEnd = idx.indexOf('</head>');
const bodyStart = idx.indexOf('<body');
const heroMark = idx.indexOf('<!-- ══ HERO ══ -->');
const footMark = idx.indexOf('<!-- ══ FOOTER ══ -->');
if ([headEnd, bodyStart, heroMark, footMark].some(i => i < 0)) throw new Error('index.html: לא נמצאו סמני HERO/FOOTER');

function absolutize(html) {
  return html.replace(/(src|href)="(?!https?:|\/|#|mailto:|tel:|data:|javascript:)([^"]*)"/g, (m, a, u) => `${a}="/${u}"`);
}
function shellHead(extra) {
  let h = idx.slice(0, headEnd);
  h = h.replace(/<title>[\s\S]*?<\/title>\s*/, '')
    .replace(/<meta name="(description|keywords|robots|twitter:[^"]*)"[^>]*>\s*/g, '')
    .replace(/<meta property="og:[^"]*"[^>]*>\s*/g, '')
    .replace(/<link rel="(canonical|alternate)"[^>]*>\s*/g, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '')
    .replace(/<!-- 🌐 hreflang[^>]*-->\s*/g, '');
  return absolutize(h) + extra + '\n</head>\n';
}
function shellTop() {
  let t = idx.slice(bodyStart, heroMark);
  // הניווט: קישורי עוגן פנימיים הופכים לקישורים לדף הבית
  t = t.replace(/href="#([^"]*)"/g, 'href="/#$1"').replace(/<a href="" class="nav-logo">/, '<a href="/" class="nav-logo">');
  return absolutize(t);
}
function shellBottom() {
  return absolutize(idx.slice(footMark));
}

function metaBlock({ title, desc, url, image }) {
  const img = image || SITE + '/NSF-logo-large-1000px.png';
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${ROBOTS}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:locale" content="he_IL">
<meta property="og:site_name" content="NSF 3D">
<meta name="twitter:card" content="summary_large_image">`;
}

function page({ title, desc, url, image, ld, body }) {
  const extra = metaBlock({ title, desc, url, image }) + '\n<link rel="stylesheet" href="/store.css">' +
    (ld ? `\n<script type="application/ld+json">${JSON.stringify(ld)}</script>` : '');
  const bottom = shellBottom(); // index.html כבר טוען את store.js אחרי app.js
  return '<!DOCTYPE html>\n<html lang="he" dir="rtl">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
    shellHead(extra) + shellTop() + body + '\n' + bottom;
}

// ───────── רכיבי תצוגה ─────────
function visual(p, cat, cls) {
  if (p && p.image) return `<img class="${cls || 'st-img'}" src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" decoding="async">`;
  const label = cat ? cat.name : (p ? p.name : 'NSF 3D');
  return `<div class="st-ph ${cls ? cls + '-ph' : ''}" role="img" aria-label="${esc(label)}"><span class="st-ph-logo">NSF <b>3D</b></span><span class="st-ph-txt">${esc(label)}</span></div>`;
}
function productCard(p, cat) {
  const mp = minPrice(p);
  const multi = p.variants.length > 1;
  const stock = p.type === 'custom'
    ? '<span class="st-badge st-badge-custom">בהתאמה אישית</span>'
    : (p.stock === 0 ? '<span class="st-badge st-badge-out">אזל</span>' : '<span class="st-badge st-badge-in">במלאי</span>');
  return `<a class="st-card" href="/shop/${p.slug}/">
  <div class="st-card-media">${visual(p, cat)}${stock}</div>
  <div class="st-card-body">
    <h3 class="st-card-name">${esc(p.name)}</h3>
    <p class="st-card-short">${esc(p.short)}</p>
    <div class="st-card-price">${priceHtml(mp, multi || p.priceFrom)}</div>
    <span class="st-card-btn">${p.type === 'custom' ? 'לפרטים והדמיה חינם' : 'לפרטים ולהזמנה'}</span>
  </div>
</a>`;
}

// ───────── אריחים בדף הבית ─────────
function homeTiles() {
  if (!cats.length) return '';
  const tiles = cats.map(c => {
    const href = c.products.length === 1 ? `/shop/${c.products[0].slug}/` : `/shop/#cat-${c.id}`;
    const mp = c.products.map(minPrice).reduce((b, x) => (effective(x) < effective(b) ? x : b));
    const p0 = c.products[0];
    return `<a class="st-tile" href="${href}">
      <div class="st-tile-media">${visual({ image: c.image || p0.image, name: c.name }, c)}<span class="st-badge st-badge-custom">${esc(c.tag || '')}</span></div>
      <div class="st-tile-body">
        <h3>${esc(c.name)}</h3>
        <p>${esc(c.blurb || p0.short)}</p>
        <div class="st-tile-price">${priceHtml(mp, true)}</div>
      </div>
    </a>`;
  }).join('\n    ');
  return `<div class="sdiv"></div>
<section id="shop" style="background:var(--bg)">
<div class="sw">
  <div class="sh" style="text-align:center;">
    <h2 class="stitle">החנות</h2>
    <h3 class="section-subhead">מוצרים אישיים, חריטה בלייזר והדפסות תלת מימד</h3>
    <p class="ssub">בוחרים מוצר, מתאימים אישית, ואנחנו מכינים ומשלחים לכל הארץ</p>
  </div>
  <div class="st-tiles">
    ${tiles}
  </div>
  <p class="st-tiles-more"><a href="/shop/">לכל המוצרים בחנות ←</a></p>
</div>
</section>`;
}

function patchHome() {
  const START = '<!--STORE-TILES:START-->', END = '<!--STORE-TILES:END-->';
  let h = read('index.html');
  const a = h.indexOf(START), b = h.indexOf(END);
  if (a < 0 || b < 0) throw new Error('index.html: חסרים סמני STORE-TILES');
  h = h.slice(0, a + START.length) + '\n' + homeTiles() + '\n' + h.slice(b);
  const NS = '<!--STORE-NAV:START-->', NE = '<!--STORE-NAV:END-->';
  const na = h.indexOf(NS), nb = h.indexOf(NE);
  if (na < 0 || nb < 0) throw new Error('index.html: חסרים סמני STORE-NAV');
  const items = cats.map(c => `<li><a href="${c.products.length === 1 ? '/shop/' + c.products[0].slug + '/' : '/shop/#cat-' + c.id}">${esc(c.name)}</a></li>`).join('\n        ');
  h = h.slice(0, na + NS.length) + '\n        ' + items + '\n        ' + h.slice(nb);
  h = h.replace(/<meta name="robots" content="[^"]*">/, `<meta name="robots" content="${ROBOTS}">`);
  write('index.html', h);
}

// ───────── /shop/ ─────────
function shopIndex() {
  const sections = cats.map(c => `<section class="st-cat" id="cat-${c.id}">
    <h2 class="st-cat-title">${esc(c.name)}</h2>
    <div class="st-grid">${c.products.map(p => productCard(p, c)).join('\n')}</div>
  </section>`).join('\n');
  const body = `<main class="st-page"><div class="sw">
  <nav class="st-crumbs" aria-label="פירורי לחם"><a href="/">דף הבית</a> <span>›</span> <span>חנות</span></nav>
  <div class="sh"><h1 class="stitle">החנות של NSF 3D</h1>
  <p class="ssub">פסלונים בהתאמה אישית, בקבוקים וכרטיסי ביקור עם חריטת לייזר, מחזיקי מפתחות ועוד. מכינים בבאר שבע ומשלחים לכל הארץ.</p></div>
  ${sections || '<p class="ssub">החנות בהקמה. בינתיים אפשר לפנות אלינו בוואטסאפ.</p>'}
</div></main>`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'החנות של NSF 3D', url: SITE + '/shop/',
    isPartOf: { '@type': 'WebSite', name: 'NSF 3D', url: SITE + '/' }
  };
  write('shop/index.html', page({
    title: 'חנות NSF 3D | פסלונים, בקבוקים וכרטיסי ביקור עם חריטה אישית',
    desc: 'החנות של NSF 3D בבאר שבע: פסלונים בהתאמה אישית, בקבוקים תרמיים וכרטיסי ביקור ממתכת עם חריטת לייזר, מחזיקי מפתחות ואינסרטי חום. משלוחים לכל הארץ.',
    url: '/shop/', ld, body
  }));
}

// ───────── עמוד מוצר ─────────
function productPage(p) {
  const cat = cats.find(c => c.id === p.category);
  const custom = p.type === 'custom';
  const vPills = p.variants.length > 1 || custom
    ? `<fieldset class="st-field"><legend>${esc(p.variantLabel || 'אפשרות')}</legend><div class="st-pills" id="stVariants">${p.variants.map((v, i) =>
      `<label class="st-pill"><input type="radio" name="variant" value="${esc(v.id)}"${i === 0 && !custom ? ' checked' : (custom && i === 0 ? ' checked' : '')}><span><b>${esc(v.label)}</b>${v.note ? `<small>${esc(v.note)}</small>` : ''}</span></label>`).join('')}</div></fieldset>`
    : '';
  const colors = p.colors ? `<fieldset class="st-field"><legend>${esc(p.colorLabel || 'צבע')}: <span id="stColorName">${esc(p.colors[0].label)}</span></legend><div class="st-swatches" id="stColors">${p.colors.map((c, i) =>
    `<label class="st-swatch" title="${esc(c.label)}"><input type="radio" name="color" value="${esc(c.id)}"${i === 0 ? ' checked' : ''}><span style="background:${esc(c.hex)}"></span><em class="sr-only">${esc(c.label)}</em></label>`).join('')}</div></fieldset>` : '';
  const engr = p.engraving ? `<div class="st-field"><label for="stText">${esc(p.engraving.label)}</label>${p.engraving.multiline
    ? `<textarea id="stText" rows="3" maxlength="${p.engraving.max || 100}" placeholder="${esc(p.engraving.placeholder || '')}"></textarea>`
    : `<input id="stText" type="text" maxlength="${p.engraving.max || 40}" placeholder="${esc(p.engraving.placeholder || '')}">`}
    ${p.engraving.fileNote ? `<small class="st-hint">${esc(p.engraving.fileNote)}</small>` : ''}</div>` : '';
  const addons = (p.addons || []).map(a => `<label class="st-addon"><input type="checkbox" class="st-addon-cb" value="${esc(a.id)}"><span>${esc(a.label)} <b class="st-addon-price" data-addon="${esc(a.id)}"></b></span></label>`).join('');
  const notes = custom ? `<div class="st-field"><label for="stNotes">הערות (אופציונלי)</label><textarea id="stNotes" rows="3" placeholder="למשל: מה לכלול בפסלון, צבעים, מי האדם או חיית המחמד..."></textarea></div>` : '';
  const qty = (!custom && !p.noQty) ? `<div class="st-field"><label>כמות</label><div class="st-qty"><button type="button" id="stQtyMinus" aria-label="הפחתה">−</button><output id="stQty">1</output><button type="button" id="stQtyPlus" aria-label="הוספה">+</button></div></div>` : '';
  const cta = custom
    ? `<a class="st-cta" id="stWa" href="#" target="_blank" rel="noopener noreferrer">בקשו הדמיה חינם בוואטסאפ</a>
       <p class="st-fine">שולחים תמונה בוואטסאפ, מקבלים הדמיה, ורק אחרי שאישרתם משלמים. אפשר גם <a href="/#contact">להשאיר פרטים</a>.</p>`
    : `<button class="st-cta" id="stAdd" type="button">הוסיפו לעגלה</button>
       <a class="st-cta-2" id="stWa" href="#" target="_blank" rel="noopener noreferrer">שאלה בוואטסאפ</a>`;
  const trust = [
    `זמן הכנה: ${p.leadTime}`,
    `משלוח עם HFD לכל הארץ: ${SHIP_FEE} ₪, חינם בהזמנה מעל ${FREE_FROM} ₪`,
    'קבלה דיגיטלית במייל'
  ];
  const includes = (p.includes || []).length ? `<ul class="st-includes">${p.includes.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '';
  const saleBadge = p.variants.some(v => v.priceSale != null) ? '<span class="sale-badge st-sale-badge">מבצע סוף שנה · עד 31.12</span>' : '';
  const client = {
    id: p.id, name: p.name, slug: p.slug, type: p.type, image: p.image || '',
    variants: p.variants, colors: p.colors || null, addons: p.addons || [], noQty: !!p.noQty,
    engraving: p.engraving ? { max: p.engraving.max } : null, priceFrom: !!p.priceFrom, stock: p.stock
  };
  const body = `<main class="st-page"><div class="sw">
  <nav class="st-crumbs" aria-label="פירורי לחם"><a href="/">דף הבית</a> <span>›</span> <a href="/shop/">חנות</a> <span>›</span> <a href="/shop/#cat-${p.category}">${esc(cat ? cat.name : '')}</a> <span>›</span> <span>${esc(p.name)}</span></nav>
  <div class="st-product">
    <div class="st-gallery">${visual(p, cat, 'st-main-img')}</div>
    <div class="st-info">
      ${saleBadge}
      <h1 class="st-title">${esc(p.name)}</h1>
      <p class="st-lead">${esc(p.short)}</p>
      <div class="st-price" id="stPrice" aria-live="polite"></div>
      ${vPills}${colors}${engr}${addons ? `<div class="st-field st-addons">${addons}</div>` : ''}${notes}${qty}
      ${cta}
      <ul class="st-trust">${trust.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    </div>
  </div>
  <div class="st-desc">
    ${p.description.map(t => `<p>${esc(t)}</p>`).join('')}
    ${includes}
    ${p.addonsNote ? `<p class="st-fine">${esc(p.addonsNote)}</p>` : ''}
    ${p.disclaimer ? `<div class="st-disclaimer"><b>חשוב לדעת על ההדמיה</b><p>${esc(p.disclaimer)}</p></div>` : ''}
  </div>
</div></main>
<script type="application/json" id="stProduct">${JSON.stringify(client).replace(/</g, '\\u003c')}</script>`;

  const prices = variantPrices(p).map(effective);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const offer = lo === hi
    ? { '@type': 'Offer', priceCurrency: 'ILS', price: lo, availability: 'https://schema.org/InStock', url: `${SITE}/shop/${p.slug}/`, itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: 'NSF 3D' } }
    : { '@type': 'AggregateOffer', priceCurrency: 'ILS', lowPrice: lo, highPrice: hi, offerCount: prices.length, availability: 'https://schema.org/InStock', url: `${SITE}/shop/${p.slug}/` };
  if (SALE_ON && p.variants.some(v => v.priceSale != null)) offer.priceValidUntil = '2026-12-31';
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.short,
      image: imgOk(p.image) ? SITE + p.image : SITE + '/NSF-logo-large-1000px.png', sku: p.id,
      brand: { '@type': 'Brand', name: 'NSF 3D' }, category: cat ? cat.name : undefined, offers: offer
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'דף הבית', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'חנות', item: SITE + '/shop/' },
        { '@type': 'ListItem', position: 3, name: p.name, item: `${SITE}/shop/${p.slug}/` }
      ]
    }
  ];
  write(`shop/${p.slug}/index.html`, page({
    title: (p.seoTitle || p.name) + ' | NSF 3D',
    desc: p.short + ' ' + (p.leadTime ? 'זמן הכנה ' + p.leadTime + '. ' : '') + 'משלוחים לכל הארץ.',
    url: `/shop/${p.slug}/`, image: imgOk(p.image) ? SITE + p.image : null, ld, body
  }));
}

// ───────── עגלה ─────────
function cartPage() {
  const body = `<main class="st-page"><div class="sw">
  <nav class="st-crumbs" aria-label="פירורי לחם"><a href="/">דף הבית</a> <span>›</span> <span>עגלה</span></nav>
  <h1 class="stitle">העגלה שלך</h1>
  <div id="stCartEmpty" class="st-empty" hidden><p>העגלה ריקה.</p><a class="st-cta" href="/shop/">לחנות</a></div>
  <div id="stCartWrap" class="st-cart" hidden>
    <div class="st-cart-lines" id="stLines"></div>
    <aside class="st-summary">
      <h2>פרטי הזמנה</h2>
      <form id="stOrderForm" novalidate>
        <div class="st-field"><label for="oName">שם מלא *</label><input id="oName" type="text" autocomplete="name" required></div>
        <div class="st-field"><label for="oPhone">טלפון *</label><input id="oPhone" type="tel" autocomplete="tel" required placeholder="050-0000000"></div>
        <div class="st-field"><label for="oEmail">אימייל לקבלה</label><input id="oEmail" type="email" autocomplete="email"></div>
        <div class="st-field"><label for="oCity">עיר</label><input id="oCity" type="text" autocomplete="address-level2"></div>
        <div class="st-field"><label for="oStreet">רחוב ומספר בית</label><input id="oStreet" type="text" autocomplete="street-address"></div>
        <div class="st-field"><label for="oNotes">הערות להזמנה</label><textarea id="oNotes" rows="2"></textarea></div>
        <input type="text" id="oWebsite" tabindex="-1" autocomplete="off" aria-hidden="true" class="sr-only">
        <div class="st-sum-row"><span>סכום ביניים</span><b id="stSubtotal"></b></div>
        <div class="st-sum-row st-sum-ship"><span>משלוח עם HFD</span><b id="stShip"></b></div>
        <p class="st-fine" id="stShipHint"></p>
        <div class="st-sum-row st-sum-total"><span>סה״כ לתשלום</span><b id="stTotal"></b></div>
        <label class="st-check"><input type="checkbox" id="oTerms" required> קראתי ואני מסכים/ה ל<a href="#" onclick="openLegal('terms');return false">תקנון ותנאי השימוש</a></label>
        <div class="cf-turnstile" data-sitekey="0x4AAAAAAD_-vMknZLNVdyY5" data-theme="auto"></div>
        <button class="st-cta" id="stSubmit" type="submit">שליחת הזמנה</button>
        <p class="st-fine">בשלב זה ההזמנה נשלחת אלינו כבקשה. נחזור אליכם בהקדם עם אישור וקישור לתשלום מאובטח. לא מבוצע חיוב באתר. משלוח ${SHIP_FEE} ₪, חינם בהזמנה מעל ${FREE_FROM} ₪.</p>
        <div class="form-error" id="stError" style="display:none"></div>
      </form>
      <div class="st-done" id="stDone" hidden>
        <h2>תודה! ההזמנה התקבלה</h2>
        <p>נחזור אליכם בהקדם עם אישור וקישור לתשלום. אפשר גם לכתוב לנו בוואטסאפ:</p>
        <a class="st-cta" id="stDoneWa" href="#" target="_blank" rel="noopener noreferrer">שלחו לנו בוואטסאפ</a>
      </div>
    </aside>
  </div>
</div></main>`;
  write('cart/index.html', page({
    title: 'העגלה שלך | NSF 3D', desc: 'העגלה שלך בחנות של NSF 3D.', url: '/cart/', body
  }).replace(`content="${ROBOTS}"`, 'content="noindex, follow"'));
}


// ───────── עמוד הדפסות UV ─────────
function uvPage() {
  const wa = 'https://wa.me/972559144386?text=' + encodeURIComponent('היי NSF 3D, אשמח להצעה להדפסת UV.\nמה רוצים להדפיס: \nעל איזה מוצר/חומר: \nכמות: \n(מצרף/ת תמונה בהודעה הבאה)');
  const uses = [
    ['מתנות אישיות', 'תמונה, שם או הקדשה על עץ, אקריליק, זכוכית או מתכת.'],
    ['שילוט ומיתוג לעסקים', 'לוגו וצבעים מדויקים על מוצרים ועל משטחים, בכמות קטנה או בסדרה.'],
    ['הדפסה עם מרקם', 'שכבות מורגשות למגע שנותנות תחושה תלת ממדית: לוגו בולט, פרטים וטקסטורות.'],
    ['שילוב עם חריטה ותלת מימד', 'אותו מוצר יכול לקבל גם חריטת לייזר וגם הדפסה צבעונית.']
  ];
  const faqs = [
    ['על אילו חומרים אפשר להדפיס?', 'על מגוון רחב של חומרים ומוצרים, למשל עץ, אקריליק, זכוכית, מתכת ועור. לא בטוחים אם המוצר שלכם מתאים? שלחו תמונה בוואטסאפ ונבדוק.'],
    ['אפשר להדפיס כל תמונה?', 'כן, אפשר להדפיס כל תמונה או עיצוב, גם עם מרקם מורגש למגע. מומלץ לשלוח קובץ באיכות טובה, ואם אין לכם נעזור בהכנה.'],
    ['כמה זה עולה?', 'המחיר נקבע לפי גודל ההדפסה, החומר, הכמות ורמת הפירוט. שולחים תמונה ומוצר ומקבלים הצעת מחיר.'],
    ['יש משלוח?', `כן, משלוח עם HFD לכל הארץ: ${SHIP_FEE} ₪, חינם בהזמנה מעל ${FREE_FROM} ₪.`]
  ];
  const body = `<main class="st-page"><div class="sw">
  <nav class="st-crumbs" aria-label="פירורי לחם"><a href="/">דף הבית</a> <span>›</span> <span>הדפסות UV</span></nav>
  <div class="sh"><h1 class="stitle">הדפסות UV בהתאמה אישית על מוצרים</h1>
  <p class="ssub">כל תמונה, לוגו או עיצוב, בצבע מלא ואפילו עם מרקם מורגש, על מגוון רחב של מוצרים וחומרים. סטודיו NSF 3D בבאר שבע, משלוחים לכל הארץ.</p></div>
  <a class="st-cta" style="max-width:420px" href="${wa}" target="_blank" rel="noopener noreferrer">שלחו תמונה וקבלו הצעת מחיר</a>
  <h2 class="st-cat-title" style="margin-top:44px">מה אפשר לעשות עם זה</h2>
  <div class="st-uses">${uses.map(u => `<div class="st-use"><h3>${esc(u[0])}</h3><p>${esc(u[1])}</p></div>`).join('')}</div>
  <h2 class="st-cat-title" style="margin-top:44px">איך זה עובד</h2>
  <ol class="st-steps"><li><b>שולחים</b> תמונה או עיצוב, ומספרים על איזה מוצר או חומר.</li><li><b>מקבלים</b> הצעת מחיר והדמיה לאישור.</li><li><b>מאשרים</b>, אנחנו מכינים ומשלחים, או שאפשר לאסוף.</li></ol>
  <h2 class="st-cat-title" style="margin-top:44px">שאלות נפוצות</h2>
  <div class="st-desc" style="margin-top:0">${faqs.map(f => `<h3 class="st-faq-q">${esc(f[0])}</h3><p>${esc(f[1])}</p>`).join('')}</div>
  <a class="st-cta" style="max-width:420px" href="${wa}" target="_blank" rel="noopener noreferrer">שלחו הודעה בוואטסאפ</a>
</div></main>`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Service', name: 'הדפסות UV בהתאמה אישית', serviceType: 'הדפסת UV על מוצרים וחומרים',
      provider: { '@type': 'LocalBusiness', name: 'NSF 3D', url: SITE + '/', address: { '@type': 'PostalAddress', addressLocality: 'באר שבע', addressCountry: 'IL' } },
      areaServed: 'IL', url: SITE + '/uv-printing/' },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(f => ({ '@type': 'Question', name: f[0], acceptedAnswer: { '@type': 'Answer', text: f[1] } })) }
  ];
  write('uv-printing/index.html', page({
    title: 'הדפסות UV בהתאמה אישית | הדפסה על מוצרים ועם מרקם | NSF 3D באר שבע',
    desc: 'הדפסות UV בהתאמה אישית בבאר שבע: כל תמונה או לוגו בצבע מלא ואפילו עם מרקם מורגש, על עץ, אקריליק, זכוכית, מתכת ועוד. הצעת מחיר בוואטסאפ, משלוחים לכל הארץ.',
    url: '/uv-printing/', ld, body
  }));
}

// ───────── הרצה ─────────
// ניקוי עמודי מוצר ישנים (מוצר שהוסר - העמוד נעלם)
const shopDir = path.join(ROOT, 'shop');
if (fs.existsSync(shopDir)) {
  const live = new Set(products.map(p => p.slug));
  for (const d of fs.readdirSync(shopDir)) {
    const full = path.join(shopDir, d);
    if (fs.statSync(full).isDirectory() && !live.has(d)) fs.rmSync(full, { recursive: true });
  }
}
patchHome();
shopIndex();
products.forEach(productPage);
cartPage();
uvPage();

// קבצי עזר: רשימת כתובות ל-sitemap
write('shop/_sitemap-urls.txt', ['/shop/', '/uv-printing/', ...products.map(p => `/shop/${p.slug}/`)].map(u => SITE + u).join('\n') + '\n');
console.log(`נבנו ${products.length} מוצרים ב-${cats.length} קטגוריות. מבצע: ${SALE_ON ? 'פעיל' : 'כבוי'}. מצב: ${PREVIEW ? 'בדיקה (noindex)' : 'פרודקשן'}`);
