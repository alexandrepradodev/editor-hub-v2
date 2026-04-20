import { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useOpenPeriod, useEditors, usePeriods, formatPeriodLabel } from '@/hooks/useData';
import { formatCurrency, formatUSD, getCriativoRate, getLeadMlRate, MONTH_NAMES } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertCircle, Plus, RefreshCw, CheckSquare, Trash2, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Tables } from '@/integrations/supabase/types';

type Validation = Tables<'validations'>;
type Editor = Tables<'editors'>;

const VSL_SQUAD_RATE = 2000;
const TROCA_SQUAD_RATE = 1500;

type ValidacaoTipo = 'criativo' | 'lead_ml' | 'vsl_squad' | 'troca_squad';

const TIPO_LABELS: Record<ValidacaoTipo, string> = {
  criativo: 'Criativo',
  lead_ml: 'Lead / ML',
  vsl_squad: 'VSL Squad',
  troca_squad: 'Troca de Produto Squad',
};

function getRateForEditor(tipo: ValidacaoTipo, editor: Editor | undefined): number {
  if (!editor) return 0;
  if (tipo === 'vsl_squad') return VSL_SQUAD_RATE;
  if (tipo === 'troca_squad') return TROCA_SQUAD_RATE;
  if (tipo === 'criativo') return getCriativoRate(editor.cargo);
  if (tipo === 'lead_ml') return getLeadMlRate(editor.cargo);
  return 0;
}

