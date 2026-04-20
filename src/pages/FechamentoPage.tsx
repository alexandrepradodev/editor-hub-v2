import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { usePeriods, useEditors, formatPeriodLabel } from '@/hooks/useData';
import { formatCurrency, calcAdsValue } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertCircle, FileText, RefreshCw, ChevronDown, ChevronUp, Download, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Tables } from '@/integrations/supabase/types';
import type { EntryTipo } from '@/lib/calculations';

type Editor = Tables<'editors'>;
type AdEntry = Tables<'ad_entries'>;
type QualEntry = Tables<'qualidade_levas'>;
type ValEntry = Tables<'validations'>;
type ManualAdj = Tables<'manual_adjustments'>;

const FALLBACK_RATES: Record<string, number> = { VSL: 330, Troca: 180, Lead: 190, ML: 160, Upsell: 140 };

const NICKNAME_MAP: Record<string, string[]> = {
  'xande': ['alexandre', 'xande'],
  'alexandre': ['alexandre', 'xande'],
  'cris': ['cris', 'cristiane', 'cristina'],
  'cristiane': ['cris', 'cristiane', 'cristina'],
  'cristina': ['cris', 'cristiane', 'cristina'],
  'boturi': ['boturi'],
  'lucas': ['lucas'],
  'douglas': ['douglas'],
};

const isEditorMatch = (eid: string, editor: Editor) => {
  if (eid === editor.id) return true;
  const eidLower = eid?.toLowerCase();
  const nomeLower = editor.nome?.toLowerCase();
  if (eidLower === nomeLower) return true;
  const eidAliases = NICKNAME_MAP[eidLower] ?? [eidLower];
  const nomeAliases = NICKNAME_MAP[nomeLower] ?? [nomeLower];
  return eidAliases.some((a: string) => nomeAliases.includes(a));
};

interface EditorClosing {
  editor: Editor; salario: number; ads: number; qualidade: number;
  vsl: number; lead: number; ml: number; validacoes: number; ajuste: number; total: number;
}

