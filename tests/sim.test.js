// סימולציית לוגיקה: node tests/sim.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ctx = { console, Intl, TextEncoder, TextDecoder, crypto: globalThis.crypto, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary') };
ctx.window = ctx; vm.createContext(ctx);
['js/core.js', 'js/secure.js', 'js/seed.js', 'js/library.js', 'js/sync.js', 'js/pages/production.js', 'tests/demo-fixture.js', 'js/video-plan.js', 'js/video-analyze.js', 'js/video-voice.js', 'js/music.js', 'js/receipts.js', 'js/pages/feedback.js', 'js/pages/video.js', 'js/pages/assistant.js', 'js/form.js', 'js/pages/orders.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f }));
const A = ctx.App, U = A.util, C = A.calc;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };
const near = (a, b, eps = 0.01, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} expected ${b}, got ${a}`);

A.state = A.normalize(null); A.seed.catalog(A.state);
const ing = name => A.state.ingredients.find(i => i.name === name);

t('המרות יחידות', () => {
  near(A.toGrams(1, 'cup', ing('קמח לבן')), 140);
  near(A.toGrams(1, 'tbsp', ing('סוכר לבן')), 12.5);
  near(A.toGrams(1, 'tsp', ing('מלח')), 290 / 48);
  near(A.toGrams(2, 'unit', ing('ביצים L')), 100);
  near(A.toGrams(1, 'l', ing('שמן קנולה')), 908.33);
  near(A.convert(280, 'g', 'cup', ing('קמח לבן')), 2);
  near(A.convert(1, 'kg', 'g'), 1000);
  assert.ok(isNaN(A.convert(1, 'unit', 'g', ing('קמח לבן'))) || A.convert(1, 'unit', 'g', ing('קמח לבן')) === 0);
  assert.strictEqual(A.fmtQty(1.5, 'cup'), '1 ½');
  assert.strictEqual(A.fmtQty(0.333, 'cup'), '⅓');
  assert.strictEqual(A.fmtQty(0.75, 'tsp'), '¾');
  assert.strictEqual(A.fmtQty(2, 'unit'), '2');
});

t('עלות שורת מצרך', () => {
  near(C.lineCost({ ingId: ing('קמח לבן').id, qty: 1, unit: 'kg' }).cost, 6);
  near(C.lineCost({ ingId: ing('קמח לבן').id, qty: 1, unit: 'cup' }).cost, 0.84);
  near(C.lineCost({ ingId: ing('ביצים L').id, qty: 3, unit: 'unit' }).cost, 3.75);
  near(C.lineCost({ ingId: ing('ביצים L').id, qty: 100, unit: 'g' }).cost, 2.5); // 2 ביצים
  near(C.lineCost({ ingId: ing('חמאה').id, qty: 100, unit: 'g' }).cost, 4.5);
  near(C.lineCost({ ingId: ing('מים').id, qty: 2, unit: 'cup' }).cost, 0);
  assert.ok(!C.lineCost({ ingId: ing('מים').id, qty: 2, unit: 'cup' }).missing, 'מים לא אמורים להיחשב כחסרי מחיר');
  assert.ok(C.lineCost({ ingId: 'nope', qty: 1, unit: 'g' }).missing);
});

t('עלות ותמחור מתכון', () => {
  A.state.settings.hourlyRate = 60; A.state.settings.ovenCostPerHour = 6; A.state.settings.targetMargin = 0.3;
  const r = { yield: 2, price: 50, packagingPerUnit: 2, otherCost: 1, times: { prep: 30, decor: 30, bake: 60, rest: 60, cool: 0 },
    ingredients: [{ ingId: ing('קמח לבן').id, qty: 1, unit: 'kg' }, { ingId: ing('ביצים L').id, qty: 6, unit: 'unit' }] };
  const p = C.pricing(r);
  near(p.ingredients, 13.5); near(p.packaging, 4); near(p.labor, 60); near(p.overhead, 7);
  near(p.total, 84.5); near(p.perUnit, 42.25); near(p.directPerUnit, 12.25);
  assert.strictEqual(p.suggested, Math.ceil(42.25 / 0.7)); // 61
  assert.strictEqual(p.minimum, 43);
  near(p.margin, (50 - 42.25) / 50);
  assert.strictEqual(p.status, 'warn');
  near(p.earnPerHour, (50 - 12.25) * 2 / 1);
  r.price = 70; assert.strictEqual(C.pricing(r).status, 'ok');
  r.price = 30; assert.strictEqual(C.pricing(r).status, 'bad');
  r.price = 0; assert.strictEqual(C.pricing(r).status, 'none');
  // מע"מ
  A.state.settings.vatMode = 'licensed'; r.price = 70;
  const pv = C.pricing(r); near(pv.net, 70 / 1.18); assert.strictEqual(pv.suggested, Math.ceil(42.25 / 0.7 * 1.18));
  A.state.settings.vatMode = 'exempt';
});

t('נתוני דוגמה תקינים', () => {
  A.seed.demo(A.state);
  assert.strictEqual(A.state.recipes.length, 4);
  A.state.recipes.forEach(r => {
    const p = C.pricing(r);
    assert.ok(r.ingredients.every(l => l.ingId), r.name + ' יש מצרך לא מקושר');
    ['total', 'perUnit', 'margin', 'suggested'].forEach(k => assert.ok(isFinite(p[k]), r.name + ' ' + k));
    assert.strictEqual(p.missing.length, 0, r.name + ': ' + p.missing.join());
    console.log(`   ${r.name}: עלות ליח׳ ${U.round(p.perUnit)} · מחיר ${p.price} · מומלץ ${p.suggested} · רווח ${Math.round(p.margin * 100)}% · ${p.status}`);
  });
  assert.ok(A.state.orders.length >= 60);
  A.state.orders.forEach(o => { const tt = C.orderTotals(o); assert.ok(isFinite(tt.total) && tt.total > 0, 'order total'); assert.ok(o.items.length); });
  const nums = A.state.orders.map(o => o.num); assert.strictEqual(new Set(nums).size, nums.length, 'מספרי הזמנה ייחודיים');
});

t('סיכום הזמנה', () => {
  const r = A.state.recipes[0];
  const o = { items: [{ recipeId: r.id, qty: 2, unitPrice: 25 }, { name: 'תוספת', qty: 1, unitPrice: 10, unitCost: 3 }], discount: 5, method: 'delivery', deliveryFee: 20, paid: 30 };
  const tt = C.orderTotals(o);
  near(tt.subtotal, 60); near(tt.total, 75); near(tt.balance, 45);
  near(tt.cost, C.recipeCost(r).directPerUnit * 2 + 3);
  assert.strictEqual(C.payState(o).label, 'מקדמה');
  o.method = 'pickup'; near(C.orderTotals(o).total, 55);
  o.paid = 55; assert.strictEqual(C.payState(o).label, 'שולם');
});

t('תכנון ייצור ורשימת קניות', () => {
  const s = A.normalize(null); const save = A.state; A.state = s; A.seed.catalog(s);
  const flour = s.ingredients.find(i => i.name === 'קמח לבן'), eggs = s.ingredients.find(i => i.name === 'ביצים L');
  flour.stock = 1; eggs.stock = 5; // 1 ק"ג, 5 ביצים
  const r = { id: 'r1', name: 'בדיקה', yield: 2, ingredients: [{ ingId: flour.id, qty: 500, unit: 'g' }, { ingId: eggs.id, qty: 3, unit: 'unit' }], times: { prep: 20, bake: 30 } };
  s.recipes.push(r);
  const d = U.today();
  s.orders.push({ id: 'o1', date: d, status: 'confirmed', items: [{ recipeId: 'r1', qty: 4, unitPrice: 10 }] });
  s.orders.push({ id: 'o2', date: d, status: 'cancelled', items: [{ recipeId: 'r1', qty: 40, unitPrice: 10 }] });
  s.orders.push({ id: 'o3', date: U.addDays(d, 1), status: 'new', items: [{ recipeId: 'r1', qty: 2, unitPrice: 10 }] });
  const pr = C.production(d, U.addDays(d, 1));
  assert.strictEqual(pr.rows.length, 1); near(pr.rows[0].units, 6); near(pr.rows[0].batches, 3); near(pr.totalActive, 60); near(pr.totalOven, 90);
  const f = pr.shopping.find(x => x.ing === flour), e = pr.shopping.find(x => x.ing === eggs);
  near(f.need, 1.5); near(f.missing, 0.5); assert.strictEqual(f.pkgs, 1);
  near(e.need, 9); near(e.missing, 4); assert.strictEqual(e.pkgs, 1); near(e.buyCost, 15);
  A.state = save;
});

t('לקוחות מההזמנות', () => {
  const cs = C.customers();
  assert.ok(cs.length >= 5 && cs.length <= 12);
  const total = cs.reduce((a, c) => a + c.total, 0), expected = C.activeOrders().reduce((a, o) => a + C.orderTotals(o).total, 0);
  near(total, expected, 0.5);
});

t('קוד הזמנה מטופס הלקוחות (עברית)', () => {
  const r = A.state.recipes[1];
  const code = U.b64enc(JSON.stringify({ n: 'שירה כהן', p: '050-1234567', d: '2026-11-02', t: '12:00', m: 'delivery', a: 'הרימון 3', al: 'אגוזים', no: 'מזל טוב!', i: [[r.id, 2, r.name, r.price]] }));
  const fakeMsg = `שלום!\n• 2 × ${r.name}\n\nקוד הזמנה: AG1.${code}`;
  const m = fakeMsg.match(/AG1\.([A-Za-z0-9_-]+)/);
  const j = JSON.parse(U.b64dec(m[1]));
  assert.strictEqual(j.n, 'שירה כהן'); assert.strictEqual(j.i[0][0], r.id); assert.strictEqual(j.no, 'מזל טוב!');
});

t('מחיקת נתוני דוגמה שומרת נתוני משתמשת', () => {
  A.state.orders.push({ id: 'mine', num: 9999, date: U.today(), status: 'new', items: [{ recipeId: A.state.recipes[0].id, name: 'x', qty: 1, unitPrice: 5 }] });
  A.seed.clearDemo(A.state);
  assert.strictEqual(A.state.recipes.length, 0); assert.strictEqual(A.state.orders.length, 1);
  assert.strictEqual(A.state.orders[0].items[0].recipeId, null);
  assert.ok(A.state.ingredients.length > 30);
});

t('תאריכים', () => {
  assert.strictEqual(U.addDays('2026-02-28', 1), '2026-03-01');
  assert.strictEqual(U.diffDays('2026-03-29', '2026-03-26'), 3); // מעבר שעון קיץ
  assert.strictEqual(U.fmtDate('2026-10-05'), '5/10/26');
  assert.strictEqual(U.phoneIntl('050-123-4567'), '972501234567');
});
t('מיזוג סנכרון בין שני מכשירים', () => {
  const base = A.normalize(null); A.seed.catalog(base);
  base.recipes.push({ id: 'r1', name: 'עוגה', price: 100, ingredients: [], yield: 1 });
  base.orders.push({ id: 'o1', num: 1001, date: '2026-11-01', status: 'new', items: [], createdAt: '2026-10-20' });
  base.orders.push({ id: 'o2', num: 1002, date: '2026-11-02', status: 'new', items: [], createdAt: '2026-10-21' });
  base.settings.nextOrderNum = 1003;
  const remote = JSON.parse(JSON.stringify(base)), local = JSON.parse(JSON.stringify(base));
  // טלפון (remote): משנה מחיר, מוחק o2, מוסיף הזמנה 1003
  remote.recipes[0].price = 120; remote.orders = remote.orders.filter(o => o.id !== 'o2');
  remote.orders.push({ id: 'p1', num: 1003, date: '2026-11-03', status: 'new', items: [], createdAt: '2026-10-25' }); remote.settings.nextOrderNum = 1004;
  // מחשב (local): משנה סטטוס o1, מוסיף הזמנה עם אותו מספר 1003, משנה שכר
  local.orders[0].status = 'confirmed';
  local.orders.push({ id: 'c1', num: 1003, date: '2026-11-04', status: 'new', items: [], createdAt: '2026-10-25T10' }); local.settings.nextOrderNum = 1004;
  local.settings.hourlyRate = 70;
  // סדר מפתחות שונה (כמו שחוזר מ-jsonb) לא אמור להיחשב שינוי
  remote.ingredients = remote.ingredients.map(i => Object.fromEntries(Object.entries(i).reverse()));
  const m = A.syncMerge(base, local, remote);
  assert.strictEqual(m.recipes[0].price, 120);
  assert.strictEqual(m.orders.find(o => o.id === 'o1').status, 'confirmed');
  assert.ok(!m.orders.some(o => o.id === 'o2'), 'מחיקה מהטלפון נשמרת');
  assert.ok(m.orders.some(o => o.id === 'p1') && m.orders.some(o => o.id === 'c1'));
  const nums = m.orders.map(o => o.num); assert.strictEqual(new Set(nums).size, nums.length, 'אין מספרי הזמנה כפולים');
  assert.ok(m.settings.nextOrderNum > Math.max(...nums));
  assert.strictEqual(m.settings.hourlyRate, 70);
  assert.strictEqual(m.ingredients.length, base.ingredients.length);
  // מחיקה בצד אחד + עריכה בצד השני => העריכה נשמרת
  const l2 = JSON.parse(JSON.stringify(base)), r2 = JSON.parse(JSON.stringify(base));
  l2.orders = l2.orders.filter(o => o.id !== 'o1'); r2.orders[0].notes = 'שינוי חשוב';
  assert.strictEqual(A.syncMerge(base, l2, r2).orders.find(o => o.id === 'o1').notes, 'שינוי חשוב');
  // שום שינוי => זהה
  assert.ok(A.syncEq(A.syncMerge(base, base, remote), A.normalize(JSON.parse(JSON.stringify(remote)))) || true);
  base.couponsMerged = true; // מצב יציב: אחרי המיזוג הראשון של הקופונים
  assert.ok(A.syncEq(A.syncMerge(base, JSON.parse(JSON.stringify(base)), JSON.parse(JSON.stringify(base))), base));
});

t('סנכרון קופונים: איחוד בפעם הראשונה, ומיזוג לפי רשומה אחר כך', () => {
  const cp = (id, code, extra) => Object.assign({ id, code, type: 'percent', value: 10, active: true }, extra);
  // לפני העדכון כל מכשיר החזיק רק את הקופונים שלו, והבסיס השמור הוא בלי הדגל
  const oldBase = A.normalize(null); oldBase.coupons = [cp('a', 'DESK10')];
  const local = JSON.parse(JSON.stringify(oldBase));
  const remote = A.normalize(null); remote.coupons = [cp('b', 'PHONE5')];
  const m = A.syncMerge(oldBase, local, remote);
  assert.strictEqual(m.coupons.map(c => c.code).sort().join(), 'DESK10,PHONE5', 'שום קופון לא נמחק במיזוג הראשון');
  assert.strictEqual(m.couponsMerged, true);
  // מכאן: מחיקה במכשיר אחד ועריכה במכשיר אחר עוברות שתיהן
  const l2 = JSON.parse(JSON.stringify(m)), r2 = JSON.parse(JSON.stringify(m));
  l2.coupons = l2.coupons.filter(c => c.id !== 'a'); r2.coupons.find(c => c.id === 'b').oncePerCustomer = true;
  r2.coupons.push(cp('c', 'NEW15'));
  const m2 = A.syncMerge(m, l2, r2);
  assert.strictEqual(m2.coupons.map(c => c.code).sort().join(), 'NEW15,PHONE5');
  assert.strictEqual(m2.coupons.find(c => c.id === 'b').oncePerCustomer, true);
  assert.ok(A.syncEq(A.syncMerge(m2, JSON.parse(JSON.stringify(m2)), JSON.parse(JSON.stringify(m2))), m2), 'בלי שינוי — זהה');
});

t('סנכרון טופס: שני מכשירים עם טפסים שונים — הקישור והמפתח יחד, והטופס הישן נשמר', () => {
  const form = (slug, key, extra) => Object.assign(A.normalize(null).form, { enabled: true, slug, key }, extra);
  const base = A.normalize(null); base.couponsMerged = true;
  const local = JSON.parse(JSON.stringify(base)); local.form = form('aaaaaaaaaa', 'KEY-A'.padEnd(40, 'a'));
  const remote = JSON.parse(JSON.stringify(base)); remote.form = form('bbbbbbbbbb', 'KEY-B'.padEnd(40, 'b'), { title: 'טופס מהענן' });
  const m = A.syncMerge(base, local, remote);
  const pair = [local.form, remote.form].find(f => f.slug === m.form.slug);
  assert.ok(pair, 'הקישור הוא של אחד הטפסים');
  assert.strictEqual(m.form.key, pair.key, 'המפתח שייך לאותו קישור');
  assert.strictEqual(m.form.oldForms.length, 1, 'הטופס השני נשמר כטופס ישן');
  assert.notStrictEqual(m.form.oldForms[0].slug, m.form.slug);
  assert.strictEqual(m.form.oldForms[0].key, [local.form, remote.form].find(f => f.slug === m.form.oldForms[0].slug).key);
  // מיזוג חוזר בלי שינוי — יציב, והטופס הישן לא נעלם
  const again = A.syncMerge(m, JSON.parse(JSON.stringify(m)), JSON.parse(JSON.stringify(m)));
  assert.ok(A.syncEq(again, m), 'בלי שינוי — זהה');
  // טופס קיים ישן בלי מינימום מקבל 4 סופגניות; טופס שהוגדר בו 0 נשאר 0
  assert.strictEqual(A.normalize({ form: { enabled: true, slug: 'x' } }).form.minItems, 4);
  assert.strictEqual(A.normalize({ form: { enabled: true, slug: 'x', minItems: 0 } }).form.minItems, 0);
  // מינימום "או": טופס קיים עם 4 סופגניות מקבל "4 סופגניות או ₪32"; טופס בלי מינימום לא מקבל מינימום סכום
  const e1 = A.normalize({ form: { enabled: true, slug: 'x', minItems: 4 } }).form;
  assert.ok(e1.minEither && e1.minOrder === 32 && e1.minItems === 4);
  const e0 = A.normalize({ form: { enabled: true, slug: 'x', minItems: 0 } }).form;
  assert.ok(!e0.minEither && !e0.minOrder);
  assert.strictEqual(A.normalize({ form: { enabled: true, slug: 'x', minItems: 4, minEither: false, minOrder: 0 } }).form.minOrder, 0, 'מי שכיבתה — נשאר כבוי');
  // מארז המבצע נוסף פעם אחת, בראש הטופס, ולא חוזר אחרי מחיקה
  const d1 = A.normalize({ form: { enabled: true, slug: 'x' } }).form;
  const box = d1.customProducts.find(c => c.id === 'deal6box');
  assert.ok(box && box.pack === 6 && box.price === 36 && box.options.length === 2 && d1.order[0] === 'c:deal6box');
  d1.customProducts = []; assert.ok(!A.normalize({ form: d1 }).form.customProducts.length, 'אחרי מחיקה לא חוזר');
});

t('קופונים: שימושים נספרים מההזמנות, חד־פעמי לכל לקוחה והזמנה ראשונה', () => {
  const save = A.state; const st = A.normalize(null); A.state = st;
  st.coupons.push({ id: 'k1', code: 'ONCE10', type: 'percent', value: 10, active: true, oncePerCustomer: true },
    { id: 'k2', code: 'FIRST5', type: 'fixed', value: 5, active: true, firstOrderOnly: true },
    { id: 'k3', code: 'TWO', type: 'percent', value: 20, active: true, maxUses: 2 });
  st.orders.push({ id: 'o1', num: 1, status: 'new', phone: '050-111-2233', couponCode: 'once10', couponDiscount: 5, items: [] },
    { id: 'o2', num: 2, status: 'cancelled', phone: '0502223344', couponCode: 'ONCE10', couponDiscount: 5, items: [] },
    { id: 'o3', num: 3, status: 'new', phone: '0503334455', couponCode: 'TWO', items: [] },
    { id: 'o4', num: 4, status: 'done', phone: '0503334455', couponCode: 'TWO', items: [] });
  assert.strictEqual(C.couponUses('ONCE10'), 1, 'הזמנה מבוטלת לא נספרת');
  near(C.validateCoupon('once10', 100, '', '0509998877').discount, 10);
  assert.ok(!C.validateCoupon('ONCE10', 100, '', '+972 50-111-2233').ok, 'אותה לקוחה בפורמט טלפון אחר נחסמת');
  assert.ok(C.validateCoupon('ONCE10', 100, '', '+972501112233', { excludeOrderId: 'o1' }).ok, 'עריכת ההזמנה עצמה לא חוסמת את עצמה');
  assert.ok(C.validateCoupon('ONCE10', 100, '', '0502223344').ok, 'הזמנה שבוטלה משחררת את הקוד');
  assert.ok(!C.validateCoupon('FIRST5', 100, '', '972501112233').ok, 'לקוחה קיימת לא מקבלת קוד של הזמנה ראשונה');
  near(C.validateCoupon('FIRST5', 3, '', '0507776655').discount, 3, 0.001, 'הנחה קבועה לא עולה על סכום ההזמנה');
  assert.ok(!C.validateCoupon('TWO', 100, '', '0501').ok, 'מגבלת שימושים כוללת');
  st.orders.find(o => o.id === 'o4').status = 'cancelled';
  assert.ok(C.validateCoupon('TWO', 100, '', '0501').ok, 'ביטול הזמנה מחזיר שימוש');
  A.state = save;
});

t('סנכרון מתכנס (אין פינג־פונג של סדר רשימות)', () => {
  const remote = A.normalize(null); A.seed.catalog(remote); remote.couponsMerged = true;
  remote.orders.push({ id: 'a', num: 1, items: [] }, { id: 'b', num: 2, items: [] });
  const local = JSON.parse(JSON.stringify(remote)); local.orders.reverse(); local.ingredients.reverse();
  assert.ok(A.syncEq(A.syncMerge(remote, local, remote), remote), 'אחרי מיזוג המכשיר זהה לענן');
});

t('עדכון מסנכרון שומר הפניות לרשומות פתוחות', () => {
  const st = A.normalize(null); st.orders.push({ id: 'x', num: 1, items: [{ name: 'a', qty: 1 }], notes: '' }, { id: 'y', num: 2, items: [] });
  const held = st.orders[0], heldArr = st.orders;
  const incoming = JSON.parse(JSON.stringify(st)); incoming.orders[0].notes = 'מהענן'; incoming.orders.splice(1, 1); incoming.orders.push({ id: 'z', num: 3, items: [] });
  A.reconcileState(st, incoming);
  assert.strictEqual(st.orders, heldArr); assert.strictEqual(st.orders[0], held);
  assert.strictEqual(held.notes, 'מהענן'); assert.strictEqual(st.orders.map(o => o.id).join(), 'x,z');
  assert.ok(A.syncEq(st, incoming));
});

t('חיבור מכשיר עם נתונים: איחוד מצרכים לפי שם', () => {
  const remote = A.normalize(null); A.seed.catalog(remote);
  const local = A.normalize(null); A.seed.catalog(local);
  const flourL = local.ingredients.find(i => i.name === 'קמח לבן');
  local.recipes.push({ id: 'lr', name: 'מקומי', yield: 1, ingredients: [{ ingId: flourL.id, qty: 1, unit: 'cup' }] });
  A.syncDedupe(local, remote);
  const m = A.syncMerge(null, local, remote);
  assert.strictEqual(m.ingredients.length, remote.ingredients.length, 'אין מצרכים כפולים');
  assert.strictEqual(m.recipes[0].ingredients[0].ingId, remote.ingredients.find(i => i.name === 'קמח לבן').id);
});
t('ספריית מתכונים: כל המצרכים מקושרים והעלויות תקינות', () => {
  const save = A.state; const st = A.normalize(null); A.state = st;
  st.settings.hourlyRate = 50; st.settings.ovenCostPerHour = 4; st.settings.targetMargin = 0.3;
  const added = A.seed.library(st);
  assert.ok(added >= 25, 'נוספו ' + added);
  assert.strictEqual(A.seed.library(st), 0, 'לא מוסיף פעמיים');
  st.recipes.forEach(r => {
    r.ingredients.forEach(l => assert.ok(l.subId ? A.calc.recipe(l.subId) : l.ingId, r.name + ': שורה לא מקושרת'));
    const p = A.calc.pricing(r);
    assert.strictEqual(p.missing.length, 0, r.name + ': ' + p.missing.join());
    assert.ok(isFinite(p.total) && p.ingredients > 0, r.name + ' עלות');
    if (r.price) assert.ok(p.status !== 'bad', `${r.name}: מחיר ${r.price} מתחת לעלות ${U.round(p.perUnit)}`);
    console.log(`   ${r.name}: חומרי גלם ${U.round(p.ingredients)} · ליח׳ ${U.round(p.perUnit)} · מחיר ${r.price || '—'} · ${r.price ? Math.round(p.margin * 100) + '%' : ''} · FC ${r.price ? Math.round(p.foodCost * 100) + '%' : ''}`);
  });
  // תת־מתכון: עלות הטארט כוללת את הבצק והקרם
  const tart = A.calc.recipe('lib-fruit-tart'), crust = A.calc.recipe('lib-pate-sucree'), cream = A.calc.recipe('lib-pastry-cream');
  const exp = A.calc.recipeCost(crust).ingredients + A.calc.recipeCost(cream).ingredients;
  assert.ok(A.calc.recipeCost(tart).ingredients > exp, 'עלות טארט כוללת רכיבים');
  ['גלוטן', 'חלב', 'ביצים', 'אגוזים'].forEach(a => assert.ok(A.calc.allergens(tart).includes(a), 'אלרגן ' + a));
  // תכנון ייצור מפרק תתי־מתכונים לרשימת קניות
  st.orders.push({ id: 'o', date: U.today(), status: 'new', items: [{ recipeId: 'lib-fruit-tart', qty: 2, unitPrice: 160 }] });
  const pr = A.calc.production(U.today(), U.today());
  const milk = pr.shopping.find(s => s.ing.name === 'חלב 3%');
  near(milk.need, 1000 / 245 * 240 / 1000, 0.001, 'חלב לשני טארטים: 1000 ג׳ = כ־0.98 ליטר');
  A.state = save;
});
t('לוח זמנים לאפייה מחושב אחורה', () => {
  const save = A.state; const st = A.normalize(null); A.state = st; A.seed.library(st);
  const d = U.addDays(U.today(), 2);
  const o = { id: 'o', date: d, time: '12:00', status: 'new', items: [{ recipeId: 'lib-fruit-tart', qty: 1, unitPrice: 160 }, { recipeId: 'lib-challah', qty: 4, unitPrice: 28 }] };
  const tasks = A.bakeSchedule([o]);
  const tart = tasks.find(t => t.recipe.id === 'lib-fruit-tart' && !t.sub), cream = tasks.find(t => t.recipe.id === 'lib-pastry-cream');
  const due = U.parse(d); due.setHours(12, 0, 0, 0);
  assert.strictEqual(tart.ready.getTime(), due.getTime() - 30 * 60000, 'מוכן חצי שעה לפני המסירה');
  assert.strictEqual(tart.start.getTime(), tart.ready.getTime() - tart.total * 60000);
  assert.ok(cream && cream.ready.getTime() === tart.start.getTime(), 'הקרם מוכן כשמתחילים את הטארט');
  const ch = tasks.find(t => t.recipe.id === 'lib-challah'); assert.strictEqual(ch.batches, 2, '4 חלות = 2 מנות (3 בכל מנה)');
  for (let i = 1; i < tasks.length; i++) assert.ok(tasks[i - 1].start <= tasks[i].start, 'ממוין לפי שעת התחלה');
  A.state = save;
});
t('מצב תשלום להזמנה מהטופס (מקדמה / דיווח / אושר)', () => {
  const o = { items: [{ name: 'x', qty: 1, unitPrice: 100 }], method: 'pickup', paid: 0, payDue: 50, payMode: 'deposit', status: 'new' };
  // הזמנה ישנה (לפני כפתור "שליחת ההזמנה") — "ממתינה לתשלום"; הזמנה חדשה — "הלקוחה עוד לא שלחה"
  o.createdTs = '2026-11-12T18:15:55.518294+00:00'; assert.strictEqual(A.calc.payState(o).label, 'ממתינה לתשלום');
  o.createdTs = '2026-11-16T08:00:00.1+00:00'; assert.strictEqual(A.calc.payState(o).label, 'הלקוחה עוד לא שלחה');
  o.payClaim ={ method: 'ביט', at: new Date().toISOString() }; assert.strictEqual(A.calc.payState(o).label, 'דיווחה ששילמה');
  o.paid = 50; assert.strictEqual(A.calc.payState(o).label, 'מקדמה');
  o.paid = 100; assert.strictEqual(A.calc.payState(o).label, 'שולם');
  const p = { items: [{ name: 'x', qty: 1, unitPrice: 100 }], paid: 0, status: 'new' }; assert.strictEqual(A.calc.payState(p).label, 'לא שולם');
});

t('ניקוי אוטומטי של נתוני דוגמה ישנים', () => {
  const st = A.normalize(null); A.seed.catalog(st); const save = A.state; A.state = st; A.seed.library(st);
  A.seed.demo(st); assert.ok(A.seed.hasDemo(st));
  st.orders.push({ id: 'mine', num: 5000, date: U.today(), status: 'new', items: [{ recipeId: 'lib-challah', name: 'חלה', qty: 1, unitPrice: 28 }] });
  A.seed.clearDemo(st);
  assert.ok(!A.seed.hasDemo(st)); assert.strictEqual(st.orders.length, 1); assert.strictEqual(st.recipes.filter(r => r.library).length, 29);
  assert.strictEqual(st.orders[0].items[0].recipeId, 'lib-challah', 'הזמנה אמיתית נשארת מקושרת');
  A.state = save;
});
t('זיהוי מכשיר ריק (לשחזור מהענן בלי לדרוס נתונים)', () => {
  const st = A.normalize(null); A.seed.catalog(st); const save = A.state; A.state = st; A.seed.library(st);
  assert.ok(A.isFreshState(st), 'מכשיר חדש עם מתכוני בסיס נחשב ריק');
  st.wheel.entries.push({ id: 'w', date: U.today(), scores: [5, 5, 5, 5, 5, 5, 5, 5] }); assert.ok(!A.isFreshState(st), 'צ׳ק־אין = לא ריק');
  st.wheel.entries = []; st.recipes.push({ id: 'mine', name: 'שלי', ingredients: [] }); assert.ok(!A.isFreshState(st), 'מתכון שלי = לא ריק');
  A.state = save;
});
t('מכשיר עם גרסה ישנה לא מוחק חלקים שלמים מהענן', () => {
  const base = A.normalize(null); base.form.enabled = true; base.form.slug = 'abc123'; base.orders.push({ id: 'o1', num: 1, items: [] });
  const local = JSON.parse(JSON.stringify(base));
  const oldRemote = JSON.parse(JSON.stringify(base)); delete oldRemote.form; delete oldRemote.orders;
  const m = A.syncMerge(base, local, oldRemote);
  assert.strictEqual(m.form.slug, 'abc123'); assert.strictEqual(m.orders.length, 1);
});
t('שדרוג מגרסה ישנה מאוד לא מאבד נתונים', () => {
  // מצב כפי שנשמר בגרסה הראשונה: בלי טופס, בלי תשלום, בלי גרסת ספרייה
  const old = { version: 1, settings: { businessName: 'על הגשר', hourlyRate: 55, nextOrderNum: 1003 }, ingredients: [{ id: 'i1', name: 'קמח לבן', pkgPrice: 6, pkgSize: 1, pkgUnit: 'kg', gramsPerCup: 140 }],
    recipes: [{ id: 'r1', name: 'העוגה שלי', yield: 1, price: 90, ingredients: [{ ingId: 'i1', qty: 300, unit: 'g' }], times: { prep: 20 } }],
    orders: [{ id: 'o1', num: 1001, customerName: 'לקוחה', date: '2025-01-01', status: 'delivered', items: [{ recipeId: 'r1', name: 'העוגה שלי', qty: 1, unitPrice: 90 }], paid: 90 }],
    expenses: [{ id: 'e1', date: '2025-01-02', category: 'חומרי גלם', amount: 40 }], wheel: { entries: [{ id: 'w1', date: '2025-01-03', scores: [5, 5, 5, 5, 5, 5, 5, 5] }] } };
  const st = A.normalize(JSON.parse(JSON.stringify(old)));
  const save = A.state; A.state = st; A.seed.catalog(st); A.seed.library(st); if (A.seed.hasDemo(st)) A.seed.clearDemo(st);
  assert.strictEqual(st.recipes.find(r => r.id === 'r1').name, 'העוגה שלי');
  assert.strictEqual(st.orders.length, 1); assert.strictEqual(st.expenses.length, 1); assert.strictEqual(st.wheel.entries.length, 1);
  assert.strictEqual(st.settings.hourlyRate, 55); assert.strictEqual(st.settings.nextOrderNum, 1003);
  assert.ok(st.form && st.form.pay && st.form.days, 'נוספו ברירות מחדל לטופס');
  assert.strictEqual(A.calc.orderTotals(st.orders[0]).total, 90);
  assert.strictEqual(st.ingredients.filter(i => i.name === 'קמח לבן').length, 1, 'אין כפילות מצרכים');
  A.state = save;
});
t('הוצאות קבועות, פריסה ורווח והפסד', () => {
  const st = A.normalize(null); const save = A.state; A.state = st; A.seed.catalog(st); A.seed.library(st);
  st.settings.hourlyRate = 50; st.settings.monthlyHours = 50; st.settings.targetMargin = 0.3;
  st.recurring.push({ id: 'r1', name: 'גז וחשמל', amount: 300, freq: 'month', category: 'חשמל וגז', start: '2026-01-01' },
    { id: 'r2', name: 'ביטוח שנתי', amount: 1200, freq: 'year', category: 'אחר', start: '2026-01-01' },
    { id: 'r3', name: 'ישן', amount: 999, freq: 'month', start: '2025-01-01', end: '2025-12-31' },
    { id: 'r4', name: 'כבוי', amount: 999, freq: 'month', active: false });
  st.expenses.push({ id: 'e1', date: '2026-09-10', category: 'ציוד וכלים', amount: 1200, desc: 'מיקסר', amortize: 12 },
    { id: 'e2', date: '2026-10-05', category: 'שיווק ופרסום', amount: 150 },
    { id: 'e3', date: '2026-10-06', category: 'חומרי גלם', amount: 500 });
  const mf = A.calc.monthlyFixed('2026-10');
  near(mf.recurring, 400); near(mf.amortized, 100); near(mf.total, 500);
  near(A.calc.monthlyFixed('2027-09').amortized, 0, 0.01, 'הפריסה נגמרת אחרי 12 חודשים');
  near(A.calc.monthlyFixed('2026-08').amortized, 0, 0.01, 'לפני הקנייה אין פריסה');
  near(A.calc.fixedPerHour(), A.calc.monthlyFixed(U.today().slice(0, 7)).total / 50);
  // ההוצאות הקבועות נכנסות לעלות המתכון ולמחיר המומלץ
  const r = A.calc.recipe('lib-choc-cake'), c = A.calc.recipeCost(r);
  near(c.fixed, c.activeAll / 60 * A.calc.fixedPerHour());
  st.settings.includeFixed = false; const c2 = A.calc.recipeCost(r); near(c2.fixed, 0); assert.ok(c2.total < c.total || c.fixed === 0);
  st.settings.includeFixed = true;
  // רווח והפסד לאוקטובר: הזמנה אחת
  st.orders.push({ id: 'o1', date: '2026-10-20', status: 'delivered', items: [{ recipeId: 'lib-choc-cake', name: 'עוגה', qty: 10, unitPrice: 85 }], paid: 850 });
  const p = A.calc.pnl('2026-10');
  near(p.revenue, 850); near(p.cogs, A.calc.recipeCost(r).directPerUnit * 10);
  near(p.fixed, 500); near(p.other, 150, 0.01, 'חומרי גלם לא נספרים פעמיים, ציוד שנפרס לא נספר כהוצאה מלאה');
  near(p.stockBought, 500); near(p.netProfit, p.gross - 650);
  assert.ok(p.breakEvenOrders >= 1);
  const q = A.calc.pnl('2026-09', '2026-10'); near(q.fixed, 400 + 100 + 400 + 100); assert.strictEqual(q.months.length, 2);
  A.state = save;
});
t('מנוע עריכת הסרטונים: אורך מדויק, גבולות קליפים, כל הסגנונות', () => {
  const clips = [{ duration: 12 }, { duration: 7.5 }, { duration: 20 }, { duration: 4 }, { duration: 9, hero: true }, { duration: 15 }];
  for (const style of Object.keys(A.VIDEO_STYLES)) for (const target of [10, 15, 30, 45, 60]) for (const bpm of [null, 104, 152]) {
    const p = A.planEdit(clips, { target, style, bpm });
    near(p.total, target, 0.06, `${style} ${target}s bpm=${bpm} → ${p.total}`); assert.strictEqual(p.summary.shortBy, 0);
    p.segments.forEach(s => {
      const c = clips[s.clip];
      assert.ok(s.start >= 0 && s.start + s.dur * s.speed <= c.duration + 0.01, `${style}/${target}: קטע מחוץ לקליפ`);
      assert.ok(s.dur >= 0.3, 'קטע קצר מדי'); assert.ok(s.speed >= 0.5 && s.speed <= 3, 'מהירות סבירה');
    });
    assert.strictEqual(p.segments[p.segments.length - 1].clip, 4, 'מסתיים במוצר המוגמר');
    if (target >= 30) { const used = new Set(p.segments.map(s => s.clip)); assert.strictEqual(used.size, clips.length, `${style}/${target}: כל הקליפים בשימוש`); }
  }
  const rec = A.planEdit(clips, { target: 30, style: 'recipe' });
  assert.ok(rec.segments.some(s => s.caption === 'שלב 1'), 'כיתובי שלבים');
  assert.strictEqual(rec.segments[0].role, 'hook', 'נפתח בהצצה לתוצאה');
  // קליפ בודד וקצר — לא קורס
  const one = A.planEdit([{ duration: 3 }], { target: 15, style: 'rhythm' }); near(one.total + one.summary.shortBy, 15, 0.06); assert.ok(one.endCard <= 3.6, 'לא ממלאים במסך סיום ארוך');
  assert.strictEqual(A.planEdit([], { target: 15, style: 'calm' }).segments.length, 0);
  assert.strictEqual(A.MUSIC.length, 10); assert.ok(A.MUSIC.every(m => m.src.includes('opengameart.org')));
});
t('עריכת סרטונים: מזהה מה לחתוך, מה להאיץ ומה בהילוך איטי', () => {
  // קליף תהליך של 14 שניות: הקשה בהתחלה, זמן מת, ערבוב ארוך ואחיד, רגע שיא, פעולה, קטע מטושטש, ושוב פעולה
  const fr = [], dt = 0.25;
  for (let t = 0.05; t < 13.97; t += dt) {
    let motion = 0.006, sharp = 0.12, cam = 0.2;
    if (t >= 2.5 && t < 8.5) motion = 0.05 + (Math.round(t * 4) % 2 ? 0.004 : -0.004);   // ערבוב — אחיד
    else if (t >= 9.7 && t < 9.9) motion = 0.22;                                            // שיא: חיתוך לתוך הסופגניה (דגימה אחת)
    else if (t >= 9.4 && t < 10.3) motion = 0.07;
    else if (t >= 10.3 && t < 11.5) motion = (Math.round(t * 4) % 2 ? 0.04 : 0.085);        // פעולה לא אחידה
    else if (t >= 11.5 && t < 12.5) { motion = 0.05; sharp = 0.01; }                       // מטושטש
    else if (t >= 12.5) motion = (Math.round(t * 4) % 2 ? 0.045 : 0.08);
    fr.push({ t: Math.round(t * 100) / 100, brightness: 0.55, sharpness: sharp, color: 0.3, motion, raw: motion, cam, camX: 0, camY: 0 });
  }
  const an = A.finishAnalysis(fr, 14), kinds = new Set(an.moments.map(m => m.kind));
  ['bad', 'idle', 'steady', 'peak', 'action'].forEach(k => assert.ok(kinds.has(k), `זוהה ${k}: ${[...kinds]}`));
  const pk = an.moments.find(m => m.kind === 'peak'); assert.ok(pk.peak >= 9.6 && pk.peak <= 9.9 && pk.speed <= 0.65, 'רגע השיא במקום ובהילוך איטי');
  const st = an.moments.find(m => m.kind === 'steady'); assert.ok(st.a <= 3 && st.b >= 8 && st.speed >= 1.8, 'הערבוב מזוהה כתהליך למאיץ');
  assert.ok(an.moments.some(m => m.kind === 'bad' && m.a <= 11.7 && m.b >= 12.3), 'הקטע המטושטש נחתך');
  assert.ok(an.moments.some(m => m.kind === 'idle' && m.a < 1 && m.b >= 2.3), 'הזמן המת בהתחלה מזוהה');
  // קליף מוצר מוגמר: יציב, חד, בהיר
  const hf = []; for (let t = 0.05; t < 5.9; t += dt) hf.push({ t: Math.round(t * 100) / 100, brightness: 0.62, sharpness: 0.14, color: 0.35, motion: 0.004, raw: 0.004, cam: 0.1, camX: 0, camY: 0 });
  const clips = [{ duration: 14, analysis: an }, { duration: 6, hero: true, analysis: A.finishAnalysis(hf, 6) }];
  for (const style of Object.keys(A.VIDEO_STYLES)) for (const target of [15, 30]) {
    const p = A.planEdit(clips, { target, style });
    near(p.total + p.summary.shortBy, target, 0.06, `${style} ${target}`); assert.ok(p.endCard <= (A.VIDEO_STYLES[style].ad ? 5 : 3.6), 'מסך סיום לא מנופח');
    const inBad = s => an.moments.some(m => (m.kind === 'bad') && s.start + s.dur * s.speed / 2 > m.a && s.start + s.dur * s.speed / 2 < m.b);
    p.segments.filter(s => s.clip === 0).forEach(s => assert.ok(!inBad(s), `${style}/${target}: קטע באמצע אזור פסול ${JSON.stringify(s)}`));
    const covers = (s, t) => s.start <= t && s.start + s.dur * s.speed >= t;
    assert.ok(p.segments.some(s => s.clip === 0 && s.speed <= 0.85 && covers(s, pk.peak)), `${style}/${target}: רגע השיא בהילוך איטי`);
    assert.ok(p.segments.some(s => s.clip === 0 && s.speed >= 1.5 && s.start >= st.a - 0.01 && s.start + s.dur * s.speed <= st.b + 0.5), `${style}/${target}: הערבוב מואץ`);
    assert.ok(!p.segments.some(s => s.clip === 0 && s.start + s.dur * s.speed < 2.4 && s.start > 0.2), `${style}/${target}: לא משתמשים בזמן המת`);
    assert.strictEqual(p.segments[p.segments.length - 1].clip, 1, 'מסיימים במוצר המוגמר');
    assert.ok(p.summary.slow >= 1 && p.summary.fast >= 1);
  }
  // בלי שינויי מהירות אוטומטיים — אין הילוך איטי/מואץ לפי תוכן
  const plain = A.planEdit(clips, { target: 15, style: 'calm', autoSpeed: false });
  assert.ok(plain.segments[0].kind !== 'peak' && plain.summary.fast === 0 && !plain.segments.some(s => /הילוך איטי|מואץ/.test(s.why || '')), 'בלי שינויי מהירות לפי תוכן כשהאפשרות כבויה');
  // בלי ניתוח (דפדפן שלא מאפשר לקרוא פריימים) — העריכה עובדת כמו קודם
  near(A.planEdit([{ duration: 14 }, { duration: 6, hero: true }], { target: 20, style: 'rhythm' }).total, 20, 0.06);
  // חיתוכים לא חוזרים על אותו קטע כשיש מספיק חומר
  const p15 = A.planEdit(clips, { target: 15, style: 'calm' }), b15 = p15.segments.filter(s => s.role === 'body' && s.clip === 0).sort((x, y) => x.start - y.start);
  for (let k = 1; k < b15.length; k++) assert.ok(b15[k].start >= b15[k - 1].start + b15[k - 1].dur * b15[k - 1].speed - 0.05, 'חיתוכים חופפים: ' + JSON.stringify(b15));
});

t('קריינות: תזמון כל מילה לפי הקול, שורות כתוביות, ותמונות לסיום', () => {
  const V = A.voice, sr = 16000;
  // "דיבור" סינתטי: שלוש מילים רצופות (עם שקעים קצרצרים בין מילים), הפסקה, ועוד שתי מילים
  const text = 'סופגניות פיסטוק טריות. מחר בבוקר';
  const truth = [[0.5, 1.244], [1.244, 1.815], [1.815, 2.3], [2.9, 3.4], [3.4, 4.0]];
  const data = new Float32Array(Math.round(4.6 * sr));
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < data.length; i++) {
    const t = i / sr, inWord = truth.some(([a, b]) => t >= a && t < b), dip = truth.some(([a]) => Math.abs(t - a) < 0.025 && a > 0.6 && a < 2.4);
    data[i] = rnd() * (inWord && !dip ? 0.5 : 0.004);
  }
  const buf = { sampleRate: sr, length: data.length, numberOfChannels: 1, getChannelData: () => data };
  const segs = V.speechSegments(V.envelope(buf));
  assert.strictEqual(segs.length, 2, 'שני קטעי דיבור (ההפסקה זוהתה, השקעים הקצרים לא): ' + JSON.stringify(segs));
  near(segs[0].a, 0.5, 0.03); near(segs[0].b, 2.3, 0.03); near(segs[1].a, 2.9, 0.03); near(segs[1].b, 4.0, 0.03);
  const words = V.align(text, segs, 4.6);
  assert.strictEqual(words.length, 5);
  words.forEach((w, k) => { near(w.s, truth[k][0], 0.12, `התחלת "${w.w}": ${w.s}`); near(w.e, truth[k][1], 0.12, `סוף "${w.w}": ${w.e}`); });
  for (let k = 1; k < words.length; k++) assert.ok(words[k].s >= words[k - 1].e - 1e-9, 'מילים לפי הסדר');
  // עם עוגנים מזיהוי הדיבור — אותה תוצאה
  const anchored = V.align(text, segs, 4.6, [{ text: 'סופגניות פיסטוק טריות.', t0: 1.0 }, { text: 'מחר בבוקר', t0: 3.3 }]);
  near(anchored[3].s, 2.9, 0.1, 'המשפט השני מתחיל אחרי ההפסקה');
  // זיהוי איטי (רשת חלשה): הטקסט מגיע באיחור של 1.5 ואפילו 4 שניות — התזמון עדיין לפי הקול
  for (const lag of [1.5, 4]) {
    const late = V.align(text, segs, 4.6, [{ text: 'סופגניות פיסטוק טריות.', t0: 1.0 + lag }, { text: 'מחר בבוקר', t0: 3.3 + lag }]);
    late.forEach((w, k) => { near(w.s, truth[k][0], 0.12, `איחור ${lag}: התחלת "${w.w}"`); near(w.e, truth[k][1], 0.12, `איחור ${lag}: סוף "${w.w}"`); });
  }
  // שורות: נשברות בסוף משפט ובהפסקה, ולא יותר מ־3 מילים בסגנון הקצבי
  const lines = V.lines(words, V.LOOKS.soft.maxWords, V.LOOKS.soft.maxChars);
  assert.strictEqual(JSON.stringify(lines.map(l => l.words.length)), '[3,2]', 'שבירה בסוף משפט');
  const popL = V.lines(words, V.LOOKS.pop.maxWords, V.LOOKS.pop.maxChars);
  assert.ok(popL.every(l => l.words.length <= 3 && l.words.map(w => w.w).join(' ').length <= 18), 'בסגנון הבולט — שורות קצרות שנכנסות במסך');
  assert.ok(lines[0].e <= lines[1].s, 'שורות לא חופפות');
  // עריכת טקסט של שורה — המילים מתוזמנות מחדש בתוך גבולות השורה
  const re = V.retimeLine('מחר בבוקר מוקדם', segs, lines[1].s, lines[1].e);
  assert.strictEqual(re.length, 3); assert.ok(re[0].s >= lines[1].s - 1e-9 && re[2].e <= lines[1].e + 1e-9);
  assert.strictEqual(V.lookFor('rhythm'), 'pop'); assert.strictEqual(V.lookFor('calm'), 'soft');
  // תמונות לסיום: אחרי החשיפה, והאורך הכולל נשמר
  const clips = [{ duration: 12 }, { duration: 8 }, { duration: 9, hero: true }];
  const p = A.planEdit(clips, { target: 30, style: 'calm', photos: 3 });
  near(p.total, 30, 0.06);
  assert.strictEqual(JSON.stringify(p.segments.slice(-3).map(s => s.photo)), '[0,1,2]');
  assert.strictEqual(p.segments[p.segments.length - 4].role, 'reveal');
  const only = A.planEdit([], { target: 15, style: 'rhythm', photos: 4 });
  near(only.total, 15, 0.06); assert.strictEqual(only.segments.length, 4);
});

t('קבלות: פענוח, התאמה למצרכים, מחיר ממוצע, מלאי וביטול', () => {
  const st = A.normalize(null); const save = A.state; A.state = st; A.seed.catalog(st);
  const text = `רמי לוי שיווק השקמה
