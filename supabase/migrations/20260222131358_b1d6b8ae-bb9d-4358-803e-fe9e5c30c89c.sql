ALTER TABLE public.ad_entries DROP CONSTRAINT IF EXISTS ad_entries_plataforma_check;

ALTER TABLE public.ad_entries ADD CONSTRAINT ad_entries_plataforma_check
  CHECK (plataforma ~ '^(YT|FB|TK|Taboola)(\+(YT|FB|TK|Taboola))*$');

NOTIFY pgrst, 'reload schema';