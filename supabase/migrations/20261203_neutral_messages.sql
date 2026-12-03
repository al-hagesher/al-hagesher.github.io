-- הודעות שגיאה ללקוחות בניסוח שמתאים לכולם (בלי לשון נקבה)
DO $mig$
declare d text;
begin
  d := pg_get_functiondef('public.form_submit(text,jsonb)'::regprocedure);
  d := replace(d, 'נשלחו הרבה הזמנות בזמן קצר. נסי שוב מאוחר יותר', 'נשלחו הרבה הזמנות בזמן קצר. אפשר לנסות שוב מאוחר יותר');
  d := replace(d, 'אחד המוצרים כבר לא זמין. רענני את הדף', 'אחד המוצרים כבר לא זמין. יש לרענן את הדף');
  execute d;
  d := pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'feedback_submit' limit 1;
  if d is not null then
    d := replace(d, 'נשלחו הרבה משובים בזמן קצר. נסי שוב מאוחר יותר', 'נשלחו הרבה משובים בזמן קצר. אפשר לנסות שוב מאוחר יותר');
    execute d;
  end if;
end $mig$;