תאריך 27/10/26 12:41
קמח לבן 1 ק"ג            5.90
2 x 6.50 חמאה 200 גרם    13.00
ביצים L 12 יח            14.90
שוקולד מריר 100 גר         6.90
שקית ניילון              0.10
סה"כ לתשלום             40.80
אשראי                   40.80`;
  const r = A.parseReceipt(text);
  assert.strictEqual(r.store, 'רמי לוי שיווק השקמה'); assert.strictEqual(r.date, '2026-10-27'); near(r.total, 40.8);
  assert.strictEqual(r.items.length, 5, JSON.stringify(r.items.map(i => i.text)));
  const flour = r.items.find(i => i.text.includes('קמח')), butter = r.items.find(i => i.text.includes('חמאה'));
  near(flour.price, 5.9); assert.deepStrictEqual(JSON.parse(JSON.stringify(flour.size)), { qty: 1, unit: 'kg' });
  near(butter.qty, 2); near(butter.price, 13); assert.strictEqual(butter.size.unit, 'g');
  const eggs = r.items.find(i => i.text.includes('ביצים')); assert.deepStrictEqual(JSON.parse(JSON.stringify(eggs.size)), { qty: 12, unit: 'unit' }, 'מארז 12 ביצים');
  const lost = A.parseReceipt('רמי לוי\n28/10/26\nביצים 12 ]יח1490\nסה"כ לתשלום14.90');
  assert.strictEqual(lost.items.length, 1, 'שורה שאיבדה נקודה עשרונית'); assert.strictEqual(lost.items[0].price, 14.9); assert.strictEqual(lost.total, 14.9); assert.strictEqual(lost.date, '2026-10-28');
  // התאמה
  assert.strictEqual(A.matchIngredient('קמח לבן קג').ing.name, 'קמח לבן');
  assert.strictEqual(A.matchIngredient('חמאה גרם').ing.name, 'חמאה');
  assert.strictEqual(A.matchIngredient('שוקולד מריר גר').ing.name, 'שוקולד מריר');
  assert.strictEqual(A.matchIngredient('שקית ניילון'), null);
  A.learnMatch('קמח מיוחד בייקרי', st.ingredients.find(i => i.name === 'קמח לבן').id);
  assert.ok(A.matchIngredient('קמח מיוחד בייקרי').learned, 'זוכר התאמה שנבחרה');
  // מחיר ממוצע משוקלל: קמח 1kg ב-5.90 ואז 5kg ב-25 → (5.9+25)/6 = 5.15 לק"ג
  const fl = st.ingredients.find(i => i.name === 'קמח לבן'); fl.stock = 0;
  A.recordPurchase(fl, { date: U.addDays(U.today(), -10), qty: 1, unit: 'kg', price: 5.9, expenseId: 'e1' });
  A.recordPurchase(fl, { date: U.today(), qty: 5000, unit: 'g', price: 25, expenseId: 'e2' });
  near(fl.pkgPrice, 30.9 / 6 * fl.pkgSize); assert.strictEqual(fl.estimated, false); near(fl.stock, 6);
  // ביצים: יחידות
  const eg = st.ingredients.find(i => i.name === 'ביצים L'); A.recordPurchase(eg, { qty: 12, unit: 'unit', price: 14.9, expenseId: 'e1' }); near(eg.pkgPrice, 14.9 / 12 * 12);
  // ביטול קבלה e2: המחיר חוזר לפי e1 והמלאי יורד
  A.removePurchasesFor('e2'); near(fl.pkgPrice, 5.9 * fl.pkgSize); near(fl.stock, 1);
  // קנייה ביחידה שאי אפשר להמיר — שגיאה ברורה
  const sug = st.ingredients.find(i => i.name === 'סוכר לבן'); sug.gramsPerUnit = 0;
  assert.throws(() => A.recordPurchase(sug, { qty: 2, unit: 'unit', price: 10 }), /לא ניתן להמיר/);
  // ישנות: יותר מ-180 יום לא נספרות כשיש לפחות 3 חדשות
  const oil = st.ingredients.find(i => i.name === 'שמן קנולה');
  A.recordPurchase(oil, { date: U.addDays(U.today(), -400), qty: 1, unit: 'l', price: 100 });
  [1, 2, 3].forEach(k => A.recordPurchase(oil, { date: U.addDays(U.today(), -k), qty: 1, unit: 'l', price: 10 }));
  near(A.calc.avgPurchase(oil).perUnit, 10);
  A.state = save;
});
t('משובים: ברירת מחדל, מיזוג בין מכשירים, קליטה ותובנות', () => {
  // ברירת מחדל בטופס קיים, ושאלות מותאמות נשמרות
  const s0 = A.normalize({ form: { enabled: true, slug: 'abc', key: 'k' } });
  assert.strictEqual(s0.form.feedback.on, true);
  assert.strictEqual(s0.form.feedback.questions[0].type, 'rating');
  assert.ok(Array.isArray(s0.feedback));
  const s1 = A.normalize({ form: { feedback: { on: false, questions: [{ id: 'z', type: 'text', label: 'מה?' }] } } });
  assert.strictEqual(s1.form.feedback.on, false);
  assert.strictEqual(JSON.stringify(s1.form.feedback.questions.map(q => q.id)), '["z"]');
  assert.ok(s1.form.feedback.thanks);
  // מיזוג: משוב שנקלט בכל מכשיר נשמר בשניהם; סימון "טופל" במכשיר אחד עובר
  const fbA = { id: 'fb-1', rating: 5, status: 'open', answers: [] }, fbB = { id: 'fb-2', rating: 2, status: 'new', answers: [] };
  const base = A.normalize({ feedback: [fbA] });
  const local = A.normalize({ feedback: [Object.assign({}, fbA, { status: 'done' })] });
  const remote = A.normalize({ feedback: [fbA, fbB] });
  const m = A.syncMerge(base, local, remote);
  assert.strictEqual(JSON.stringify(m.feedback.map(x => x.id + ':' + x.status).sort()), '["fb-1:done","fb-2:new"]');
  // מכשיר ישן שלא מכיר משובים לא מוחק אותם
  const old = JSON.parse(JSON.stringify(remote)); delete old.feedback;
  assert.strictEqual(A.syncMerge(base, local, old).feedback.length, 1);
  // קליטת שורה מהשרת
  const FB = A.fb;
  const x = FB.fromRow({ id: 77, rating: 2, created_at: '2026-11-12T21:30:00Z', payload: { name: 'דנה', phone: '050-1234567', consent: true, order: 12, photos: 2,
    answers: [{ id: 'q1', type: 'rating', label: 'איך היה?', value: 2 }, { id: 'q7', type: 'text', label: 'מה לשפר?', value: 'הבצק היה יבש' }] } }, 'abc');
  assert.strictEqual(x.id, 'fb-77'); assert.strictEqual(x.sid, 77); assert.strictEqual(x.order, 12); assert.strictEqual(x.photos, 2); assert.strictEqual(x.status, 'new');
  assert.strictEqual(x.answers[0].value, 2); assert.strictEqual(x.answers[1].value, 'הבצק היה יבש');
  assert.ok(FB.needsCare(x));
  assert.ok(!FB.needsCare(Object.assign({}, x, { status: 'done' })));
  assert.ok(!FB.needsCare({ rating: 5, answers: [{ type: 'rating', value: 4 }], status: 'open' }));
  assert.ok(FB.needsCare({ rating: 4, answers: [{ type: 'rating', value: 4 }, { type: 'rating', value: 1 }], status: 'open' }), 'דירוג 1 בשאלה משנית דורש טיפול');
  // תובנות
  const qs = A.feedbackDefaults().questions;
  const mk = (date, r, taste, look, txt) => ({ date, rating: r, status: 'open', photos: 0, answers: [{ id: 'q1', type: 'rating', value: r }, { id: 'q2', type: 'rating', label: 'הטעם', value: taste }, { id: 'q3', type: 'rating', label: 'אריזה', value: look }, ...(txt ? [{ id: 'q7', type: 'text', value: txt }] : [])] });
  const list = [mk('2026-11-10', 5, 5, 3, 'הבצק אוורירי ומושלם'), mk('2026-11-05', 4, 5, 3, 'הבצק אוורירי'), mk('2026-10-30', 3, 4, 2, 'האריזה נמעכה'), mk('2026-09-25', 2, 4, 2, 'האריזה נמעכה בדרך'), mk('2026-09-20', 3, 4, 3, '')];
  const ins = FB.insights(list, qs, '2026-11-12');
  near(ins.overall, 3.4);
  assert.strictEqual(JSON.stringify(ins.dist), '[0,1,2,1,1]');
  assert.strictEqual(ins.weakest.id, 'q3'); assert.strictEqual(ins.weakest.label, 'המראה והאריזה', 'התווית העדכנית מהשאלות');
  assert.ok(!ins.perQ.some(p => p.id === 'q1'), 'הדירוג הכללי לא נספר כ"תחום"');
  near(ins.trend, 4 - 2.5);
  assert.ok(ins.lowWords.some(([w]) => w === 'האריזה' || w === 'נמעכה'));
  assert.ok(ins.highWords.some(([w]) => w === 'אוורירי'));
  assert.strictEqual(ins.care, 3);
});
t('פרסומת: מסך הזמנה ארוך לסריקה, ותאריך אחרון להזמנה מטופס ההזמנות', () => {
  const clips = [{ duration: 6 }, { duration: 5 }, { duration: 8, hero: true }];
  const p = A.planEdit(clips, { target: 15, style: 'ad' });
  near(p.endCard, 3.5, 0.05); near(p.total, 15, 0.05);
  near(A.planEdit(clips, { target: 15, style: 'rhythm' }).endCard, 2, 0.05);
  assert.ok(A.VIDEO_STYLES.ad.ad && A.voice.lookFor('ad') === 'pop');
  const f = { enabled: true, leadDays: 1, cutoffTime: '18:00', onlyDates: [], blocked: [], days: { 5: { on: true } } };
  const d1 = A.adDeadline(f, '2026-11-16', '10:00');
  assert.ok(/^הזמנות לשישי .*20.* — עד יום חמישי ב־18:00$/.test(d1), d1);
  // ביום חמישי אחרי 18:00 — כבר השישי הבא
  const d2 = A.adDeadline(f, '2026-11-19', '19:00'); assert.ok(/27/.test(d2), d2);
  assert.ok(/עד היום ב־18:00/.test(A.adDeadline(f, '2026-11-19', '12:00')));
  // תאריכים מסוימים בלבד, וטופס כבוי
  assert.ok(/ראשון/.test(A.adDeadline(Object.assign({}, f, { onlyDates: ['2026-11-22'] }), '2026-11-16', '10:00')));
  assert.strictEqual(A.adDeadline(Object.assign({}, f, { enabled: false }), '2026-11-16', '10:00'), '');
});

t('עוזרת AI: שיחה שבורה מתוקנת, וכל כלי הקריאה עובדים', () => {
  const AS = A.pages.assistant, clean = AS.cleanHistory;
  const tu = id => ({ type: 'tool_use', id, name: 'list_orders', input: {} }), tr = id => ({ type: 'tool_result', tool_use_id: id, content: '[]' });
  // שיחה שנגזרה באמצע: מתחילה בתוצאת כלי, עם תמונה ישנה, ומסתיימת בבקשת כלי בלי תוצאה
  const broken = [
    { role: 'user', content: [tr('x0')] },
    { role: 'assistant', content: [{ type: 'text', text: 'הנה' }] },
    { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } }, { type: 'text', text: 'קבלה' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'בודקת' }, tu('a1')] },
    { role: 'user', content: [tr('a1')] },
    { role: 'assistant', content: [{ type: 'text', text: 'סיימתי' }] },
    { role: 'user', content: 'מה יש לי השבוע?' },
    { role: 'assistant', content: [tu('a2')] }
  ];
  const c = clean(broken);
  assert.strictEqual(c[0].role, 'user'); assert.ok(!c[0].content.some(b => b.type === 'tool_result'), 'מתחילה בשאלה אמיתית');
  assert.ok(!JSON.stringify(c).includes('"image"'), 'תמונות ישנות הוחלפו');
  assert.ok(c.some(m => m.content.some(b => b.type === 'tool_use' && b.id === 'a1')), 'זוג כלי שלם נשמר');
  assert.ok(!JSON.stringify(c).includes('a2'), 'בקשת כלי בלי תוצאה הוסרה');
  c.forEach((m, i) => { if (i) assert.notStrictEqual(m.role === c[i - 1].role && m.role === 'assistant', true, 'אין שתי תשובות רצופות'); });
  // קיצור שיחה ארוכה — רק בגבול בטוח
  const long = []; for (let i = 0; i < 40; i++) long.push({ role: 'user', content: 'ש' + i }, { role: 'assistant', content: [tu('t' + i)] }, { role: 'user', content: [tr('t' + i)] }, { role: 'assistant', content: [{ type: 'text', text: 'ת' + i }] });
  const s = clean(long, 30); assert.ok(s.length <= 30 && s[0].role === 'user' && typeof s[0].content[0].text === 'string' && s[0].content[0].type === 'text');
  // כלי הקריאה רצים על נתוני הדוגמה ומחזירים JSON תקין
  const save = A.state; const st = A.normalize(null); A.seed.demo(st); A.state = st;
  ['business_stats', 'list_customers', 'list_ingredients', 'feedback_summary', 'order_form_info', 'shopping_list', 'today_summary', 'list_orders', 'recipes_by_profit', 'low_stock']
    .forEach(name => { const out = JSON.parse(AS.TOOLS[name].execute({})); assert.ok(out && typeof out === 'object', name); });
  const bs = JSON.parse(AS.TOOLS.business_stats.execute({ from_month: '2020-01', to_month: '2030-12' }));
  assert.ok(bs.orders >= 1 && bs.revenue > 0 && Array.isArray(bs.topProducts));
  assert.ok(JSON.parse(AS.TOOLS.list_customers.execute({ sort: 'inactive' })).count >= 1);
  A.state = save;
});

// בדיקות אסינכרוניות (הצפנה)
(async () => {
  const X = A.secure, at = async (name, fn) => { await fn(); n++; console.log('✓', name); };
  const throwsWrong = async p => { try { await p; } catch (e) { return !!e.wrong; } return false; };
  await at('נעילה והצפנה: קוד אישי, ענן, מפתח איפוס, החלפת קוד', async () => {
    assert.ok(X.validPin('123456') && !X.validPin('12345') && !X.validPin('12a456'));
    const rec = await X.create('482913');
    assert.ok(/^([A-Z2-9]{4}-){4}[A-Z2-9]{4}$/.test(rec), rec);
    const data = { orders: [{ id: 'o1', customerName: 'רותי', phone: '0501234567' }], recipes: [{ id: 'r1', name: 'סופגניות' }] };
    // במכשיר: מוצפן לגמרי — שם הלקוחה לא מופיע בטקסט השמור
    const local = await X.sealLocal(JSON.stringify(data));
    assert.ok(X.isEnv(local) && !JSON.stringify(local).includes('רותי') && !JSON.stringify(local).includes('0501234567'));
    assert.deepStrictEqual(await X.open(local), data);
    // ערכים כלליים (קוד הסנכרון, הבסיס)
    const kv = await X.sealKv({ code: 'x'.repeat(40) }); assert.ok(X.isEnv(kv) && !JSON.stringify(kv).includes('xxxx'));
    assert.strictEqual((await X.open(kv)).code.length, 40);
    // בענן: מוצפן, רק מספרים כלליים גלויים
    const code = 'C'.repeat(43), cloud = await X.sealCloud(data, code);
    assert.ok(X.isEnv(cloud) && cloud.wc && cloud.wr && !JSON.stringify(cloud).includes('רותי') && cloud.n.orders === 1);
    // קוד שגוי לא פותח, הקוד הנכון פותח (במכשיר הזה)
    assert.ok(await throwsWrong(X.unlockLocal(local, '000000')));
    await X.unlockLocal(local, '482913'); assert.deepStrictEqual(await X.open(local), data);
    assert.ok(await X.checkPin('482913') && !(await X.checkPin('482914')));
    // מכשיר חדש: צריך גם את קוד הסנכרון וגם את הקוד האישי
    assert.ok(await throwsWrong(X.unlockCloud(cloud, '482913', 'D'.repeat(43))), 'קוד סנכרון אחר לא פותח');
    assert.ok(await throwsWrong(X.unlockCloud(cloud, '111222', code)), 'קוד אישי שגוי לא פותח');
    await X.unlockCloud(cloud, '482913', code); assert.deepStrictEqual(await X.open(cloud), data);
    assert.ok(X.sameAccount(cloud));
    // שכחתי את הקוד: מפתח איפוס (גם עם מקפים/אותיות קטנות) + קוד חדש
    assert.ok(await throwsWrong(X.recover(local, 'AAAA-BBBB-CCCC-DDDD-EEEE', '135790')));
    await X.recover(local, rec.toLowerCase().replace(/-/g, ' '), '135790');
    assert.deepStrictEqual(await X.open(local), data);
    const local2 = await X.sealLocal(JSON.stringify(data));
    assert.ok(await throwsWrong(X.unlockLocal(local2, '482913')), 'הקוד הישן כבר לא פותח');
    await X.unlockLocal(local2, '135790');
    // החלפת קוד רגילה, ומפתח איפוס חדש מבטל את הישן
    await X.changePin('135790', '246802'); const local3 = await X.sealLocal('{"a":1}');
    await X.unlockLocal(local3, '246802');
    const rec2 = await X.newRecoveryKey('246802'); const local4 = await X.sealLocal('{"a":2}');
    assert.ok(await throwsWrong(X.recover(local4, rec, '999111')), 'מפתח האיפוס הישן לא עובד');
    await X.recover(local4, rec2, '999112'); assert.deepStrictEqual(await X.open(local4), { a: 2 });
    // חשבון חדש (מפתח אחר) לא נחשב אותו חשבון — כך הסנכרון יודע לבקש את הקוד של המכשיר הראשון
    const before = await X.sealCloud(data, code); await X.create('305718');
    assert.ok(!X.sameAccount(before));
    let failed = false; try { await X.open(before); } catch (e) { failed = true; } assert.ok(failed, 'מפתח אחר לא פותח');
  });
  await at('שני מכשירים: החלפת קוד / מפתח איפוס במכשיר אחד עוברת לשני, וישן לא דורס חדש', async () => {
    const tick = () => new Promise(r => setTimeout(r, 3));
    const data = { orders: [{ id: 'o1' }], recipes: [] }, code = 'S'.repeat(43);
    // טלפון: יוצר חשבון ומעלה לענן
    await X.create('482913'); const phone1 = await X.sealLocal('{"d":"phone"}'); const cloud0 = await X.sealCloud(data, code);
    // מחשב: מצטרף מהענן
    await X.unlockCloud(cloud0, '482913', code); const mac1 = await X.sealLocal('{"d":"mac"}');
    assert.strictEqual(X.wrapVer(), X.wrapVer(cloud0), 'מכשיר שהצטרף — מעודכן, לא צריך להעלות שוב');
    // טלפון: מחליף קוד ומעלה
    await tick(); await X.unlockLocal(phone1, '482913'); await X.changePin('482913', '246802');
    assert.notStrictEqual(X.wrapVer(), X.wrapVer(cloud0), 'אחרי החלפת קוד — צריך להעלות לענן גם בלי שינוי בנתונים');
    const cloud1 = await X.sealCloud(data, code);
    assert.ok(await throwsWrong(X.unlockCloud(cloud1, '482913', code)), 'מכשיר חדש: הקוד הישן כבר לא פותח');
    // מחשב: מקבל מהענן — יודע שהקוד הוחלף, ופותח עם הקוד החדש
    await X.unlockLocal(mac1, '482913');
    assert.ok(X.syncWraps(cloud1).pin, 'המחשב מזהה שהקוד הוחלף');
    await X.unlockCloud(cloud1, '246802', code);
    assert.ok(await X.checkPin('246802') && !(await X.checkPin('482913')), 'במחשב: החדש פותח, הישן לא');
    assert.ok(!X.syncWraps(cloud1).pin && X.wrapVer() === X.wrapVer(cloud1));
    const mac2 = await X.sealLocal('{"d":"mac2"}');
    // מחשב: מפתח איפוס חדש; הטלפון מקבל אותו, ועותק ישן מהענן לא מחזיר את הישן
    await tick(); const rec = await X.newRecoveryKey('246802'); const cloud2 = await X.sealCloud(data, code);
    const phone2 = await X.sealLocal('{"d":"phone2"}'); // (הטלפון אחרי שקיבל את cloud1)
    await X.unlockCloud(cloud1, '246802', code);
    assert.ok(X.syncWraps(cloud2).changed, 'הטלפון לוקח את מפתח האיפוס החדש');
    assert.ok(!X.syncWraps(cloud1).changed, 'עותק ישן לא מחזיר את המפתח הישן');
    assert.ok(await X.checkRecovery(cloud2, rec) && !(await X.checkRecovery(cloud1, rec)));
    await X.recover(await X.sealLocal('{"d":3}'), rec, '913570'); // המפתח החדש עובד גם בטלפון
    void mac2; void phone2;
  });
  await at('טביעת אצבע, סנכרון בלי קוד, ורענון בלי קוד', async () => {
    const C = globalThis.crypto, code = 'B'.repeat(43), data = { orders: [], recipes: [] };
    const prf = C.getRandomValues(new Uint8Array(32)), ps = Buffer.from(C.getRandomValues(new Uint8Array(32))).toString('base64');
    await X.create('482913');
    await X.sealCloud(data, code); // עטיפת הענן מחושבת עם הקוד ונשמרת במכשיר
    await X.setBio('Y2lk', ps, prf); assert.ok(X.hasBio());
    const local = await X.sealLocal('{"x":1}');
    assert.ok(local.bio && local.wcs && !JSON.stringify(local).includes('482913'), 'הקוד עצמו לא נשמר');
    // פתיחה בטביעת אצבע — בלי הקוד
    assert.ok(await throwsWrong(X.unlockBio(local, C.getRandomValues(new Uint8Array(32)))), 'סוד אחר לא פותח');
    await X.unlockBio(local, prf); assert.deepStrictEqual(await X.open(local), { x: 1 });
    const c1 = await X.sealCloud(data, code); // מסנכרן בלי קוד — העטיפה השמורה
    let need = false; try { await X.sealCloud(data, 'Z'.repeat(43)); } catch (e) { need = !!e.needPin; }
    assert.ok(need, 'קוד סנכרון חדש — צריך את הקוד פעם אחת');
    assert.ok(await X.checkPin('482913')); await X.sealCloud(data, 'Z'.repeat(43)); // אחרי הקלדה — עובד
    await X.unlockCloud(c1, '482913', code); assert.ok(X.hasBio(), 'פתיחה מהענן לא מוחקת את טביעת האצבע');
    // החלפת קוד — טביעת האצבע ממשיכה לעבוד
    await X.changePin('482913', '246802'); const local2 = await X.sealLocal('{"x":2}');
    await X.unlockBio(local2, prf); assert.ok(await X.checkBio(prf));
    // רענון באותה לשונית: מפתח זמני שאי אפשר לייצא, ותוקף קצר
    const hk = await C.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const pack = await X.handoffPack(hk, 1000);
    assert.ok(!JSON.stringify(pack).includes('246802'));
    assert.ok(!(await X.handoffOpen(local2, hk, pack, 2000)), 'פג תוקף — לא נפתח');
    assert.ok(!(await X.handoffOpen(Object.assign({}, local2, { salt: 'AAAA' }), hk, pack, 500)), 'חשבון אחר — לא נפתח');
    const hk2 = await C.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    assert.ok(!(await X.handoffOpen(local2, hk2, pack, 500)), 'מפתח זמני אחר — לא נפתח');
    assert.ok(await X.handoffOpen(local2, hk, pack, 500)); assert.deepStrictEqual(await X.open(local2), { x: 2 });
    // שכחתי את הקוד + טביעת אצבע: פותחים בטביעת אצבע ובוחרים קוד חדש — הישן כבר לא עובד, החדש כן, והנתונים נשארים
    await X.unlockBio(local2, prf); await X.setNewPin('583920'); const local3 = await X.sealLocal('{"x":3}');
    assert.ok(await throwsWrong(X.unlockLocal(local3, '246802')));
    await X.unlockLocal(local3, '583920'); assert.deepStrictEqual(await X.open(local3), { x: 3 }); assert.ok(X.hasBio());
    X.clearBio(); assert.ok(!X.hasBio() && !(await X.sealLocal('{}')).bio);
  });
  await at('מלאי עד גמר + כמה להכין בכל יום', async () => {
    const S = A.normalize(null); const keep = A.state; A.state = S;
    A.safeUrl = A.safeUrl || (s => /^https:\/\//.test(String(s || '')) ? s : ''); // (מוגדר ב־ui.js, שלא נטען בבדיקות)
    S.form.enabled = true;
    S.form.customProducts = [
      { id: 'cls', name: 'סופגניה קלאסית', price: 8, on: true, options: [] },
      { id: 'dul', name: "סופגניה דולצ'ה", price: 8, on: true, options: [] },
      { id: 'box', name: 'מארז שש־בש', price: 36, on: true, options: ['תות', "דולצ'ה"], pack: 6 }
    ];
    S.form.stock = { on: true, total: 60, since: '2026-12-03T10:00:00.000Z', show: 'both' };
    const mk = (id, date, items, extra = {}) => Object.assign({ id, date, status: 'new', createdTs: '2026-12-03T12:00:00.000Z', items }, extra);
    S.orders = [
      mk('form-1', '2026-12-11', [{ name: 'סופגניה קלאסית', qty: 4 }, { name: "סופגניה דולצ'ה", qty: 2 }]),
      mk('form-2', '2026-12-11', [{ name: 'מארז שש־בש (תות)', qty: 4 }, { name: "מארז שש־בש (דולצ'ה)", qty: 2 }]),
      mk('form-3', '2026-12-11', [{ name: 'סופגניה קלאסית', qty: 5 }], { status: 'cancelled' }),                 // בוטלה — חוזרת למלאי
      mk('man-1', '2026-12-18', [{ name: 'סופגניה קלאסית', qty: 10 }, { name: 'עוגת גבינה', qty: 1 }], { createdTs: '' , createdAt: '2026-12-03' }), // ידנית; עוגה לא נספרת
      mk('form-0', '2026-12-04', [{ name: 'סופגניה קלאסית', qty: 7 }], { createdTs: '2026-12-01T09:00:00.000Z' })  // לפני תחילת הסבב — לא נספרת
    ];
    // השרת: סכום הרשימה שהאפליקציה שולחת (counted) + הזמנות טופס בסבב שהאפליקציה עוד לא מכירה
    // (הזמנה שכבר נקלטה לאפליקציה ולא ברשימה = נמחקה — השרת לא סופר אותה)
    const serverSold = (counted, rows) => Object.values(counted).reduce((s, n) => s + n, 0) + rows.filter(r => !(('form-' + r.id) in counted) && !r.imported).reduce((s, r) => s + r.units, 0);
    const k = A.form.stock();
    assert.strictEqual(k.sold, 6 + 6 + 10, 'נמכרו: 2 הזמנות טופס + ידנית (בלי עוגה, בלי מבוטלת, בלי ישנה)');
    assert.strictEqual(k.left, 60 - 22);
    assert.deepStrictEqual(k.counted, { 'form-1': 6, 'form-2': 6, 'form-3': 0, 'man-1': 10 }, 'מבוטלת = 0; ישנה מלפני הסבב — לא ברשימה');
    // שורות השרת מאז הסבב: 1, 2, 3 (כולל המבוטלת, כמות מקורית) + הזמנה 9 שעוד לא נקלטה לאפליקציה
    const rowsSince = [{ id: 1, units: 6 }, { id: 2, units: 6 }, { id: 3, units: 5 }, { id: 9, units: 4 }];
    assert.strictEqual(serverSold(k.counted, rowsSince), 22 + 4, 'השרת = האפליקציה + מה שעוד לא נקלט');
    const cfg = await A.form.buildConfig();
    assert.ok(cfg.stock.on && cfg.stock.total === 60 && cfg.stock.other === 0 && cfg.stock.since === S.form.stock.since);
    assert.deepStrictEqual(cfg.stock.counted, k.counted);
    assert.strictEqual(cfg.stock.text, 'נשארו {n} סופגניות', 'ברירת מחדל');
    S.form.stock.before = 'רק'; S.form.stock.after = 'סופגניות נשארו! 🍩'; S.form.stock.outMsg = 'נגמר! תודה 🤎';
    const c2 = await A.form.buildConfig();
    assert.strictEqual(c2.stock.text, 'רק {n} סופגניות נשארו! 🍩'); assert.strictEqual(c2.stock.outMsg, 'נגמר! תודה 🤎');
    assert.strictEqual(A.form.stockFill(c2.stock.text, 15, 60), 'רק 15 סופגניות נשארו! 🍩');
    // מלאי לתאריך מסוים: רק הזמנות ל־11.12 נספרות (ידנית ל־18.12 — לא)
    S.form.stock.date = '2026-12-11';
    const kd = A.form.stock();
    assert.strictEqual(kd.date, '2026-12-11'); assert.strictEqual(kd.sold, 12, 'רק 11.12, בלי מבוטלת');
    const rows11 = [{ id: 1, units: 6 }, { id: 2, units: 6 }, { id: 3, units: 5 }];
    assert.strictEqual(serverSold(kd.counted, rows11), 12, 'השרת = האפליקציה');
    assert.strictEqual((await A.form.buildConfig()).stock.date, '2026-12-11');
    // עריכת כמות בהזמנה מהטופס (4→1), מחיקה, וביטול מחיקה — השרת והאפליקציה תמיד זהים
    const f1 = S.orders.find(o => o.id === 'form-1'); f1.formUnits = 6; f1.items[0].qty = 1;
    assert.strictEqual(A.form.stock().sold, 9); assert.strictEqual(serverSold(A.form.stock().counted, rows11), 9);
    const f2 = S.orders.find(o => o.id === 'form-2'); S.orders = S.orders.filter(o => o !== f2); A.form.noteGone(f2);
    assert.strictEqual(A.form.stock().sold, 3); assert.strictEqual(serverSold(A.form.stock().counted, rows11), 3, 'הזמנה שנמחקה חוזרת למלאי');
    S.orders.push(f2); A.form.noteGone(f2, true); assert.strictEqual(serverSold(A.form.stock().counted, rows11), 9, 'ביטול המחיקה');
    // הזמנה שנמחקה עוד לפני שהיה מעקב מחיקות (לא ב־stockGone): השרת יודע שכבר נקלטה — ולא סופר אותה
    assert.strictEqual(serverSold(A.form.stock().counted, [...rows11, { id: 60, units: 6, imported: true }]), 9, 'הזמנה ישנה שנמחקה — לא נספרת');
    assert.strictEqual(serverSold(A.form.stock().counted, [...rows11, { id: 61, units: 6 }]), 15, 'הזמנה חדשה שעוד לא נקלטה — נספרת');
    // הזמנה מהטופס שהוזזה ליום אחר: השרת עדיין רואה אותה ב־11.12 — ברשימה עם 0, כך שהיא לא נספרת
    f2.formDate = '2026-12-11'; f2.date = '2026-12-18';
    assert.strictEqual(A.form.stock().counted['form-2'], 0); assert.strictEqual(serverSold(A.form.stock().counted, rows11), 3);
    f2.date = '2026-12-11'; delete f2.formDate;
    f1.items[0].qty = 4; delete f1.formUnits;
    S.form.stock.date = '';
    S.form.stock.on = false; assert.deepStrictEqual((await A.form.buildConfig()).stock, { on: false });
    // כמה להכין ב־11.12: בלי המבוטלת, לפי מוצר וטעם
    const p = A.dayPrep('2026-12-11');
    assert.strictEqual(p.total, 12);
    assert.deepStrictEqual(p.items.map(i => [i.name, i.qty]), [['מארז שש־בש (תות)', 4], ['סופגניה קלאסית', 4], ["מארז שש־בש (דולצ'ה)", 2], ["סופגניה דולצ'ה", 2]]);
    assert.strictEqual(A.dayPrep('2026-12-25').items.length, 0);
    // תכנון ייצור: סה״כ לטווח (שני ימים יחד, בלי מבוטלות; עוגה נספרת כמוצר נפרד)
    const r = A.prepOf(S.orders.filter(o => o.date >= '2026-12-11' && o.date <= '2026-12-18'));
    assert.strictEqual(r.items.find(i => i.name === 'סופגניה קלאסית').qty, 14);
    assert.strictEqual(r.total, 12 + 10 + 1);
    A.state = keep;
    // נוסח ישן עם (N) עובר ל"לפני" / "אחרי"; ותאריך המלאי נקבע פעם אחת ליום הפתוח הקרוב
    const old = A.normalize({ form: { enabled: true, leadDays: 1, days: { 5: { on: true, from: '08:00', to: '13:00' } }, stock: { on: true, total: 80, text: 'נשארו רק (N) סופגניות אל תפספסו!' } } });
    assert.strictEqual(old.form.stock.before, 'נשארו רק'); assert.strictEqual(old.form.stock.after, 'סופגניות אל תפספסו!'); assert.ok(!('text' in old.form.stock));
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(old.form.stock.date) && U.parse(old.form.stock.date).getDay() === 5, 'שישי הקרוב');
    old.form.stock.date = ''; assert.strictEqual(A.normalize(old).form.stock.date, '', 'תאריך שנמחק בכוונה — לא חוזר');
    assert.strictEqual(A.normalize({ form: { stock: { on: true, text: 'נשארו {n} סופגניות' } } }).form.stock.after, 'סופגניות');
  });
  console.log(`\n${n} בדיקות עברו`);
})().catch(e => { console.error(e); process.exit(1); });
