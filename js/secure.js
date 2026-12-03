/* על הגשר — נעילה בקוד אישי והצפנה של כל הנתונים (במכשיר ובענן).

   איך זה עובד:
   • לכל החשבון יש מפתח הצפנה אקראי אחד (DK). בו מוצפנים כל הנתונים — במכשיר וגם בגיבוי בענן.
   • המפתח עצמו נשמר רק "עטוף" (מוצפן) בשלוש דרכים:
       wl — בקוד של 6 הספרות (לפתיחה במכשיר הזה),
       wc — בקוד של 6 הספרות + קוד הסנכרון (לפתיחה במכשיר חדש; השרת אף פעם לא מקבל את הקוד האישי),
       wr — במפתח האיפוס (למקרה ששוכחים את הקוד).
   • בלי הקוד האישי (או מפתח האיפוס) אי אפשר לקרוא כלום — גם לא מי שמנהל את השרת. */
(function (root) {
  const A = root.App = root.App || {};
  const X = A.secure = {};
  const CR = root.crypto, sub = CR && CR.subtle;
  const te = new TextEncoder(), td = new TextDecoder();
  const TAG = 'enc1', ITER = 310000, ITER_REC = 150000;

  /* ---------- כלי הצפנה (טהורים — נבדקים גם בבדיקות האוטומטיות) ---------- */
  const b64 = buf => { const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const rand = n => CR.getRandomValues(new Uint8Array(n));
  async function kek(secret, salt, iter) {
    const base = await sub.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return sub.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function enc(key, bytes) { const iv = rand(12); return { iv: b64(iv), ct: b64(await sub.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
  async function dec(key, box) { return new Uint8Array(await sub.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct))); }
  const dataKey = raw => sub.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  const REC_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  X.normRec = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  X.newRecovery = () => Array.from(rand(20), b => REC_ABC[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
  const S_PIN = pin => 'pin:' + pin, S_CLOUD = (pin, code) => 'cloud:' + pin + ':' + code, S_REC = rc => 'rec:' + X.normRec(rc);
  X.isEnv = v => !!(v && typeof v === 'object' && v.ag === TAG && v.iv && v.ct);
  X.validPin = pin => /^\d{6}$/.test(String(pin || ''));

  // המצב בזיכרון אחרי פתיחה: מפתח הנתונים, והעטיפות שלו
  // pv / rv — מתי הוחלף הקוד / מפתח האיפוס (כדי שמכשיר אחר יידע שיש חדש יותר, ולא יחזיר את הישן)
  // wcs — עטיפות הענן (קוד אישי + קוד סנכרון) שכבר חושבו, לפי טביעת קוד הסנכרון: כך אפשר לסנכרן גם אחרי פתיחה בטביעת אצבע (בלי הקוד)
  // bio — פתיחה בטביעת אצבע / Face ID במכשיר הזה בלבד (לא עולה לענן)
  let K = null, pinMem = '';
  X.active = () => !!K;
  X.hasAccount = () => !!K;
  const codeId = async code => Array.from(new Uint8Array(await sub.digest('SHA-256', te.encode('wc:' + code))).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  async function setKey(raw, acct, pin, keep = {}) {
    K = { raw, key: await dataKey(raw), salt: acct.salt, wl: acct.wl, wr: acct.wr, pv: +acct.pv || 0, rv: +acct.rv || 0,
      wcs: Object.assign({}, acct.wcs || {}), bio: 'bio' in keep ? keep.bio : (acct.bio || null) };
    pinMem = pin || '';
  }
  const keepBio = env => ({ bio: K && env && K.salt === env.salt ? K.bio : (env && env.bio) || null });
  // יצירת חשבון חדש: מפתח אקראי + מפתח איפוס
  X.create = async pin => {
    if (!X.validPin(pin)) throw new Error('קוד לא תקין');
    const raw = rand(32), salt = b64(rand(16)), recovery = X.newRecovery();
    const wl = await enc(await kek(S_PIN(pin), salt, ITER), raw);
    const wr = await enc(await kek(S_REC(recovery), salt, ITER_REC), raw);
    await setKey(raw, { salt, wl, wr, pv: Date.now(), rv: Date.now() }, pin, { bio: null });
    return recovery;
  };
  // פתיחה במכשיר הזה (קוד אישי)
  X.unlockLocal = async (env, pin) => {
    let raw; try { raw = await dec(await kek(S_PIN(pin), env.salt, ITER), env.wl); } catch (e) { throw Object.assign(new Error('קוד שגוי'), { wrong: true }); }
    await setKey(raw, env, pin);
  };
  // פתיחה מהענן במכשיר חדש / אחרי שהקוד הוחלף במכשיר אחר (קוד אישי + קוד הסנכרון)
  X.unlockCloud = async (env, pin, code) => {
    let raw; try { raw = await dec(await kek(S_CLOUD(pin, code), env.salt, ITER), env.wc); } catch (e) { throw Object.assign(new Error('קוד שגוי'), { wrong: true }); }
    const wl = await enc(await kek(S_PIN(pin), env.salt, ITER), raw);
    const keep = keepBio(env);
    await setKey(raw, { salt: env.salt, wl, wr: env.wr, pv: env.pv, rv: env.rv }, pin, keep);
    K.wcs[await codeId(code)] = env.wc;
  };
  // בדיקת מפתח איפוס בלבד (לפני שבוחרים קוד חדש — כדי לא לבחור קוד פעמיים לחינם)
  X.checkRecovery = async (env, recovery) => {
    try { await dec(await kek(S_REC(recovery), env.salt, ITER_REC), env.wr); return true; } catch (e) { return false; }
  };
  // שכחתי את הקוד: מפתח האיפוס פותח, ובוחרים קוד חדש
  X.recover = async (env, recovery, newPin) => {
    if (!X.validPin(newPin)) throw new Error('קוד לא תקין');
    let raw; try { raw = await dec(await kek(S_REC(recovery), env.salt, ITER_REC), env.wr); } catch (e) { throw Object.assign(new Error('מפתח האיפוס לא נכון'), { wrong: true }); }
    const wl = await enc(await kek(S_PIN(newPin), env.salt, ITER), raw);
    await setKey(raw, { salt: env.salt, wl, wr: env.wr, pv: Date.now(), rv: env.rv }, newPin, keepBio(env));
  };
  // בדיקת הקוד בלי לשנות כלום (לנעילה כשחוזרים לאפליקציה)
  X.checkPin = async pin => {
    if (!K) return false;
    try { await dec(await kek(S_PIN(pin), K.salt, ITER), K.wl); if (!pinMem) pinMem = pin; return true; } catch (e) { return false; }
  };
  // החלפת קוד (המפתח עצמו לא משתנה — כל הנתונים נשארים, וגם טביעת האצבע ממשיכה לעבוד)
  X.changePin = async (oldPin, newPin) => {
    if (!K || !X.validPin(newPin)) throw new Error('קוד לא תקין');
    if (!await X.checkPin(oldPin)) throw Object.assign(new Error('הקוד הנוכחי שגוי'), { wrong: true });
    await X.setNewPin(newPin);
  };
  // קוד חדש כשהאפליקציה כבר פתוחה (אחרי אימות — קוד ישן, טביעת אצבע או מפתח איפוס)
  X.setNewPin = async newPin => {
    if (!K || !X.validPin(newPin)) throw new Error('קוד לא תקין');
    K.wl = await enc(await kek(S_PIN(newPin), K.salt, ITER), K.raw); pinMem = newPin; K.pv = Date.now(); K.wcs = {};
  };
  // מפתח איפוס חדש (הישן מפסיק לעבוד במכשירים שיתעדכנו מהענן)
  X.newRecoveryKey = async pin => {
    if (!await X.checkPin(pin)) throw Object.assign(new Error('קוד שגוי'), { wrong: true });
    return X.makeRecovery();
  };
  X.makeRecovery = async () => {
    if (!K) throw new Error('האפליקציה נעולה');
    const recovery = X.newRecovery();
    K.wr = await enc(await kek(S_REC(recovery), K.salt, ITER_REC), K.raw); K.rv = Date.now();
    return recovery;
  };
  const sealWith = async (obj, extra) => Object.assign({ ag: TAG }, extra, await enc(K.key, te.encode(typeof obj === 'string' ? obj : JSON.stringify(obj))));
  X.open = async env => JSON.parse(td.decode(await dec(K.key, env)));
  X.sealLocal = json => sealWith(json, { salt: K.salt, wl: K.wl, wr: K.wr, pv: K.pv, rv: K.rv, wcs: K.wcs, ...(K.bio ? { bio: K.bio } : {}) });
  X.sealKv = v => sealWith(v, {});
  // עטיפת הענן לקוד סנכרון: מחושבת מהקוד האישי (פעם אחת), ונשמרת במכשיר — כדי שאפשר לסנכרן גם בלי להקליד קוד
  X.cloudWrap = async code => {
    const id = await codeId(code);
    if (!K.wcs[id]) {
      if (!pinMem) throw Object.assign(new Error('צריך להקליד את הקוד פעם אחת כדי לסנכרן'), { needPin: true });
      K.wcs[id] = await enc(await kek(S_CLOUD(pinMem, code), K.salt, ITER), K.raw);
      X.wcsChanged = true;
    }
    return K.wcs[id];
  };
  // עטיפת הענן הנוכחית (מאותו חשבון ואותה גרסת קוד) — אפשר להשתמש בה שוב בלי לחשב מהקוד
  X.noteCloudWrap = async (env, code) => {
    if (!K || !env || env.salt !== K.salt || !env.wc || (+env.pv || 0) !== K.pv) return false;
    const id = await codeId(code);
    if (K.wcs[id]) return false;
    K.wcs[id] = env.wc; X.wcsChanged = true; return true;
  };
  X.sealCloud = async (obj, code) => {
    const wc = await X.cloudWrap(code);
    const n = { orders: (obj.orders || []).length, recipes: (obj.recipes || []).length };
    return sealWith(obj, { salt: K.salt, wc, wr: K.wr, pv: K.pv, rv: K.rv, n });
  };
  // עטיפות מהענן: מפתח איפוס חדש יותר — נלקח; קוד שהוחלף במכשיר אחר — מחזיר pin:true (צריך להקליד את הקוד החדש).
  // מה שישן יותר מהמצב כאן — לא נוגעים (כך מכשיר שלא התעדכן לא מחזיר קוד/מפתח ישן)
  X.syncWraps = env => {
    const r = { changed: false, pin: false };
    if (!K || !env || env.salt !== K.salt) return r;
    if (env.wr && (+env.rv || 0) > K.rv) { K.wr = env.wr; K.rv = +env.rv; r.changed = true; }
    if ((+env.pv || 0) > K.pv) r.pin = true;
    return r;
  };
  X.sameAccount = env => !!(K && env && env.salt === K.salt);
  // "גרסת" הקוד ומפתח האיפוס — כשהיא שונה ממה שבענן, הסנכרון מעלה עותק מעודכן גם בלי שינוי בנתונים
  X.wrapVer = env => env ? `${+env.pv || 0}:${+env.rv || 0}` : K ? `${K.pv}:${K.rv}` : '';

  /* ---------- טביעת אצבע / Face ID (WebAuthn + PRF) ----------
     המכשיר מחזיק מפתח סודי שנפתח רק בזיהוי ביומטרי; ממנו נגזר מפתח שעוטף את מפתח הנתונים (רק במכשיר הזה). */
  const bioKey = async (prf, ps) => {
    const base = await sub.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
    return sub.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: unb64(ps), info: te.encode('al-hagesher bio v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };
  X.hasBio = () => !!(K && K.bio);
  X.bioOf = env => (env && env.bio && env.bio.cid && env.bio.wb) ? env.bio : null;
  X.setBio = async (cid, ps, prf) => { K.bio = { cid, ps, wb: await enc(await bioKey(prf, ps), K.raw) }; };
  X.clearBio = () => { if (K) K.bio = null; };
  X.checkBio = async prf => { if (!K || !K.bio) return false; try { await dec(await bioKey(prf, K.bio.ps), K.bio.wb); return true; } catch (e) { return false; } };
  X.unlockBio = async (env, prf) => {
    const b = X.bioOf(env); if (!b) throw new Error('אין טביעת אצבע');
    let raw; try { raw = await dec(await bioKey(prf, b.ps), b.wb); } catch (e) { throw Object.assign(new Error('הזיהוי לא הצליח'), { wrong: true }); }
    await setKey(raw, env, '');
  };

  /* ---------- מעבר חלק בין טעינות (רענון / עדכון גרסה) ----------
     כשהדף נטען מחדש באותה לשונית (רענון, עדכון) — לא מבקשים קוד שוב. המפתח עובר מוצפן ב־sessionStorage
     (נמחק כשסוגרים את האפליקציה/הלשונית), במפתח שאי אפשר להוציא מהדפדפן, ותקף לשניות ספורות בלבד. */
  X.handoffPack = async (hk, exp) => {
    const box = await enc(hk, K.raw);
    return { v: 1, exp, salt: K.salt, iv: box.iv, ct: box.ct };
  };
  X.handoffOpen = async (env, hk, pack, now) => {
    if (!pack || pack.v !== 1 || !(pack.exp > now) || pack.salt !== env.salt) return false;
    let raw; try { raw = await dec(hk, pack); } catch (e) { return false; }
    await setKey(raw, env, '');
    return true;
  };

  if (typeof document === 'undefined') return; // סביבת בדיקות

  /* ---------- מסך הנעילה ---------- */
  const FAIL_KEY = 'ag-lock-fail';
  const fails = () => { try { return JSON.parse(localStorage.getItem(FAIL_KEY) || '{"n":0,"until":0}'); } catch (e) { return { n: 0, until: 0 }; } };
  const setFails = f => { try { localStorage.setItem(FAIL_KEY, JSON.stringify(f)); } catch (e) { } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // המסך הוא <dialog> פתוח במצב modal — כך הוא מעל הכל, גם מעל חלון עריכה פתוח (שלא נסגר ולא מאבד שינויים)
  let el = null;
  function overlay() {
    // מסך חדש באותו חלון: מנקים "בודקת…" מהמסך הקודם — אחרת הלחיצות במסך הבא חסומות (באג: "הקלידי שוב" לא הגיב בטלפון)
    if (el) { el.classList.remove('busy'); return el; }
    el = document.createElement('dialog');
    el.id = 'lock'; el.className = 'lock';
    el.addEventListener('cancel', e => e.preventDefault()); // Esc לא סוגר את הנעילה
    document.body.appendChild(el);
    try { el.showModal(); } catch (e) { el.setAttribute('open', ''); }
    document.documentElement.classList.add('locked');
    return el;
  }
  function closeOverlay() { if (el) { try { el.close(); } catch (e) { } el.remove(); el = null; } document.documentElement.classList.remove('locked'); }
  // מסך הודעה עם כפתורים — מחזיר את הערך של הכפתור שנלחץ
  function notice({ title, sub = '', buttons }) {
    return new Promise(resolve => {
      const box = overlay();
      box.innerHTML = `<div class="lock-in wide">
        <img class="lock-logo" src="assets/logo-cream.png" alt="על הגשר">
        <h2 id="lockT">${esc(title)}</h2>${sub ? `<p class="lock-sub">${sub}</p>` : ''}
        ${buttons.map((b, i) => `<button type="button" class="${b.link ? 'lock-link' : 'lock-btn'}" data-b="${i}">${esc(b.label)}</button>`).join('')}
      </div>`;
      box.onclick = e => { const b = e.target.closest('[data-b]'); if (b) resolve(buttons[+b.dataset.b].value); };
    });
  }
  const weakPin = p => /^(\d)\1{5}$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p);

  // מסך הקלדת קוד: מחזיר Promise שנפתר כשהקוד התקבל (check מחזיר true / זורק שגיאה)
  // bio: פתיחה בטביעת אצבע / Face ID — כפתור מעל המקלדת (ובאנדרואיד/מחשב — נפתח לבד מיד)
  const FP = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 11v3.5c0 2-.6 3.8-1.6 5.3"/><path d="M8.6 9.4A4 4 0 0 1 16 11.5v1.8c0 1.7-.3 3.3-.9 4.8"/><path d="M5.6 7.3A7.5 7.5 0 0 1 19.4 11v2c0 1.2-.1 2.3-.4 3.4"/><path d="M4.6 15.8c.3-1.1.4-2.2.4-3.3v-1.4c0-.9.2-1.8.5-2.6"/><path d="M7.8 21c.7-1.2 1.2-2.6 1.4-4"/><path d="M8.2 4.2A8.9 8.9 0 0 1 12 3.3c1.6 0 3.1.4 4.4 1.2"/></svg>';
  function pinPad({ title, sub = '', links = [], check, bio }) {
    return new Promise(resolve => {
      const box = overlay();
      let pin = '', busy = false;
      box.innerHTML = `<div class="lock-in">
        <img class="lock-logo" src="assets/logo-cream.png" alt="על הגשר">
        <h2 id="lockT">${esc(title)}</h2>${sub ? `<p class="lock-sub">${sub}</p>` : ''}
        ${bio ? `<button type="button" class="lock-bio" data-bio>${FP}<span>${esc(bio.label || 'פתיחה בטביעת אצבע')}</span></button>` : ''}
        <div class="lock-dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
        <div class="lock-err" role="alert" aria-live="assertive"></div>
        <div class="lock-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}<span></span><button type="button" data-k="0">0</button><button type="button" data-k="del" aria-label="מחיקה"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m16 9-5 6M11 9l5 6"/></svg></button></div>
        ${links.map((l, i) => `<button type="button" class="lock-link" data-l="${i}">${esc(l.label)}</button>`).join('')}
      </div>`;
      // ניסיון טביעת אצבע: הצלחה — נפתח; ביטול — נשארים במקלדת בשקט
      let bioBusy = false;
      const tryBio = async manual => {
        if (!bio || bioBusy || busy) return;
        bioBusy = true;
        try { await bio.run(); document.removeEventListener('keydown', onKey); resolve('bio'); }
        catch (e) {
          // ניסיון אוטומטי שלא הצליח — בשקט (הכפתור נשאר); אחרי לחיצה — מסבירים
          if (manual && box.isConnected && e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') err.textContent = (e && e.msg) || 'טביעת האצבע לא זמינה כרגע — הקלידי את הקוד';
          else if (!manual && e && (e.wrong || e.message === 'x')) err.textContent = e.msg || 'הזיהוי לא הצליח — הקלידי את הקוד'; // זוהה, אבל לא נכון — כן מראים
        }
        finally { bioBusy = false; }
      };
      box.setAttribute('aria-labelledby', 'lockT');
      const dots = box.querySelectorAll('.lock-dots i'), err = box.querySelector('.lock-err');
      const draw = () => dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
      const waitLeft = () => Math.max(0, Math.ceil((fails().until - Date.now()) / 1000));
      const showWait = () => { const s = waitLeft(); if (s) { err.textContent = `יותר מדי ניסיונות. אפשר לנסות שוב בעוד ${s} שניות`; setTimeout(() => { if (box.isConnected && waitLeft() === 0 && !busy) err.textContent = ''; else if (box.isConnected) showWait(); }, 1000); } return s; };
      const submit = async () => {
        if (showWait()) { pin = ''; draw(); return; }
        busy = true; box.classList.add('busy'); err.textContent = 'בודקת…';
        try {
          await check(pin);
          box.classList.remove('busy');
          setFails({ n: 0, until: 0 }); document.removeEventListener('keydown', onKey); resolve(pin);
        } catch (e) {
          busy = false; box.classList.remove('busy');
          if (e && e.wrong) {
            const f = fails(); f.n++; if (f.n >= 5) f.until = Date.now() + 30000 * Math.pow(2, Math.min(f.n - 5, 6)); setFails(f);
            err.textContent = f.n >= 5 ? '' : 'הקוד שגוי. נסי שוב'; if (f.n >= 5) showWait();
          } else err.textContent = (e && e.message) || 'משהו השתבש. נסי שוב';
          box.querySelector('.lock-dots').classList.remove('shake'); void box.offsetWidth; box.querySelector('.lock-dots').classList.add('shake');
          pin = ''; draw();
        }
      };
      const press = k => {
        if (busy) return;
        if (k === 'del') pin = pin.slice(0, -1);
        else if (/^\d$/.test(k) && pin.length < 6) { pin += k; if (err.textContent && !waitLeft()) err.textContent = ''; }
        draw();
        if (pin.length === 6) submit();
      };
      const onKey = e => { if (!box.isConnected) return document.removeEventListener('keydown', onKey); if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
      document.addEventListener('keydown', onKey);
      box.onclick = e => {
        const k = e.target.closest('[data-k]'); if (k) return press(k.dataset.k);
        if (e.target.closest('[data-bio]')) return tryBio(true);
        const l = e.target.closest('[data-l]'); if (l) { document.removeEventListener('keydown', onKey); links[+l.dataset.l].run(resolve); }
      };
      showWait();
      if (bio && bio.auto) setTimeout(() => tryBio(false), 150);
    });
  }
  // מסך עם טקסט חופשי (מפתח איפוס / קוד סנכרון)
  function textScreen({ title, sub, placeholder, button, check, back }) {
    return new Promise(resolve => {
      const box = overlay();
      box.innerHTML = `<div class="lock-in">
        <img class="lock-logo" src="assets/logo-cream.png" alt="על הגשר">
        <h2 id="lockT">${esc(title)}</h2><p class="lock-sub">${sub}</p>
        <input class="lock-input" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(placeholder)}">
        <div class="lock-err" role="alert" aria-live="assertive"></div>
        <button type="button" class="lock-btn" data-go>${esc(button)}</button>
        ${back ? `<button type="button" class="lock-link" data-back>חזרה</button>` : ''}
      </div>`;
      const inp = box.querySelector('input'), err = box.querySelector('.lock-err');
      setTimeout(() => inp.focus(), 50);
      const go = async () => {
        err.textContent = 'בודקת…';
        try { const r = await check(inp.value.trim()); resolve(r); } catch (e) { err.textContent = (e && e.message) || 'לא הצלחתי. נסי שוב'; }
      };
      inp.onkeydown = e => { if (e.key === 'Enter') go(); };
      box.onclick = e => { if (e.target.closest('[data-go]')) go(); if (e.target.closest('[data-back]')) back(resolve); };
    });
  }
  // בחירת קוד חדש (פעמיים)
  async function choosePin(title = 'בחרי קוד של 6 ספרות', sub = 'הקוד יידרש בכל פתיחה של האפליקציה, ובכל מכשיר חדש.', cancelable) {
    let note = '';
    const links = cancelable ? [{ label: 'ביטול', run: d => d(null) }] : [];
    for (;;) {
      const first = await pinPad({ title, sub: note || sub, links, check: async p => { if (weakPin(p)) throw new Error('הקוד קל מדי לניחוש — בלי ספרות זהות ובלי רצף. נסי קוד אחר'); } });
      if (!first) return null;
      let match = true;
      const second = await pinPad({ title: 'הקלידי את הקוד שוב', sub: 'לאישור', links, check: async p => { match = p === first; } });
      if (!second) return null;
      if (match) return first;
      note = '<b>הקודים לא תאמו</b> — נבחר שוב.';
    }
  }
  // הצגת מפתח האיפוס — חובה לאשר ששמרת
  function showRecovery(recovery, again) {
    return new Promise(resolve => {
      const box = overlay();
      box.innerHTML = `<div class="lock-in wide">
        <h2 id="lockT">${again ? 'מפתח איפוס חדש' : 'מפתח איפוס — למקרה ששוכחים את הקוד'}</h2>
        <p class="lock-sub">אם תשכחי את הקוד של 6 הספרות, רק המפתח הזה יאפשר לפתוח את הנתונים. <b>אין שום דרך אחרת</b> — גם לא אצלי.<br>שמרי אותו במקום בטוח מחוץ לאפליקציה: מודפס, בפתק במגירה, או במנהל סיסמאות.</p>
        <div class="lock-rec" dir="ltr">${esc(recovery)}</div>
        <div class="lock-row">${navigator.share ? '<button type="button" class="lock-btn" data-share>שליחה לעצמי (מייל / וואטסאפ / Drive)</button>' : ''}<button type="button" class="lock-btn ghost" data-copy>העתקה</button><button type="button" class="lock-btn ghost" data-dl>שמירה כקובץ</button><button type="button" class="lock-btn ghost" data-print>הדפסה</button></div>
        <label class="lock-check"><input type="checkbox" data-ok> שמרתי את מפתח האיפוס במקום בטוח</label>
        <button type="button" class="lock-btn" data-go disabled>המשך</button>
      </div>`;
      const ok = box.querySelector('[data-ok]'), go = box.querySelector('[data-go]');
      ok.onchange = () => { go.disabled = !ok.checked; };
      const text = `מפתח האיפוס של אפליקציית "על הגשר"\n\n${recovery}\n\nמשמש רק אם שוכחים את הקוד של 6 הספרות.\nלא לשלוח לאף אחד.`;
      box.onclick = async e => {
        if (e.target.closest('[data-share]')) { try { await navigator.share({ title: 'מפתח איפוס — על הגשר', text }); e.target.closest('[data-share]').textContent = 'נשלח'; } catch (er) { } }
        if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(recovery); e.target.textContent = 'הועתק'; } catch (er) { e.target.textContent = 'לא הצלחתי להעתיק'; } }
        if (e.target.closest('[data-dl]')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })); a.download = 'מפתח-איפוס-על-הגשר.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
        if (e.target.closest('[data-print]')) { const w = root.open('', '_blank'); if (w) { w.document.write(`<pre dir="rtl" style="font:20px sans-serif;white-space:pre-wrap">${esc(text)}</pre>`); w.document.close(); w.print(); } }
        if (e.target.closest('[data-go]') && ok.checked) resolve();
      };
    });
  }

  /* ---------- זרימות ---------- */
  // שכחתי את הקוד: מפתח איפוס ← קוד חדש
  async function recoverFlow(env) {
    let rec = '';
    await textScreen({
      title: 'איפוס הקוד', sub: 'הקלידי את מפתח האיפוס ששמרת (20 אותיות ומספרים).', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX', button: 'המשך',
      check: async v => {
        if (X.normRec(v).length !== 20) throw new Error('המפתח צריך להיות 20 תווים');
        if (!await X.checkRecovery(env, v)) throw new Error('מפתח האיפוס לא נכון — בדקי שהעתקת את כל 20 התווים');
        rec = v; return true;
      }
    });
    const pin = await choosePin('בחרי קוד חדש של 6 ספרות');
    overlay().innerHTML = '<div class="lock-in"><h2>פותחת…</h2></div>';
    try { await X.recover(env, rec, pin); X.needSave = true; }
    catch (e) {
      await notice({ title: e.message || 'מפתח האיפוס לא נכון', sub: 'בדקי שהעתקת את כל 20 התווים, ונסי שוב.', buttons: [{ label: 'לנסות שוב', value: 1 }] });
      return recoverFlow(env);
    }
  }
  // שכחתי את הקוד: אם יש טביעת אצבע במכשיר הזה — הכי פשוט: מזהים אותך ובוחרים קוד חדש. אחרת — מפתח האיפוס
  async function forgotFlow(env, unlocked) {
    const b = unlocked ? (K && K.bio) : X.bioOf(env);
    if (b) {
      for (;;) {
        const c = await notice({ title: 'איפוס הקוד', sub: 'הדרך הכי פשוטה: אימות בטביעת אצבע, ואז בוחרים קוד חדש.',
          buttons: [{ label: bioLabel().replace('פתיחה', 'אימות'), value: 'bio' }, { label: 'יש לי את מפתח האיפוס', value: 'rec', link: true }] });
        if (c === 'rec') break;
        try {
          const prf = await bioGet(b);
          if (unlocked) { if (!await X.checkBio(prf)) throw Object.assign(new Error('x'), { msg: 'הזיהוי לא הצליח' }); }
          else await X.unlockBio(env, prf);
        } catch (e) {
          if (e && (e.name === 'NotAllowedError' || e.name === 'AbortError')) continue;
          await notice({ title: 'האימות לא הצליח', sub: esc((e && e.msg) || 'אפשר לנסות שוב, או להשתמש במפתח האיפוס.'), buttons: [{ label: 'חזרה', value: 1 }] });
          continue;
        }
        const pin = await choosePin('בחרי קוד חדש של 6 ספרות');
        overlay().innerHTML = '<div class="lock-in"><h2>שומרת…</h2></div>';
        await X.setNewPin(pin); X.needSave = true;
        return;
      }
    }
    await recoverFlow(env);
  }
  const forgotLink = env => ({ label: 'שכחתי את הקוד', run: async done => { await forgotFlow(env, false); done('recovered'); } });

  /* ---------- טביעת אצבע: חיבור לחיישן של המכשיר ---------- */
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  X.bioSupported = async () => {
    try {
      if (!root.PublicKeyCredential || !navigator.credentials || !root.isSecureContext) return false;
      if (PublicKeyCredential.getClientCapabilities) { const c = await PublicKeyCredential.getClientCapabilities(); if (c && c['extension:prf'] === false) return false; }
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (e) { return false; }
  };
  const noBio = () => Object.assign(new Error('nobio'), { msg: 'המכשיר או הדפדפן הזה לא תומכים בפתיחה בטביעת אצבע לאפליקציה הזאת' });
  async function bioGet(b) {
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: rand(32), allowCredentials: [{ type: 'public-key', id: unb64(b.cid) }], userVerification: 'required', timeout: 60000,
      extensions: { prf: { eval: { first: unb64(b.ps) } } } } });
    const r = cred && cred.getClientExtensionResults && cred.getClientExtensionResults().prf;
    if (!r || !r.results || !r.results.first) throw noBio();
    return new Uint8Array(r.results.first);
  }
  async function bioEnroll() {
    const ps = b64(rand(32));
    const cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'על הגשר' }, user: { id: rand(16), name: 'על הגשר', displayName: 'על הגשר — ניהול' }, challenge: rand(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, timeout: 60000,
      extensions: { prf: { eval: { first: unb64(ps) } } } } });
    const ext = (cred.getClientExtensionResults && cred.getClientExtensionResults().prf) || {};
    if (ext.enabled === false) throw noBio();
    const cid = b64(cred.rawId);
    let prf = ext.results && ext.results.first ? new Uint8Array(ext.results.first) : null;
    if (!prf) prf = await bioGet({ cid, ps }); // חלק מהמכשירים נותנים את הסוד רק בזיהוי (מבקשים פעם שנייה)
    await X.setBio(cid, ps, prf);
  }
  // הפעלה מההגדרות / מההצעה אחרי פתיחה בקוד
  X.bioEnable = async () => {
    if (!K) return { ok: false, msg: 'האפליקציה נעולה' };
    if (!await X.bioSupported()) return { ok: false, msg: noBio().msg };
    try { await bioEnroll(); await A.saveNow(); return { ok: true }; }
    catch (e) { return { ok: false, msg: e && e.name === 'NotAllowedError' ? 'בוטל' : (e && e.msg) || 'לא הצלחתי להפעיל טביעת אצבע' }; }
  };
  X.bioDisable = async () => { X.clearBio(); await A.saveNow(); };
  const bioLabel = () => isIOS ? 'פתיחה ב־Face ID / טביעת אצבע' : 'פתיחה בטביעת אצבע';
  const bioOpt = b => b ? { label: bioLabel(), auto: !isIOS, run: async () => { const prf = await bioGet(b); await X.unlockBio(X._env, prf); } } : null;

  // פתיחה רגילה (יש נתונים מוצפנים במכשיר)
  async function unlockFlow(env) {
    X._env = env;
    try { await pinPad({ title: 'הקלידי את הקוד', check: p => X.unlockLocal(env, p), links: [forgotLink(env)], bio: bioOpt(X.bioOf(env)) }); }
    finally { X._env = null; }
  }
  // בקשת קוד חד־פעמית (למשל: סנכרון לקוד חדש אחרי פתיחה בטביעת אצבע)
  X.askPin = async (title, sub) => {
    if (el) throw new Error('מסך הקוד כבר פתוח');
    let ok = false;
    try { await pinPad({ title, sub, check: async p => { if (!await X.checkPin(p)) throw Object.assign(new Error('קוד שגוי'), { wrong: true }); ok = true; }, links: [{ label: 'ביטול', run: d => d(null) }] }); }
    finally { closeOverlay(); }
    return ok;
  };

  /* ---------- מעבר חלק בין טעינות באותה לשונית ---------- */
  const HAND = 'ag-hand';
  let handPack = null;
  async function prepHandoff() {
    handPack = null;
    try {
      if (!A.rawPut || !root.sessionStorage) return;
      const hk = await sub.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); // לא ניתן לייצוא
      await A.rawPut('hk', hk);
      handPack = await X.handoffPack(hk, 0);
    } catch (e) { handPack = null; }
  }
  root.addEventListener('pagehide', () => {
    if (!K || !handPack) return;
    try { sessionStorage.setItem(HAND, JSON.stringify(Object.assign({}, handPack, { exp: Date.now() + 20000 }))); } catch (e) { }
  });
  async function tryHandoff(env) {
    let pack = null;
    try { pack = JSON.parse(sessionStorage.getItem(HAND) || 'null'); sessionStorage.removeItem(HAND); } catch (e) { return false; }
    if (!pack) return false;
    try { const hk = await A.rawGet('hk'); return !!(hk && await X.handoffOpen(env, hk, pack, Date.now())); } catch (e) { return false; }
  }
  // מכשיר חדש / מכשיר שעוד לא עודכן — הנתונים בענן כבר מוצפנים
  async function cloudFlow(env, code, why, sub) {
    await pinPad({
      title: why || 'הקלידי את הקוד שלך', sub: sub || 'אותו קוד של 6 ספרות שבחרת במכשיר הראשון.',
      check: p => X.unlockCloud(env, p, code), links: [forgotLink(env)]
    });
  }
  // הקמה ראשונה של הקוד
  async function setupFlow() {
    for (;;) {
      const choice = await notice({
        title: 'נועלים את האפליקציה בקוד אישי',
        sub: 'מעכשיו האפליקציה תיפתח רק עם קוד של 6 ספרות שרק את יודעת.<br>כל הנתונים יוצפנו — בטלפון, במחשב ובגיבוי בענן. בלי הקוד אף אחד לא יוכל לקרוא אותם.',
        buttons: [{ label: 'בחירת קוד', value: 'go' }, { label: 'יש לי כבר את האפליקציה עם קוד במכשיר אחר', value: 'join', link: true }]
      });
      if (choice === 'go') break;
      const r = await textScreen({
        title: 'חיבור למכשיר קיים', sub: 'הדביקי את קוד הסנכרון או את קישור החיבור מהמכשיר הראשי (שם: הגדרות ← סנכרון).', placeholder: 'קוד או קישור', button: 'המשך', back: res => res(null),
        check: async v => {
          const code = String(v || '').replace(/^.*#\/pair\//, '').trim();
          if (code.length < 32) throw new Error('הקוד קצר מדי — העתיקי אותו במלואו');
          const row = await A.sync.peek(code);
          if (!row) throw new Error('לא נמצאו נתונים לקוד הזה');
          return { code, row };
        }
      });
      if (!r) continue;
      joinCode = r.code;
      if (X.isEnv(r.row.data)) { await cloudFlow(r.row.data, r.code); return; }
      break; // הענן עוד לא מוצפן — בוחרים קוד, והחיבור ממשיך אחרי זה
    }
    const pin = await choosePin();
    overlay().innerHTML = '<div class="lock-in"><h2>מכינה את ההצפנה…</h2></div>';
    const recovery = await X.create(pin);
    await showRecovery(recovery);
  }
  let joinCode = '';
  X.joinCode = () => joinCode;

  // הכניסה לאפליקציה: רץ לפני טעינת הנתונים
  X.gate = async () => {
    if (!sub) return; // דפדפן ישן מאוד — בלי הצפנה (לא אמור לקרות)
    X.required = true;
    const raw = await A.rawGet();
    if (X.isEnv(raw) && await tryHandoff(raw)) X.wasPlain = false; // רענון / עדכון באותה לשונית — בלי קוד
    else if (X.isEnv(raw)) { await unlockFlow(raw); X.wasPlain = false; }
    else {
      X.wasPlain = true;
      const pair = (location.hash.match(/^#\/pair\/(.+)$/) || [])[1];
      let cfg = null; try { cfg = JSON.parse(localStorage.getItem('al-hagesher-sync') || 'null'); } catch (e) { }
      if (!cfg || !cfg.code) { try { const c = await A.rawGet('syncCfg'); if (c && c.code && !X.isEnv(c)) cfg = c; } catch (e) { } }
      const code = pair ? decodeURIComponent(pair) : cfg && cfg.code;
      let row = null; if (code) { try { row = await A.sync.peek(code); } catch (e) { } }
      if (row && X.isEnv(row.data)) { joinCode = pair ? code : ''; await cloudFlow(row.data, code, pair ? 'חיבור המכשיר — הקלידי את הקוד שלך' : 'הקלידי את הקוד שלך'); }
      else await setupFlow();
    }
    closeOverlay();
    watchResume();
  };
  // אחרי טעינת הנתונים: הצפנה של מה שנשמר עד עכשיו בגלוי, שמירה אחרי איפוס קוד, וחיבור מכשיר חדש לסנכרון
  X.afterLoad = async () => {
    if (!K) return;
    if (X.wasPlain) await X.migrate();
    else if (X.needSave) await A.saveNow();
    X.needSave = false;
    if (joinCode && A.sync && !(A.sync.enabled() && A.sync.cfg().code === joinCode)) {
      try { await A.sync.join(joinCode); } catch (e) { console.warn('join failed', e); A.toast && A.toast('החיבור לסנכרון לא הצליח: ' + e.message); }
    }
    joinCode = '';
    // עטיפת הענן נשמרת עכשיו (כשהקוד ידוע) — כדי שאחרי פתיחה בטביעת אצבע הסנכרון לא יבקש קוד
    try { if (pinMem && A.sync && A.sync.enabled()) { await X.cloudWrap(A.sync.cfg().code); if (X.wcsChanged) { X.wcsChanged = false; await A.saveNow(); } } } catch (e) { }
    await prepHandoff();
    offerBio(); // (לא מחכים — ההצעה מופיעה מעל האפליקציה)
  };
  // הצעה חד־פעמית (לכל מכשיר): פתיחה בטביעת אצבע במקום להקליד את הקוד בכל פעם
  const BIO_ASKED = 'ag-bio-asked';
  async function offerBio() {
    try {
      if (!K || K.bio || el || localStorage.getItem(BIO_ASKED)) return;
      if (!await X.bioSupported()) return;
      localStorage.setItem(BIO_ASKED, '1');
      const c = await notice({ title: isIOS ? 'לפתוח ב־Face ID / טביעת אצבע?' : 'לפתוח בטביעת אצבע?',
        sub: 'במקום להקליד את הקוד בכל פתיחה — מזהים אותך בחיישן של המכשיר. זה מאובטח כמו אפליקציית בנק: בלי הזיהוי שלך אי אפשר לפתוח.<br>הקוד של 6 הספרות ממשיך לעבוד תמיד. אפשר לשנות בכל זמן בהגדרות.',
        buttons: [{ label: 'כן, להפעיל', value: 'yes' }, { label: 'לא עכשיו', value: 'no', link: true }] });
      if (c !== 'yes') return;
      overlay().innerHTML = '<div class="lock-in"><h2>רגע…</h2><p class="lock-sub">אשרי בחיישן של המכשיר</p></div>';
      const r = await X.bioEnable();
      if (r.ok) A.toast && A.toast('מעכשיו אפשר לפתוח בטביעת אצבע');
      else if (r.msg !== 'בוטל') await notice({ title: 'לא הצלחתי להפעיל', sub: esc(r.msg) + '<br>אפשר להמשיך עם הקוד של 6 הספרות.', buttons: [{ label: 'הבנתי', value: 1 }] });
    } catch (e) { } finally { closeOverlay(); }
  }
  X.migrate = async () => {
    if (!X.wasPlain || !K) return;
    await A.saveNow();
    const keys = await A.rawKeys();
    for (const k of keys) {
      if (k === 'state' || k === 'hk') continue;
      const v = await A.rawGet(k);
      if (v != null && !X.isEnv(v)) await A.kvPut(k, v);
    }
    try {
      Object.keys(localStorage).filter(k => k === 'al-hagesher' || k.startsWith('al-hagesher:') || k === 'al-hagesher-sync' || k.startsWith('ag-assistant')).forEach(k => localStorage.removeItem(k));
    } catch (e) { }
    X.wasPlain = false;
  };
  // נעילה חוזרת: תמיד כשפותחים מחדש (סגירה / יציאה מהדף — המפתח נמחק מהזיכרון).
  // נעילה גם אחרי זמן ברקע — רק אם נבחר בהגדרות (ברירת מחדל: לא). ההגדרה לכל מכשיר בנפרד
  const RELOCK_KEY = 'ag-relock-min';
  X.relockMin = () => { try { const v = parseInt(localStorage.getItem(RELOCK_KEY), 10); return v > 0 ? v : 0; } catch (e) { return 0; } };
  X.setRelockMin = m => { try { if (+m > 0) localStorage.setItem(RELOCK_KEY, String(+m)); else localStorage.removeItem(RELOCK_KEY); } catch (e) { } };
  let hiddenAt = 0, relocking = false;
  function watchResume() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      const m = X.relockMin();
      if (m && hiddenAt && Date.now() - hiddenAt > m * 60000) X.lockNow();
      hiddenAt = 0;
    });
  }
  X.locked = () => !!el; // מסך נעילה/קוד פתוח כרגע
  X.lockNow = async () => {
    if (!K || relocking || el) return;
    relocking = true;
    try {
      const b = K.bio;
      await pinPad({ title: 'הקלידי את הקוד', check: async p => { if (!await X.checkPin(p)) throw Object.assign(new Error('קוד שגוי'), { wrong: true }); },
        bio: b ? { label: bioLabel(), auto: !isIOS, run: async () => { const prf = await bioGet(b); if (!await X.checkBio(prf)) throw Object.assign(new Error('x'), { msg: 'הזיהוי לא הצליח — הקלידי את הקוד' }); } } : null,
        links: [{ label: 'שכחתי את הקוד', run: async done => { const env = { salt: K.salt, wl: K.wl, wr: K.wr, rv: K.rv }; await forgotFlow(env, true); await A.saveNow(); done('recovered'); } }] });
    } finally { closeOverlay(); relocking = false; syncSoon(); }
  };
  // אחרי שמסך הקוד נסגר — סנכרון (בזמן שהמסך פתוח הסנכרון ממתין)
  const syncSoon = () => { try { A.sync && A.sync.enabled() && setTimeout(A.sync.syncNow, 50); } catch (e) { } };
  // ממשק הגדרות: החלפת קוד ומפתח איפוס חדש
  // אימות בטביעת אצבע במקום הקוד הנוכחי (כשהאפליקציה פתוחה) — כך אפשר להחליף קוד גם אם שכחת אותו
  const bioVerify = () => K && K.bio ? { label: 'אימות בטביעת אצבע (שכחתי את הקוד)', auto: false, run: async () => { const prf = await bioGet(K.bio); if (!await X.checkBio(prf)) throw Object.assign(new Error('x'), { msg: 'הזיהוי לא הצליח' }); } } : null;
  X.changePinFlow = async () => {
    let oldPin = '', done = false;
    try {
      const r = await pinPad({ title: 'הקוד הנוכחי', sub: K && K.bio ? 'שכחת אותו? אפשר לאמת בטביעת אצבע.' : '', check: async p => { if (!await X.checkPin(p)) throw Object.assign(new Error('קוד שגוי'), { wrong: true }); oldPin = p; },
        bio: bioVerify(), links: [{ label: 'ביטול', run: d => d(null) }] });
      if (!oldPin && r !== 'bio') return false;
      const pin = await choosePin('בחרי קוד חדש של 6 ספרות', 'הקוד החדש יחליף את הקוד הנוכחי בכל המכשירים.', true);
      if (!pin) return false;
      await X.setNewPin(pin);
      await A.saveNow(); done = true;
      return true;
    } finally { closeOverlay(); if (done) syncSoon(); }
  };
  X.newRecoveryFlow = async () => {
    let rec = null, done = false;
    try {
      const r = await pinPad({ title: 'הקלידי את הקוד', sub: 'כדי ליצור מפתח איפוס חדש', check: async p => { rec = await X.newRecoveryKey(p); }, bio: bioVerify(), links: [{ label: 'ביטול', run: d => d(null) }] });
      if (r === 'bio') rec = await X.makeRecovery();
      if (!rec) return false;
      await A.saveNow(); done = true; // נשמר מיד — גם אם האפליקציה תיסגר במסך הבא
      await showRecovery(rec, true);
      return true;
    } finally { closeOverlay(); if (done) syncSoon(); }
  };
  // הקוד הוחלף במכשיר אחר: אם הקוד שהוקלד כאן עדיין פותח — ממשיכים בשקט; אחרת מבקשים את הקוד החדש
  X.repin = async (env, code) => {
    if (pinMem) { try { await X.unlockCloud(env, pinMem, code); await A.saveNow(); return; } catch (e) { } }
    try {
      await cloudFlow(env, code, 'הקוד הוחלף', 'הקוד של 6 הספרות הוחלף במכשיר אחר. הקלידי את הקוד החדש — מעכשיו הוא יפתח גם כאן.');
      await A.saveNow();
    } finally { closeOverlay(); }
  };
  // הענן נעול במפתח אחר (נבחר קוד בשני מכשירים בנפרד) — מאמצים את המפתח מהענן
  X.adopt = async (env, code) => {
    try {
      await cloudFlow(env, code, 'הגיבוי בענן נעול בקוד שבחרת במכשיר אחר — הקלידי אותו');
      await A.saveNow(); await prepHandoff();
      return await X.open(env);
    } finally { closeOverlay(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
