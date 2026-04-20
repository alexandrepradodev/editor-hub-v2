
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create app roles enum
CREATE TYPE public.app_role AS ENUM ('head', 'editor');

-- User roles table (separate from profiles for security)
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'editor',
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function to check role
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  nome text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Editors table
CREATE TABLE public.editors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  cargo text NOT NULL,
  salario_fixo numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.editors ENABLE ROW LEVEL SECURITY;

-- Periods table
CREATE TABLE public.periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mes integer NOT NULL,
  ano integer NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  prazo integer NOT NULL DEFAULT 11,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mes, ano)
);
ALTER TABLE public.periods ENABLE ROW LEVEL SECURITY;

-- VSL entries table
CREATE TABLE public.vsl_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid REFERENCES public.periods(id) ON DELETE CASCADE NOT NULL,
  editor_ids uuid[] NOT NULL DEFAULT '{}',
  tipo text NOT NULL CHECK (tipo IN ('VSL', 'Lead', 'ML', 'Troca', 'Upsell')),
  titulo text NOT NULL,
  copy text,
  data date NOT NULL DEFAULT CURRENT_DATE,
  link_frameio text,
  kpi_retrabalho integer NOT NULL DEFAULT 0 CHECK (kpi_retrabalho >= 0 AND kpi_retrabalho <= 10),
  kpi_qualidade integer NOT NULL DEFAULT 0 CHECK (kpi_qualidade >= 0 AND kpi_qualidade <= 10),
  kpi_prazo integer NOT NULL DEFAULT 0 CHECK (kpi_prazo >= 0 AND kpi_prazo <= 10),
  total_pts integer GENERATED ALWAYS AS (kpi_retrabalho + kpi_qualidade + kpi_prazo) STORED,
  valor_calculado numeric NOT NULL DEFAULT 0,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vsl_entries ENABLE ROW LEVEL SECURITY;

-- AD entries table
CREATE TABLE public.ad_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid REFERENCES public.periods(id) ON DELETE CASCADE NOT NULL,
  editor_id uuid REFERENCES public.editors(id) ON DELETE CASCADE NOT NULL,
  projeto text NOT NULL,
  leva text NOT NULL,
  plataforma text NOT NULL CHECK (plataforma IN ('FB', 'YT', 'TK', 'Taboola')),
  quantidade integer NOT NULL DEFAULT 1,
  task_code text,
  sem_task boolean NOT NULL DEFAULT false,
  data date NOT NULL DEFAULT CURRENT_DATE,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ad_entries ENABLE ROW LEVEL SECURITY;

-- Qualidade levas table
CREATE TABLE public.qualidade_levas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid REFERENCES public.periods(id) ON DELETE CASCADE NOT NULL,
  editor_id uuid REFERENCES public.editors(id) ON DELETE CASCADE NOT NULL,
  levas jsonb NOT NULL DEFAULT '[]',
  total_pontos integer NOT NULL DEFAULT 0,
  pontos_maximos integer NOT NULL DEFAULT 0,
  percentual numeric NOT NULL DEFAULT 0,
  valor_bonus numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_id, editor_id)
);
ALTER TABLE public.qualidade_levas ENABLE ROW LEVEL SECURITY;

-- Validations table
CREATE TABLE public.validations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid REFERENCES public.periods(id) ON DELETE CASCADE NOT NULL,
  editor_id uuid REFERENCES public.editors(id) ON DELETE CASCADE NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('criativo', 'vsl_squad')),
  material text NOT NULL,
  quantidade integer NOT NULL DEFAULT 1,
  valor_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.validations ENABLE ROW LEVEL SECURITY;

-- Manual adjustments table
CREATE TABLE public.manual_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid REFERENCES public.periods(id) ON DELETE CASCADE NOT NULL,
  editor_id uuid REFERENCES public.editors(id) ON DELETE CASCADE NOT NULL,
  valor_original numeric NOT NULL DEFAULT 0,
  valor_ajustado numeric NOT NULL DEFAULT 0,
  justificativa text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.manual_adjustments ENABLE ROW LEVEL SECURITY;

