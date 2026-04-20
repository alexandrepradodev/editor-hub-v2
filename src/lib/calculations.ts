// ===== AD CALCULATION (Variable 01) =====
export function calcAdsBonus(valorProducao: number): number {
  return calcAdsValue(valorProducao);
}

// Meta = R$ 600 de valor de produção
// Bonus tiers kick in at 112.5% (R$675), then every 12.5% (R$75)
export function calcAdsValue(valorProducao: number): number {
  if (valorProducao <= 0) return 0;
  const META = 600;
  const MILESTONE_BONUS = 111.20;
  const MILESTONE_START_PCT = 112.5;
  const MILESTONE_INTERVAL_PCT = 12.5;
  const pct = (valorProducao / META) * 100;
  if (pct < MILESTONE_START_PCT) return valorProducao;
  const milestonesReached = Math.floor((pct - MILESTONE_START_PCT) / MILESTONE_INTERVAL_PCT) + 1;
  return valorProducao + milestonesReached * MILESTONE_BONUS;
}

// ===== LEVA QUALITY CALCULATION (Variable 02) =====
export function calcLevaQualityBonus(percentual: number): number {
  if (percentual >= 80) return 600;
  if (percentual >= 70) return 500;
  if (percentual >= 60) return 400;
  if (percentual >= 50) return 250;
  if (percentual >= 40) return 100;
  if (percentual >= 30) return 50;
  return 0;
}

// ===== VSL/LEAD/ML KPI CALCULATION =====
export type EntryTipo = 'VSL' | 'Lead' | 'ML' | 'Troca' | 'Upsell';

export function calcVslKpiBonus(tipo: EntryTipo, totalPts: number): number {
  if (tipo === 'Upsell') return 140;

  const rates: Record<string, number> = {
    VSL: 330, Troca: 180, Lead: 190, ML: 160,
  };
  const base = rates[tipo] ?? 0;

  if (totalPts >= 24) return base * 1.0;
  if (totalPts >= 21) return base * 0.8;
  if (totalPts >= 18) return base * 0.6;
  if (totalPts >= 15) return base * 0.4;
  return 0;
}

export function getKpiPercentage(totalPts: number): number {
  if (totalPts >= 24) return 100;
  if (totalPts >= 21) return 80;
  if (totalPts >= 18) return 60;
  if (totalPts >= 15) return 40;
  return 0;
}

// ===== SALARY TABLES BY EDITOR TYPE =====
export const CARGO_SALARY_CRIATIVOS: Record<string, number> = {
  'Junior 01': 2000,
  'Junior 02': 2500,
  'Pleno 01': 2500,
  'Pleno 02': 2750,
  'Pleno 03': 3000,
  'Senior 01': 3500,
  'Senior 02': 4000,
};

export const CARGO_SALARY_VSL: Record<string, number> = {
  'Junior 01': 2000,
  'Junior 02': 2200,
  'Junior 03': 2500,
  'Pleno 01': 2500,
  'Pleno 02': 3000,
  'Pleno 03': 3400,
  'Senior 01': 3800,
  'Senior 02': 4200,
};

// Legacy alias (Criativos is the default)
export const CARGO_SALARY = CARGO_SALARY_CRIATIVOS;

export function getSalaryByTipoAndCargo(tipo: string, cargo: string): number {
  const table = tipo === 'VSL' ? CARGO_SALARY_VSL : CARGO_SALARY_CRIATIVOS;
  return table[cargo] ?? 0;
}

export const CARGO_OPTIONS_CRIATIVOS = Object.keys(CARGO_SALARY_CRIATIVOS);
export const CARGO_OPTIONS_VSL = Object.keys(CARGO_SALARY_VSL);

// ===== VALIDATION RATES PER CARGO =====
export function getCriativoRate(cargo: string): number {
  switch (cargo) {
    case 'Pleno 01': return 200;
    case 'Pleno 02': return 300;
    case 'Pleno 03': return 400;
    case 'Senior 01': return 500;
    case 'Senior 02': return 500;
    default: return 200;
  }
}

export function getLeadMlRate(cargo: string): number {
  switch (cargo) {
    case 'Junior 01': return 0;
    case 'Junior 02': return 0;
    case 'Pleno 01': return 300;
    case 'Pleno 02': return 400;
    case 'Pleno 03': return 500;
    case 'Senior 01': return 750;
    case 'Senior 02': return 750;
    default: return 0;
  }
}

export const COPY_OPTIONS = ['Ganguilhet', 'Victor', 'Antônio'] as const;

export const CARGO_OPTIONS = Object.keys(CARGO_SALARY);

// ===== FORMATTERS =====
export function formatUSD(value: number): string {
  return 'US$ ' + new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