export default function FechamentoPage() {
  const { data: periods = [] } = usePeriods();
  const { data: editors = [] } = useEditors();
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adjEditor, setAdjEditor] = useState('');
  const [adjValor, setAdjValor] = useState(0);
  const [adjJust, setAdjJust] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');

  // Default to open period, then most recent closed
  useEffect(() => {
    if (periods.length > 0 && !selectedPeriodId) {
      const open = periods.find(p => p.status === 'open');
      setSelectedPeriodId(open ? open.id : periods[0].id);
    }
  }, [periods, selectedPeriodId]);

  const selectedPeriod = periods.find(p => p.id === selectedPeriodId);
  const isOpenPeriod = selectedPeriod?.status === 'open';

  const { data: adEntries = [] } = useQuery({
    queryKey: ['ad_entries', selectedPeriodId, 'closing'],
    enabled: !!selectedPeriodId,
    queryFn: async () => { const { data } = await db.from('ad_entries').select('*').eq('period_id', selectedPeriodId); return (data ?? []) as AdEntry[]; },
  });

  const { data: vslEntries = [] } = useQuery({
    queryKey: ['vsl_entries', selectedPeriodId, 'closing'],
    enabled: !!selectedPeriodId,
    queryFn: async () => {
      const { data } = await db.from('vsl_entries').select('id, tipo, editor_ids').eq('period_id', selectedPeriodId);
      return data ?? [];
    },
  });

  const { data: vslEvals = [] } = useQuery({
    queryKey: ['vsl_editor_evaluations', selectedPeriodId, 'closing'],
    enabled: !!selectedPeriodId,
    queryFn: async () => {
      const { data: entries } = await db.from('vsl_entries').select('id').eq('period_id', selectedPeriodId);
      if (!entries?.length) return [];
      const { data } = await db.from('vsl_editor_evaluations').select('*').in('vsl_entry_id', entries.map(e => e.id));
      return data ?? [];
    },
  });

  const { data: qualEntries = [] } = useQuery({
    queryKey: ['qualidade_levas', selectedPeriodId, 'closing'],
    enabled: !!selectedPeriodId,
    queryFn: async () => { const { data } = await db.from('qualidade_levas').select('*').eq('period_id', selectedPeriodId); return (data ?? []) as QualEntry[]; },
  });

  const { data: valEntries = [] } = useQuery({
    queryKey: ['validations', selectedPeriodId, 'closing'],
    enabled: !!selectedPeriodId,
    queryFn: async () => { const { data } = await db.from('validations').select('*').eq('period_id', selectedPeriodId); return (data ?? []) as ValEntry[]; },
  });

  const { data: adjEntries = [] } = useQuery({
    queryKey: ['manual_adjustments', selectedPeriodId],
    enabled: !!selectedPeriodId,
    queryFn: async () => { const { data } = await db.from('manual_adjustments').select('*').eq('period_id', selectedPeriodId); return (data ?? []) as ManualAdj[]; },
  });

  const closings: EditorClosing[] = editors.map(ed => {
    const totalAdsValor = adEntries.filter(a => a.editor_id === ed.id).reduce((s, a) => s + (Number((a as any).valor) || 0), 0);
    const adsBonus = calcAdsValue(totalAdsValor);

    // VSL/Lead/ML: match via editor_ids, use eval when available, fallback otherwise
    const myVslEntries = vslEntries.filter((v: any) => {
      const eids = v.editor_ids ?? [];
      return eids.some((eid: string) => isEditorMatch(eid, ed));
    });
    let vslBonus = 0, leadBonus = 0, mlBonus = 0;
    myVslEntries.forEach((v: any) => {
      const evalRecord = vslEvals.find((ev: any) => ev.vsl_entry_id === v.id && ev.editor_id === ed.id);
      const value = evalRecord ? Number(evalRecord.valor_calculado) : (FALLBACK_RATES[v.tipo] ?? 0);
      if (['VSL', 'Troca', 'Upsell'].includes(v.tipo)) vslBonus += value;
      else if (v.tipo === 'Lead') leadBonus += value;
      else if (v.tipo === 'ML') mlBonus += value;
    });

    const myQual = qualEntries.find(q => q.editor_id === ed.id);
    const qualBonus = myQual ? Number(myQual.valor_bonus) : 0;
    const valTotal = valEntries.filter(v => v.editor_id === ed.id).reduce((s, v) => s + Number(v.valor_total), 0);
    const adjTotal = adjEntries.filter(a => a.editor_id === ed.id).reduce((s, a) => s + (Number(a.valor_ajustado) - Number(a.valor_original)), 0);
    const salario = Number(ed.salario_fixo);
    const total = salario + adsBonus + qualBonus + vslBonus + leadBonus + mlBonus + valTotal + adjTotal;
    return { editor: ed, salario, ads: adsBonus, qualidade: qualBonus, vsl: vslBonus, lead: leadBonus, ml: mlBonus, validacoes: valTotal, ajuste: adjTotal, total };
  });

  const grandTotal = closings.reduce((s, c) => s + c.total, 0);

  const addAdjustment = async () => {
    if (!adjEditor || !adjJust.trim()) { toast.error('Selecione editor e preencha a justificativa.'); return; }
    if (!selectedPeriodId) { toast.error('Nenhum período selecionado.'); return; }
    setSaving(true);
    try {
      const current = closings.find(c => c.editor.id === adjEditor);
      const { error } = await db.from('manual_adjustments').insert({
        period_id: selectedPeriodId, editor_id: adjEditor,
        valor_original: current?.total ?? 0, valor_ajustado: (current?.total ?? 0) + adjValor, justificativa: adjJust,
      });
      if (error) throw error;
      toast.success('Ajuste registrado!');
      qc.invalidateQueries({ queryKey: ['manual_adjustments'] });
      setAdjValor(0); setAdjJust(''); setAdjEditor('');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro.');
    }
    setSaving(false);
  };

  const deleteAdjustment = async (id: string) => {
    const { error } = await db.from('manual_adjustments').delete().eq('id', id);
    if (error) { toast.error('Erro: ' + error.message); return; }
    toast.success('Ajuste excluído!');
    qc.invalidateQueries({ queryKey: ['manual_adjustments'] });
  };

  const exportText = () => {
    const lines = [
      `=== FECHAMENTO MENSAL — ${selectedPeriod ? formatPeriodLabel(selectedPeriod) : ''} ===`, '',
      ...closings.map(c => [
        `${c.editor.nome} (${c.editor.cargo})`,
        `  Salário Fixo:     ${formatCurrency(c.salario)}`,
        `  Var01 ADs:        ${formatCurrency(c.ads)}`,
        `  Var02 Qualidade:  ${formatCurrency(c.qualidade)}`,
        `  VSL KPI:          ${formatCurrency(c.vsl)}`,
        `  Lead KPI:         ${formatCurrency(c.lead)}`,
        `  ML KPI:           ${formatCurrency(c.ml)}`,
        `  Validações:       ${formatCurrency(c.validacoes)}`,
        `  Ajuste Manual:    ${formatCurrency(c.ajuste)}`,
        `  ─────────────────────────────────`,
        `  TOTAL:            ${formatCurrency(c.total)}`, '',
      ].join('\n')),
      `TOTAL GERAL: ${formatCurrency(grandTotal)}`,
    ].join('\n');
    navigator.clipboard.writeText(lines);
    toast.success('Copiado para a área de transferência!');
  };

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <FileText className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} /> Fechamento Mensal
            </h1>
          </div>
          {periods.length > 0 && (
            <Select value={selectedPeriodId} onValueChange={setSelectedPeriodId}>
              <SelectTrigger className="bg-input border-border w-52">
                <SelectValue placeholder="Selecione período" />
              </SelectTrigger>
              <SelectContent>
                {periods.map(p => (
                  <SelectItem key={p.id} value={p.id}>
                    {formatPeriodLabel(p)} {p.status === 'open' ? '(Aberto)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <Button onClick={exportText} variant="outline" className="gap-2"><Download className="w-4 h-4" /> Exportar (Copiar)</Button>
      </div>

      {!selectedPeriodId && (
        <div className="nitro-card p-4 border-warning/30 bg-warning/5 flex items-center gap-3 text-sm">
          <AlertCircle className="w-4 h-4 text-warning" /> Crie um período no Dashboard.
        </div>
      )}

      {/* Global Summary Blocks */}
      {(() => {
        const totalSalarios = closings.reduce((s, c) => s + c.salario, 0);
        const totalBonificacoes = closings.reduce((s, c) => s + c.ads + c.qualidade + c.vsl + c.lead + c.ml + c.validacoes + c.ajuste, 0);
        const custoTotal = totalSalarios + totalBonificacoes;
        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="nitro-card p-5 border border-border/50">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Folha Salarial</p>
              <p className="text-2xl font-black mono mt-1">{formatCurrency(totalSalarios)}</p>
              <p className="text-xs text-muted-foreground mt-1">{editors.length} editores</p>
            </div>
            <div className="nitro-card p-5 border border-border/50">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Bonificações</p>
              <p className="text-2xl font-black mono mt-1" style={{ color: 'hsl(142 71% 45%)' }}>{formatCurrency(totalBonificacoes)}</p>
            </div>
            <div className="nitro-card p-5 border border-border/50">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Custo Total do Período</p>
              <p className="text-2xl font-black mono mt-1" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(custoTotal)}</p>
            </div>
          </div>
        );
      })()}

      {/* Grand Total */}
      <div className="nitro-card p-6 border" style={{ borderColor: 'hsl(var(--electric-blue) / 0.3)', background: 'hsl(var(--electric-blue) / 0.05)' }}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Geral do Período</p>
            <p className="text-4xl font-black mono mt-1" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(grandTotal)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Editores</p>
            <p className="text-2xl font-bold">{editors.length}</p>
          </div>
        </div>
      </div>

      {/* Per-editor cards */}
      <div className="space-y-3">
        {closings.map(c => {
          const bonusTotal = c.ads + c.qualidade + c.vsl + c.lead + c.ml + c.validacoes + c.ajuste;
          const bonusItems = [
            { label: 'ADs (Var 01)', value: c.ads, color: 'hsl(217 91% 60%)' },
            { label: 'Qualidade Levas (Var 02)', value: c.qualidade, color: 'hsl(199 89% 48%)' },
            { label: 'VSL KPI', value: c.vsl, color: 'hsl(217 91% 60%)' },
            { label: 'Lead KPI', value: c.lead, color: 'hsl(142 71% 45%)' },
            { label: 'ML KPI', value: c.ml, color: 'hsl(38 92% 50%)' },
            { label: 'Validações', value: c.validacoes, color: 'hsl(280 70% 60%)' },
            { label: 'Ajuste Manual', value: c.ajuste, color: c.ajuste >= 0 ? 'hsl(142 71% 45%)' : 'hsl(0 72% 51%)' },
          ];

          return (
            <div key={c.editor.id} className="nitro-card overflow-hidden">
              <button onClick={() => setExpanded(expanded === c.editor.id ? null : c.editor.id)}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
                <div>
                  <p className="font-semibold text-sm">{c.editor.nome}</p>
                  <p className="text-xs text-muted-foreground">{c.editor.cargo}</p>
                </div>
                <div className="flex items-center gap-4">
                  <p className="text-lg font-black mono" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(c.total)}</p>
                  {expanded === c.editor.id ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
              </button>

              {expanded === c.editor.id && (
                <div className="border-t border-border px-6 py-5 space-y-5">
                  {/* SALÁRIO */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Salário</p>
                    <div className="p-4 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                      <div className="flex justify-between items-center">
                        <span className="text-sm">Salário Fixo</span>
                        <span className="text-lg mono font-bold">{formatCurrency(c.salario)}</span>
                      </div>
                    </div>
                  </div>

                  {/* BONIFICAÇÕES */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Bonificações</p>
                    <div className="space-y-1.5">
                      {bonusItems.map(item => (
                        <div key={item.label} className="flex justify-between items-center p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <span className="text-xs text-muted-foreground">{item.label}</span>
                          <span className="mono font-semibold text-sm" style={{ color: item.value !== 0 ? item.color : 'hsl(var(--muted-foreground))' }}>
                            {item.value !== 0 && item.label === 'Ajuste Manual' && item.value > 0 ? '+' : ''}
                            {formatCurrency(item.value)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between items-center p-3 rounded-lg border border-border/50" style={{ background: 'hsl(var(--navy-700))' }}>
                        <span className="text-xs font-semibold">Subtotal Bonificações</span>
                        <span className="mono font-bold text-sm" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(bonusTotal)}</span>
                      </div>
                    </div>
                  </div>

                  {/* TOTAL GERAL */}
                  <div className="p-4 rounded-lg border-2" style={{ borderColor: 'hsl(var(--electric-blue) / 0.4)', background: 'hsl(var(--electric-blue) / 0.05)' }}>
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-sm">TOTAL GERAL</span>
                      <span className="text-xl mono font-black" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(c.total)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Manual Adjustments — only for open periods */}
      {isOpenPeriod && (
        <div className="nitro-card p-6 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2"><Plus className="w-4 h-4" /> Ajuste Manual</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Editor</Label>
              <Select value={adjEditor} onValueChange={setAdjEditor}>
                <SelectTrigger className="bg-input border-border"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{editors.map(ed => <SelectItem key={ed.id} value={ed.id}>{ed.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Valor (+/-)</Label>
              <Input type="number" value={adjValor} onChange={e => setAdjValor(parseFloat(e.target.value) || 0)}
                className="bg-input border-border font-mono" placeholder="ex: -100 ou 200" />
            </div>
            <div className="space-y-1.5 md:col-span-3">
              <Label>Justificativa <span className="text-destructive">*</span></Label>
              <Textarea value={adjJust} onChange={e => setAdjJust(e.target.value)}
                placeholder="Obrigatório: descreva o motivo do ajuste..." className="bg-input border-border resize-none h-20" required />
            </div>
          </div>
          <Button onClick={addAdjustment} disabled={saving}
            style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
            {saving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
            Registrar Ajuste
          </Button>

          {adjEntries.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Histórico de Ajustes</p>
              {adjEntries.map(a => {
                const ed = editors.find(e => e.id === a.editor_id);
                const diff = Number(a.valor_ajustado) - Number(a.valor_original);
                return (
                  <div key={a.id} className="flex items-center justify-between p-3 rounded-lg text-xs" style={{ background: 'hsl(var(--navy-600))' }}>
                    <div>
                      <span className="font-semibold">{ed?.nome}</span>
                      <span className="text-muted-foreground ml-2">— {a.justificativa}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="mono font-bold" style={{ color: diff >= 0 ? 'hsl(142 71% 45%)' : 'hsl(0 72% 51%)' }}>
                        {diff >= 0 ? '+' : ''}{formatCurrency(diff)}
                      </span>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button className="text-muted-foreground hover:text-destructive transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                            <AlertDialogDescription>Este ajuste será excluído permanentemente.</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deleteAdjustment(a.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Show adjustments history (read-only) for closed periods */}
      {!isOpenPeriod && adjEntries.length > 0 && (
        <div className="nitro-card p-6">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Histórico de Ajustes</p>
          <div className="space-y-2">
            {adjEntries.map(a => {
              const ed = editors.find(e => e.id === a.editor_id);
              const diff = Number(a.valor_ajustado) - Number(a.valor_original);
              return (
                <div key={a.id} className="flex items-center justify-between p-3 rounded-lg text-xs" style={{ background: 'hsl(var(--navy-600))' }}>
                  <div>
                    <span className="font-semibold">{ed?.nome}</span>
                    <span className="text-muted-foreground ml-2">— {a.justificativa}</span>
                  </div>
                  <span className="mono font-bold" style={{ color: diff >= 0 ? 'hsl(142 71% 45%)' : 'hsl(0 72% 51%)' }}>
                    {diff >= 0 ? '+' : ''}{formatCurrency(diff)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
