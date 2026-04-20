import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useEditors, usePeriods, formatPeriodLabel } from '@/hooks/useData';
import { formatCurrency, formatUSD, calcAdsValue } from '@/lib/calculations';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DollarSign, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Period = Tables<'periods'>;

export default function RoiPage() {
  const { data: editors = [] } = useEditors();
  const { data: periods = [] } = usePeriods();
  const closedPeriods = periods.filter(p => p.status === 'closed');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');

  const periodObj = closedPeriods.find(p => p.id === selectedPeriod);

  // Get monthly closings for costs
  const { data: closings = [] } = useQuery({
    queryKey: ['monthly_closings', selectedPeriod],
    enabled: !!selectedPeriod,
    queryFn: async () => {
      const { data } = await db.from('monthly_closings').select('*').eq('period_id', selectedPeriod);
      return data ?? [];
    },
  });

  // Get all raw data for computing costs if no closings
  const { data: adEntries = [] } = useQuery({
    queryKey: ['ad_entries', selectedPeriod, 'roi'],
    enabled: !!selectedPeriod,
    queryFn: async () => { const { data } = await db.from('ad_entries').select('*').eq('period_id', selectedPeriod); return data ?? []; },
  });

  const { data: vslEvals = [] } = useQuery({
    queryKey: ['vsl_editor_evaluations', selectedPeriod, 'roi'],
    enabled: !!selectedPeriod,
    queryFn: async () => {
      const { data: entries } = await db.from('vsl_entries').select('id,tipo').eq('period_id', selectedPeriod);
      if (!entries?.length) return [];
      const tipoMap = Object.fromEntries(entries.map(e => [e.id, e.tipo]));
      const { data: evRows } = await db.from('vsl_editor_evaluations').select('editor_id, vsl_entry_id, valor_calculado').in('vsl_entry_id', entries.map(e => e.id));
      return (evRows ?? []).map(ev => ({ editor_id: ev.editor_id, tipo: tipoMap[ev.vsl_entry_id] ?? '', valor_calculado: Number(ev.valor_calculado) }));
    },
  });

  const { data: qualEntries = [] } = useQuery({
    queryKey: ['qualidade_levas', selectedPeriod, 'roi'],
    enabled: !!selectedPeriod,
    queryFn: async () => { const { data } = await db.from('qualidade_levas').select('*').eq('period_id', selectedPeriod); return data ?? []; },
  });

  const { data: valEntries = [] } = useQuery({
    queryKey: ['validations', selectedPeriod, 'roi'],
    enabled: !!selectedPeriod,
    queryFn: async () => { const { data } = await db.from('validations').select('*').eq('period_id', selectedPeriod); return data ?? []; },
  });

  const { data: adjEntries = [] } = useQuery({
    queryKey: ['manual_adjustments', selectedPeriod, 'roi'],
    enabled: !!selectedPeriod,
    queryFn: async () => { const { data } = await db.from('manual_adjustments').select('*').eq('period_id', selectedPeriod); return data ?? []; },
  });

  // Compute per editor — aligned with FechamentoPage logic
  const editorData = editors.map(ed => {
    // Try monthly_closings first
    const closing = closings.find((c: any) => c.editor_id === ed.id);
    let custo: number;
    if (closing) {
      custo = Number((closing as any).total_final);
    } else {
      // Compute from raw data — same logic as FechamentoPage
      const salario = Number(ed.salario_fixo);
      const totalAdsValor = adEntries.filter((a: any) => a.editor_id === ed.id).reduce((s: number, a: any) => s + (Number(a.valor) || 0), 0);
      const adsBonus = calcAdsValue(totalAdsValor);
      const myEvals = vslEvals.filter((ev: any) => ev.editor_id === ed.id);
      let vslBonus = 0, leadBonus = 0, mlBonus = 0;
      myEvals.forEach((ev: any) => {
        if (ev.tipo === 'VSL' || ev.tipo === 'Troca' || ev.tipo === 'Upsell') vslBonus += ev.valor_calculado;
        else if (ev.tipo === 'Lead') leadBonus += ev.valor_calculado;
        else if (ev.tipo === 'ML') mlBonus += ev.valor_calculado;
      });
      const myQual = qualEntries.find((q: any) => q.editor_id === ed.id);
      const qualBonus = myQual ? Number((myQual as any).valor_bonus) : 0;
      const valTotal = valEntries.filter((v: any) => v.editor_id === ed.id).reduce((s: number, v: any) => s + Number(v.valor_total), 0);
      const adjTotal = adjEntries.filter((a: any) => a.editor_id === ed.id).reduce((s: number, a: any) => s + (Number(a.valor_ajustado) - Number(a.valor_original)), 0);
      custo = salario + adsBonus + qualBonus + vslBonus + leadBonus + mlBonus + valTotal + adjTotal;
    }

    // Retorno = sum of investimento from validations
    const retorno = valEntries.filter((v: any) => v.editor_id === ed.id).reduce((s: number, v: any) => s + Number((v as any).investimento ?? 0), 0);
    const roi = custo > 0 ? retorno / custo : 0;

    return { editor: ed, custo, retorno, roi };
  }).filter(x => x.custo > 0 || x.retorno > 0).sort((a, b) => b.roi - a.roi);

  const getRoiColor = (roi: number) => {
    if (roi > 3) return 'hsl(142 71% 45%)';
    if (roi >= 1) return 'hsl(38 92% 50%)';
    return 'hsl(0 72% 51%)';
  };

  const getRoiIcon = (roi: number) => {
    if (roi > 3) return TrendingUp;
    if (roi >= 1) return Minus;
    return TrendingDown;
  };

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <DollarSign className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} /> ROI por Editor
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">Custo vs Retorno por editor em períodos fechados</p>
      </div>

      <div className="max-w-xs">
        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
          <SelectTrigger className="bg-input border-border">
            <SelectValue placeholder="Selecione um período fechado" />
          </SelectTrigger>
          <SelectContent>
            {closedPeriods.map(p => (
              <SelectItem key={p.id} value={p.id}>{formatPeriodLabel(p)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!selectedPeriod && (
        <div className="nitro-card p-8 text-center text-muted-foreground">
          <DollarSign className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Selecione um período fechado para visualizar o ROI.</p>
        </div>
      )}

      {selectedPeriod && editorData.length === 0 && (
        <div className="nitro-card p-8 text-center text-muted-foreground">
          <p className="text-sm">Nenhum dado disponível para este período.</p>
        </div>
      )}

      {selectedPeriod && editorData.length > 0 && (
        <div className="space-y-3">
          {editorData.map(({ editor, custo, retorno, roi }, i) => {
            const color = getRoiColor(roi);
            const RoiIcon = getRoiIcon(roi);
            return (
              <div key={editor.id} className="nitro-card p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                      style={i === 0 ? { background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }
                        : { background: 'hsl(var(--navy-500))', color: 'hsl(var(--muted-foreground))' }}>
                      {i + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-sm">{editor.nome}</p>
                      <p className="text-xs text-muted-foreground">{editor.cargo}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <RoiIcon className="w-4 h-4" style={{ color }} />
                    <span className="text-lg font-black mono" style={{ color }}>{roi.toFixed(1)}x</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                    <p className="text-xs text-muted-foreground">Custo</p>
                    <p className="mono font-semibold text-sm mt-0.5">{formatCurrency(custo)}</p>
                  </div>
                   <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                    <p className="text-xs text-muted-foreground">Retorno (US$)</p>
                    <p className="mono font-semibold text-sm mt-0.5">{formatUSD(retorno)}</p>
                  </div>
                  <div className="p-3 rounded-lg" style={{ background: `${color}11` }}>
                    <p className="text-xs text-muted-foreground">ROI</p>
                    <p className="mono font-bold text-sm mt-0.5" style={{ color }}>{roi.toFixed(2)}x</p>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2 italic">* Investimento em dólar (US$)</p>
                {/* Bar indicator */}
                <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: 'hsl(var(--navy-500))' }}>
                  <div className="h-full rounded-full transition-all" style={{
                    width: `${Math.min(roi * 20, 100)}%`,
                    background: color,
                  }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
