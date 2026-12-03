-- מכירה עד גמר המלאי: config.stock = { on, total, since (ISO), other (תיקון מהאפליקציה: הזמנות ידניות פחות הזמנות טופס שבוטלו), show, word }
-- נמכר = כל היחידות בהזמנות מהטופס מאז since + other. נשאר = total − נמכר.

-- 1) כמה נמכר עד עכשיו
CREATE OR REPLACE FUNCTION public.form_stock_sold(p_slug text, p_cfg jsonb)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((
    select sum((x->>'qty')::numeric)::int
    from public.form_orders o, jsonb_array_elements(o.payload->'items') x
    where o.slug = p_slug
      and o.created_at >= coalesce(nullif(p_cfg->'stock'->>'since', '')::timestamptz, '-infinity'::timestamptz)
  ), 0) + coalesce(nullif(p_cfg->'stock'->>'other', '')::numeric, 0)::int;
$function$;
revoke all on function public.form_stock_sold(text, jsonb) from public, anon, authenticated;

-- 2) הטופס מקבל גם כמה נשאר (stockLeft) — לספירה לאחור בדף ההזמנה
CREATE OR REPLACE FUNCTION public.form_get(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (config - 'pickupAddress') || jsonb_build_object('updatedAt', updated_at, 'hasPickupAddress', coalesce(config->>'pickupAddress', '') <> '')
    || case when coalesce((config->'stock'->>'on')::boolean, false) and coalesce(nullif(config->'stock'->>'total', '')::numeric, 0) > 0
         then jsonb_build_object('stockLeft', greatest((config->'stock'->>'total')::numeric::int - public.form_stock_sold(p_slug, config), 0))
         else '{}'::jsonb end
  from public.order_forms where slug = p_slug;
$function$;

-- 3) שליחת הזמנה: לא מקבלים יותר ממה שנשאר (עם נעילה — שתי לקוחות בו־זמנית לא יקבלו את אותן סופגניות)
DO $mig$
declare d text; anchor text := '  method := case when p_order->>''method'' = ''delivery'' then ''delivery'' else ''pickup'' end;';
begin
  d := pg_get_functiondef('public.form_submit(text,jsonb)'::regprocedure);
  if position('ag-stock:' in d) > 0 then return; end if; -- כבר הותקן
  if position(anchor in d) = 0 then raise exception 'form_submit: anchor not found'; end if;
  d := replace(d, anchor, $blk$  -- מלאי: מכירה עד גמר המלאי
  if coalesce((cfg->'stock'->>'on')::boolean, false) and coalesce(nullif(cfg->'stock'->>'total', '')::numeric, 0) > 0 then
    perform pg_advisory_xact_lock(hashtext('ag-stock:' || p_slug));
    q := (cfg->'stock'->>'total')::numeric::int - public.form_stock_sold(p_slug, cfg);
    if q <= 0 then return query select false, null::text, 'המלאי אזל — ההזמנות נסגרו. תודה רבה!', null::numeric, null::numeric; return; end if;
    if n_units > q then return query select false, null::text, 'נשארו רק ' || q || ' ' || coalesce(nullif(trim(cfg->'stock'->>'word'), ''), nullif(trim(cfg->>'minItemsWord'), ''), 'יחידות') || ' במלאי — נא להקטין את הכמות', null::numeric, null::numeric; return; end if;
  end if;
$blk$ || anchor);
  execute d;
end $mig$;
