import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useEditors, usePeriods, formatPeriodLabel } from '@/hooks/useData';
import { formatCurrency, calcAdsValue, MONTH_NAMES } from '@/lib/calculations';
import { BarChart2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell,
} from 'recharts';
import type { Tables } from '@/integrations/supabase/types';

// ── Constants ────────────────────────────────────────────────────────────────

const FALLBACK_RATES: Record<string, number> = { VSL: 330, Troca: 180, Lead: 190, ML: 160, Upsell: 140 };

const NICKNAME_MAP: Record<string, string[]> = {
  xande: ['alexandre', 'xande'],
  alexandre: ['alexandre', 'xande'],
  cris: ['cris', 'cristiane', 'cristina'],
  cristiane: ['cris', 'cristiane', 'cristina'],
  cristina: ['cris', 'cristiane', 'cristina'],
  boturi: ['boturi'],
  lucas: ['lucas'],
  douglas: ['douglas'],
};

const isEditorMatch = (eid: string, editor: { id: string; nome: string }) => {
  if (eid === editor.id) return true;
  const eidLower = eid?.toLowerCase();
  const nomeLower = editor.nome?.toLowerCase();
  if (eidLower === nomeLower) return true;
  const eidAliases = NICKNAME_MAP[eidLower] ?? [eidLower];
  const nomeAliases = NICKNAME_MAP[nomeLower] ?? [nomeLower];
  return eidAliases.some(a => nomeAliases.includes(a));
};

const EDITOR_COLOR_MAP: Record<string, string> = {
  Alexandre: 'hsl(217, 91%, 60%)',
  Boturi: 'hsl(142, 71%, 45%)',
  Cris: 'hsl(38, 92%, 50%)',
  Douglas: 'hsl(280, 70%, 60%)',
  Lucas: 'hsl(199, 89%, 48%)',
};
const FALLBACK_COLORS = Object.values(EDITOR_COLOR_MAP);
const getEditorColor = (nome: string, idx: number) => EDITOR_COLOR_MAP[nome] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length];

// ── Types ────────────────────────────────────────────────────────────────────

interface EditorPeriodData {
  adCount: number;
  vslCount: number;
  leadCount: number;
  mlCount: number;
  totalProduction: number;
  adsBonus: number;
  vslBonus: number;
  leadBonus: number;
  mlBonus: number;
  qualBonus: number;
  valTotal: number;
  totalBonif: number;
  avgRetrabalho: number | null;
  hasEvals: boolean;
  qualPercent: number;
  avgKpiPts: number | null;
}

// ── Component ────────────────────────────────────────────────────────────────

