
-- Step 1: Add clickup_task_id to vsl_entries
ALTER TABLE public.vsl_entries ADD COLUMN IF NOT EXISTS clickup_task_id text;

-- Step 2: Drop old shared KPI columns from vsl_entries (CASCADE handles dependencies)
ALTER TABLE public.vsl_entries DROP COLUMN IF EXISTS kpi_retrabalho CASCADE;
ALTER TABLE public.vsl_entries DROP COLUMN IF EXISTS kpi_qualidade CASCADE;
ALTER TABLE public.vsl_entries DROP COLUMN IF EXISTS kpi_prazo CASCADE;
ALTER TABLE public.vsl_entries DROP COLUMN IF EXISTS total_pts CASCADE;
ALTER TABLE public.vsl_entries DROP COLUMN IF EXISTS valor_calculado CASCADE;

-- Step 3: Create vsl_editor_evaluations table
CREATE TABLE IF NOT EXISTS public.vsl_editor_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vsl_entry_id uuid NOT NULL REFERENCES public.vsl_entries(id) ON DELETE CASCADE,
  editor_id uuid NOT NULL REFERENCES public.editors(id),
  kpi_retrabalho integer NOT NULL DEFAULT 8,
  kpi_qualidade_retrabalho integer NOT NULL DEFAULT 3,
  kpi_qualidade_comunicacao integer NOT NULL DEFAULT 2,
  kpi_qualidade_material integer NOT NULL DEFAULT 4,
  kpi_qualidade_briefing integer NOT NULL DEFAULT 1,
  kpi_qualidade_total integer GENERATED ALWAYS AS (kpi_qualidade_retrabalho + kpi_qualidade_comunicacao + kpi_qualidade_material + kpi_qualidade_briefing) STORED,
  kpi_prazo integer NOT NULL DEFAULT 8,
  total_pts integer GENERATED ALWAYS AS (kpi_retrabalho + kpi_qualidade_retrabalho + kpi_qualidade_comunicacao + kpi_qualidade_material + kpi_qualidade_briefing + kpi_prazo) STORED,
  valor_calculado numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Step 4: Disable RLS on the new table
ALTER TABLE public.vsl_editor_evaluations DISABLE ROW LEVEL SECURITY;
