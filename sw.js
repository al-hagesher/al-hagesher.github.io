/* על הגשר — עבודה גם בלי אינטרנט (כשהאפליקציה מותקנת מכתובת אינטרנט) */
const CACHE = 'al-hagesher-202611301930';
const FILES = ['./', 'index.html', 'order.html', 'feedback.html', 'css/style.css', 'css/fonts.css', 'assets/fonts/Assistant-hebrew.woff2', 'assets/fonts/Assistant-latin.woff2', 'assets/fonts/FrankRuhlLibre-hebrew.woff2', 'assets/fonts/FrankRuhlLibre-latin.woff2', 'assets/fonts/Bellefair-hebrew.woff2', 'assets/fonts/Bellefair-latin.woff2', 'assets/vendor/qrcode.min.js', 'assets/logo.png', 'assets/logo-brown.png', 'assets/logo-cream.png', 'assets/icon.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png', 'manifest.webmanifest',
  'js/theme.js', 'js/secure.js', 'js/order.js', 'js/feedback-form.js', 'js/core.js', 'js/seed.js', 'js/library.js', 'js/ui.js', 'js/sync.js', 'js/receipts.js', 'js/video-plan.js', 'js/video-analyze.js', 'js/video-voice.js', 'js/music.js', 'js/video-render.js', 'js/pages/video.js', 'js/form.js', 'js/app.js', 'js/pages/dashboard.js', 'js/pages/recipes.js', 'js/pages/pantry.js', 'js/pages/orders.js',
  'js/pages/coupons.js', 'js/pages/assistant.js',
  'js/pages/production.js', 'js/pages/customers.js', 'js/pages/feedback.js', 'js/pages/expenses.js', 'js/pages/stats.js', 'js/pages/wheel.js', 'js/pages/tools.js', 'js/pages/settings.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// רשת קודם, מטמון כגיבוי — כך עדכונים נכנסים מיד
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const same = new URL(e.request.url).origin === location.origin;
  // תמיד בודקים מול השרת (ETag) כדי שעדכונים יגיעו מיד; המטמון רק לעבודה בלי אינטרנט
  e.respondWith(fetch(e.request, same ? { cache: 'no-cache' } : undefined).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); return r; }).catch(() => caches.match(e.request)));
});
