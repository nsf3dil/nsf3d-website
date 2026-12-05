/* ══════════════════════════════════════════════
   NSF 3D - חנות: עגלה, עמוד מוצר, שליחת הזמנה
   נטען אחרי app.js (משתמש ב-SITE_CONFIG, getCookieConsent, WA_NUMBER, CONTACT_WORKER_URL)
   שלב 1: ההזמנה נשלחת אלינו כבקשה. אין כאן טיפול בכרטיסי אשראי ואין חיוב.
   ══════════════════════════════════════════════ */
(function(){
  'use strict';
  var CART_KEY = 'nsf-cart';
  var SHIP_FEE = 60, FREE_FROM = 999; // תואם ל-scripts/build-store.js ולשאלות הנפוצות
  var SALE = !!(typeof SITE_CONFIG !== 'undefined' && SITE_CONFIG.sale && SITE_CONFIG.sale.enabled);

  function $(s, r){ return (r||document).querySelector(s); }
  function $$(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
  function nis(n){ return Number(n).toLocaleString('en-US') + ' ₪'; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function eff(o){ return SALE && o.sale != null ? o.sale : o.reg; }

  // אירועי פיקסל - רק בהסכמת עוגיות
  function track(name, params){
    try{ if(window.fbq && typeof getCookieConsent === 'function' && getCookieConsent() === 'all') fbq('track', name, params || {}); }catch(e){}
  }

  /* ── עגלה ── */
  function getCart(){
    try{ var c = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); return Array.isArray(c) ? c : []; }catch(e){ return []; }
  }
  function saveCart(c){ try{ localStorage.setItem(CART_KEY, JSON.stringify(c)); }catch(e){} updateBadge(); }
  function cartCount(){ return getCart().reduce(function(n,l){ return n + (l.qty||0); }, 0); }
  function updateBadge(){
    var n = cartCount();
    $$('.nav-cart-count').forEach(function(b){ b.textContent = n; b.classList.toggle('on', n > 0); });
  }
  function lineKey(l){ return [l.pid, l.variantId, l.colorId || '', l.text || ''].join('|'); }
  function addLine(line){
    var cart = getCart(), k = lineKey(line), f = cart.filter(function(l){ return lineKey(l) === k; })[0];
    if(f) f.qty = Math.min(99, f.qty + line.qty); else cart.push(line);
    saveCart(cart);
  }
  function subtotalOf(cart){ return cart.reduce(function(s,l){ return s + unit(l) * l.qty; }, 0); }
  function shipOf(sub){ return sub >= FREE_FROM ? 0 : SHIP_FEE; }
  function unit(l){ return eff({ reg: l.priceRegular, sale: l.priceSale }); }

  /* ── מקטע ניווט: אייקון עגלה ── */
  document.addEventListener('DOMContentLoaded', updateBadge);
  window.addEventListener('storage', updateBadge);

  /* ══ עמוד מוצר ══ */
  function initProduct(){
    var el = $('#stProduct'); if(!el) return;
    var P = JSON.parse(el.textContent);
    var custom = P.type === 'custom';
    var state = { variant: P.variants[0], color: P.colors ? P.colors[0] : null, qty: 1 };

    function selVariant(){ var r = $('input[name=variant]:checked'); if(r){ P.variants.forEach(function(v){ if(v.id === r.value) state.variant = v; }); } }
    function selColor(){ var r = $('input[name=color]:checked'); if(r && P.colors){ P.colors.forEach(function(c){ if(c.id === r.value) state.color = c; }); var n = $('#stColorName'); if(n) n.textContent = state.color.label; } }
    function addonsSelected(){
      return $$('.st-addon-cb:checked').map(function(cb){
        var a = P.addons.filter(function(x){ return x.id === cb.value; })[0];
        var pr = a.byVariant ? a.byVariant[state.variant.id] : a;
        return { id: a.id, label: a.label, reg: pr.priceRegular, sale: pr.priceSale != null ? pr.priceSale : null };
      });
    }
    function render(){
      var v = state.variant;
      var html;
      var pre = P.priceFrom ? '<span class="p-from">החל מ-</span>' : '';
      if(v.priceSale != null){
        html = '<span class="price-regular p-now">' + pre + nis(v.priceRegular) + '</span><span class="price-sale">' + pre + '<s class="sale-old">' + nis(v.priceRegular) + '</s> <b class="sale-new">' + nis(v.priceSale) + '</b></span>';
      } else html = '<span class="p-now">' + pre + nis(v.priceRegular) + '</span>';
      $('#stPrice').innerHTML = html;
      $$('.st-addon-price').forEach(function(b){
        var a = P.addons.filter(function(x){ return x.id === b.getAttribute('data-addon'); })[0];
        var pr = a.byVariant ? a.byVariant[v.id] : a;
        b.textContent = '+' + nis(eff({ reg: pr.priceRegular, sale: pr.priceSale != null ? pr.priceSale : null }));
      });
      var wa = $('#stWa');
      if(wa) wa.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(waText());
    }
    function waText(){
      var t = custom ? 'היי NSF 3D, אשמח להדמיה חינם לפסלון בהתאמה אישית.\n' : 'היי NSF 3D, יש לי שאלה על: ' + P.name + '\n';
      t += (custom ? 'גובה: ' : 'אפשרות: ') + state.variant.label;
      var ad = addonsSelected();
      if(ad.length) t += '\nתוספות: ' + ad.map(function(a){ return a.label; }).join(', ');
      if(state.color) t += '\nצבע: ' + state.color.label;
      var tx = $('#stText'); if(tx && tx.value.trim()) t += '\nכיתוב: ' + tx.value.trim();
      var nt = $('#stNotes'); if(nt && nt.value.trim()) t += '\nהערות: ' + nt.value.trim();
      if(custom) t += '\n(מצרף/ת תמונה בהודעה הבאה)';
      return t;
    }

    $$('input[name=variant]').forEach(function(r){ r.addEventListener('change', function(){ selVariant(); render(); }); });
    $$('input[name=color]').forEach(function(r){ r.addEventListener('change', function(){ selColor(); render(); }); });
    $$('.st-addon-cb').forEach(function(c){ c.addEventListener('change', render); });
    ['#stText','#stNotes'].forEach(function(s){ var e = $(s); if(e) e.addEventListener('input', render); });

    var q = $('#stQty');
    if($('#stQtyMinus')) $('#stQtyMinus').addEventListener('click', function(){ state.qty = Math.max(1, state.qty - 1); q.textContent = state.qty; });
    if($('#stQtyPlus')) $('#stQtyPlus').addEventListener('click', function(){ state.qty = Math.min(99, state.qty + 1); q.textContent = state.qty; });

    var add = $('#stAdd');
    if(add) add.addEventListener('click', function(){
      selVariant(); selColor();
      var tx = $('#stText'), txt = tx ? tx.value.trim() : '';
      if(P.engraving && !txt){
        tx.focus(); tx.style.outline = '2px solid #dc2626';
        setTimeout(function(){ tx.style.outline = ''; }, 2500);
        toast('נא למלא את הכיתוב לחריטה');
        return;
      }
      var v = state.variant;
      addLine({ pid: P.id, slug: P.slug, name: P.name, image: P.image,
        variantId: v.id, variantLabel: P.variants.length > 1 ? v.label : '',
        colorId: state.color ? state.color.id : '', colorLabel: state.color ? state.color.label : '',
        text: txt, qty: P.noQty ? 1 : state.qty, priceRegular: v.priceRegular, priceSale: v.priceSale != null ? v.priceSale : null });
      track('AddToCart', { content_ids: [P.id], content_name: P.name, content_type: 'product', value: eff({ reg: v.priceRegular, sale: v.priceSale }) * state.qty, currency: 'ILS' });
      toast('נוסף לעגלה', '/cart/', 'לעגלה');
    });

    selVariant(); selColor(); render();
    track('ViewContent', { content_ids: [P.id], content_name: P.name, content_type: 'product', currency: 'ILS' });
  }

  var toastT;
  function toast(msg, href, label){
    var t = $('#stToast');
    if(!t){ t = document.createElement('div'); t.id = 'stToast'; t.className = 'st-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = esc(msg) + (href ? ' <a href="' + href + '">' + esc(label) + '</a>' : '');
    t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function(){ t.classList.remove('on'); }, 4000);
  }

  /* ══ עגלה ══ */
  function lineDesc(l){
    var d = [];
    if(l.variantLabel) d.push(l.variantLabel);
    if(l.colorLabel) d.push(l.colorLabel);
    if(l.text) d.push('כיתוב: ' + l.text);
    return d.join(' · ');
  }
  function orderText(cart, f){
    var t = '🛒 הזמנה מהחנות (NSF 3D)\n\n';
    cart.forEach(function(l, i){
      t += (i+1) + '. ' + l.name + (lineDesc(l) ? ' (' + lineDesc(l) + ')' : '') + ' x' + l.qty + ' = ' + nis(unit(l) * l.qty) + '\n';
    });
    var sub = subtotalOf(cart), sh = shipOf(sub);
    t += '\nסכום ביניים: ' + nis(sub) + '\nמשלוח: ' + (sh ? nis(sh) : 'חינם') + '\nסה״כ: ' + nis(sub + sh) + '\n';
    t += '\nשם: ' + f.name + '\nטלפון: ' + f.phone;
    if(f.email) t += '\nאימייל: ' + f.email;
    if(f.city || f.street) t += '\nכתובת: ' + [f.street, f.city].filter(Boolean).join(', ');
    if(f.notes) t += '\nהערות: ' + f.notes;
    return t;
  }
  function initCart(){
    var wrap = $('#stCartWrap'); if(!wrap) return;
    var linesEl = $('#stLines');
    function render(){
      var cart = getCart();
      $('#stCartEmpty').hidden = cart.length > 0;
      wrap.hidden = cart.length === 0;
      linesEl.innerHTML = cart.map(function(l, i){
        var img = l.image ? '<img src="' + esc(l.image) + '" alt="">' : '<div class="st-ph"><span class="st-ph-logo">NSF <b>3D</b></span></div>';
        return '<div class="st-line">' + img + '<div><h3><a href="/shop/' + esc(l.slug) + '/" style="color:inherit;text-decoration:none">' + esc(l.name) + '</a></h3><small>' + esc(lineDesc(l)) + '</small></div>' +
          '<div class="st-line-end"><div class="st-qty"><button type="button" data-i="' + i + '" data-d="-1" aria-label="הפחתה">−</button><output>' + l.qty + '</output><button type="button" data-i="' + i + '" data-d="1" aria-label="הוספה">+</button></div>' +
          '<span class="st-line-price">' + nis(unit(l) * l.qty) + '</span><button type="button" class="st-remove" data-i="' + i + '" data-rm="1">הסרה</button></div></div>';
      }).join('');
      var sub = subtotalOf(cart), sh = shipOf(sub);
      $('#stSubtotal').textContent = nis(sub);
      $('#stShip').textContent = sh ? nis(sh) : 'חינם';
      $('#stTotal').textContent = nis(sub + sh);
      $('#stShipHint').textContent = sh ? 'עוד ' + nis(FREE_FROM - sub) + ' למשלוח חינם' : 'מגיע לכם משלוח חינם';
    }
    linesEl.addEventListener('click', function(e){
      var b = e.target.closest('button'); if(!b) return;
      var cart = getCart(), i = +b.getAttribute('data-i'); if(!cart[i]) return;
      if(b.getAttribute('data-rm')) cart.splice(i, 1);
      else cart[i].qty = Math.max(1, Math.min(99, cart[i].qty + (+b.getAttribute('data-d'))));
      saveCart(cart); render();
    });

    var form = $('#stOrderForm');
    form.addEventListener('submit', function(e){
      e.preventDefault();
      var err = $('#stError'); err.style.display = 'none';
      function fail(m){ err.textContent = m; err.style.display = 'block'; }
      if($('#oWebsite').value.trim()) return; // honeypot
      var f = { name: $('#oName').value.trim(), phone: $('#oPhone').value.trim(), email: $('#oEmail').value.trim(),
        city: $('#oCity').value.trim(), street: $('#oStreet').value.trim(), notes: $('#oNotes').value.trim() };
      if(!f.name || !f.phone) return fail('נא למלא שם וטלפון');
      if(!/^[0-9\-\+\s]{9,15}$/.test(f.phone)) return fail('מספר הטלפון אינו תקין');
      if(f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return fail('כתובת האימייל אינה תקינה');
      if(!$('#oTerms').checked) return fail('יש לאשר את התקנון ותנאי השימוש');
      var cart = getCart(); if(!cart.length) return;
      var token = (typeof turnstile !== 'undefined') ? turnstile.getResponse() : '';
      if(!token) return fail('נא לאשר שאינך רובוט');
      var last = parseInt(localStorage.getItem('nsf-last-submit') || '0', 10);
      if(typeof SUBMIT_MIN_INTERVAL_MS !== 'undefined' && Date.now() - last < SUBMIT_MIN_INTERVAL_MS) return fail('נא להמתין מעט לפני שליחה נוספת');

      var text = orderText(cart, f), btn = $('#stSubmit');
      btn.disabled = true; btn.textContent = 'שולח...';
      fetch(CONTACT_WORKER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token, from_name: f.name, from_phone: f.phone, from_email: f.email, subject: 'הזמנה חדשה', message: text, website: '' }) })
        .then(function(r){ return r.json(); })
        .then(function(d){
          if(!d.success) throw new Error(d.error || 'send_failed');
          localStorage.setItem('nsf-last-submit', String(Date.now()));
          try{ if(typeof trackLead === 'function') trackLead('store_order'); }catch(e){}
          $('#stDoneWa').href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text);
          saveCart([]); form.hidden = true; $('#stDone').hidden = false;
          $$('.st-line-end button, #stLines button').forEach(function(x){ x.disabled = true; });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        })
        .catch(function(){
          btn.disabled = false; btn.textContent = 'שליחת הזמנה';
          if(typeof turnstile !== 'undefined') try{ turnstile.reset(); }catch(e){}
          fail('אירעה שגיאה בשליחה. אפשר לשלוח את ההזמנה בוואטסאפ במקום.');
          var a = document.createElement('a');
          a.className = 'st-cta-2'; a.target = '_blank'; a.rel = 'noopener noreferrer';
          a.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text);
          a.textContent = 'שליחת ההזמנה בוואטסאפ';
          if(!$('#stWaFallback')){ a.id = 'stWaFallback'; err.parentNode.insertBefore(a, err.nextSibling); }
        });
    });

    render();
    var c0 = getCart();
    if(c0.length) track('InitiateCheckout', { value: c0.reduce(function(s,l){ return s + unit(l) * l.qty; }, 0), currency: 'ILS', num_items: c0.length });
  }

  document.addEventListener('DOMContentLoaded', function(){ initProduct(); initCart(); });
})();
