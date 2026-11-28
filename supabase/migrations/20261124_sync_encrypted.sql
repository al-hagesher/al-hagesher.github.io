-- סנכרון מוצפן: הענן שומר רק נתונים מוצפנים ({ag:'enc1', ...}). השרת לא יכול לקרוא אותם.
-- 1) רשימת הגרסאות הקודמות: מספר ההזמנות והמתכונים נלקח מהשדה n (מוצפן אין בו רשימות גלויות).
CREATE OR REPLACE FUNCTION public.sync_history(p_code text)
 RETURNS TABLE(id bigint, version bigint, saved_at timestamp with time zone, orders integer, recipes integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select h.id, h.version, h.saved_at,
    coalesce(case when jsonb_typeof(h.data->'orders') = 'array' then jsonb_array_length(h.data->'orders') end, (h.data->'n'->>'orders')::int, 0),
    coalesce(case when jsonb_typeof(h.data->'recipes') = 'array' then jsonb_array_length(h.data->'recipes') end, (h.data->'n'->>'recipes')::int, 0)
  from public.app_sync_history h
  where length(p_code) >= 32 and h.code_hash = encode(extensions.digest(p_code, 'sha256'), 'hex')
  order by h.saved_at desc;
$function$;

-- 2) אחרי שהעותק הנוכחי בענן מוצפן — מוחקים את העותקים הישנים והגלויים של אותו קוד מההיסטוריה.
--    רק מי שמחזיק את קוד הסנכרון יכול להפעיל, ורק כשהעותק הנוכחי כבר מוצפן.
CREATE OR REPLACE FUNCTION public.sync_purge_plain(p_code text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare h text; n int;
begin
  if p_code is null or length(p_code) < 32 then return 0; end if;
  h := encode(extensions.digest(p_code, 'sha256'), 'hex');
  if not exists (select 1 from public.app_sync where code_hash = h and data->>'ag' = 'enc1') then return 0; end if;
  delete from public.app_sync_history where code_hash = h and coalesce(data->>'ag', '') <> 'enc1';
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function public.sync_purge_plain(text) from public;
grant execute on function public.sync_purge_plain(text) to anon, authenticated;
