ALTER TABLE public.ad_entries ADD COLUMN IF NOT EXISTS material text NOT NULL DEFAULT 'Vídeo';
ALTER TABLE public.ad_entries ADD COLUMN IF NOT EXISTS valor numeric NOT NULL DEFAULT 0;