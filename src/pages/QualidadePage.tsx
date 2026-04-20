import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useOpenPeriod, useEditors, formatPeriodLabel } from '@/hooks/useData';
import { calcLevaQualityBonus, formatCurrency, formatPercent } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertCircle, Plus, RefreshCw, Star, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Tables } from '@/integrations/supabase/types';

type QualidadeLeva = Tables<'qualidade_levas'>;

const FORMATOS = ['FB', 'YT', 'TK', 'Taboola'] as const;
const MAX_LEVAS = 30;

interface LevaItem {
  projeto: string;
  formato: string;
  numero_leva: number;
  nota: number;
}

export default function QualidadePage() {
  const qc = useQueryClient();
  const { data: openPeriod } = useOpenPeriod();
  const { data: editors = [] } = useEditors();

  const [selectedEditor, setSelectedEditor] = useState('');
  const [levas, setLevas] = useState<LevaItem[]>([{ projeto: '', formato: 'FB', numero_leva: 1, nota: 5 }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const { data: records = [], isLoading } = useQuery({
    queryKey: ['qualidade_levas', openPeriod?.id],
    enabled: !!openPeriod?.id,
    queryFn: async () => {
      const { data, error } = await db.from('qualidade_levas').select('*').eq('period_id', openPeriod!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data as QualidadeLeva[];
    },
  });

  const totalPts = levas.reduce((s, l) => s + l.nota, 0);
  const maxPts = levas.length * 5;
  const pct = maxPts > 0 ? (totalPts / maxPts) * 100 : 0;
  const bonus = calcLevaQualityBonus(pct);

  const addLeva = () => {
    if (levas.length >= MAX_LEVAS) { toast.error(`Máximo de ${MAX_LEVAS} levas.`); return; }
    setLevas(l => [...l, { projeto: '', formato: 'FB', numero_leva: l.length + 1, nota: 5 }]);
  };

  const removeLeva = (i: number) => setLevas(l => l.filter((_, idx) => idx !== i));

  const updateLeva = (i: number, field: keyof LevaItem, value: string | number) =>
    setLevas(l => l.map((item, idx) => idx === i ? { ...item, [field]: value } : item));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!openPeriod) { setError('Nenhum período aberto.'); return; }
    if (!selectedEditor) { setError('Selecione um editor.'); return; }
    if (levas.some(l => !l.projeto.trim())) { setError('Preencha o projeto de todas as levas.'); return; }
    setSaving(true);
    try {
      const { error } = await db.from('qualidade_levas').upsert({
        period_id: openPeriod.id, editor_id: selectedEditor,
        levas: levas as unknown as never, total_pontos: totalPts,
        pontos_maximos: maxPts, percentual: pct, valor_bonus: bonus,
      }, { onConflict: 'period_id,editor_id' });
      if (error) throw error;
      toast.success('Qualidade de Levas salva!');
      qc.invalidateQueries({ queryKey: ['qualidade_levas'] });
      setLevas([{ projeto: '', formato: 'FB', numero_leva: 1, nota: 5 }]);
      setSelectedEditor('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    }
    setSaving(false);
  };

  const deleteRecord = async (id: string) => {
    const { error } = await db.from('qualidade_levas').delete().eq('id', id);
    if (error) { toast.error('Erro: ' + error.message); return; }
    toast.success('Registro excluído!');
    qc.invalidateQueries({ queryKey: ['qualidade_levas'] });
  };

  const getBonusColor = (pct: number) => {
    if (pct >= 80) return 'hsl(142 71% 45%)';
    if (pct >= 60) return 'hsl(38 92% 50%)';
    if (pct >= 40) return 'hsl(217 91% 60%)';
    return 'hsl(0 72% 51%)';
  };

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Star className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} /> Qualidade de Levas (Var. 02)
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {openPeriod ? `Período: ${formatPeriodLabel(openPeriod)}` : 'Nenhum período aberto'}
        </p>
      </div>

      {!openPeriod && (
        <div className="nitro-card p-4 border-warning/30 bg-warning/5 flex items-center gap-3 text-sm">
          <AlertCircle className="w-4 h-4 text-warning" /> Crie um período no Dashboard antes.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 nitro-card p-6 space-y-5">
          <h2 className="text-sm font-semibold">Registrar Levas por Editor</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Editor</Label>
              <Select value={selectedEditor} onValueChange={setSelectedEditor}>
                <SelectTrigger className="bg-input border-border"><SelectValue placeholder="Selecione o editor" /></SelectTrigger>
                <SelectContent>{editors.map(ed => <SelectItem key={ed.id} value={ed.id}>{ed.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Levas <span className="text-muted-foreground text-xs ml-1">({levas.length}/{MAX_LEVAS})</span></Label>
                <Button type="button" variant="outline" size="sm" onClick={addLeva} disabled={levas.length >= MAX_LEVAS}>
                  <Plus className="w-3 h-3 mr-1" /> Adicionar Leva
                </Button>
              </div>

              {levas.map((leva, i) => (
                <div key={i} className="p-3 rounded-lg border border-border space-y-3" style={{ background: 'hsl(var(--navy-600))' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Leva #{i + 1}</span>
                    {levas.length > 1 && (
                      <button type="button" onClick={() => removeLeva(i)} className="text-muted-foreground hover:text-destructive transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Projeto</Label>
                      <Input value={leva.projeto} onChange={e => updateLeva(i, 'projeto', e.target.value)}
                        placeholder="Nome do projeto" className="bg-input border-border text-sm h-8" required />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Número da Leva</Label>
                      <Input type="number" step="0.1" value={leva.numero_leva}
                        onChange={e => updateLeva(i, 'numero_leva', parseFloat(e.target.value) || 1)}
                        className="bg-input border-border text-sm h-8 font-mono" required />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Formato</Label>
                      <Select value={leva.formato} onValueChange={v => updateLeva(i, 'formato', v)}>
                        <SelectTrigger className="bg-input border-border h-8 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>{FORMATOS.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Nota</Label>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map(n => (
                          <button key={n} type="button" onClick={() => updateLeva(i, 'nota', n)}
                            className="flex-1 h-8 rounded-md text-xs font-bold transition-all"
                            style={leva.nota >= n
                              ? { background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }
                              : { background: 'hsl(var(--navy-500))', color: 'hsl(var(--muted-foreground))' }}>
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive p-3 rounded-md bg-destructive/10">
                <AlertCircle className="w-4 h-4" /> {error}
              </div>
            )}

            <Button type="submit" disabled={saving || !openPeriod}
              style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
              {saving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
              Salvar Qualidade
            </Button>
          </form>
        </div>

        <div className="space-y-4">
          <div className="nitro-card p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Cálculo em Tempo Real</p>
            <div className="space-y-2 mb-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Pontos</span>
                <span className="mono font-semibold">{totalPts}/{maxPts}</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: 'hsl(var(--navy-500))' }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: getBonusColor(pct) }} />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{formatPercent(pct)}</span>
                <span>{levas.length} leva(s)</span>
              </div>
            </div>
            <div className="text-3xl font-black mono" style={{ color: getBonusColor(pct) }}>{formatCurrency(bonus)}</div>
          </div>

          <div className="nitro-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Tabela Var. 02</p>
            <div className="space-y-1.5 text-xs">
              {[
                { range: '80-100%', value: 600 }, { range: '70-79%', value: 500 }, { range: '60-69%', value: 400 },
                { range: '50-59%', value: 250 }, { range: '40-49%', value: 100 }, { range: '30-39%', value: 50 }, { range: '0-29%', value: 0 },
              ].map(row => {
                const active = bonus === row.value && row.value > 0 || (bonus === 0 && row.value === 0 && pct < 30);
                return (
                  <div key={row.range} className={`flex justify-between p-2 rounded ${active ? 'font-semibold' : 'text-muted-foreground'}`}
                    style={active ? { background: `${getBonusColor(pct)}22`, color: getBonusColor(pct) } : {}}>
                    <span>{row.range}</span>
                    <span className="mono">{formatCurrency(row.value)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Records */}
      <div className="nitro-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold">Registros do Período</h2>
          <span className="text-xs text-muted-foreground">{records.length} editores</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border" style={{ background: 'hsl(var(--navy-600))' }}>
                {['', 'Editor', 'Levas', 'Pontos', 'Máximo', 'Precisão', 'Bônus', ''].map((h, i) => (
                  <th key={i} className="px-4 py-3 text-left font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Carregando...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Nenhum registro ainda.</td></tr>
              ) : (
                records.map(r => {
                  const ed = editors.find(e => e.id === r.editor_id);
                  const color = getBonusColor(Number(r.percentual));
                  const levasList = (Array.isArray(r.levas) ? r.levas : (typeof r.levas === 'string' ? JSON.parse(r.levas) : [])) as LevaItem[];
                  const isExpanded = expandedRow === r.id;

                  return (
                    <>
                      <tr key={r.id} className="border-b border-border/50 table-row-hover">
                        <td className="px-4 py-3">
                          <button onClick={() => setExpandedRow(isExpanded ? null : r.id)}
                            className="text-muted-foreground hover:text-foreground transition-colors">
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className="px-4 py-3 font-medium">{ed?.nome ?? '-'}</td>
                        <td className="px-4 py-3 text-muted-foreground">{levasList.length}</td>
                        <td className="px-4 py-3 mono">{r.total_pontos}</td>
                        <td className="px-4 py-3 mono text-muted-foreground">{r.pontos_maximos}</td>
                        <td className="px-4 py-3">
                          <span className="mono font-semibold" style={{ color }}>{formatPercent(Number(r.percentual))}</span>
                        </td>
                        <td className="px-4 py-3 mono font-bold" style={{ color }}>{formatCurrency(Number(r.valor_bonus))}</td>
                        <td className="px-4 py-3">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <button className="text-muted-foreground hover:text-destructive transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                                <AlertDialogDescription>Este registro de qualidade será excluído permanentemente.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteRecord(r.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </td>
                      </tr>
                      {isExpanded && levasList.length > 0 && (
                        <tr key={`${r.id}-detail`}>
                          <td colSpan={8} className="px-8 py-3" style={{ background: 'hsl(var(--navy-700))' }}>
                            <table className="w-full text-xs">
                              <thead>
                                <tr>
                                  {['Projeto', 'Formato', 'Nº Leva', 'Nota'].map(h => (
                                    <th key={h} className="px-3 py-1.5 text-left font-semibold text-muted-foreground">{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {levasList.map((l, li) => (
                                  <tr key={li} className="border-t border-border/30">
                                    <td className="px-3 py-1.5">{l.projeto}</td>
                                    <td className="px-3 py-1.5 mono">{l.formato}</td>
                                    <td className="px-3 py-1.5 mono">{l.numero_leva}</td>
                                    <td className="px-3 py-1.5">
                                      <span className="mono font-bold" style={{ color: l.nota >= 4 ? 'hsl(142 71% 45%)' : l.nota >= 3 ? 'hsl(38 92% 50%)' : 'hsl(0 72% 51%)' }}>
                                        {l.nota}/5
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
