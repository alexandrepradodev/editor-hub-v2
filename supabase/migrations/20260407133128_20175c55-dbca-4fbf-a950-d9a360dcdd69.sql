
-- Master table for calendar
CREATE TABLE public.calendar_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL,
  editor_ids UUID[] NOT NULL DEFAULT '{}',
  copy TEXT,
  plataforma TEXT,
  sub_material TEXT,
  quantidade INTEGER,
  projeto TEXT,
  data_inicio DATE NOT NULL,
  data_fim DATE NOT NULL,
  task_code TEXT,
  nota INTEGER,
  avaliado BOOLEAN DEFAULT FALSE,
  observacoes TEXT,
  valor NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  ad_entry_ids UUID[] DEFAULT '{}',
  vsl_entry_ids UUID[] DEFAULT '{}'
);

-- Validation trigger for nota (0-5)
CREATE OR REPLACE FUNCTION validate_calendar_task_nota()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.nota IS NOT NULL AND (NEW.nota < 0 OR NEW.nota > 5) THEN
    RAISE EXCEPTION 'nota must be between 0 and 5';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_validate_nota
  BEFORE INSERT OR UPDATE ON public.calendar_tasks
  FOR EACH ROW EXECUTE FUNCTION validate_calendar_task_nota();

-- New columns on existing tables
ALTER TABLE public.ad_entries ADD COLUMN IF NOT EXISTS data_fim DATE;
ALTER TABLE public.ad_entries ADD COLUMN IF NOT EXISTS nota INTEGER;
ALTER TABLE public.ad_entries ADD COLUMN IF NOT EXISTS copy TEXT;
ALTER TABLE public.ad_entries ADD COLUMN IF NOT EXISTS calendar_task_id UUID;

ALTER TABLE public.vsl_entries ADD COLUMN IF NOT EXISTS data_fim DATE;
ALTER TABLE public.vsl_entries ADD COLUMN IF NOT EXISTS calendar_task_id UUID;
