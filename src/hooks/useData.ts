import { useQuery } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { MONTH_NAMES } from '@/lib/calculations';
import type { Tables } from '@/integrations/supabase/types';

export type Period = Tables<'periods'>;
export type Editor = Tables<'editors'>;

export function usePeriods() {
  return useQuery({
    queryKey: ['periods'],
    queryFn: async () => {
      const { data, error } = await db
        .from('periods')
        .select('*')
        .order('ano', { ascending: false })
        .order('mes', { ascending: false });
      if (error) throw error;
      return data as Period[];
    },
  });
}

export function useEditors() {
  return useQuery({
    queryKey: ['editors'],
    queryFn: async () => {
      const { data, error } = await db
        .from('editors')
        .select('*')
        .eq('status', 'active')
        .order('nome');
      if (error) throw error;
      return data as Editor[];
    },
  });
}

export function formatPeriodLabel(period: Period) {
  return `${MONTH_NAMES[period.mes - 1]}/${period.ano}`;
}

export function useOpenPeriod() {
  return useQuery({
    queryKey: ['periods', 'open'],
    queryFn: async () => {
      const { data } = await db
        .from('periods')
        .select('*')
        .eq('status', 'open')
        .order('ano', { ascending: false })
        .order('mes', { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as Period | null;
    },
  });
}