-- Monthly closings table
CREATE TABLE public.monthly_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid REFERENCES public.periods(id) ON DELETE CASCADE NOT NULL,
  editor_id uuid REFERENCES public.editors(id) ON DELETE CASCADE NOT NULL,
  total_salario numeric NOT NULL DEFAULT 0,
  total_ads numeric NOT NULL DEFAULT 0,
  total_qualidade_levas numeric NOT NULL DEFAULT 0,
  total_vsl numeric NOT NULL DEFAULT 0,
  total_lead numeric NOT NULL DEFAULT 0,
  total_ml numeric NOT NULL DEFAULT 0,
  total_validacoes numeric NOT NULL DEFAULT 0,
  total_ajuste numeric NOT NULL DEFAULT 0,
  total_final numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_id, editor_id)
);
ALTER TABLE public.monthly_closings ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- user_roles: head can view all, users can view their own
CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Heads can view all roles" ON public.user_roles FOR SELECT USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Heads can manage roles" ON public.user_roles FOR ALL USING (public.has_role(auth.uid(), 'head'));

-- profiles
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Heads can view all profiles" ON public.profiles FOR SELECT USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

-- editors: heads full access, editors view their own
CREATE POLICY "Heads can manage editors" ON public.editors FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view active editors" ON public.editors FOR SELECT USING (public.has_role(auth.uid(), 'editor'));

-- periods: heads full access, editors can view
CREATE POLICY "Heads can manage periods" ON public.periods FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view periods" ON public.periods FOR SELECT USING (public.has_role(auth.uid(), 'editor'));

-- vsl_entries
CREATE POLICY "Heads can manage vsl_entries" ON public.vsl_entries FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view vsl_entries" ON public.vsl_entries FOR SELECT USING (
  public.has_role(auth.uid(), 'editor') AND
  EXISTS (SELECT 1 FROM public.editors WHERE user_id = auth.uid() AND id = ANY(vsl_entries.editor_ids))
);

-- ad_entries
CREATE POLICY "Heads can manage ad_entries" ON public.ad_entries FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view own ad_entries" ON public.ad_entries FOR SELECT USING (
  public.has_role(auth.uid(), 'editor') AND
  editor_id IN (SELECT id FROM public.editors WHERE user_id = auth.uid())
);

-- qualidade_levas
CREATE POLICY "Heads can manage qualidade_levas" ON public.qualidade_levas FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view own qualidade_levas" ON public.qualidade_levas FOR SELECT USING (
  public.has_role(auth.uid(), 'editor') AND
  editor_id IN (SELECT id FROM public.editors WHERE user_id = auth.uid())
);

-- validations
CREATE POLICY "Heads can manage validations" ON public.validations FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view own validations" ON public.validations FOR SELECT USING (
  public.has_role(auth.uid(), 'editor') AND
  editor_id IN (SELECT id FROM public.editors WHERE user_id = auth.uid())
);

-- manual_adjustments
CREATE POLICY "Heads can manage manual_adjustments" ON public.manual_adjustments FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view own adjustments" ON public.manual_adjustments FOR SELECT USING (
  public.has_role(auth.uid(), 'editor') AND
  editor_id IN (SELECT id FROM public.editors WHERE user_id = auth.uid())
);

-- monthly_closings
CREATE POLICY "Heads can manage monthly_closings" ON public.monthly_closings FOR ALL USING (public.has_role(auth.uid(), 'head'));
CREATE POLICY "Editors can view own closing" ON public.monthly_closings FOR SELECT USING (
  public.has_role(auth.uid(), 'editor') AND
  editor_id IN (SELECT id FROM public.editors WHERE user_id = auth.uid())
);
