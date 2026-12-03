/* על הגשר — דף ההזמנה ללקוחות */
(function () {
  const SB_URL = 'https://atyvnyfadjzedcdrrwpl.supabase.co', SB_KEY = 'sb_publishable_VYxvnQePn2dITBiFCyEAhA_Og_aEgPR';
  const $ = s => document.querySelector(s), app = $('#app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 });
  const money = n => '₪' + nf.format(Math.round(n * 100) / 100);
  const pad = n => String(n).padStart(2, '0');
  // אייקונים מצוירים (במקום אימוג'ים) — קו דק, בצבע הטקסט
  const IC = {
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8M7.5 8a2.5 2.5 0 1 1 4.5-1.5V8M16.5 8A2.5 2.5 0 1 0 12 6.5V8"/>',
    cal: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    flame: '<path d="M12 22c4 0 7-2.8 7-7 0-3.6-2.4-6.2-4.2-8.3-.4 2-1.4 3.2-2.6 3.8.3-3.4-1.2-6.3-4.2-8.5.2 3.6-2 5.8-3.4 8C3.5 12.2 5 22 12 22z"/><path d="M12 22c-1.7 0-3-1.3-3-3.2 0-1.8 1.4-3 3-4.8 1.6 1.8 3 3 3 4.8 0 1.9-1.3 3.2-3 3.2z"/>',
    bag: '<path d="M6 7h12l1.2 13a1 1 0 0 1-1 1.1H5.8a1 1 0 0 1-1-1.1z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'
  };
  const ic = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
  // טפסים שפורסמו לפני המעבר לכתובת החדשה מפנים לתמונות בכתובת הישנה
  const fixBase = s => String(s || '').replace(/^https:\/\/hadasa055999-debug\.github\.io\/al-hagesher\//, 'https://al-hagesher.github.io/');
  // רק תמונות וקישורי https בטוחים
  const safeImg = s => (s = fixBase(s), /^(data:image\/(png|jpe?g|webp|gif);base64,|https:\/\/|assets\/)/i.test(s) ? s : '');
  const safeUrl = s => /^https:\/\//i.test(String(s || '')) ? String(s) : '';
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const MONTHS = ['בינו׳', 'בפבר׳', 'במרץ', 'באפר׳', 'במאי', 'ביוני', 'ביולי', 'באוג׳', 'בספט׳', 'באוק׳', 'בנוב׳', 'בדצמ׳'];
  const fmtD = s => { const [, m, d] = s.split('-'); return `${+d}/${+m}`; };
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const params = new URLSearchParams(location.search);
  const preview = location.hash === '#preview';
  const slug = params.get('f') || '';
  const urlCoupon = (params.get('coupon') || '').trim().toUpperCase();
  const rpc = async (fn, body) => { const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
  const saved = (!preview && store.get('ag-customer')) || {};
  const DRAFT = 'ag-draft-' + slug;

  let cfg, cart = {}, notes = {}, noteOpen = {}, sending = false, cpOpen = false, cpErr = '';
  const st = { date: '', time: '', method: 'pickup', coupon: urlCoupon, address: saved.address || '', name: saved.name || '', phone: saved.phone || '', allergies: '', notes: '', policy: false, terms: false };

  // ---------- חישובים ----------
  // ישראל: התאריך של היום לפי שעון ירושלים
  const todayIL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  // שעת סגירה: ההזמנות ליום מסוים נסגרות leadDays ימים לפניו בשעה הזו (שעון ישראל). ריק = עד סוף היום.
  const cutMin = () => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(cfg.cutoffTime || '')); return m ? +m[1] * 60 + +m[2] : null; };
  const nowMinIL = () => { const n = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' })); return n.getHours() * 60 + n.getMinutes(); };
  const onlyDates = () => (Array.isArray(cfg.onlyDates) ? cfg.onlyDates : []).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s));
  const deadlineText = () => {
    const c = cutMin(), lead = +cfg.leadDays || 0; if (c === null) return '';
    return `ההזמנות לכל יום נסגרות ${lead === 0 ? 'באותו יום' : lead === 1 ? 'יום לפני' : lead + ' ימים לפני'} בשעה ${cfg.cutoffTime}`;
  };
  function availableDates() {
    const out = [], t = parse(todayIL()), only = onlyDates(), lead = +cfg.leadDays || 0, c = cutMin();
    for (let i = lead; i <= (cfg.maxDaysAhead || 30); i++) {
      const d = new Date(t); d.setDate(t.getDate() + i); const s = iso(d), day = cfg.days[d.getDay()];
      if (i === lead && c !== null && nowMinIL() >= c) continue; // עבר זמן הסגירה להיום הזה
      if (only.length ? !only.includes(s) : (!day || !day.on)) continue;
      if ((cfg.blocked || []).includes(s)) continue;
      const out1 = stockOn() && stockDate() === s && !stockLeft();
      out.push({ s, d, i, out: out1, full: out1 || (cfg.capacity > 0 && ((cfg.load || {})[s] || 0) >= cfg.capacity) });
    }
    return out;
  }
  function slots(dateStr) {
    if (!dateStr || !cfg.slotMinutes) return [];
    const day = cfg.days[parse(dateStr).getDay()]; if (!day) return [];
    const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
    const out = []; let m = toMin(day.from); const end = toMin(day.to);
    // להיום: רק שעות שעוד לא עברו (עם שעה מרווח)
    let min = -1; if (dateStr === todayIL()) { const n = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' })); min = n.getHours() * 60 + n.getMinutes() + 60; }
    for (; m <= end; m += cfg.slotMinutes) if (m >= min) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    return out;
  }
  const key = (id, opt) => id + '|' + (opt || '');
  const prodOf = id => cfg.products.find(x => x.id === id);
  const maxOf = p => +p.maxQty || 20;
  const qtyOf = p => p.options.length ? p.options.reduce((s, o) => s + (cart[key(p.id, o)] || 0), 0) : (cart[key(p.id, '')] || 0);
  // שורות הסל לפי סדר התפריט
  function lines() {
    const out = [];
    cfg.products.forEach(p => (p.options.length ? p.options : ['']).forEach(o => { const q = cart[key(p.id, o)] || 0; if (q > 0) out.push({ p, opt: o, q }); }));
    return out;
  }
  const count = () => lines().reduce((s, l) => s + l.q, 0);
  const minWord = () => String(cfg.minItemsWord || '').trim().slice(0, 20) || 'יחידות';
  const missing = n => { const left = +cfg.minItems - n; return left === 1 ? 'חסרה עוד אחת' : `חסרות עוד ${left}`; };
  // מינימום "או": מספיק X יחידות או סכום של ₪Y (כששניהם מוגדרים והאפשרות מסומנת)
  const minAny = () => !!cfg.minEither && +cfg.minItems > 1 && +cfg.minOrder > 0;
  const minMet = () => minAny() && (count() >= +cfg.minItems || subtotal() >= +cfg.minOrder);
  // מארז: מוצר עם טעמים שבו בוחרים כמה מכל טעם (למשל 3 תות + 3 דולצ'ה). הכמות ביחידות, המחיר למארז שלם
  const packOf = p => p.options.length && +p.pack > 1 ? Math.round(+p.pack) : 0;
  const unitP = p => packOf(p) ? p.price / packOf(p) : p.price;
  const r2 = x => Math.round(x * 100) / 100;
  const subtotal = () => r2(lines().reduce((s, l) => s + l.q * unitP(l.p), 0));
  const fee = () => st.method === 'delivery' && cfg.delivery.on ? (cfg.delivery.freeAbove > 0 && subtotal() >= cfg.delivery.freeAbove ? 0 : (+cfg.delivery.fee || 0)) : 0;
  // בדיקת קופון מיידית בדפדפן; השרת בודק שוב בשליחה וקובע את הסכום הסופי
  function coupon() {
    const code = (st.coupon || '').trim().toUpperCase(); if (!code) return null;
    const c = (cfg.coupons || []).find(x => String(x.code || '').toUpperCase() === code), sub = subtotal(), today = todayIL();
    if (!c) return { ok: false, code, fatal: true, reason: 'הקוד לא קיים או כבר לא פעיל' };
    if (c.to && c.to < today) return { ok: false, code, fatal: true, reason: 'הקוד פג תוקף' };
    if (c.from && c.from > today) return { ok: false, code, fatal: true, reason: 'הקוד עוד לא בתוקף' };
    if (+c.maxUses && (+c.uses || 0) >= +c.maxUses) return { ok: false, code, fatal: true, reason: 'הקוד כבר נוצל עד הסוף' };
    if (+c.minOrder && sub < +c.minOrder) return { ok: false, code: c.code, reason: `הקוד תקף בהזמנה מעל ${money(+c.minOrder)}` };
    const val = Math.max(+c.value || 0, 0);
    const d = c.type === 'percent' ? Math.round(sub * Math.min(val, 100)) / 100 : Math.min(val, sub);
    return { ok: true, code: c.code, discount: Math.round(d * 100) / 100, first: !!c.firstOrderOnly, once: !!c.oncePerCustomer };
  }
  // באנר "הקוד מחכה לך" — לקוחה שהגיעה מקישור עם קוד רואה מיד שהוא התקבל, עוד לפני שבחרה מוצרים
  let giftErr = '';
  function drawGift() {
    const box = $('#gift'); if (!box) return;
    const code = (st.coupon || '').trim().toUpperCase(), c = code && (cfg.coupons || []).find(x => String(x.code || '').toUpperCase() === code), r = code && coupon();
    if (!c || !r || r.fatal) { box.innerHTML = giftErr ? `<div class="gift bad"><span class="e">${ic('tag')}</span><div><b>${esc(giftErr)}</b><span>אפשר להזמין כרגיל, או להזין קוד אחר בסיכום ההזמנה.</span></div></div>` : ''; return; }
    const val = Math.max(+c.value || 0, 0), terms = [
      +c.minOrder ? `בהזמנה מעל ${money(+c.minOrder)}` : '', c.firstOrderOnly ? 'להזמנה ראשונה בלבד' : c.oncePerCustomer ? 'לשימוש חד־פעמי' : '', c.to ? `בתוקף עד ${fmtD(c.to)}` : ''
    ].filter(Boolean).join(' · ');
    box.innerHTML = `<div class="gift"><span class="e">${ic('gift')}</span><div><b>${c.type === 'percent' ? Math.min(val, 100) + '%' : money(val)} הנחה מחכה לך</b><span>קוד <span class="cptag">${esc(c.code)}</span> יופעל אוטומטית בסיכום ההזמנה${terms ? ' · ' + terms : ''}</span></div></div>`;
  }
  // ---------- מלאי: מכירה עד גמר המלאי (השרת סופר ומחזיר stockLeft; גם בודק שוב בשליחה) ----------
  const stockOn = () => !!(cfg.stock && cfg.stock.on && +cfg.stock.total > 0);
  const stockTotal = () => Math.round(+cfg.stock.total);
  const stockLeft = () => cfg.stockLeft == null ? stockTotal() : Math.max(0, Math.round(+cfg.stockLeft));
  // מלאי לתאריך מסירה מסוים (למשל שישי הזה) — המגבלה רק על היום הזה; בלי תאריך — על כל הימים
  const stockDate = () => /^\d{4}-\d{2}-\d{2}$/.test(String((cfg.stock && cfg.stock.date) || '')) ? cfg.stock.date : '';
  // המגבלה חלה כשנבחר יום המלאי — וגם כשעוד לא נבחר יום (כדי שלא יתמלא סל שאחר כך יידחה)
  const stockFor = d => stockOn() && (!stockDate() || !d || d === stockDate());
  const capped = () => stockFor(st.date) && count() >= stockLeft();
  const stockDay = () => stockDate() ? `יום ${DAYS[parse(stockDate()).getDay()]} ${fmtD(stockDate())}` : '';
  const stockWord = () => String((cfg.stock && cfg.stock.word) || cfg.minItemsWord || '').trim() || 'יחידות';
  // הטקסטים נכתבים בהגדרות הטופס באפליקציה: {n} = כמה נשארו, {p} = אחוז
  const stockFill = (s, left, pct) => String(s || '').replace(/\{n\}|\{N\}|\(N\)|\(n\)/g, left).replace(/\{p\}/g, pct);
  const outMsg = () => String((cfg.stock && cfg.stock.outMsg) || 'המלאי אזל — תודה רבה! ההזמנות נסגרו.');
  /* ספירה לאחור — "מלאי מוגבל": נקודה חיה, ספרות גדולות כמו שעון ספירה, פס מקטעים שמתרוקן ומשנה צבע
     (רגוע ← כתום ← אדום), ו"כבר הוזמנו" — כדי שירגישו שזה נגמר ושאחרות כבר הזמינו */
  let shownLeft = null, numAnim = 0;
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const digits = n => String(n).split('').map(d => `<span class="dg">${d}</span>`).join('');
  function drawStock() {
    const box = $('#stock'); if (!box || !stockOn()) return;
    const s = cfg.stock, left = stockLeft(), total = stockTotal(), pct = Math.round(left / total * 100), sold = Math.max(0, total - left);
    const dayTag = stockDay() ? `<span class="scar-day">${ic('cal')}${esc(stockDay())}</span>` : '';
    if (!left) {
      box.innerHTML = `<div class="scar out" role="status"><div class="scar-top">${dayTag}</div><div class="scar-stamp">אזל המלאי</div><p class="scar-outmsg">${esc(outMsg())}</p></div>`;
      shownLeft = 0; return;
    }
    const lvl = pct <= 20 ? 'low' : pct <= 50 ? 'mid' : 'ok';
    // המשפט מההגדרות: מה לפני המספר ומה אחריו
    const tpl = String(s.text || (s.show === 'percent' ? 'נשארו {p}% מהמלאי' : `נשארו {n} ${stockWord()}`)).replace(/\{N\}|\(N\)|\(n\)/g, '{n}');
    const parts = tpl.split('{n}'), before = stockFill(parts[0], left, pct).trim(), after = stockFill(parts.slice(1).join(String(left)), left, pct).trim();
    const side = stockFill(lvl === 'low' ? (s.lowText || 'כמעט נגמר!') : (s.sub || 'הזמנות עד גמר המלאי'), left, pct);
    const SEG = 20, on = Math.max(1, Math.ceil(left / total * SEG));
    box.innerHTML = `<div class="scar lvl-${lvl}" role="status" aria-label="${esc(before + ' ' + left + ' ' + after)}">
      <div class="scar-top"><span class="scar-live"><i></i>מלאי בזמן אמת</span>${dayTag}</div>
      <div class="scar-main">${before ? `<div class="scar-before">${esc(before)}</div>` : ''}<div class="scar-num" id="scarNum">${digits(shownLeft != null && !reduceMotion() ? shownLeft : left)}</div>${after ? `<div class="scar-after">${esc(after)}</div>` : ''}</div>
      <div class="scar-seg" aria-hidden="true">${Array.from({ length: SEG }, (_, i) => `<i class="${i < on ? 'on' : ''}${i === on - 1 ? ' edge' : ''}"></i>`).join('')}</div>
      <div class="scar-foot">${sold >= 5 ? `<span class="scar-sold">${ic('trend')}${sold} כבר הוזמנו</span>` : '<span></span>'}${side ? `<span class="scar-side">${lvl === 'low' ? ic('flame') : ''}${esc(side)}</span>` : ''}</div>
    </div>`;
    // המספר "יורד" עד הערך הנוכחי (בטעינה: מהמלאי המלא; אחר כך: מהערך הקודם)
    const from = shownLeft == null ? Math.min(total, left + Math.max(6, Math.round(sold * .35))) : shownLeft;
    shownLeft = left;
    if (from === left || reduceMotion()) return;
    const el = $('#scarNum'), t0 = performance.now(), dur = 900, id = ++numAnim;
    const step = now => {
      if (id !== numAnim || !el.isConnected) return;
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.innerHTML = digits(Math.round(from + (left - from) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // עדכון "כמה נשאר" מהשרת (כל דקה, ואחרי שליחה שנדחתה בגלל מלאי)
  async function refreshStock() {
    if (preview || !stockOn()) return;
    try { const n = await rpc('form_get', { p_slug: slug }); if (n && n.stock) { cfg.stock = n.stock; cfg.stockLeft = n.stockLeft; } } catch (e) { return; }
    drawStock(); drawBar();
  }
  const discount = () => { const c = coupon(); return c && c.ok ? c.discount : 0; };
  const total = () => Math.max(subtotal() + fee() - discount(), 0);
  const pay = () => cfg.pay || { mode: 'none' };
  const dueFor = t => pay().mode === 'full' ? t : pay().mode === 'deposit' ? Math.ceil(t * (pay().pct || 50) / 100) : 0;
  function payRule() {
    if (pay().mode === 'none') return '';
    const what = pay().mode === 'full' ? 'תשלום מלא' : `מקדמה של ${pay().pct || 50}%`, t = total();
    return `ההזמנה מאושרת רק לאחר ${what}${t ? ` (${money(dueFor(t))})` : ''} ב${safeUrl(pay().paybox) ? 'ביט או בפייבוקס' : 'ביט'}, תוך ${pay().hours || 24} שעות מהשליחה.`;
  }

  // ---------- טיוטה: מה שהלקוחה בחרה נשמר אם הדף נסגר בטעות ----------
  let draftT;
  function saveDraft() {
    if (preview) return;
    clearTimeout(draftT);
    draftT = setTimeout(() => store.set(DRAFT, { t: Date.now(), cart, notes, st: { date: st.date, time: st.time, method: st.method, coupon: st.coupon, address: st.address, name: st.name, phone: st.phone, allergies: st.allergies, notes: st.notes } }), 250);
  }
  function loadDraft() {
    if (preview) return;
    const d = store.get(DRAFT); if (!d || !d.t || Date.now() - d.t > 24 * 3600e3) return store.del(DRAFT);
    Object.entries(d.cart || {}).forEach(([k, q]) => {
      const i = k.indexOf('|'), p = prodOf(k.slice(0, i)), o = k.slice(i + 1);
      if (!p || (p.options.length ? !p.options.includes(o) : o !== '')) return;
      q = Math.min(Math.floor(+q) || 0, maxOf(p) * (packOf(p) || 1)); if (q > 0) cart[k] = q;
    });
    Object.entries(d.notes || {}).forEach(([id, t]) => { if (prodOf(id) && t) notes[id] = String(t).slice(0, 300); });
    Object.entries(d.st || {}).forEach(([k, v]) => { if (k in st && typeof v === 'string' && v && !(k === 'coupon' && urlCoupon)) st[k] = v; });
    if (st.method === 'delivery' && !cfg.delivery.on) st.method = 'pickup';
  }

  // ---------- טעינה ----------
  const emptyPage = html => { app.innerHTML = html; };
  async function load() {
    if (preview) { cfg = store.get('ag-form-preview'); if (!cfg) return emptyPage('<div class="empty">אין תצוגה מקדימה. פתחי אותה מתוך מסך הטופס באפליקציה.</div>'); }
    else {
      if (!slug) return emptyPage('<div class="empty">הקישור חסר. בקשי קישור חדש לטופס.</div>');
      try { cfg = await rpc('form_get', { p_slug: slug }); } catch (e) { cfg = undefined; }
      if (cfg === undefined) return emptyPage('<div class="empty">אין חיבור כרגע.<br><br><button class="btn ghost" data-reload>לנסות שוב</button></div>');
      if (!cfg) return emptyPage('<div class="empty">הטופס לא נמצא.</div>');
      // קישור ישן של טופס שהוחלף — מעבירים לטופס הנוכחי (עם קוד ההנחה, אם היה)
      if (cfg.moved && /^[a-z0-9]{6,20}$/.test(cfg.moved) && cfg.moved !== slug) {
        params.set('f', cfg.moved); location.replace(location.pathname + '?' + params.toString() + location.hash); return;
      }
    }
    cfg.products = (cfg.products || []).map(p => ({ ...p, options: Array.isArray(p.options) ? p.options.filter(Boolean) : [], price: +p.price || 0 }));
    cfg.delivery = cfg.delivery || {}; cfg.days = cfg.days || {};
    document.title = (cfg.title || 'הזמנה') + ' · ' + (cfg.bizName || 'על הגשר');
    const head = `${preview ? '<div class="preview-banner">תצוגה מקדימה — הזמנות לא נשלחות מכאן</div>' : ''}<div class="hero"><h1>${esc(cfg.title)}</h1>`;
    if (!cfg.open && !preview) return emptyPage(`${head}</div><div class="empty">${esc(cfg.closedMsg || 'ההזמנות סגורות כרגע')}</div>`);
    if (!cfg.products.length) return emptyPage(`${head}</div><div class="empty">התפריט מתעדכן — בקרוב</div>`);
    if (stockOn() && !stockDate() && !stockLeft() && !preview) return emptyPage(`${head}</div><div class="empty"><b>${esc(outMsg())}</b></div>`);
    // הזמנה שמולאה ושולמה (או לא) אבל לא נשלחה סופית — חוזרים אליה עם כפתור השליחה
    const pend = !preview && store.get(PENDING());
    if (pend && pend.res && pend.order && Date.now() - (+pend.at || 0) < 6 * 864e5) return done(pend.order, pend.res, pend.snap, true);
    if (pend) store.del(PENDING());
    loadDraft();
    // קוד שהגיע מהקישור (או נשמר בטיוטה) וכבר לא תקף — מסירים אותו ומסבירים, במקום שהלקוחה תגלה רק בסוף
    if (st.coupon) { const c = coupon(); if (c && c.fatal) { giftErr = `קוד ההנחה ${st.coupon.trim().toUpperCase().slice(0, 30)} לא התקבל: ${c.reason}`; st.coupon = ''; } }
    build();
  }

  // ---------- מוצר ----------
  const KZ = { parve: 'פרווה', dairy: 'חלבי' };
  function stepper(p, o) {
    const q = cart[key(p.id, o)] || 0, nm = esc(p.name + (o ? ' ' + o : ''));
    const cap = capped() ? ' cap' : ''; // המלאי נגמר — הכפתור נראה כבוי (לחיצה מסבירה למה)
    return `<div class="step">${q ? `<button type="button" class="${cap}" data-d="1" data-o="${esc(o)}" aria-label="הוספת ${nm}">+</button><output aria-live="polite" aria-label="כמות">${q}</output><button type="button" data-d="-1" data-o="${esc(o)}" aria-label="הפחתת ${nm}">−</button>`
      : `<button type="button" class="add${cap}" data-d="1" data-o="${esc(o)}" aria-label="הוספת ${nm} לסל">${cap ? 'אזל' : 'הוספה'}</button>`}</div>`;
  }
  function prodHtml(p) {
    const q = qtyOf(p), img = safeImg(p.img), badge = q ? `<span class="qb" aria-hidden="true">${q}</span>` : '';
    const pk = packOf(p);
    const price = `<div class="price">${money(p.price)}${pk ? ` <span>· מארז של ${pk}</span>` : p.unit ? ` <span>· ${esc(p.unit)}</span>` : ''}</div>`;
    const packSt = !pk ? '' : !q ? `<div class="packst">בוחרים ${pk} למארז — כמה שרוצים מכל טעם</div>`
      : q % pk ? `<div class="packst warn">נבחרו ${q % pk} מתוך ${pk}${q >= pk ? ` במארז ה־${Math.floor(q / pk) + 1}` : ''} — ${pk - q % pk === 1 ? 'חסרה עוד אחת' : `חסרות עוד ${pk - q % pk}`}</div>`
      : `<div class="packst ok">${ic('check')} ${q / pk === 1 ? 'מארז מלא' : `${q / pk} מארזים מלאים`} · ${money(q / pk * p.price)}</div>`;
    const noteHtml = !q ? '' : (p.note || noteOpen[p.id] || notes[p.id])
      ? `<label class="pnote"><span>${esc(p.note || 'הערה למוצר')}</span><input data-note maxlength="300" value="${esc(notes[p.id] || '')}" placeholder="${p.note ? '' : 'למשל: בלי אבקת סוכר'}"></label>`
      : '<button type="button" class="link sm" data-addnote>＋ הערה למוצר</button>';
    return `<div class="prod ${q ? 'in' : ''}" data-id="${esc(p.id)}">
      ${img ? `<button type="button" class="ph" data-zoom aria-label="הגדלת התמונה של ${esc(p.name)}"><img src="${esc(img)}" alt="" loading="lazy">${badge}</button>` : `<div class="ph">${esc(p.name[0] || '')}${badge}</div>`}
      <div class="info">
        <div class="name">${esc(p.name)}${KZ[p.kosher] ? `<span class="kz ${p.kosher}">${KZ[p.kosher]}</span>` : ''}${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ''}</div>
        ${p.desc ? `<div class="desc" data-more>${esc(p.desc)}</div>` : ''}
        ${p.allergens && p.allergens.length ? `<div class="alg">מכיל: ${p.allergens.map(esc).join(', ')}</div>` : ''}
        ${p.options.length ? `${price}<div class="optrows">${p.options.map(o => `<div class="optrow ${cart[key(p.id, o)] ? 'in' : ''}"><span>${esc(o)}</span>${stepper(p, o)}</div>`).join('')}</div>${packSt}`
          : `<div class="buy">${price}${stepper(p, '')}</div>`}
        ${noteHtml}
      </div></div>`;
  }
  function drawProd(id, focus) {
    const el = app.querySelector(`.prod[data-id="${CSS.escape(id)}"]`), p = prodOf(id); if (!el || !p) return;
    el.outerHTML = prodHtml(p);
    if (focus) { const n = app.querySelector(`.prod[data-id="${CSS.escape(id)}"]`); const b = n && (n.querySelector(`[data-d="${focus.d}"][data-o="${CSS.escape(focus.o)}"]`) || n.querySelector(`[data-d][data-o="${CSS.escape(focus.o)}"]`)); if (b) b.focus({ preventScroll: true }); }
  }

  // ---------- מתי / איך ----------
  function drawWhen() {
    const dates = availableDates(), box = $('#when'); if (!box) return;
    if (st.date && !dates.some(d => d.s === st.date && !d.full)) st.date = '';
    const sl = slots(st.date); if (st.time && !sl.includes(st.time)) st.time = '';
    const dl = deadlineText();
    if (!dates.length) { box.innerHTML = `<div class="err">אין כרגע תאריכים פנויים להזמנה.${dl ? `<br><small>${esc(dl)}.</small>` : ''}</div>`; return; }
    // כמה זמן נשאר להזמין ליום הראשון ברשימה, כשזה היום האחרון שאפשר
    const first = dates[0], c = cutMin(), soon = c !== null && first.i === (+cfg.leadDays || 0) ? c - nowMinIL() : null;
    box.innerHTML = `${dl ? `<p class="note deadline">${ic('clock')} ${esc(dl)}${soon !== null && soon > 0 ? ` · להזמנה ליום ${DAYS[first.d.getDay()]} נשארו ${soon >= 60 ? Math.floor(soon / 60) + ' שעות' + (soon % 60 ? ' ו־' + (soon % 60) + ' דק׳' : '') : soon + ' דקות'}` : ''}</p>` : ''}<div class="dates" id="dates">${dates.map(d => `<button type="button" class="dchip ${st.date === d.s ? 'on' : ''}" aria-pressed="${st.date === d.s}" data-date="${d.s}" ${d.full ? 'disabled' : ''} aria-label="יום ${DAYS[d.d.getDay()]} ${fmtD(d.s)}${d.full ? ' — מלא' : ''}"><small>${d.i === 0 ? 'היום' : d.i === 1 ? 'מחר' : 'יום ' + DAYS[d.d.getDay()]}</small><b>${d.d.getDate()}</b><small${!d.full && stockOn() && stockDate() === d.s ? ' class="left"' : ''}>${d.out ? 'אזל' : d.full ? 'מלא' : stockOn() && stockDate() === d.s ? `נשארו ${stockLeft()}` : MONTHS[d.d.getMonth()]}</small></button>`).join('')}</div>
      ${st.date && sl.length ? `<div class="lbl">שעה ${st.method === 'delivery' ? 'משוערת למשלוח' : 'לאיסוף'}</div><div class="times" id="times">${sl.map(t => `<button type="button" class="chip ${st.time === t ? 'on' : ''}" aria-pressed="${st.time === t}" data-time="${t}">${t}</button>`).join('')}</div>`
        : st.date && cfg.slotMinutes ? '<p class="note">לא נשארו שעות פנויות ביום הזה — אפשר לבחור יום אחר.</p>' : !st.date ? '<p class="note">בוחרים יום כדי לראות את השעות.</p>' : ''}`;
    const on = box.querySelector('.dchip.on'), row = $('#dates');
    if (on && row) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2;
  }
  function drawHow() {
    const box = $('#how'), dl = cfg.delivery; if (!box) return;
    box.innerHTML = `${dl.on ? `<div class="seg"><button type="button" data-m="pickup" aria-pressed="${st.method === 'pickup'}" class="${st.method === 'pickup' ? 'on' : ''}">איסוף עצמי</button><button type="button" data-m="delivery" aria-pressed="${st.method === 'delivery'}" class="${st.method === 'delivery' ? 'on' : ''}">משלוח${+dl.fee ? ' (' + money(+dl.fee) + ')' : ''}</button></div>` : ''}
      ${st.method === 'delivery' && dl.on ? `<label class="fld"><span>כתובת למשלוח *</span><input id="f_a" data-f="address" autocomplete="street-address" maxlength="200" value="${esc(st.address)}"><small class="ferr" id="e_f_a"></small></label>${dl.note ? `<p class="note">${esc(dl.note)}</p>` : ''}${+dl.freeAbove ? `<p class="note">משלוח חינם בהזמנה מעל ${money(+dl.freeAbove)}</p>` : ''}`
        : `<p class="note" style="margin-top:0">${ic('pin')} ${cfg.hasPickupAddress || (preview && cfg.pickupAddress) ? 'כתובת האיסוף תופיע מיד אחרי שליחת ההזמנה.' : 'כתובת האיסוף תישלח באישור ההזמנה.'}</p>`}`;
  }

  // ---------- שלד הדף (נבנה פעם אחת; אחר כך מתעדכנים רק החלקים שהשתנו) ----------
  let cats = [];
  function build() {
    cats = []; cfg.products.forEach(p => { const c = p.cat || ''; if (!cats.includes(c)) cats.push(c); });
    const onDays = [0, 1, 2, 3, 4, 5, 6].filter(i => cfg.days[i] && cfg.days[i].on), dl = cfg.delivery;
    const pills = [
      onlyDates().length ? '' : onDays.length === 7 ? 'כל יום' : onDays.length ? 'ימי ' + onDays.map(i => DAYS[i]).join(', ') : '',
      cutMin() !== null ? (+cfg.leadDays === 1 ? `הזמנה עד יום לפני, ${cfg.cutoffTime}` : +cfg.leadDays > 1 ? `הזמנה עד ${cfg.leadDays} ימים לפני, ${cfg.cutoffTime}` : `הזמנה עד ${cfg.cutoffTime} באותו יום`)
        : cfg.leadDays > 0 ? (cfg.leadDays === 1 ? 'להזמין יום מראש' : `להזמין ${cfg.leadDays} ימים מראש`) : '',
      minAny() ? `מינימום ${+cfg.minItems} ${minWord()} או ${money(+cfg.minOrder)}` : +cfg.minOrder ? `מינימום ${money(+cfg.minOrder)}` : '',
      !minAny() && +cfg.minItems > 1 ? `מינימום ${+cfg.minItems} ${minWord()}` : '',
      dl.on ? (+dl.freeAbove ? `משלוח חינם מעל ${money(+dl.freeAbove)}` : 'יש משלוחים') : 'איסוף עצמי'
    ].filter(Boolean);
    const fld = (id, k, label, extra) => `<label class="fld"><span>${label}</span><input id="${id}" data-f="${k}" value="${esc(st[k])}" ${extra || ''}><small class="ferr" id="e_${id}"></small></label>`;
    app.innerHTML = `
      ${preview ? '<div class="preview-banner">תצוגה מקדימה — הזמנות לא נשלחות מכאן</div>' : ''}
      <div class="hero"><h1>${esc(cfg.title)}</h1>${cfg.intro ? `<p class="intro">${esc(cfg.intro)}</p>` : ''}${String(cfg.daysNote || '').trim() ? `<div class="daysnote">${ic('cal')}<span>${esc(String(cfg.daysNote).trim().slice(0, 300))}</span></div>` : ''}<div class="pills">${pills.map(t => `<span class="pill">${esc(t)}</span>`).join('')}</div><div id="stock"></div><div id="gift" aria-live="polite"></div></div>
      <section id="s-menu"><h2><span class="n">1</span>מה להזמין?</h2>
        ${cats.length > 1 ? `<nav class="cats" id="cats" aria-label="קטגוריות">${cats.map((c, i) => `<button type="button" data-cat="${i}" class="${i ? '' : 'on'}">${esc(c || 'עוד')}</button>`).join('')}</nav>` : ''}
        ${cats.map((c, i) => `<div class="catsec" id="cat-${i}" data-ci="${i}">${cats.length > 1 ? `<h3 class="cat">${esc(c || 'עוד')}</h3>` : ''}<div class="card">${cfg.products.filter(p => (p.cat || '') === c).map(prodHtml).join('')}</div></div>`).join('')}
      </section>
      <section id="s-when"><h2><span class="n">2</span>מתי?</h2><div id="when"></div></section>
      <section id="s-how"><h2><span class="n">3</span>${dl.on ? 'איסוף או משלוח' : 'איסוף עצמי'}</h2><div id="how"></div></section>
      <section id="s-details"><h2><span class="n">4</span>הפרטים שלך</h2>
        ${fld('f_n', 'name', 'שם מלא *', 'autocomplete="name" maxlength="80"')}
        ${fld('f_p', 'phone', 'טלפון *', 'type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="050-0000000"')}
        ${fld('f_al', 'allergies', 'אלרגיות / רגישויות', 'maxlength="200" placeholder="למשל: ללא אגוזים"')}
        <label class="fld"><span>הערות להזמנה (הקדשה, בקשות מיוחדות)</span><textarea id="f_no" data-f="notes" rows="3" maxlength="600">${esc(st.notes)}</textarea></label>
      </section>
      <section id="s-sum"><h2><span class="n">5</span>סיכום ההזמנה</h2>
        <div class="card sumcard" id="sum"></div>
        <div class="paybox-note" id="payNote" hidden></div>
        ${cfg.cancellationPolicy ? `<details class="policy-box"><summary>${ic('doc')} מדיניות ביטולים — חשוב לקרוא</summary><div class="policy-text">${esc(cfg.cancellationPolicy)}</div></details><label class="check" id="c_policy"><input type="checkbox" id="f_policy"><span>אישור: קראתי את מדיניות הביטולים</span></label>` : ''}
        ${cfg.terms ? `<label class="check" id="c_terms"><input type="checkbox" id="f_terms"><span>${esc(cfg.terms)}</span></label>` : ''}
        <div id="err"></div>
      </section>
      <footer>${esc(cfg.bizName || 'על הגשר')} · ההזמנה תאושר סופית לאחר אישור בעלת העסק</footer>`;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="bar"><div class="in"><button type="button" class="total" id="tot" aria-label="פתיחת הסל"></button><button type="button" class="btn" id="cta"></button></div></div>
      <div class="toast" id="toast" role="status"></div>
      <dialog class="sheet" id="cartDlg" aria-label="הסל שלי"><div class="sh-head"><h3>הסל שלי</h3><button type="button" class="x" data-shclose aria-label="סגירה">${ic('x')}</button></div><div class="sh-body" id="cartBody"></div><div id="cartMsg"></div><div class="sh-foot"><button type="button" class="btn ghost" data-shclose>עוד מוצרים</button><button type="button" class="btn" data-cartgo>המשך</button></div></dialog>
      <dialog class="zoom" id="imgDlg"><img alt=""><p></p></dialog>`);
    // יום המלאי (למשל שישי הזה) נבחר מראש — אפשר להחליף ליום אחר
    if (stockOn() && stockDate() && !st.date && availableDates().some(d => d.s === stockDate() && !d.full)) st.date = stockDate();
    drawWhen(); drawHow(); drawSum(); drawBar(); drawGift(); drawStock(); spy();
    if (stockOn() && !preview) setInterval(() => { if (document.visibilityState === 'visible' && !sending) refreshStock(); }, 60000);
    if (count()) toast('מה שנבחר קודם נשמר');
  }
  // הדגשת הקטגוריה שנמצאת עכשיו על המסך
  function spy() {
    const nav = $('#cats'); if (!nav || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const b = nav.querySelector(`[data-cat="${e.target.dataset.ci}"]`); if (!b || b.classList.contains('on')) return;
      nav.querySelectorAll('.on').forEach(x => x.classList.remove('on')); b.classList.add('on');
      nav.scrollLeft += b.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - b.offsetWidth) / 2;
    }), { rootMargin: '-70px 0px -65% 0px' });
    app.querySelectorAll('.catsec').forEach(s => io.observe(s));
  }

  // ---------- סיכום, סרגל תחתון וסל ----------
  const lineName = l => `${l.q} × ${esc(l.p.name)}${l.opt ? ' (' + esc(l.opt) + ')' : ''}`;
  const firstOf = l => !l.p.options.length || l.opt === l.p.options.find(o => cart[key(l.p.id, o)] > 0);
  function totalsHtml() {
    const f = fee(), c = coupon(), t = total(), due = dueFor(t);
    return `${st.method === 'delivery' && cfg.delivery.on ? `<div class="sl"><span>משלוח</span><span>${f ? money(f) : 'חינם'}</span></div>` : ''}
      ${c && c.ok ? `<div class="sl cpn ok"><span>קוד הנחה <span class="cptag">${esc(c.code)}</span><button type="button" class="x" data-cpx aria-label="הסרת קוד ההנחה">${ic('x')}</button>${c.first ? '<small>להזמנה ראשונה בלבד</small>' : c.once ? '<small>לשימוש חד־פעמי</small>' : ''}</span><span>−${money(c.discount)}</span></div>`
        : c ? `<div class="sl cpn soft"><span><span class="cptag">${esc(c.code)}</span> ${esc(c.reason)}<button type="button" class="x" data-cpx aria-label="הסרת קוד ההנחה">${ic('x')}</button></span><span></span></div>` : ''}
      <div class="sl tot"><span>סה״כ</span><span>${money(t)}</span></div>
      ${due && pay().mode === 'deposit' ? `<div class="sl due"><span>מקדמה לאישור ההזמנה (${pay().pct || 50}%)</span><span>${money(due)}</span></div>` : ''}`;
  }
  function drawSum() {
    const box = $('#sum'); if (!box) return; const ls = lines();
    const hadFocus = document.activeElement && document.activeElement.id === 'f_cp';
    const cp = !(cfg.coupons && cfg.coupons.length) || st.coupon ? '' : cpOpen
      ? `<div class="cpform"><input id="f_cp" maxlength="30" placeholder="קוד הנחה" autocapitalize="characters" autocomplete="off" aria-label="קוד הנחה"><button type="button" class="btn soft sm" data-cpapply>החלה</button></div><small class="ferr" id="cpErr">${esc(cpErr)}</small>`
      : `<button type="button" class="link sm" data-cpopen>יש לך קוד הנחה?</button>${cpErr ? `<small class="ferr">${esc(cpErr)}</small>` : ''}`;
    box.innerHTML = ls.length ? `${ls.map(l => `<div class="sl"><span>${lineName(l)}${notes[l.p.id] && firstOf(l) ? `<small>${esc(notes[l.p.id])}</small>` : ''}</span><span>${money(r2(l.q * unitP(l.p)))}</span></div>`).join('')}
      ${st.date ? `<div class="sl"><span><i>${st.method === 'delivery' ? 'משלוח' : 'איסוף'}:</i> יום ${DAYS[parse(st.date).getDay()]} ${fmtD(st.date)}${st.time ? ' · ' + st.time : ''}</span><span></span></div>` : ''}
      ${totalsHtml()}${cp}` : `<p class="empty-sum">עוד לא נבחרו מוצרים.</p>${st.coupon ? `<div class="sl cpn ok"><span>קוד הנחה <span class="cptag">${esc(st.coupon.trim().toUpperCase())}</span><button type="button" class="x" data-cpx aria-label="הסרת קוד ההנחה">${ic('x')}</button><small>ההנחה תחושב אחרי בחירת המוצרים</small></span><span></span></div>` : ''}${cp}`;
    if (hadFocus && $('#f_cp')) $('#f_cp').focus({ preventScroll: true });
    const pn = $('#payNote'), rule = payRule() || cfg.payInfo || '';
    if (pn) { pn.hidden = !rule; pn.innerHTML = rule ? ic('card') + '<span>' + esc(rule) + '</span>' : ''; }
  }
  // הצעד הבא שחסר — הכפתור הראשי מוביל אליו
  function nextStep() {
    const n = count();
    if (!n) return { label: 'בחירת מוצרים', go: '#s-menu' };
    if (stockFor(st.date) && n > stockLeft()) return stockLeft() ? { label: `נשארו רק ${stockLeft()} — להקטין כמות`, go: '#s-menu', msg: `נשארו רק ${stockLeft()} ${stockWord()} במלאי — נא להוריד ${n - stockLeft()}` } : { label: 'המלאי אזל', go: '#stock', msg: 'המלאי אזל' };
    // מארז שלא הושלם (למשל נבחרו 4 מתוך 6)
    const openPack = cfg.products.find(p => packOf(p) && qtyOf(p) % packOf(p));
    if (openPack) { const left = packOf(openPack) - qtyOf(openPack) % packOf(openPack), miss = left === 1 ? 'חסרה עוד אחת' : `חסרות עוד ${left}`;
      return { label: `להשלמת המארז (${miss})`, go: `.prod[data-id="${CSS.escape(openPack.id)}"]`, msg: `ב${openPack.name} צריך ${packOf(openPack)} במארז — ${miss}` }; }
    if (minAny() && !minMet()) return { label: `${missing(n)} למינימום`, go: '#s-menu', msg: `ההזמנה המינימלית היא ${+cfg.minItems} ${minWord()} או ${money(+cfg.minOrder)} — ${missing(n)}, או עוד ${money(cfg.minOrder - subtotal())}` };
    if (!minAny() && +cfg.minItems > 1 && n < +cfg.minItems) return { label: `${missing(n)} למינימום`, go: '#s-menu', msg: `ההזמנה המינימלית היא ${+cfg.minItems} ${minWord()} — ${missing(n)}` };
    if (!minAny() && +cfg.minOrder && subtotal() < +cfg.minOrder) return { label: `עוד ${money(cfg.minOrder - subtotal())} למינימום`, go: '#s-menu', msg: `סכום ההזמנה המינימלי הוא ${money(+cfg.minOrder)}` };
    if (!st.date) return { label: 'לבחירת תאריך', go: '#s-when', pulse: '#dates' };
    if (cfg.slotMinutes && slots(st.date).length && !st.time) return { label: 'לבחירת שעה', go: '#times', pulse: '#times' };
    if (st.method === 'delivery' && st.address.trim().length < 3) return { label: 'למילוי כתובת', focus: '#f_a' };
    if (!st.name.trim()) return { label: 'המשך לפרטים', focus: '#f_n' };
    if (!st.phone.trim()) return { label: 'המשך לפרטים', focus: '#f_p' };
    // כשנדרש תשלום: הטופס נקלט, ו"שליחת ההזמנה" הסופית היא אחרי התשלום (במסך הבא)
    return { label: dueFor(total()) > 0 ? 'המשך לתשלום' : 'שליחת הזמנה', send: true };
  }
  let lastTotal = null;
  function drawBar() {
    const tot = $('#tot'), cta = $('#cta'); if (!tot) return;
    const n = count(), t = total(), d = discount(), due = dueFor(t);
    tot.innerHTML = `<b>${money(t)}</b><span>${n ? (n === 1 ? 'פריט אחד' : n + ' פריטים') + (fee() ? ' · כולל משלוח' : '') + (d ? ` · הנחה ${money(d)}` : '') + (due && pay().mode === 'deposit' ? ` · מקדמה ${money(due)}` : '') + ' · לצפייה בסל' : 'הסל ריק'}</span>`;
    tot.disabled = !n;
    if (lastTotal !== null && lastTotal !== t) { tot.classList.remove('bump'); void tot.offsetWidth; tot.classList.add('bump'); }
    lastTotal = t;
    cta.textContent = sending ? 'שולחת…' : nextStep().label; cta.disabled = sending;
  }
  function drawCart() {
    const body = $('#cartBody'); if (!body) return; const ls = lines(), sub = subtotal(), dl = cfg.delivery;
    if (!ls.length) { $('#cartDlg').close(); return; }
    const prog = (target, text, have = sub) => `<div class="prog">${text}<div><i style="width:${Math.min(100, Math.round(have / target * 100))}%"></i></div></div>`;
    const n = count(), mi = +cfg.minItems;
    body.innerHTML = `${ls.map(l => `<div class="cl" data-id="${esc(l.p.id)}"><div class="cn"><b>${esc(l.p.name)}</b>${l.opt ? `<span>${esc(l.opt)}</span>` : ''}<small>${packOf(l.p) ? money(l.p.price) + ' למארז של ' + packOf(l.p) : money(l.p.price)}</small></div>${stepper(l.p, l.opt)}<div class="cpr">${money(r2(l.q * unitP(l.p)))}</div></div>`).join('')}
      ${minAny() ? (minMet() ? '' : prog(+cfg.minOrder, `להגעה למינימום: עוד ${money(cfg.minOrder - sub)}, או ${mi - n === 1 ? 'עוד אחת' : `עוד ${mi - n} ${minWord()}`}`, Math.max(sub, n / mi * cfg.minOrder)))
        : mi > 1 && n < mi ? prog(mi, `${missing(n)} כדי להגיע למינימום של ${mi} ${minWord()}`, n) : ''}
      ${!minAny() && +cfg.minOrder && sub < +cfg.minOrder ? prog(+cfg.minOrder, `עוד ${money(cfg.minOrder - sub)} להזמנה המינימלית (${money(+cfg.minOrder)})`) : ''}
      ${dl.on && st.method === 'delivery' && +dl.freeAbove && +dl.fee && sub < +dl.freeAbove ? prog(+dl.freeAbove, `עוד ${money(dl.freeAbove - sub)} למשלוח חינם`) : ''}
      ${totalsHtml()}`;
    $('#cartMsg').textContent = '';
  }
  let toastT;
  function toast(msg) { const el = $('#toast'); if (!el) return; el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2800); }
  const redraw = () => { drawSum(); drawBar(); drawGift(); if ($('#cartDlg') && $('#cartDlg').open) drawCart(); saveDraft(); };
  function setQty(id, o, d) {
    const p = prodOf(id); if (!p) return; const k = key(id, o), max = maxOf(p), cur = cart[k] || 0, pk = packOf(p);
    if (d > 0 && stockFor(st.date) && count() >= stockLeft()) return toast(stockLeft() ? `נשארו רק ${stockLeft()} ${stockWord()} במלאי` : 'המלאי אזל');
    if (d > 0 && pk && qtyOf(p) >= max * pk) return toast(`אפשר להזמין עד ${max} מארזים`);
    if (d > 0 && !pk && cur >= max) return toast(`אפשר להזמין עד ${max} מ${p.name}`);
    const q = Math.max(cur + d, 0); if (q) cart[k] = q; else delete cart[k];
    if (!qtyOf(p)) { delete notes[id]; delete noteOpen[id]; }
  }
  function go(step) {
    if (step.msg) toast(step.msg);
    const el = $(step.focus || step.go); if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: step.focus ? 'center' : 'start' });
    if (step.focus) setTimeout(() => el.focus({ preventScroll: true }), 350);
    const pu = step.pulse && $(step.pulse); if (pu) { pu.classList.remove('pulse'); void pu.offsetWidth; pu.classList.add('pulse'); }
  }
  function applyCoupon() {
    const inp = $('#f_cp'), code = inp ? inp.value.trim().toUpperCase() : ''; if (!code) return;
    st.coupon = code; const c = coupon();
    giftErr = '';
    if (c && c.fatal) { st.coupon = ''; cpErr = c.reason; drawSum(); drawGift(); const i = $('#f_cp'); if (i) { i.value = code; i.classList.add('bad'); i.focus({ preventScroll: true }); } return; }
    cpErr = ''; cpOpen = false; redraw();
    toast(c && c.ok ? `קוד ההנחה הופעל — חסכת ${money(c.discount)}` : c ? c.reason : '');
  }

  // ---------- אירועים ----------
  document.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-reload]')) { location.reload(); return; }
    if (!cfg || !$('#tot')) return;
    const dlg = t.closest('dialog');
    if (dlg && (t === dlg || dlg.id === 'imgDlg' || t.closest('[data-shclose]'))) { dlg.close(); return; }
    const d = t.closest('[data-d]'), row = t.closest('[data-id]');
    if (d && row) {
      const id = row.dataset.id, o = d.dataset.o || '', capBefore = capped(); setQty(id, o, +d.dataset.d);
      if (capped() !== capBefore) cfg.products.forEach(p => p.id !== id && drawProd(p.id)); // הגענו/ירדנו מגבול המלאי — כל הכפתורים מתעדכנים
      drawProd(id, row.classList.contains('prod') ? { d: d.dataset.d, o } : null); redraw(); return;
    }
    if (t.closest('[data-cartgo]')) { $('#cartDlg').close(); const s = nextStep(); if (s.send) go({ go: '#s-sum' }); else go(s); return; }
    if (row && row.classList.contains('prod')) {
      const id = row.dataset.id, p = prodOf(id);
      if (t.closest('[data-zoom]')) { const dl = $('#imgDlg'); dl.querySelector('img').src = safeImg(p.img); dl.querySelector('p').textContent = p.name; dl.showModal(); return; }
      if (t.closest('[data-addnote]')) { noteOpen[id] = true; drawProd(id); const i = app.querySelector(`.prod[data-id="${CSS.escape(id)}"] [data-note]`); if (i) i.focus(); return; }
      const more = t.closest('[data-more]'); if (more) more.classList.toggle('open');
      return;
    }
    const cat = t.closest('[data-cat]'); if (cat) { const s = $('#cat-' + cat.dataset.cat); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const dt = t.closest('[data-date]'); if (dt && !dt.disabled) { st.date = dt.dataset.date; drawWhen(); redraw(); return; }
    const tm = t.closest('[data-time]'); if (tm) { st.time = tm.dataset.time; drawWhen(); redraw(); return; }
    const m = t.closest('[data-m]'); if (m) { st.method = m.dataset.m; drawHow(); drawWhen(); redraw(); return; }
    if (t.closest('[data-cpopen]')) { cpOpen = true; cpErr = ''; drawSum(); const i = $('#f_cp'); if (i) i.focus(); return; }
    if (t.closest('[data-cpapply]')) return applyCoupon();
    if (t.closest('[data-cpx]')) { st.coupon = ''; cpErr = ''; cpOpen = false; redraw(); return; }
    if (t.closest('#tot')) { if (count()) { drawCart(); $('#cartDlg').showModal(); } return; }
    if (t.closest('#cta')) { const s = nextStep(); if (s.send) send(); else go(s); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'f_cp') { e.preventDefault(); applyCoupon(); } });
  document.addEventListener('input', e => {
    const t = e.target; if (!cfg) return;
    if (t.matches('[data-note]')) { const row = t.closest('.prod'); if (row) { notes[row.dataset.id] = t.value; if (!t.value) delete notes[row.dataset.id]; } drawSum(); saveDraft(); return; }
    if (t.dataset.f) { st[t.dataset.f] = t.value; t.classList.remove('bad'); const er = $('#e_' + t.id); if (er) er.textContent = ''; drawBar(); saveDraft(); return; }
    if (t.id === 'f_cp') { t.classList.remove('bad'); const er = $('#cpErr'); if (er) er.textContent = ''; cpErr = ''; return; }
    if (t.id === 'f_policy' || t.id === 'f_terms') { st[t.id.slice(2)] = t.checked; const c = $('#c_' + t.id.slice(2)); if (c) c.classList.remove('bad'); }
  });

  // ---------- שליחה ----------
  function fieldErr(id, msg) {
    const el = $('#' + id), er = $('#e_' + id); if (!el) return toast(msg);
    el.classList.add('bad'); if (er) er.textContent = msg;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => el.focus({ preventScroll: true }), 350);
  }
  function checkErr(k, msg) { const c = $('#c_' + k); if (c) { c.classList.add('bad'); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); } toast(msg); }
  function banner(msg) { const el = $('#err'); if (!el) return toast(msg); el.innerHTML = `<div class="err" role="alert">${esc(msg)}</div>`; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  function validate() {
    const s = nextStep(); if (!s.send) { go(s); return false; }
    if (st.name.trim().length < 2) { fieldErr('f_n', 'נא למלא שם מלא'); return false; }
    const digits = st.phone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 13) { fieldErr('f_p', 'נא למלא מספר טלפון תקין'); return false; }
    if ($('#f_policy') && !$('#f_policy').checked) { checkErr('policy', 'נא לאשר את מדיניות הביטולים'); return false; }
    if ($('#f_terms') && !$('#f_terms').checked) { checkErr('terms', 'נא לאשר את התנאים'); return false; }
    return true;
  }
  async function send() {
    if (sending || !validate()) return;
    const c = coupon(), ls = lines(), seen = {};
    const order = { v: 2, name: st.name.trim(), phone: st.phone.trim(), date: st.date, time: st.time, method: st.method, address: st.method === 'delivery' ? st.address.trim() : '',
      allergies: st.allergies.trim(), notes: st.notes.trim(), couponCode: c && c.ok ? c.code : '',
      items: ls.map(l => { const note = !seen[l.p.id] && notes[l.p.id] ? notes[l.p.id].trim() : ''; seen[l.p.id] = 1; return { id: l.p.id, qty: l.q, option: l.opt || '', note }; }) };
    const snap = { ls, fee: fee(), sub: subtotal() };
    if (preview) return done(order, { ok: true, ref: '1234', total: total(), due: dueFor(total()) }, snap);
    sending = true; $('#err').innerHTML = ''; drawBar();
    let res;
    try { res = (await rpc('form_submit', { p_slug: slug, p_order: order }))[0]; }
    catch (e) { sending = false; drawBar(); return banner('אין חיבור לאינטרנט כרגע. ההזמנה לא נשלחה — אפשר לנסות שוב בעוד רגע.'); }
    sending = false;
    if (res && res.ok) {
      store.set('ag-customer', { name: order.name, phone: order.phone, address: order.address || saved.address || '' }); clearTimeout(draftT); store.del(DRAFT);
      return done(order, res, snap);
    }
    const msg = res && res.msg ? res.msg : 'משהו השתבש. אפשר לנסות שוב';
    if (/^נשארו רק|^המלאי אזל/.test(msg)) { await refreshStock(); drawBar(); banner(msg); toast(msg); return; }
    if (/^קוד ההנחה/.test(msg)) { st.coupon = ''; cpErr = msg; cpOpen = false; redraw(); toast(msg); $('#sum').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (/מלא|זמין להזמנה|סגור|אין איסוף/.test(msg)) { try { const n = await rpc('form_get', { p_slug: slug }); if (n) { cfg.load = n.load; cfg.blocked = n.blocked; cfg.days = n.days || cfg.days; cfg.capacity = n.capacity; } } catch (e) { } st.date = ''; st.time = ''; drawWhen(); redraw(); toast(msg); go({ go: '#s-when', pulse: '#dates' }); return; }
    drawBar(); banner(msg);
    if (/לא זמין. (רענני|יש לרענן)/.test(msg)) setTimeout(() => location.reload(), 2500);
  }

  // ---------- מסך הסיום: תשלום, כתובת איסוף, וואטסאפ ----------
  const BIT_PKG = 'com.bnhp.payments.paymentsapp';
  function bitTarget() {
    const link = safeUrl(pay().bitLink), ua = navigator.userAgent || '';
    if (link) return { href: link, blank: true, direct: true };
    if (/Android/i.test(ua)) return { href: `intent://www.bitpay.co.il/app/#Intent;scheme=https;package=${BIT_PKG};S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=' + BIT_PKG)};end` };
    if (/iPhone|iPad|iPod/i.test(ua)) return { href: 'https://apps.apple.com/il/app/bit/id1182007739', blank: true };
    return null;
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
  }
  const PENDING = () => 'ag-pending-' + slug;
  let leaveGuard = null;
  function done(order, res, snap, resumed) {
    const d = parse(order.date), sum = +res.total, due = +res.due, off = Math.round((snap.sub + snap.fee - sum) * 100) / 100, first = esc(order.name.split(' ')[0]);
    const when = `יום ${DAYS[d.getDay()]} ${fmtD(order.date)}${order.time ? ' בשעה ' + order.time : ''}`;
    const text = `היי! שלחתי הזמנה #${res.ref} בטופס\n` + snap.ls.map(l => `• ${l.q} × ${l.p.name}${l.opt ? ' (' + l.opt + ')' : ''}`).join('\n') +
      `\n${when} · ${order.method === 'delivery' ? 'משלוח ל' + order.address : 'איסוף עצמי'}\nסה״כ: ${money(sum)}${due > 0 ? `\nלתשלום לאישור: ${money(due)}` : ''}\n${order.name}`;
    ['.bar', '#toast', '#cartDlg', '#imgDlg'].forEach(s => { const el = $(s); if (el) el.remove(); });
    const needPay = due > 0, bit = pay().bit ? String(pay().bit) : '', bitDigits = bit.replace(/\D/g, ''), pb = safeUrl(pay().paybox), bt = bitTarget();
    const bitHint = bt && bt.direct ? 'הכפתור פותח את ביט עם הפרטים שלי. נשאר רק לאשר את הסכום.' : bt ? 'הכפתור מעתיק את המספר שלי ופותח את ביט. שם: העברה ← הדבקת המספר ← הסכום.' : 'פותחים את ביט בטלפון ומעבירים למספר הזה.';
    const payHtml = needPay ? `<div class="pay-step">
        <div class="due">${money(due)}</div>
        <p class="note">${pay().mode === 'full' ? 'תשלום מלא' : 'מקדמה'} לאישור ההזמנה, תוך ${pay().hours || 24} שעות. בהערה להעברה: הזמנה #${esc(res.ref)}</p>
        ${bit ? `<div class="pay-opt"><div class="top"><div><b>ביט</b><div class="note" dir="ltr" style="text-align:right;margin:0">${esc(bit)}</div></div><button type="button" class="btn ghost sm" data-copy="${esc(bitDigits)}">העתקת המספר</button></div>
          <div class="pay-acts">${bt ? `<a class="btn" data-bit href="${esc(bt.href)}" ${bt.blank ? 'target="_blank" rel="noopener noreferrer"' : ''}>פתיחת ביט לתשלום ${money(due)}</a>` : ''}</div>
          <div class="note" id="bitHint">${bitHint}</div></div>` : ''}
        ${pb ? `<div class="pay-opt"><div class="top"><div><b>פייבוקס</b><div class="note" style="margin:0">תשלום בקישור</div></div><a class="btn ghost sm" href="${esc(pb)}" target="_blank" rel="noopener noreferrer">לתשלום בפייבוקס</a></div></div>` : ''}
        <div id="claimBox" class="send-step"><div class="send-h"><span class="n">2</span>שליחת ההזמנה</div>
          <p class="note" style="margin:4px 0 10px">אחרי התשלום — <b>חובה ללחוץ כאן</b>. בלי זה ההזמנה לא נשלחת אליי.</p>
          <div class="send-acts">${bit ? `<button type="button" class="btn" data-claim="ביט">שילמתי בביט — שליחת ההזמנה</button>` : ''}${pb ? `<button type="button" class="btn" data-claim="פייבוקס">שילמתי בפייבוקס — שליחת ההזמנה</button>` : ''}${!bit && !pb ? `<button type="button" class="btn" data-claim="העברה">שילמתי — שליחת ההזמנה</button>` : ''}</div></div>
      </div>` : '';
    app.innerHTML = `${preview ? '<div class="preview-banner">תצוגה מקדימה — כך ייראה המסך אחרי שליחה (שום דבר לא נשלח)</div>' : ''}<div class="card done">
      ${needPay && resumed ? '<div class="paybox-note" style="margin:0 0 12px;text-align:start">ההזמנה הזו עוד לא נשלחה. אם כבר שולם — לוחצים למטה על "שליחת ההזמנה".</div>' : ''}
      <div class="ic" id="doneIc" style="${needPay ? 'background:var(--sand);color:var(--brown)' : ''}">${needPay ? '₪' : ic('check')}</div>
      <h1 style="margin-top:12px" id="doneH">${needPay ? `עוד שני צעדים, ${first}` : `תודה ${first}! ההזמנה התקבלה`}</h1>
      <p class="note" id="doneSub">${needPay ? `הזמנה <b>#${esc(res.ref)}</b> · ${when}<br><b>1.</b> משלמים · <b>2.</b> לוחצים "שליחת ההזמנה"` : `מספר הזמנה <b>#${esc(res.ref)}</b> · ${when}`}</p>
      ${needPay ? '<div class="send-h" style="margin-top:14px"><span class="n">1</span>תשלום</div>' : ''}
      ${payHtml}
      <div class="sum">${snap.ls.map(l => `<div><span>${lineName(l)}</span><span>${money(r2(l.q * unitP(l.p)))}</span></div>`).join('')}
        ${snap.fee ? `<div><span>משלוח</span><span>${money(snap.fee)}</span></div>` : ''}${off > 0 ? `<div><span>קוד הנחה ${esc(order.couponCode)}</span><span style="color:var(--ok)">−${money(off)}</span></div>` : ''}<div><span>סה״כ</span><span>${money(sum)}</span></div></div>
      <div id="pickupAddr"></div>
      ${!needPay && cfg.payInfo ? `<p class="note">${ic('card')} ${esc(cfg.payInfo)}</p>` : ''}
      ${cfg.phone ? `<p class="note">${needPay ? 'שאלות? אפשר לשלוח לי הודעה:' : 'אחזור עם אישור סופי. אפשר גם לשלוח לי הודעה:'}</p>` : (needPay ? '' : '<p class="note">אחזור עם אישור סופי.</p>')}
      ${cfg.phone ? `<a class="btn wa" href="https://wa.me/${esc(cfg.phone)}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">שליחת הודעה בוואטסאפ</a>` : ''}
      <div style="margin-top:12px" id="againBox">${!needPay ? '<button type="button" class="btn ghost" data-reload>הזמנה נוספת</button>' : resumed ? '<button type="button" class="link sm" data-fresh>ההזמנה הזו כבר לא רלוונטית — להתחיל הזמנה חדשה</button>' : ''}</div></div>`;
    scrollTo(0, 0);
    // עד שהלקוחה לוחצת "שליחת ההזמנה": שומרים את המסך (חוזר גם אחרי סגירת הדף) ומזהירים לפני יציאה
    if (needPay && !preview) {
      store.set(PENDING(), { order, res, snap, at: resumed && store.get(PENDING()) ? store.get(PENDING()).at : Date.now() });
      if (leaveGuard) removeEventListener('beforeunload', leaveGuard);
      leaveGuard = e => { e.preventDefault(); e.returnValue = ''; };
      addEventListener('beforeunload', leaveGuard);
    }
    const sent = method => {
      store.del(PENDING()); if (leaveGuard) { removeEventListener('beforeunload', leaveGuard); leaveGuard = null; }
      $('#claimBox').innerHTML = `<div class="paid-ok">${ic('check')} ההזמנה נשלחה! היא תאושר ברגע שאוודא שהתשלום${method ? ' ב' + esc(method) : ''} נכנס.</div>`;
      $('#doneH').textContent = `תודה ${order.name.split(' ')[0]}! ההזמנה נשלחה`;
      $('#doneSub').innerHTML = `מספר הזמנה <b>#${esc(res.ref)}</b> · ${when}`;
      const di = $('#doneIc'); di.innerHTML = ic('check'); di.style.cssText = '';
      $('#againBox').innerHTML = '<button type="button" class="btn ghost" data-reload>הזמנה נוספת</button>';
      scrollTo({ top: 0, behavior: 'smooth' });
    };
    // כתובת האיסוף: מוצגת רק אחרי שליחה, עם העתקה ושיתוף בוואטסאפ (למי שאוספת בשבילך)
    const showAddr = a => {
      if (!a || !$('#pickupAddr')) return;
      const share = `איסוף מ״${cfg.bizName || 'על הגשר'}״: ${a}\nהזמנה #${res.ref} · ${when}\nעל שם ${order.name}`;
      $('#pickupAddr').innerHTML = `<div class="addr">${ic('pin')} איסוף מ: <b>${esc(a)}</b><div class="addr-acts">
        <button type="button" class="btn ghost sm" data-copy="${esc(a)}">העתקת הכתובת</button>
        <a class="btn wa sm" href="https://wa.me/?text=${encodeURIComponent(share)}" target="_blank" rel="noopener">שליחת הכתובת בוואטסאפ</a>
        <a class="btn ghost sm" href="https://waze.com/ul?q=${encodeURIComponent(a)}&navigate=yes" target="_blank" rel="noopener noreferrer">ניווט בוויז</a></div></div>`;
    };
    if (order.method === 'pickup') {
      if (preview) showAddr(cfg.pickupAddress);
      else if (cfg.hasPickupAddress) rpc('form_pickup', { p_slug: slug, p_ref: res.ref, p_phone: order.phone }).then(showAddr).catch(() => { });
    }
    app.onclick = async e => {
      const c = e.target.closest('[data-copy]');
      if (c) { const lbl = c.dataset.lbl || (c.dataset.lbl = c.textContent); c.textContent = (await copyText(c.dataset.copy)) ? 'הועתק' : c.dataset.copy; setTimeout(() => { c.textContent = lbl; }, 2500); return; }
      // פתיחת ביט: מעתיקים את המספר (בלי לעצור את פתיחת האפליקציה) ומסבירים מה לעשות שם
      // מעבר לאפליקציית ביט באותו חלון (אנדרואיד) — בלי אזהרת "לצאת מהדף?"; ההזמנה שמורה בטלפון בכל מקרה
      if (e.target.closest('[data-bit]') && leaveGuard) { const g = leaveGuard; removeEventListener('beforeunload', g); setTimeout(() => { if (leaveGuard === g) addEventListener('beforeunload', g); }, 4000); }
      if (e.target.closest('[data-bit]')) { if (!bt.direct) { copyText(bitDigits); const h = $('#bitHint'); if (h) h.innerHTML = `<b>המספר הועתק</b> בביט: העברה ← הדבקת המספר ← ${money(due)} ← בהערה: הזמנה #${esc(res.ref)}`; } return; }
      if (e.target.closest('[data-fresh]')) {
        if (!confirm('להתחיל הזמנה חדשה? ההזמנה הזו לא תישלח.')) return;
        store.del(PENDING()); if (leaveGuard) { removeEventListener('beforeunload', leaveGuard); leaveGuard = null; } location.reload(); return;
      }
      const b = e.target.closest('[data-claim]'); if (!b) return;
      if (preview) return sent(b.dataset.claim);
      const lbl = b.textContent; b.disabled = true; b.textContent = 'שולחת…';
      try {
        const ok = await rpc('form_paid_claim', { p_slug: slug, p_ref: res.ref, p_phone: order.phone, p_method: b.dataset.claim });
        if (ok) sent(b.dataset.claim);
        else { store.del(PENDING()); if (leaveGuard) { removeEventListener('beforeunload', leaveGuard); leaveGuard = null; } $('#claimBox').innerHTML = '<div class="err">לא הצלחתי לשלוח את ההזמנה. אפשר לשלוח לי הודעה בוואטסאפ עם מספר ההזמנה.</div>'; }
      } catch (err) { b.disabled = false; b.textContent = lbl; if (!$('#claimBox .err')) $('#claimBox').insertAdjacentHTML('beforeend', '<div class="err">אין חיבור — ההזמנה עוד לא נשלחה. אפשר לנסות שוב בעוד רגע.</div>'); }
    };
  }
  load();
})();
