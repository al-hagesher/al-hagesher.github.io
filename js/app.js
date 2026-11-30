/* על הגשר — ניווט והפעלה */
(function (root) {
  const A = root.App, U = A.util;
  A.pages = A.pages || {};
  // התפריט מחולק לקבוצות לפי מה עושים — כך קל למצוא כל דבר
  const NAV = [
    ['', 'home', 'בית'], ['orders', 'orders', 'הזמנות'], ['production', 'calendar', 'תכנון ייצור'],
    'h:לקוחות ומכירות', ['form', 'link', 'טופס הזמנות'], ['customers', 'users', 'לקוחות'], ['feedback', 'star', 'משובים'], ['coupons', 'tag', 'קופונים'], ['video', 'play', 'סטודיו סרטונים'],
    'h:מטבח וכסף', ['recipes', 'book', 'מתכונים'], ['pantry', 'box', 'מחסן ומחירים'], ['expenses', 'wallet', 'הוצאות ורווחיות'], ['stats', 'chart', 'סטטיסטיקות'],
    'h:עוד', ['assistant', 'spark', 'עוזרת AI'], ['wheel', 'wheel', 'גלגל החיים'], ['tools', 'scale', 'כלים וממירים'], ['settings', 'settings', 'הגדרות וגיבוי']
  ];
  const TABS = [['', 'home', 'בית'], ['orders', 'orders', 'הזמנות'], ['recipes', 'book', 'מתכונים'], ['stats', 'chart', 'נתונים']];

  A.route = () => {
    const h = location.hash.replace(/^#\/?/, '');
    const [page, ...args] = h.split('/').map(decodeURIComponent);
    return { page: page || '', args };
  };
  A.go = path => { location.hash = '#/' + path; };
  A.setActions = html => { document.getElementById('topActions').innerHTML = html || ''; };

  A.render = () => {
    const { page, args } = A.route();
    const p = A.pages[page] || A.pages[''];
    const main = document.getElementById('main');
    if (!main) return;
    main.onclick = main.oninput = main.onchange = main.onsubmit = null;
    A.setActions('');
    document.getElementById('pageTitle').textContent = typeof p.title === 'function' ? p.title(args) : p.title;
    const t = typeof p.title === 'function' ? p.title(args) : p.title;
    document.title = t === 'על הגשר' ? 'על הגשר' : t + ' · על הגשר';
    const navKey = page === 'recipe' ? 'recipes' : page;
    document.body.classList.toggle('home', !page);
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === navKey));
    A.updateBadges();
    try { p.render(main, args); A.a11y && A.a11y(main); }
    catch (e) { console.error(e); main.innerHTML = `<div class="card"><h3>משהו השתבש</h3><p class="muted">${U.esc(e.message)}</p></div>`; }
    closeMenu();
  };
  // מספרים על פריטי התפריט: הזמנות חדשות, משובים שעוד לא נקראו
  A.updateBadges = () => {
    const counts = { orders: A.state.orders.filter(o => o.status === 'new').length, feedback: A.fb ? A.fb.unseen() : 0 };
    Object.entries(counts).forEach(([k, n]) => document.querySelectorAll(`[data-nav="${k}"]`).forEach(a => {
      let b = a.querySelector('.nav-badge'); if (!b) { b = document.createElement('i'); b.className = 'nav-badge'; a.appendChild(b); }
      b.textContent = n || ''; b.style.display = n ? '' : 'none';
    }));
  };
  // רענון הדף הנוכחי בלי לאבד גלילה
  A.refresh = () => { const y = root.scrollY; A.render(); root.scrollTo(0, y); };
  // שינוי מלשונית אחרת: מרעננים מיד, או אחרי סגירת חלון פתוח
  A.onExternalChange = () => { const d = document.getElementById('modal'); if (d && d.open) A._needRefresh = true; else A.refresh(); };
  A.commit = (msg) => { A.save(); A.refresh(); if (msg) { A.toast(msg); A.haptic && A.haptic(); } };

  const closeMenu = () => { document.getElementById('sidebar').classList.remove('open'); document.querySelector('.scrim').classList.remove('show'); };

  function buildNav() {
    document.getElementById('nav').innerHTML = NAV.map(n => typeof n === 'string' ? `<div class="nav-h">${n.slice(2)}</div>` :
      `<a href="#/${n[0]}" data-nav="${n[0]}">${A.icon(n[1])}<span>${n[2]}</span></a>`).join('');
    document.getElementById('tabbar').innerHTML = TABS.map(n => `<a href="#/${n[0]}" data-nav="${n[0]}">${A.icon(n[1])}<span>${n[2]}</span></a>`).join('') +
      `<button data-act="menu">${A.icon('menu')}<span>עוד</span></button>`;
    document.addEventListener('click', e => {
      if (e.target.closest('[data-act="menu"]')) { document.getElementById('sidebar').classList.toggle('open'); document.querySelector('.scrim').classList.toggle('show'); }
      if (e.target.classList.contains('scrim')) closeMenu();
    });
  }

  /* ---------- התקנה כאפליקציה ---------- */
  A.install = { prompt: null };
  A.isStandalone = () => root.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  A.platform = () => { const ua = navigator.userAgent; return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop'; };
  root.addEventListener('beforeinstallprompt', e => { e.preventDefault(); A.install.prompt = e; if (A.route().page === 'settings') A.refresh(); });
  root.addEventListener('appinstalled', () => { A.install.prompt = null; A.toast('האפליקציה הותקנה 🎉'); });

  // גרסה חדשה באתר: מרעננים לבד (כשאין חלון עריכה פתוח), כדי שגרסה ישנה שנשארה פתוחה לא תשמור טופס ישן
  const VER = (() => { try { return new URL(document.currentScript.src).searchParams.get('v') || ''; } catch (e) { return ''; } })();
  A.VERSION = VER;
  A.checkUpdate = async () => {
    if (!VER || !location.protocol.startsWith('http') || !navigator.onLine) return;
    try {
      const m = (await (await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' })).text()).match(/al-hagesher-(\d+)/);
      if (!m || m[1] === VER) return;
      try { if (sessionStorage.getItem('ag-upd') === m[1]) return; sessionStorage.setItem('ag-upd', m[1]); } catch (e) { return; }
      const d = document.getElementById('modal'); if (d && d.open) { try { sessionStorage.removeItem('ag-upd'); } catch (e) { } return; }
      A.save && A.save(); location.reload();
    } catch (e) { }
  };
  A.start = async () => {
    buildNav();
    // נעילה בקוד אישי: עד שהקוד לא הוקלד, שום נתון לא נטען (וגם לא מפוענח)
    if (A.secure && A.secure.gate) await A.secure.gate();
    try { await A.load(); }
    catch (e) {
      console.error(e);
      document.getElementById('main').innerHTML = '<div class="card"><h3>לא הצלחתי לפתוח את הנתונים</h3><p class="muted">סגרי את האפליקציה ופתחי שוב. אם זה חוזר — כתבי לי.</p></div>';
      return;
    }
    if (A.secure && A.secure.afterLoad) await A.secure.afterLoad();
    A.sync && A.sync.init();
    A.form && A.form.init();
    A.fb && A.fb.init();
    root.addEventListener('hashchange', () => { A.render(); root.scrollTo(0, 0); });
    A.render();
    const splash = document.getElementById('splash');
    if (splash) {
      const t0 = performance.now(), fonts = document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]) : Promise.resolve();
      fonts.then(() => setTimeout(() => {
        splash.classList.add('done'); setTimeout(() => splash.remove(), 650);
        const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = getComputedStyle(document.body).backgroundColor;
      }, Math.max(0, 900 - (performance.now() - t0))));
    }
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') A.checkUpdate(); });
    setInterval(A.checkUpdate, 10 * 60 * 1000);
  };
  document.addEventListener('DOMContentLoaded', A.start);
})(window);