export default function PerformancePage() {
  const { data: editors = [] } = useEditors();
  const { data: periods = [] } = usePeriods();
  const [selectedPeriodIds, setSelectedPeriodIds] = useState<string[]>([]);

  const effectivePeriods = selectedPeriodIds.length > 0
    ? selectedPeriodIds
    : periods.slice(0, 3).map(p => p.id);

  const selectedPeriodsOrdered = periods
    .filter(p => effectivePeriods.includes(p.id))
    .sort((a, b) => a.ano !== b.ano ? a.ano - b.ano : a.mes - b.mes);

  const togglePeriod = (id: string) => {
    setSelectedPeriodIds(prev => {
      const current = prev.length > 0 ? prev : periods.slice(0, 3).map(p => p.id);
      return current.includes(id) ? current.filter(x => x !== id) : [...current, id];
    });
  };

  // ── Data queries ───────────────────────────────────────────────────────────

  const { data: adEntries = [] } = useQuery({
    queryKey: ['ad_entries', 'perf', effectivePeriods],
    enabled: effectivePeriods.length > 0,
    queryFn: async () => {
      const { data } = await db.from('ad_entries').select('editor_id, quantidade, period_id').in('period_id', effectivePeriods);
      return data ?? [];
    },
  });

  const { data: vslEntries = [] } = useQuery({
    queryKey: ['vsl_entries', 'perf', effectivePeriods],
    enabled: effectivePeriods.length > 0,
    queryFn: async () => {
      const { data } = await db.from('vsl_entries').select('id, tipo, period_id, editor_ids').in('period_id', effectivePeriods);
      return data ?? [];
    },
  });

  const { data: vslEvals = [] } = useQuery({
    queryKey: ['vsl_editor_evaluations', 'perf', effectivePeriods],
    enabled: effectivePeriods.length > 0 && vslEntries.length > 0,
    queryFn: async () => {
      const ids = vslEntries.map((v: any) => v.id);
      const { data } = await db.from('vsl_editor_evaluations').select('editor_id, vsl_entry_id, valor_calculado, total_pts, kpi_retrabalho').in('vsl_entry_id', ids);
      return data ?? [];
    },
  });

  const { data: valEntries = [] } = useQuery({
    queryKey: ['validations', 'perf', effectivePeriods],
    enabled: effectivePeriods.length > 0,
    queryFn: async () => {
      const { data } = await db.from('validations').select('editor_id, valor_total, period_id').in('period_id', effectivePeriods);
      return data ?? [];
    },
  });

  const { data: qualEntries = [] } = useQuery({
    queryKey: ['qualidade_levas', 'perf', effectivePeriods],
    enabled: effectivePeriods.length > 0,
    queryFn: async () => {
      const { data } = await db.from('qualidade_levas').select('editor_id, valor_bonus, period_id, percentual').in('period_id', effectivePeriods);
      return data ?? [];
    },
  });

  const { data: adjEntries = [] } = useQuery({
    queryKey: ['manual_adjustments', 'perf', effectivePeriods],
    enabled: effectivePeriods.length > 0,
    queryFn: async () => {
      const { data } = await db.from('manual_adjustments').select('editor_id, valor_ajustado, valor_original, period_id').in('period_id', effectivePeriods);
      return data ?? [];
    },
  });

  // ── Helpers ────────────────────────────────────────────────────────────────

  const vslEntryMap = Object.fromEntries(vslEntries.map((v: any) => [v.id, v]));
  const periodLabel = (p: Tables<'periods'>) => `${MONTH_NAMES[p.mes - 1].slice(0, 3)}/${String(p.ano).slice(-2)}`;

  // All active editors (no filtering)
  const activeEditors = editors;

  function calcEditorPeriodData(editor: typeof editors[0], periodId: string): EditorPeriodData {
    const adCount = adEntries
      .filter((a: any) => a.editor_id === editor.id && a.period_id === periodId)
      .reduce((s: number, a: any) => s + (a.quantidade ?? 0), 0);
    const adValor = adEntries
      .filter((a: any) => a.editor_id === editor.id && a.period_id === periodId)
      .reduce((s: number, a: any) => s + (Number(a.valor) || 0), 0);

    const myVslEntries = vslEntries.filter((v: any) => {
      if (v.period_id !== periodId) return false;
      const eids = v.editor_ids ?? [];
      return eids.some((eid: string) => isEditorMatch(eid, editor));
    });

    const vslCount = myVslEntries.filter((v: any) => ['VSL', 'Troca', 'Upsell'].includes(v.tipo)).length;
    const leadCount = myVslEntries.filter((v: any) => v.tipo === 'Lead').length;
    const mlCount = myVslEntries.filter((v: any) => v.tipo === 'ML').length;
    const totalProduction = adCount + vslCount + leadCount + mlCount;

    const adsBonus = calcAdsValue(adValor);

    let vslBonus = 0, leadBonus = 0, mlBonus = 0;
    myVslEntries.forEach((v: any) => {
      const evalRecord = vslEvals.find((ev: any) => ev.vsl_entry_id === v.id && ev.editor_id === editor.id);
      const value = evalRecord ? Number(evalRecord.valor_calculado) : (FALLBACK_RATES[v.tipo] ?? 0);
      if (['VSL', 'Troca', 'Upsell'].includes(v.tipo)) vslBonus += value;
      else if (v.tipo === 'Lead') leadBonus += value;
      else if (v.tipo === 'ML') mlBonus += value;
    });

    const qual = qualEntries.find((q: any) => q.editor_id === editor.id && q.period_id === periodId);
    const qualBonus = qual ? Number((qual as any).valor_bonus) : 0;
    const qualPercent = qual ? Number((qual as any).percentual) : 0;

    const valTotal = valEntries
      .filter((v: any) => v.editor_id === editor.id && v.period_id === periodId)
      .reduce((s: number, v: any) => s + Number(v.valor_total), 0);

    const adjTotal = adjEntries
      .filter((a: any) => a.editor_id === editor.id && a.period_id === periodId)
      .reduce((s: number, a: any) => s + (Number(a.valor_ajustado) - Number(a.valor_original)), 0);

    const totalBonif = adsBonus + vslBonus + leadBonus + mlBonus + qualBonus + valTotal + adjTotal;

    // Evals for this editor in this period
    const periodVslIds = vslEntries.filter((v: any) => v.period_id === periodId).map((v: any) => v.id);
    const myEvals = vslEvals.filter((ev: any) => ev.editor_id === editor.id && periodVslIds.includes(ev.vsl_entry_id));
    const hasEvals = myEvals.length > 0;
    const avgRetrabalho = hasEvals
      ? myEvals.reduce((s: number, ev: any) => s + Number(ev.kpi_retrabalho ?? 0), 0) / myEvals.length
      : null;
    const avgKpiPts = hasEvals
      ? myEvals.reduce((s: number, ev: any) => s + Number(ev.total_pts ?? 0), 0) / myEvals.length
      : null;

    return { adCount, vslCount, leadCount, mlCount, totalProduction, adsBonus, vslBonus, leadBonus, mlBonus, qualBonus, valTotal, totalBonif, avgRetrabalho, hasEvals, qualPercent, avgKpiPts };
  }

  function calcRankingScore(
    ed: EditorPeriodData,
    allData: EditorPeriodData[],
    editorTipo: string,
  ): number {
    const maxProd = Math.max(...allData.map(d => d.totalProduction));
    const prodScore = maxProd > 0 ? (ed.totalProduction / maxProd) * 100 : 0;

    let qualScore: number;
    if (editorTipo === 'VSL') {
      qualScore = ed.avgRetrabalho != null ? (ed.avgRetrabalho / 10) * 100 : 0;
    } else {
      qualScore = ed.qualPercent > 0 ? ed.qualPercent : 0;
    }

    const maxVal = Math.max(...allData.map(d => d.valTotal));
    const valScore = maxVal > 0 ? (ed.valTotal / maxVal) * 100 : 0;

    let kpiScore: number;
    if (ed.avgKpiPts != null) {
      kpiScore = (ed.avgKpiPts / 30) * 100;
    } else {
      kpiScore = 100; // fallback max if no evals
    }

    return prodScore * 0.4 + qualScore * 0.3 + valScore * 0.2 + kpiScore * 0.1;
  }

  // ── Pre-compute per editor per period ──────────────────────────────────────

  const allEditorPeriodData = activeEditors.map((ed, idx) => {
    const periods = selectedPeriodsOrdered.map(p => ({
      period: p,
      data: calcEditorPeriodData(ed, p.id),
    }));
    return { editor: ed, idx, periods, color: getEditorColor(ed.nome, idx) };
  });

  // ── Chart data builders ────────────────────────────────────────────────────

  const tooltipStyle = { background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', color: 'hsl(var(--foreground))' };

  // Chart 1: Production Evolution
  const prodChartData = selectedPeriodsOrdered.map(p => {
    const row: any = { name: periodLabel(p) };
    allEditorPeriodData.forEach(({ editor, periods }) => {
      const pd = periods.find(x => x.period.id === p.id);
      row[editor.nome] = pd ? pd.data.totalProduction : 0;
    });
    return row;
  });

  // Chart 2: Ranking per period
  const rankingPerPeriod = selectedPeriodsOrdered.map(p => {
    const allData = allEditorPeriodData.map(({ editor, periods, color }) => {
      const pd = periods.find(x => x.period.id === p.id)!;
      const score = calcRankingScore(pd.data, allEditorPeriodData.map(e => e.periods.find(x => x.period.id === p.id)!.data), editor.tipo);
      return { name: editor.nome, score: parseFloat(score.toFixed(1)), color };
    });
    allData.sort((a, b) => b.score - a.score);
    return { period: p, data: allData };
  });

  // Chart 3: Rework map
  const reworkChartData = selectedPeriodsOrdered.map(p => {
    const row: any = { name: periodLabel(p) };
    allEditorPeriodData.forEach(({ editor, periods }) => {
      const pd = periods.find(x => x.period.id === p.id);
      row[editor.nome] = pd && pd.data.hasEvals ? parseFloat((pd.data.avgRetrabalho ?? 0).toFixed(1)) : null;
    });
    return row;
  });

  // Chart 4: Validations
  const valChartData = selectedPeriodsOrdered.map(p => {
    const row: any = { name: periodLabel(p) };
    allEditorPeriodData.forEach(({ editor, periods }) => {
      const pd = periods.find(x => x.period.id === p.id);
      row[editor.nome] = pd ? pd.data.valTotal : 0;
    });
    return row;
  });

  // Chart 5: Efficiency (R$ per unit)
  const efficiencyChartData = selectedPeriodsOrdered.map(p => {
    const row: any = { name: periodLabel(p) };
    allEditorPeriodData.forEach(({ editor, periods }) => {
      const pd = periods.find(x => x.period.id === p.id);
      if (!pd) { row[editor.nome] = 0; return; }
      const d = pd.data;
      if (editor.tipo === 'Criativos') {
        row[editor.nome] = d.adCount > 0 ? parseFloat((d.totalBonif / d.adCount).toFixed(2)) : 0;
      } else {
        const units = d.vslCount + d.leadCount + d.mlCount;
        const bonus = d.vslBonus + d.leadBonus + d.mlBonus;
        row[editor.nome] = units > 0 ? parseFloat((bonus / units).toFixed(2)) : 0;
      }
    });
    return row;
  });

  // Medal helper
  const medal = (pos: number) => pos === 0 ? '🥇' : pos === 1 ? '🥈' : pos === 2 ? '🥉' : '';

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <BarChart2 className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} />
          Performance Dashboard
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">Comparativo multi-período por editor</p>
      </div>

      {/* Period Selector */}
      <div className="nitro-card p-4">
        <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Selecione os períodos para comparar</p>
        <div className="flex flex-wrap gap-3">
          {periods.map(p => (
            <label key={p.id} className="flex items-center gap-2 cursor-pointer text-sm">
              <Checkbox
                checked={effectivePeriods.includes(p.id)}
                onCheckedChange={() => togglePeriod(p.id)}
              />
              <span>{formatPeriodLabel(p)}</span>
            </label>
          ))}
        </div>
      </div>

      {selectedPeriodsOrdered.length === 0 ? (
        <div className="nitro-card p-8 text-center text-muted-foreground">
          <p className="text-sm">Selecione ao menos um período.</p>
        </div>
      ) : (
        <>
          {/* Chart 1: Total Production Evolution */}
          <div className="nitro-card p-6">
            <h2 className="text-sm font-semibold mb-4">Evolução da Produção Total</h2>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={prodChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
                {activeEditors.map((ed, i) => (
                  <Line key={ed.id} type="monotone" dataKey={ed.nome} stroke={getEditorColor(ed.nome, i)}
                    strokeWidth={2} dot={{ r: 4 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Chart 2: Composite Ranking (one per period) */}
          {rankingPerPeriod.map(({ period, data }) => (
            <div key={period.id} className="nitro-card p-6">
              <h2 className="text-sm font-semibold mb-4">
                Ranking Composto — {periodLabel(period)}
              </h2>
              <ResponsiveContainer width="100%" height={Math.max(200, data.length * 50)}>
                <BarChart data={data} layout="vertical" margin={{ left: 80, right: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickFormatter={(name: string, idx: number) => `${medal(idx)} ${name}`}
                    width={80}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(1)} pts`} />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]} label={{ position: 'right', fill: 'hsl(var(--foreground))', fontSize: 11 }}>
                    {data.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ))}

          {/* Charts 3 + 4 side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 3: Rework Map */}
            <div className="nitro-card p-6">
              <h2 className="text-sm font-semibold mb-1">Mapa de Retrabalho</h2>
              <p className="text-xs text-muted-foreground mb-4">Média kpi_retrabalho (0-10) — menor = mais retrabalho</p>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={reworkChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                  <YAxis domain={[0, 10]} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: any) => v === null ? 'sem avaliação' : v}
                  />
                  <Legend />
                  {activeEditors.map((ed, i) => (
                    <Bar key={ed.id} dataKey={ed.nome} fill={getEditorColor(ed.nome, i)} radius={[2, 2, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Chart 4: Validations */}
            <div className="nitro-card p-6">
              <h2 className="text-sm font-semibold mb-4">Validações por Editor</h2>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={valChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                  <Legend />
                  {activeEditors.map((ed, i) => (
                    <Bar key={ed.id} dataKey={ed.nome} fill={getEditorColor(ed.nome, i)} radius={[2, 2, 0, 0]}
                      label={{ position: 'top', fill: 'hsl(var(--muted-foreground))', fontSize: 9 }}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 5: Efficiency */}
          <div className="nitro-card p-6">
            <h2 className="text-sm font-semibold mb-1">Bônus por Unidade Produzida</h2>
            <p className="text-xs text-muted-foreground mb-4">Criativos: R$/AD · VSL: R$/entrada</p>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={efficiencyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                <Legend />
                {activeEditors.map((ed, i) => (
                  <Bar key={ed.id} dataKey={ed.nome} fill={getEditorColor(ed.nome, i)} radius={[2, 2, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Expanded Summary Table */}
          <div className="nitro-card overflow-hidden">
            <div className="px-6 py-4 border-b border-border">
              <h2 className="text-sm font-semibold">Resumo Comparativo</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">Editor</th>
                    {selectedPeriodsOrdered.map(p => (
                      <th key={p.id} colSpan={6} className="text-center px-2 py-3 text-xs text-muted-foreground font-medium">
                        {periodLabel(p)}
                      </th>
                    ))}
                  </tr>
                  <tr className="border-b border-border/50">
                    <th></th>
                    {selectedPeriodsOrdered.map(p => (
                      <React.Fragment key={p.id}>
                        <th className="text-center px-2 py-1 text-xs text-muted-foreground">ADs</th>
                        <th className="text-center px-2 py-1 text-xs text-muted-foreground">VSL/ML/Lead</th>
                        <th className="text-center px-2 py-1 text-xs text-muted-foreground">Bônus</th>
                        <th className="text-center px-2 py-1 text-xs text-muted-foreground">Validações</th>
                        <th className="text-center px-2 py-1 text-xs text-muted-foreground">Score</th>
                        <th className="text-center px-2 py-1 text-xs text-muted-foreground">Pos</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {allEditorPeriodData.map(({ editor, periods: epd, color }) => (
                    <tr key={editor.id}>
                      <td className="px-4 py-3 font-medium whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ background: color }} />
                          {editor.nome}
                        </div>
                      </td>
                      {selectedPeriodsOrdered.map(p => {
                        const pd = epd.find(x => x.period.id === p.id);
                        if (!pd) return <React.Fragment key={p.id}>{Array(6).fill(null).map((_, ci) => <td key={ci} className="text-center px-2 py-3">—</td>)}</React.Fragment>;
                        const d = pd.data;
                        const allDataForPeriod = allEditorPeriodData.map(e => e.periods.find(x => x.period.id === p.id)!.data);
                        const score = calcRankingScore(d, allDataForPeriod, editor.tipo);
                        // Get position
                        const scores = allEditorPeriodData.map(e => {
                          const epData = e.periods.find(x => x.period.id === p.id)!.data;
                          return { id: e.editor.id, score: calcRankingScore(epData, allDataForPeriod, e.editor.tipo) };
                        }).sort((a, b) => b.score - a.score);
                        const pos = scores.findIndex(s => s.id === editor.id);

                        return (
                          <React.Fragment key={p.id}>
                            <td className="text-center px-2 py-3 mono">{d.adCount}</td>
                            <td className="text-center px-2 py-3 mono">{d.vslCount + d.leadCount + d.mlCount}</td>
                            <td className="text-center px-2 py-3 mono text-xs" style={{ color: 'hsl(var(--electric-blue))' }}>
                              {formatCurrency(d.totalBonif)}
                            </td>
                            <td className="text-center px-2 py-3 mono text-xs">{formatCurrency(d.valTotal)}</td>
                            <td className="text-center px-2 py-3 mono text-xs font-semibold">{score.toFixed(1)}</td>
                            <td className="text-center px-2 py-3">{medal(pos) || `${pos + 1}º`}</td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
