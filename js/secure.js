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
  let K = null, pinMem = '';
  const wcCache = {};
  X.active = () => !!K;
  X.hasAccount = () => !!K;
  async function setKey(raw, acct, pin) {
    K = { raw, key: await dataKey(raw), salt: acct.salt, wl: acct.wl, wr: acct.wr, pv: +acct.pv || 0, rv: +acct.rv || 0 };
    pinMem = pin || pinMem;
    Object.keys(wcCache).forEach(k => delete wcCache[k]);
  }
  // יצירת חשבון חדש: מפתח אקראי + מפתח איפוס
  X.create = async pin => {
    if (!X.validPin(pin)) throw new Error('קוד לא תקין');
    const raw = rand(32), salt = b64(rand(16)), recovery = X.newRecovery();
    const wl = await enc(await kek(S_PIN(pin), salt, ITER), raw);
    const wr = await enc(await kek(S_REC(recovery), salt, ITER_REC), raw);
    await setKey(raw, { salt, wl, wr, pv: Date.now(), rv: Date.now() }, pin);
    return recovery;
  };
  // פתיחה במכשיר הזה (קוד אישי)
  X.unlockLocal = async (env, pin) => {
    let raw; try { raw = await dec(await kek(S_PIN(pin), env.salt, ITER), env.wl); } catch (e) { throw Object.assign(new Error('קוד שגוי'), { wrong: true }); }
    await setKey(raw, env, pin);
  };
  // פתיחה מהענן במכשיר חדש (קוד אישי + קוד הסנכרון)
  X.unlockCloud = async (env, pin, code) => {
    let raw; try { raw = await dec(await kek(S_CLOUD(pin, code), env.salt, ITER), env.wc); } catch (e) { throw Object.assign(new Error('קוד שגוי'), { wrong: true }); }
    const wl = await enc(await kek(S_PIN(pin), env.salt, ITER), raw);
    await setKey(raw, { salt: env.salt, wl, wr: env.wr, pv: env.pv, rv: env.rv }, pin);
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
    await setKey(raw, { salt: env.salt, wl, wr: env.wr, pv: Date.now(), rv: env.rv }, newPin);
  };
  // בדיקת הקוד בלי לשנות כלום (לנעילה כשחוזרים לאפליקציה)
  X.checkPin = async pin => { if (!K) return false; try { await dec(await kek(S_PIN(pin), K.salt, ITER), K.wl); return true; } catch (e) { return false; } };
  // החלפת קוד (המפתח עצמו לא משתנה — כל הנתונים נשארים)
  X.changePin = async (oldPin, newPin) => {
    if (!K || !X.validPin(newPin)) throw new Error('קוד לא תקין');
    if (!await X.checkPin(oldPin)) throw Object.assign(new Error('הקוד הנוכחי שגוי'), { wrong: true });
    K.wl = await enc(await kek(S_PIN(newPin), K.salt, ITER), K.raw); pinMem = newPin; K.pv = Date.now();
    Object.keys(wcCache).forEach(k => delete wcCache[k]);
  };
  // מפתח איפוס חדש (הישן מפסיק לעבוד במכשירים שיתעדכנו מהענן)
  X.newRecoveryKey = async pin => {
    if (!await X.checkPin(pin)) throw Object.assign(new Error('קוד שגוי'), { wrong: true });
    const recovery = X.newRecovery();
    K.wr = await enc(await kek(S_REC(recovery), K.salt, ITER_REC), K.raw); K.rv = Date.now();
    return recovery;
  };
  const sealWith = async (obj, extra) => Object.assign({ ag: TAG }, extra, await enc(K.key, te.encode(typeof obj === 'string' ? obj : JSON.stringify(obj))));
  X.open = async env => JSON.parse(td.decode(await dec(K.key, env)));
  X.sealLocal = json => sealWith(json, { salt: K.salt, wl: K.wl, wr: K.wr, pv: K.pv, rv: K.rv });
  X.sealKv = v => sealWith(v, {});
  X.sealCloud = async (obj, code) => {
    if (!wcCache[code]) wcCache[code] = await enc(await kek(S_CLOUD(pinMem, code), K.salt, ITER), K.raw);
    const n = { orders: (obj.orders || []).length, recipes: (obj.recipes || []).length };
    return sealWith(obj, { salt: K.salt, wc: wcCache[code], wr: K.wr, pv: K.pv, rv: K.rv, n });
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

  if (typeof document === 'undefined') return; // סביבת בדיקות

  /* ---------- מסך הנעילה ---------- */
  const FAIL_KEY = 'ag-lock-fail';
  const fails = () => { try { return JSON.parse(localStorage.getItem(FAIL_KEY) || '{"n":0,"until":0}'); } catch (e) { return { n: 0, until: 0 }; } };
  const setFails = f => { try { localStorage.setItem(FAIL_KEY, JSON.stringify(f)); } catch (e) { } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // המסך הוא <dialog> פתוח במצב modal — כך הוא מעל הכל, גם מעל חלון עריכה פתוח (שלא נסגר ולא מאבד שינויים)
  let el = null;
  function overlay() {
    if (el) return el;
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
  function pinPad({ title, sub = '', links = [], check }) {
    return new Promise(resolve => {
      const box = overlay();
      let pin = '', busy = false;
      box.innerHTML = `<div class="lock-in">
        <img class="lock-logo" src="assets/logo-cream.png" alt="על הגשר">
        <h2 id="lockT">${esc(title)}</h2>${sub ? `<p class="lock-sub">${sub}</p>` : ''}
        <div class="lock-dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
        <div class="lock-err" role="alert" aria-live="assertive"></div>
        <div class="lock-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}<span></span><button type="button" data-k="0">0</button><button type="button" data-k="del" aria-label="מחיקה">⌫</button></div>
        ${links.map((l, i) => `<button type="button" class="lock-link" data-l="${i}">${esc(l.label)}</button>`).join('')}
      </div>`;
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
        const l = e.target.closest('[data-l]'); if (l) { document.removeEventListener('keydown', onKey); links[+l.dataset.l].run(resolve); }
      };
      showWait();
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
        <div class="lock-row"><button type="button" class="lock-btn ghost" data-copy>העתקה</button><button type="button" class="lock-btn ghost" data-dl>שמירה כקובץ</button><button type="button" class="lock-btn ghost" data-print>הדפסה</button></div>
        <label class="lock-check"><input type="checkbox" data-ok> שמרתי את מפתח האיפוס במקום בטוח</label>
        <button type="button" class="lock-btn" data-go disabled>המשך</button>
      </div>`;
      const ok = box.querySelector('[data-ok]'), go = box.querySelector('[data-go]');
      ok.onchange = () => { go.disabled = !ok.checked; };
      const text = `מפתח האיפוס של אפליקציית "על הגשר"\n\n${recovery}\n\nמשמש רק אם שוכחים את הקוד של 6 הספרות.\nלא לשלוח לאף אחד.`;
      box.onclick = async e => {
        if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(recovery); e.target.textContent = 'הועתק ✓'; } catch (er) { e.target.textContent = 'לא הצלחתי להעתיק'; } }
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
  const forgotLink = env => ({ label: 'שכחתי את הקוד', run: async done => { await recoverFlow(env); done('recovered'); } });

  // פתיחה רגילה (יש נתונים מוצפנים במכשיר)
  async function unlockFlow(env) {
    await pinPad({ title: 'הקלידי את הקוד', check: p => X.unlockLocal(env, p), links: [forgotLink(env)] });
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
    if (X.isEnv(raw)) { await unlockFlow(raw); X.wasPlain = false; }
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
  };
  X.migrate = async () => {
    if (!X.wasPlain || !K) return;
    await A.saveNow();
    const keys = await A.rawKeys();
    for (const k of keys) {
      if (k === 'state') continue;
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
      await pinPad({ title: 'הקלידי את הקוד', check: async p => { if (!await X.checkPin(p)) throw Object.assign(new Error('קוד שגוי'), { wrong: true }); },
        links: [{ label: 'שכחתי את הקוד', run: async done => { const env = { salt: K.salt, wl: K.wl, wr: K.wr, rv: K.rv }; await recoverFlow(env); await A.saveNow(); done('recovered'); } }] });
    } finally { closeOverlay(); relocking = false; syncSoon(); }
  };
  // אחרי שמסך הקוד נסגר — סנכרון (בזמן שהמסך פתוח הסנכרון ממתין)
  const syncSoon = () => { try { A.sync && A.sync.enabled() && setTimeout(A.sync.syncNow, 50); } catch (e) { } };
  // ממשק הגדרות: החלפת קוד ומפתח איפוס חדש
  X.changePinFlow = async () => {
    let oldPin = '', done = false;
    try {
      await pinPad({ title: 'הקוד הנוכחי', check: async p => { if (!await X.checkPin(p)) throw Object.assign(new Error('קוד שגוי'), { wrong: true }); oldPin = p; },
        links: [{ label: 'ביטול', run: d => d(null) }] });
      if (!oldPin) return false;
      const pin = await choosePin('בחרי קוד חדש של 6 ספרות', 'הקוד החדש יחליף את הקוד הנוכחי בכל המכשירים.', true);
      if (!pin) return false;
      await X.changePin(oldPin, pin);
      await A.saveNow(); done = true;
      return true;
    } finally { closeOverlay(); if (done) syncSoon(); }
  };
  X.newRecoveryFlow = async () => {
    let rec = null, done = false;
    try {
      await pinPad({ title: 'הקלידי את הקוד', sub: 'כדי ליצור מפתח איפוס חדש', check: async p => { rec = await X.newRecoveryKey(p); }, links: [{ label: 'ביטול', run: d => d(null) }] });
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
      await A.saveNow();
      return await X.open(env);
    } finally { closeOverlay(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