export default function ValidacoesPage() {
  const qc = useQueryClient();
  const { data: openPeriod } = useOpenPeriod();
  const { data: editors = [] } = useEditors();
  const { data: periods = [] } = usePeriods();

  const [tipo, setTipo] = useState<ValidacaoTipo>('criativo');
  const [editorId, setEditorId] = useState('');
  const [squadEditorIds, setSquadEditorIds] = useState<string[]>([]);
  const [material, setMaterial] = useState('');
  const [investimento, setInvestimento] = useState(0);
  const [roas, setRoas] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [expandedEditor, setExpandedEditor] = useState<string | null>(null);
  const [dupWarnings, setDupWarnings] = useState<string[]>([]);

  const isSquad = tipo === 'vsl_squad' || tipo === 'troca_squad';
  const selectedEditor = editors.find(e => e.id === editorId);
  const squadRate = tipo === 'vsl_squad' ? VSL_SQUAD_RATE : TROCA_SQUAD_RATE;

  // For non-squad: rate per editor cargo
  const rate = isSquad ? 0 : getRateForEditor(tipo, selectedEditor);
  // For squad: total / num editors
  const squadPerEditor = isSquad && squadEditorIds.length > 0 ? squadRate / squadEditorIds.length : 0;
  const preview = isSquad ? squadRate : rate;

  const { data: records = [], isLoading } = useQuery({
    queryKey: ['validations', openPeriod?.id],
    enabled: !!openPeriod?.id,
    queryFn: async () => {
      const { data, error } = await db.from('validations').select('*').eq('period_id', openPeriod!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data as Validation[];
    },
  });

  // Duplicate check with debounce
  const checkDuplicates = useCallback(async () => {
    if (!material.trim()) { setDupWarnings([]); return; }
    const editorIdsToCheck = isSquad ? squadEditorIds : (editorId ? [editorId] : []);
    if (editorIdsToCheck.length === 0) { setDupWarnings([]); return; }

    const warnings: string[] = [];
    for (const eid of editorIdsToCheck) {
      const { data } = await db.from('validations').select('period_id').ilike('material', material.trim()).eq('editor_id', eid);
      if (data && data.length > 0) {
        const edName = editors.find(e => e.id === eid)?.nome ?? '?';
        const periodIds = [...new Set(data.map(d => d.period_id))];
        const periodLabels = periodIds.map(pid => {
          const p = periods.find(pp => pp.id === pid);
          return p ? `${MONTH_NAMES[p.mes - 1]}/${p.ano}` : '?';
        });
        warnings.push(`Esta nomenclatura já foi validada para ${edName} em ${periodLabels.join(', ')}. Validações não são pagas duas vezes. Confirme antes de registrar.`);
      }
    }
    setDupWarnings(warnings);
  }, [material, editorId, squadEditorIds, isSquad, editors, periods]);

  useEffect(() => {
    const timer = setTimeout(checkDuplicates, 300);
    return () => clearTimeout(timer);
  }, [checkDuplicates]);

  const toggleSquadEditor = (id: string) => {
    setSquadEditorIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!openPeriod) { setError('Nenhum período aberto.'); return; }
    if (!material.trim()) { setError('Informe a nomenclatura.'); return; }

    if (isSquad) {
      if (squadEditorIds.length === 0) { setError('Selecione ao menos um editor para o squad.'); return; }
      setSaving(true);
      try {
        const perEditor = squadRate / squadEditorIds.length;
        const inserts = squadEditorIds.map(eid => ({
          period_id: openPeriod.id, editor_id: eid, tipo, material, quantidade: 1,
          valor_total: perEditor, investimento, roas,
        }));
        const { error } = await db.from('validations').insert(inserts);
        if (error) throw error;
        toast.success(`Validação registrada para ${squadEditorIds.length} editor(es)!`);
        qc.invalidateQueries({ queryKey: ['validations'] });
        setMaterial(''); setSquadEditorIds([]); setInvestimento(0); setRoas(0);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erro ao salvar.');
      }
      setSaving(false);
    } else {
      if (!editorId) { setError('Selecione um editor.'); return; }
      setSaving(true);
      try {
        if (tipo === 'lead_ml') {
          const { data: existing } = await db.from('validations')
            .select('id')
            .eq('period_id', openPeriod.id)
            .eq('editor_id', editorId)
            .eq('material', material.trim())
            .limit(1);
          if (existing && existing.length > 0) {
            toast.error('Esta nomenclatura já foi validada para este editor neste período.');
            setSaving(false);
            return;
          }
        }
        const { error } = await db.from('validations').insert({
          period_id: openPeriod.id, editor_id: editorId, tipo, material, quantidade: 1,
          valor_total: rate, investimento, roas,
        });
        if (error) throw error;
        toast.success('Validação registrada!');
        qc.invalidateQueries({ queryKey: ['validations'] });
        setMaterial(''); setInvestimento(0); setRoas(0);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erro ao salvar.');
      }
      setSaving(false);
    }
  };

  const deleteRecord = async (id: string) => {
    const { error } = await db.from('validations').delete().eq('id', id);
    if (error) { toast.error('Erro: ' + error.message); return; }
    toast.success('Validação excluída!');
    qc.invalidateQueries({ queryKey: ['validations'] });
  };

  // Editor history grouped
  const editorHistory = editors.map(ed => {
    const recs = records.filter(r => r.editor_id === ed.id);
    const total = recs.reduce((s, r) => s + Number(r.valor_total), 0);
    return { editor: ed, records: recs, total };
  }).filter(x => x.records.length > 0);

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <CheckSquare className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} /> Validações
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {openPeriod ? `Período: ${formatPeriodLabel(openPeriod)}` : 'Nenhum período aberto'}
        </p>
      </div>

      {!openPeriod && (
        <div className="nitro-card p-4 border-warning/30 bg-warning/5 flex items-center gap-3 text-sm">
          <AlertCircle className="w-4 h-4 text-warning" /> Crie um período no Dashboard.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 nitro-card p-6 space-y-4">
          <h2 className="text-sm font-semibold">Nova Validação</h2>

          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(TIPO_LABELS) as ValidacaoTipo[]).map(t => (
              <button key={t} type="button" onClick={() => { setTipo(t); setSquadEditorIds([]); }}
                className="p-3 rounded-lg border text-left transition-all"
                style={tipo === t
                  ? { borderColor: 'hsl(var(--electric-blue))', background: 'hsl(var(--electric-blue) / 0.1)' }
                  : { borderColor: 'hsl(var(--border))', background: 'hsl(var(--navy-600))' }}>
                <div className="font-semibold text-xs" style={tipo === t ? { color: 'hsl(var(--electric-blue))' } : {}}>
                  {TIPO_LABELS[t]}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {t === 'criativo' && 'Por cargo do editor / criativo'}
                  {t === 'lead_ml' && 'Por cargo do editor / lead-ml'}
                  {t === 'vsl_squad' && `R$${VSL_SQUAD_RATE.toLocaleString('pt-BR')} total para o squad`}
                  {t === 'troca_squad' && `R$${TROCA_SQUAD_RATE.toLocaleString('pt-BR')} total para o squad`}
                </div>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSquad ? (
              <div className="space-y-2">
                <Label>Editores do Squad <span className="text-destructive">*</span></Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-lg border border-border bg-input">
                  {editors.map(ed => (
                    <label key={ed.id} className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity">
                      <Checkbox checked={squadEditorIds.includes(ed.id)} onCheckedChange={() => toggleSquadEditor(ed.id)} />
                      <span className="text-sm">{ed.nome}</span>
                    </label>
                  ))}
                </div>
                {squadEditorIds.length > 0 && (
                  <p className="text-xs font-semibold" style={{ color: 'hsl(var(--electric-blue))' }}>
                    {formatCurrency(squadRate)} ÷ {squadEditorIds.length} editores = {formatCurrency(squadPerEditor)} cada
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Editor</Label>
                <Select value={editorId} onValueChange={setEditorId}>
                  <SelectTrigger className="bg-input border-border"><SelectValue placeholder="Selecione o editor" /></SelectTrigger>
                  <SelectContent>
                    {editors.map(ed => (
                      <SelectItem key={ed.id} value={ed.id}>
                        {ed.nome} <span className="text-muted-foreground text-xs ml-1">({ed.cargo})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedEditor && (
                  <p className="text-xs text-muted-foreground">
                    Cargo: <strong>{selectedEditor.cargo}</strong> → Taxa: <strong style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(rate)}</strong>
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Nomenclatura</Label>
              <Input value={material} onChange={e => setMaterial(e.target.value)}
                placeholder="Descrição do material validado" className="bg-input border-border" required />
            </div>

            {dupWarnings.length > 0 && (
              <div className="space-y-2">
                {dupWarnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm p-3 rounded-lg border"
                    style={{ background: 'hsl(38 92% 50% / 0.1)', borderColor: 'hsl(38 92% 50% / 0.3)', color: 'hsl(38 92% 50%)' }}>
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Investimento (US$)</Label>
                <Input type="number" step="0.01" min={0} value={investimento}
                  onChange={e => setInvestimento(parseFloat(e.target.value) || 0)}
                  className="bg-input border-border font-mono" required />
              </div>
              <div className="space-y-1.5">
                <Label>ROAS</Label>
                <Input type="number" step="0.01" min={0} value={roas}
                  onChange={e => setRoas(parseFloat(e.target.value) || 0)}
                  className="bg-input border-border font-mono" required />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive p-3 rounded-md bg-destructive/10">
                <AlertCircle className="w-4 h-4" /> {error}
              </div>
            )}

            <Button type="submit" disabled={saving || !openPeriod}
              style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
              {saving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
              Registrar Validação
            </Button>
          </form>
        </div>

        <div className="nitro-card p-5">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Valor a Pagar</p>
          <div className="text-3xl font-black mono mb-2" style={{ color: 'hsl(var(--electric-blue))' }}>
            {formatCurrency(preview)}
          </div>
          <p className="text-xs text-muted-foreground">
            {isSquad ? `Total para o squad (${squadEditorIds.length || '?'} editores)` : `1× ${formatCurrency(rate)}`}
          </p>
          {selectedEditor && !isSquad && (
            <div className="mt-4 pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground mb-2">Tabela por cargo:</p>
              <div className="space-y-1 text-xs">
                {(tipo === 'lead_ml' ? ['Junior 01', 'Junior 02', 'Pleno 01', 'Pleno 02', 'Pleno 03', 'Senior 01', 'Senior 02'] : ['Pleno 01', 'Pleno 02', 'Pleno 03', 'Senior 01', 'Senior 02']).map(c => {
                  const r = tipo === 'criativo' ? getCriativoRate(c) : getLeadMlRate(c);
                  const isActive = selectedEditor.cargo === c;
                  return (
                    <div key={c} className="flex justify-between"
                      style={isActive ? { color: 'hsl(var(--electric-blue))', fontWeight: 700 } : { color: 'hsl(var(--muted-foreground))' }}>
                      <span>{c}</span>
                      <span className="mono">{formatCurrency(r)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History Table */}
      <div className="nitro-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold">Registros do Período</h2>
          <span className="text-xs text-muted-foreground">{records.length} validações</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border" style={{ background: 'hsl(var(--navy-600))' }}>
                {['Editor', 'Cargo', 'Tipo', 'Nomenclatura', 'Investimento', 'ROAS', 'Valor Total', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Carregando...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Nenhuma validação ainda.</td></tr>
              ) : (
                records.map(r => {
                  const ed = editors.find(e => e.id === r.editor_id);
                  const tipoLabel = TIPO_LABELS[r.tipo as ValidacaoTipo] ?? r.tipo;
                  return (
                    <tr key={r.id} className="border-b border-border/50 table-row-hover">
                      <td className="px-4 py-3 font-medium">{ed?.nome ?? '-'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{ed?.cargo ?? '-'}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-xs"
                          style={{ background: 'hsl(var(--electric-blue) / 0.15)', color: 'hsl(var(--electric-blue))' }}>
                          {tipoLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">{r.material}</td>
                      <td className="px-4 py-3 mono">{formatUSD(Number((r as any).investimento ?? 0))}</td>
                      <td className="px-4 py-3 mono">{Number((r as any).roas ?? 0).toFixed(2)}</td>
                      <td className="px-4 py-3 mono font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>
                        {formatCurrency(Number(r.valor_total))}
                      </td>
                      <td className="px-4 py-3">
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button className="text-muted-foreground hover:text-destructive transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                              <AlertDialogDescription>Esta validação será excluída permanentemente.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteRecord(r.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Editor History Panel */}
      {editorHistory.length > 0 && (
        <div className="nitro-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-sm font-semibold">Resumo por Editor</h2>
          </div>
          <div className="divide-y divide-border/50">
            {editorHistory.map(({ editor, records: recs, total }) => {
              const isExp = expandedEditor === editor.id;
              return (
                <div key={editor.id}>
                  <button onClick={() => setExpandedEditor(isExp ? null : editor.id)}
                    className="w-full px-6 py-3 flex items-center justify-between hover:bg-muted/30 transition-colors text-sm">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{editor.nome}</span>
                      <span className="text-xs text-muted-foreground">({recs.length} validações)</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="mono font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(total)}</span>
                      {isExp ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                    </div>
                  </button>
                  {isExp && (
                    <div className="px-6 pb-4 space-y-1.5">
                      {recs.map(r => (
                        <div key={r.id} className="flex items-center justify-between text-xs p-2 rounded" style={{ background: 'hsl(var(--navy-600))' }}>
                          <div className="flex items-center gap-3">
                            <span className="px-2 py-0.5 rounded" style={{ background: 'hsl(var(--electric-blue) / 0.15)', color: 'hsl(var(--electric-blue))' }}>
                              {TIPO_LABELS[r.tipo as ValidacaoTipo] ?? r.tipo}
                            </span>
                            <span>{r.material}</span>
                            <span className="text-muted-foreground mono">Inv: {formatUSD(Number((r as any).investimento ?? 0))}</span>
                            <span className="text-muted-foreground mono">ROAS: {Number((r as any).roas ?? 0).toFixed(2)}</span>
                          </div>
                          <span className="mono font-semibold" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(Number(r.valor_total))}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
