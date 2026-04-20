
-- Disable RLS on all tables
ALTER TABLE public.editors DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.periods DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.vsl_entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.qualidade_levas DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.validations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_adjustments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_closings DISABLE ROW LEVEL SECURITY;

-- Drop all existing policies to clean up
DROP POLICY IF EXISTS "Allow authenticated insert on editors" ON public.editors;
DROP POLICY IF EXISTS "Allow authenticated select on editors" ON public.editors;
DROP POLICY IF EXISTS "Allow authenticated update on editors" ON public.editors;
DROP POLICY IF EXISTS "Editors can view active editors" ON public.editors;
DROP POLICY IF EXISTS "Heads can manage editors" ON public.editors;

DROP POLICY IF EXISTS "Allow authenticated insert on periods" ON public.periods;
DROP POLICY IF EXISTS "Allow authenticated select on periods" ON public.periods;
DROP POLICY IF EXISTS "Allow authenticated update on periods" ON public.periods;
DROP POLICY IF EXISTS "Editors can view periods" ON public.periods;
DROP POLICY IF EXISTS "Heads can manage periods" ON public.periods;

DROP POLICY IF EXISTS "Allow authenticated all on vsl_entries" ON public.vsl_entries;
DROP POLICY IF EXISTS "Editors can view vsl_entries" ON public.vsl_entries;
DROP POLICY IF EXISTS "Heads can manage vsl_entries" ON public.vsl_entries;

DROP POLICY IF EXISTS "Allow authenticated all on ad_entries" ON public.ad_entries;
DROP POLICY IF EXISTS "Editors can view own ad_entries" ON public.ad_entries;
DROP POLICY IF EXISTS "Heads can manage ad_entries" ON public.ad_entries;

DROP POLICY IF EXISTS "Allow authenticated all on qualidade_levas" ON public.qualidade_levas;
DROP POLICY IF EXISTS "Editors can view own qualidade_levas" ON public.qualidade_levas;
DROP POLICY IF EXISTS "Heads can manage qualidade_levas" ON public.qualidade_levas;

DROP POLICY IF EXISTS "Allow authenticated all on validations" ON public.validations;
DROP POLICY IF EXISTS "Editors can view own validations" ON public.validations;
DROP POLICY IF EXISTS "Heads can manage validations" ON public.validations;

DROP POLICY IF EXISTS "Allow authenticated all on manual_adjustments" ON public.manual_adjustments;
DROP POLICY IF EXISTS "Editors can view own adjustments" ON public.manual_adjustments;
DROP POLICY IF EXISTS "Heads can manage manual_adjustments" ON public.manual_adjustments;

DROP POLICY IF EXISTS "Allow authenticated all on monthly_closings" ON public.monthly_closings;
DROP POLICY IF EXISTS "Editors can view own closing" ON public.monthly_closings;
DROP POLICY IF EXISTS "Heads can manage monthly_closings" ON public.monthly_closings;
