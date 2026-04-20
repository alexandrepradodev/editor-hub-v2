export const TIPO_COLORS: Record<string, string> = {
  'CRIATIVO': '#3B82F6',
  'VSL': '#22C55E',
  'LEAD': '#A855F7',
  'ML': '#F97316',
  'UPSELL': '#EC4899',
  'TROCA DE PRODUTO': '#EAB308',
  'VSL AF': '#15803D',
};

export const TIPO_OPTIONS = [
  'CRIATIVO', 'VSL', 'LEAD', 'ML', 'UPSELL', 'TROCA DE PRODUTO', 'VSL AF',
] as const;

export const COPY_OPTIONS_CALENDAR = [
  'Antônio', 'Maria Cândida', 'Ganguilhet', 'Victor', 'Petersen',
] as const;

export const PLATFORM_OPTIONS = ['TK', 'FB', 'YT', 'Outro'] as const;
export const SUB_MATERIAL_OPTIONS = ['Vídeo', 'Imagem'] as const;

export const NOTA_COLORS: Record<number, string> = {
  0: '#6B7280',
  1: '#EF4444',
  2: '#F97316',
  3: '#EAB308',
  4: '#3B82F6',
  5: '#22C55E',
};

export interface CalendarTask {
  id: string;
  period_id: string;
  nome: string;
  tipo: string;
  editor_ids: string[];
  copy: string | null;
  plataforma: string | null;
  sub_material: string | null;
  quantidade: number | null;
  projeto: string | null;
  data_inicio: string;
  data_fim: string;
  task_code: string | null;
  nota: number | null;
  avaliado: boolean;
  observacoes: string | null;
  valor: number;
  created_at: string;
  updated_at: string;
  ad_entry_ids: string[];
  vsl_entry_ids: string[];
}
