
-- Fix RLS: allow inserts/selects/updates for authenticated users on editors and periods
CREATE POLICY "Allow authenticated insert on editors" ON public.editors
FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated insert on periods" ON public.periods
FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated select on editors" ON public.editors
FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated select on periods" ON public.periods
FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated update on editors" ON public.editors
FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Allow authenticated update on periods" ON public.periods
FOR UPDATE TO authenticated USING (true);

-- Allow all operations for authenticated users on remaining tables
CREATE POLICY "Allow authenticated all on vsl_entries" ON public.vsl_entries
FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated all on ad_entries" ON public.ad_entries
FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated all on qualidade_levas" ON public.qualidade_levas
FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated all on validations" ON public.validations
FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated all on manual_adjustments" ON public.manual_adjustments
FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated all on monthly_closings" ON public.monthly_closings
FOR ALL TO authenticated USING (true) WITH CHECK (true);
