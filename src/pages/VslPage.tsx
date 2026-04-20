import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useOpenPeriod, useEditors, formatPeriodLabel } from '@/hooks/useData';
import { calcVslKpiBonus, formatCurrency, COPY_OPTIONS } from '@/lib/calculations';
import type { EntryTipo } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AlertCircle, Plus, RefreshCw, Film, HelpCircle, ChevronDown, ChevronUp, ArrowLeft, CheckCircle2, Trash2, X, Search, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

// ── Types ─────────────────────────────────────────────────────────────────────

interface VslEntry {
  id: string;
  tipo: string;
  titulo: string;
  copy: string | null;
  data: string;
  editor_ids: string[];
  clickup_task_id: string | null;
  link_frameio: string | null;
  observacoes: string | null;
  created_at: string;
}

interface EditorEval {
  id: string;
  vsl_entry_id: string;
  editor_id: string;
  kpi_retrabalho: number;
  kpi_qualidade_retrabalho: number;
  kpi_qualidade_comunicacao: number;
  kpi_qualidade_material: number;
  kpi_qualidade_briefing: number;
  kpi_qualidade_total: number;
  kpi_prazo: number;
  total_pts: number;
  valor_calculado: number;
}

interface EvalState {
  retrabalho: number;
  q_retrabalho: number;
  q_comunicacao: number;
  q_material: number;
  q_briefing: number;
  prazo: number;
  tooltipRetrabalho: boolean;
  tooltipPrazo: boolean;
}

interface PendingEntry {
  id: string;
  tipo: EntryTipo;
  titulo: string;
  editor_ids: string[];
}

// ── Constants ──────────────────────────────────────────────────────────────────

const TIPOS: EntryTipo[] = ['VSL', 'Lead', 'ML', 'Troca', 'Upsell'];
const TIPO_COLORS: Record<string, string> = {
  VSL: 'hsl(217 91% 60%)',
  Lead: 'hsl(142 71% 45%)',
  ML: 'hsl(38 92% 50%)',
  Troca: 'hsl(280 70% 60%)',
  Upsell: 'hsl(199 89% 48%)',
};

const RETRABALHO_CRITERIA = [
  { range: '9–10', desc: 'Entrega excelente, sem retrabalho' },
  { range: '7–8', desc: 'Boa entrega, ajustes menores' },
  { range: '5–6', desc: 'Média, ajustes consideráveis mas entregou no prazo' },
  { range: '3–4', desc: 'Muitas revisões, atrasou 1 dia' },
  { range: '1–2', desc: 'Revisões excessivas, atrasou mais de 1 dia' },
  { range: '0', desc: 'Padrão inaceitável' },
];

const PRAZO_CRITERIA = [
  { range: '9–10', desc: 'Entregou antes do prazo' },
  { range: '7–8', desc: 'Entregou exatamente no prazo' },
  { range: '5–6', desc: 'Atrasou até 3 horas' },
  { range: '3–4', desc: 'Atrasou até 5 horas' },
  { range: '0–2', desc: 'Atrasou 1 dia inteiro' },
];

const defaultEvalState = (): EvalState => ({
  retrabalho: 8,
  q_retrabalho: 3,
  q_comunicacao: 2,
  q_material: 4,
  q_briefing: 1,
  prazo: 8,
  tooltipRetrabalho: false,
  tooltipPrazo: false,
});

// ── Helpers ────────────────────────────────────────────────────────────────────

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function calcTotals(ev: EvalState) {
  const qualTotal = ev.q_retrabalho + ev.q_comunicacao + ev.q_material + ev.q_briefing;
  const totalPts = ev.retrabalho + qualTotal + ev.prazo;
  return { qualTotal, totalPts };
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function CriteriaPanel({ items }: { items: { range: string; desc: string }[] }) {
  return (
    <div className="mt-2 rounded-lg border border-border p-3 space-y-1.5 text-xs"
      style={{ background: 'hsl(var(--navy-600))' }}>
      {items.map(i => (
        <div key={i.range} className="flex gap-3">
          <span className="mono font-bold text-muted-foreground w-10 shrink-0">{i.range}</span>
          <span className="text-muted-foreground">{i.desc}</span>
        </div>
      ))}
    </div>
  );
}

function NumberInput({
  value, min, max, onChange,
}: {
  value: number; min: number; max: number;
  onChange: (v: number) => void;
}) {
  return (
    <Input
      type="number"
      value={value}
      min={min}
      max={max}
      onChange={e => onChange(Number(e.target.value))}
      onBlur={e => onChange(clamp(Number(e.target.value), min, max))}
      className="bg-input border-border font-mono w-20 text-center"
    />
  );
}

interface EditorCardProps {
  editorName: string;
  editorId: string;
  tipo: EntryTipo;
  ev: EvalState;
  onChange: (patch: Partial<EvalState>) => void;
}

function EditorCard({ editorName, tipo, ev, onChange }: EditorCardProps) {
  const { qualTotal, totalPts } = calcTotals(ev);
  const bonus = calcVslKpiBonus(tipo, totalPts);
  const tipoColor = TIPO_COLORS[tipo];

  return (
    <div className="nitro-card p-5 space-y-5">
      <div className="flex items-center justify-between">
        <p className="font-bold text-sm">{editorName}</p>
        <div className="flex items-center gap-3">
          <span className="text-xs mono px-2 py-1 rounded"
            style={{ background: 'hsl(var(--navy-600))', color: 'hsl(var(--foreground))' }}>
            {totalPts}/30
          </span>
          <span className="text-sm font-bold mono" style={{ color: 'hsl(var(--electric-blue))' }}>
            {formatCurrency(bonus)}
          </span>
        </div>
      </div>

      {/* KPI 1 — RETRABALHO */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Retrabalho</span>
            <button type="button" onClick={() => onChange({ tooltipRetrabalho: !ev.tooltipRetrabalho })}
              className="text-muted-foreground hover:text-foreground transition-colors">
              {ev.tooltipRetrabalho ? <ChevronUp className="w-3.5 h-3.5" /> : <HelpCircle className="w-3.5 h-3.5" />}
            </button>
          </div>
          <NumberInput value={ev.retrabalho} min={0} max={10} onChange={v => onChange({ retrabalho: clamp(v, 0, 10) })} />
        </div>
        {ev.tooltipRetrabalho && <CriteriaPanel items={RETRABALHO_CRITERIA} />}
      </div>

      {/* KPI 2 — QUALIDADE */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Qualidade</span>
          <span className="text-xs mono font-bold" style={{ color: tipoColor }}>{qualTotal}/10</span>
        </div>
        <div className="space-y-2 pl-2 border-l-2" style={{ borderColor: `${tipoColor}44` }}>
          {([
            { label: 'Pouco retrabalho (70%+)', field: 'q_retrabalho' as const, max: 3 },
            { label: 'Comunicação clara e eficiente', field: 'q_comunicacao' as const, max: 2 },
            { label: 'Qualidade do material entregue', field: 'q_material' as const, max: 4 },
            { label: 'De acordo com o briefing', field: 'q_briefing' as const, max: 1 },
          ] as const).map(({ label, field, max }) => (
            <div key={field} className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground flex-1">{label}
                <span className="ml-1 text-muted-foreground/60">(máx {max})</span>
              </span>
              <NumberInput value={ev[field]} min={0} max={max} onChange={v => onChange({ [field]: clamp(v, 0, max) })} />
            </div>
          ))}
        </div>
      </div>

      {/* KPI 3 — PRAZO */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Prazo</span>
            <button type="button" onClick={() => onChange({ tooltipPrazo: !ev.tooltipPrazo })}
              className="text-muted-foreground hover:text-foreground transition-colors">
              {ev.tooltipPrazo ? <ChevronUp className="w-3.5 h-3.5" /> : <HelpCircle className="w-3.5 h-3.5" />}
            </button>
          </div>
          <NumberInput value={ev.prazo} min={0} max={10} onChange={v => onChange({ prazo: clamp(v, 0, 10) })} />
        </div>
        {ev.tooltipPrazo && <CriteriaPanel items={PRAZO_CRITERIA} />}
        <p className="text-xs text-muted-foreground italic">Atraso = erro do editor. Motivos externos não contam.</p>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function VslPage() {
  const qc = useQueryClient();
  const { data: openPeriod, isLoading: periodLoading } = useOpenPeriod();
  const { data: editors = [] } = useEditors();

  const [form, setForm] = useState({
    tipo: 'VSL' as EntryTipo,
    titulo: '',
    clickup_task_id: '',
    copy: '',
    data: new Date().toISOString().split('T')[0],
    link_frameio: '',
    editor_ids: [] as string[],
    observacoes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pendingEntry, setPendingEntry] = useState<PendingEntry | null>(null);
  const [evalState, setEvalState] = useState<Record<string, EvalState>>({});
  const [savingEvals, setSavingEvals] = useState(false);
  const [taskSearch, setTaskSearch] = useState('');
  const [filterEditor, setFilterEditor] = useState('all');
  const [filterTipo, setFilterTipo] = useState('all');
  const [filterCopy, setFilterCopy] = useState('all');
  const [editingRow, setEditingRow] = useState<{
    entry: VslEntry;
    eval: EditorEval | null;
    editorId: string;
    editorName: string;
    retrabalho: number;
    qualidade: number;
    prazo: number;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editingEntry, setEditingEntry] = useState<{
    entry: VslEntry;
    eval: EditorEval | null;
    tipo: EntryTipo;
    data: string;
  } | null>(null);
  const [savingEntryEdit, setSavingEntryEdit] = useState(false);
  const { data: entries = [], isLoading: entriesLoading } = useQuery({
    queryKey: ['vsl_entries', openPeriod?.id],
    enabled: !!openPeriod?.id,
    queryFn: async () => {
      const { data, error } = await db.from('vsl_entries').select('*').eq('period_id', openPeriod!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as VslEntry[];
    },
  });

  const { data: evals = [] } = useQuery({
    queryKey: ['vsl_editor_evaluations', openPeriod?.id],
    enabled: !!openPeriod?.id && entries.length > 0,
    queryFn: async () => {
      const entryIds = entries.map(e => e.id);
      const { data, error } = await db.from('vsl_editor_evaluations').select('*').in('vsl_entry_id', entryIds);
      if (error) throw error;
      return (data ?? []) as EditorEval[];
    },
  });

  const toggleEditor = (id: string) => {
    setForm(f => ({ ...f, editor_ids: f.editor_ids.includes(id) ? f.editor_ids.filter(x => x !== id) : [...f.editor_ids, id] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!openPeriod) { setError('Nenhum período aberto.'); return; }
    if (form.editor_ids.length === 0) { setError('Selecione ao menos um editor.'); return; }
    if (!form.copy) { setError('Selecione o copy responsável.'); return; }
    if (!form.clickup_task_id.trim()) { setError('Informe o ClickUp Task ID.'); return; }
    setSaving(true);
    try {
      const { data: inserted, error: insertError } = await db.from('vsl_entries').insert({
        period_id: openPeriod.id, editor_ids: form.editor_ids, tipo: form.tipo, titulo: form.titulo,
        copy: form.copy, data: form.data, clickup_task_id: form.clickup_task_id || null,
        link_frameio: form.link_frameio || null, observacoes: form.observacoes || null,
      }).select().single();
      if (insertError) throw insertError;
      const initState: Record<string, EvalState> = {};
      form.editor_ids.forEach(eid => { initState[eid] = defaultEvalState(); });
      setEvalState(initState);
      setPendingEntry({ id: inserted.id, tipo: form.tipo, titulo: form.titulo, editor_ids: form.editor_ids });
      qc.invalidateQueries({ queryKey: ['vsl_entries'] });
      toast.success('Entrada registrada! Agora avalie cada editor.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    }
    setSaving(false);
  };

  const handleSaveEvals = async () => {
    if (!pendingEntry) return;
    setSavingEvals(true);
    try {
      const rows = pendingEntry.editor_ids.map(eid => {
        const ev = evalState[eid] ?? defaultEvalState();
        const { totalPts } = calcTotals(ev);
        const bonus = calcVslKpiBonus(pendingEntry.tipo, totalPts);
        return {
          vsl_entry_id: pendingEntry.id, editor_id: eid,
          kpi_retrabalho: ev.retrabalho, kpi_qualidade_retrabalho: ev.q_retrabalho,
          kpi_qualidade_comunicacao: ev.q_comunicacao, kpi_qualidade_material: ev.q_material,
          kpi_qualidade_briefing: ev.q_briefing, kpi_prazo: ev.prazo, valor_calculado: bonus,
        };
      });
      const { error: evalError } = await db.from('vsl_editor_evaluations').insert(rows);
      if (evalError) throw evalError;
      toast.success('Avaliações salvas com sucesso!');
      qc.invalidateQueries({ queryKey: ['vsl_entries'] });
      qc.invalidateQueries({ queryKey: ['vsl_editor_evaluations'] });
      setPendingEntry(null);
      setEvalState({});
      setForm(f => ({ ...f, titulo: '', clickup_task_id: '', copy: '', link_frameio: '', editor_ids: [], observacoes: '' }));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar avaliações.');
    }
    setSavingEvals(false);
  };

  const handleCancelEvals = () => { setPendingEntry(null); setEvalState({}); };

  const updateEditorEval = (editorId: string, patch: Partial<EvalState>) => {
    setEvalState(prev => ({ ...prev, [editorId]: { ...(prev[editorId] ?? defaultEvalState()), ...patch } }));
  };

  const deleteEntry = async (entryId: string) => {
    const { error } = await db.from('vsl_entries').delete().eq('id', entryId);
    if (error) { toast.error('Erro ao excluir: ' + error.message); return; }
    toast.success('Entrada excluída!');
    qc.invalidateQueries({ queryKey: ['vsl_entries'] });
    qc.invalidateQueries({ queryKey: ['vsl_editor_evaluations'] });
  };

  const deleteEval = async (evalId: string) => {
    const { error } = await db.from('vsl_editor_evaluations').delete().eq('id', evalId);
    if (error) { toast.error('Erro ao excluir: ' + error.message); return; }
    toast.success('Avaliação excluída!');
    qc.invalidateQueries({ queryKey: ['vsl_editor_evaluations'] });
  };

  const historyRows = entries.flatMap(entry => {
    const entryEvals = evals.filter(ev => ev.vsl_entry_id === entry.id);
    if (entryEvals.length === 0) return [{ entry, eval: null }];
    return entryEvals.map(ev => ({ entry, eval: ev }));
  });

  const uniqueCopies = [...new Set(entries.map(e => e.copy).filter(Boolean))].sort() as string[];

  const filteredRows = historyRows.filter(({ entry }) => {
    if (taskSearch.trim() && !entry.clickup_task_id?.toLowerCase().includes(taskSearch.trim().toLowerCase())) return false;
    if (filterTipo !== 'all' && entry.tipo !== filterTipo) return false;
    if (filterCopy !== 'all' && entry.copy !== filterCopy) return false;
    if (filterEditor !== 'all') {
      const allEditorIds = entry.editor_ids as string[];
      if (!allEditorIds.includes(filterEditor)) return false;
    }
    return true;
  });

  if (periodLoading) return <div className="flex-1 flex items-center justify-center text-muted-foreground">Carregando...</div>;

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Film className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} />
          VSL / Lead / ML
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {openPeriod ? `Período: ${formatPeriodLabel(openPeriod)}` : 'Nenhum período aberto'}
        </p>
      </div>

      {!openPeriod && (
        <div className="nitro-card p-4 border-warning/30 bg-warning/5 flex items-center gap-3 text-sm">
          <AlertCircle className="w-4 h-4 text-warning" />
          Crie um período no Dashboard antes de registrar entradas.
        </div>
      )}

      {/* ─── PHASE 1: Entry header form ─────────────────────────────────── */}
      {!pendingEntry && (
        <div className="nitro-card p-6 space-y-5">
          <h2 className="text-sm font-semibold">Nova Entrada</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <div className="flex gap-2 flex-wrap">
                {TIPOS.map(t => (
                  <button key={t} type="button" onClick={() => setForm(f => ({ ...f, tipo: t }))}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold border transition-all"
                    style={form.tipo === t
                      ? { background: TIPO_COLORS[t] + '22', borderColor: TIPO_COLORS[t], color: TIPO_COLORS[t] }
                      : { background: 'hsl(var(--navy-600))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }
                    }>{t}</button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5 col-span-2">
                <Label>Título <span className="text-destructive">*</span></Label>
                <Input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
                  placeholder="Título do vídeo/material" className="bg-input border-border" required />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>ClickUp Task ID <span className="text-destructive">*</span></Label>
                <Input value={form.clickup_task_id} onChange={e => setForm(f => ({ ...f, clickup_task_id: e.target.value }))}
                  placeholder="ex: abc123def" className="bg-input border-border font-mono" required />
              </div>
              <div className="space-y-1.5">
                <Label>Copy <span className="text-destructive">*</span></Label>
                <Select value={form.copy} onValueChange={v => setForm(f => ({ ...f, copy: v }))}>
                  <SelectTrigger className="bg-input border-border"><SelectValue placeholder="Selecione o copy" /></SelectTrigger>
                  <SelectContent>{COPY_OPTIONS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Data</Label>
                <Input type="date" value={form.data} onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
                  className="bg-input border-border" required />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Link Frame.io</Label>
                <Input value={form.link_frameio} onChange={e => setForm(f => ({ ...f, link_frameio: e.target.value }))}
                  placeholder="https://app.frame.io/..." className="bg-input border-border" />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>Squad (um ou mais editores) <span className="text-destructive">*</span></Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-lg border border-border bg-input">
                  {editors.map(ed => (
                    <label key={ed.id} className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity">
                      <Checkbox checked={form.editor_ids.includes(ed.id)} onCheckedChange={() => toggleEditor(ed.id)} />
                      <span className="text-sm">{ed.nome}</span>
                    </label>
                  ))}
                  {editors.length === 0 && <p className="text-xs text-muted-foreground col-span-3">Nenhum editor cadastrado.</p>}
                </div>
                {form.editor_ids.length > 0 && <p className="text-xs text-muted-foreground">{form.editor_ids.length} editor(es) selecionado(s)</p>}
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Observações</Label>
                <Textarea value={form.observacoes} onChange={e => setForm(f => ({ ...f, observacoes: e.target.value }))}
                  placeholder="Opcional..." className="bg-input border-border resize-none h-16" />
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
              Registrar Entrada
            </Button>
          </form>
        </div>
      )}

      {/* ─── PHASE 2: Per-editor evaluation cards ───────────────────────── */}
      {pendingEntry && (
        <div className="space-y-4">
          <div className="nitro-card p-4 border"
            style={{ borderColor: `${TIPO_COLORS[pendingEntry.tipo]}44`, background: `${TIPO_COLORS[pendingEntry.tipo]}08` }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4" style={{ color: TIPO_COLORS[pendingEntry.tipo] }} />
                <div>
                  <p className="text-xs text-muted-foreground">Avaliando entrada registrada</p>
                  <p className="font-semibold text-sm">{pendingEntry.titulo}</p>
                </div>
                <span className="px-2 py-0.5 rounded text-xs font-semibold"
                  style={{ background: TIPO_COLORS[pendingEntry.tipo] + '22', color: TIPO_COLORS[pendingEntry.tipo] }}>
                  {pendingEntry.tipo}
                </span>
                <span className="text-xs text-muted-foreground">— {pendingEntry.editor_ids.length} editor(es)</span>
              </div>
              <button onClick={handleCancelEvals}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
                <ArrowLeft className="w-3.5 h-3.5" /> Cancelar
              </button>
            </div>
          </div>

          {pendingEntry.editor_ids.map(eid => {
            const editor = editors.find(e => e.id === eid);
            if (!editor) return null;
            return (
              <EditorCard key={eid} editorId={eid} editorName={editor.nome} tipo={pendingEntry.tipo}
                ev={evalState[eid] ?? defaultEvalState()} onChange={patch => updateEditorEval(eid, patch)} />
            );
          })}

          <Button onClick={handleSaveEvals} disabled={savingEvals} className="w-full"
            style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
            {savingEvals ? <><RefreshCw className="w-4 h-4 animate-spin mr-2" />Salvando...</> : <><CheckCircle2 className="w-4 h-4 mr-2" />Salvar Avaliações</>}
          </Button>
        </div>
      )}

      {/* ─── HISTORY TABLE ───────────────────────────────────────────────── */}
      <div className="nitro-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold">Histórico do Período</h2>
          <span className="text-xs text-muted-foreground">{filteredRows.length} avaliações</span>
        </div>
        <div className="px-6 py-3 border-b border-border">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por ID da task (ex: 86ae5udey)"
                value={taskSearch}
                onChange={e => setTaskSearch(e.target.value)}
                className="pl-9 pr-9 h-9 text-sm"
              />
              {taskSearch && (
                <button onClick={() => setTaskSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Select value={filterEditor} onValueChange={setFilterEditor}>
              <SelectTrigger className="w-[160px] h-9 text-sm">
                <SelectValue placeholder="Editor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos Editores</SelectItem>
                {editors.map(ed => (
                  <SelectItem key={ed.id} value={ed.id}>{ed.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger className="w-[130px] h-9 text-sm">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos Tipos</SelectItem>
                {['VSL', 'Lead', 'ML', 'Troca', 'Upsell'].map(t => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterCopy} onValueChange={setFilterCopy}>
              <SelectTrigger className="w-[160px] h-9 text-sm">
                <SelectValue placeholder="Copy" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos Copys</SelectItem>
                {uniqueCopies.map(c => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border" style={{ background: 'hsl(var(--navy-600))' }}>
                {['Tipo', 'Título', 'ID da Task', 'Copy', 'Editor', 'Retrabalho', 'Qualidade', 'Prazo', 'Total', 'Valor', 'Data', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entriesLoading ? (
                <tr><td colSpan={12} className="px-4 py-8 text-center text-muted-foreground">Carregando...</td></tr>
              ) : filteredRows.length === 0 ? (
                <tr><td colSpan={12} className="px-4 py-8 text-center text-muted-foreground">
                  {taskSearch.trim() ? 'Nenhuma entrada encontrada para este ID' : 'Nenhuma entrada ainda.'}
                </td></tr>
              ) : (
                filteredRows.map(({ entry, eval: ev }, idx) => {
                  const editorNames = ev
                    ? [editors.find(e => e.id === ev.editor_id)?.nome ?? '?']
                    : (entry.editor_ids as string[]).map(id => editors.find(e => e.id === id)?.nome ?? '?');
                  const allEditorNames = (entry.editor_ids as string[]).map(id => editors.find(e => e.id === id)?.nome ?? '?');

                    const openEditModal = () => {
                      const editorId = ev ? ev.editor_id : entry.editor_ids[0];
                      const editorName = editors.find(e => e.id === editorId)?.nome ?? '?';
                      setEditingRow({
                        entry,
                        eval: ev ?? null,
                        editorId,
                        editorName,
                        retrabalho: ev ? ev.kpi_retrabalho : 10,
                        qualidade: ev ? (ev.kpi_qualidade_total ?? 10) : 10,
                        prazo: ev ? ev.kpi_prazo : 10,
                      });
                    };

                    return (
                    <tr key={`${entry.id}-${ev?.id ?? idx}`} className="border-b border-border/50 table-row-hover cursor-pointer" onClick={openEditModal}>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold"
                          style={{ background: `${TIPO_COLORS[entry.tipo]}22`, color: TIPO_COLORS[entry.tipo] }}>
                          {entry.tipo}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium max-w-[140px] truncate">{entry.titulo}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{entry.clickup_task_id ?? '---'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{entry.copy ?? '—'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{allEditorNames.join(', ')}</td>
                      <td className="px-4 py-3 mono">{ev ? ev.kpi_retrabalho : <span className="text-muted-foreground/50">10</span>}</td>
                      <td className="px-4 py-3 mono">{ev ? ev.kpi_qualidade_total : <span className="text-muted-foreground/50">10</span>}</td>
                      <td className="px-4 py-3 mono">{ev ? ev.kpi_prazo : <span className="text-muted-foreground/50">10</span>}</td>
                      <td className="px-4 py-3 mono font-semibold">{ev ? `${ev.total_pts}/30` : <span className="text-muted-foreground/50">30/30</span>}</td>
                      <td className="px-4 py-3 mono font-semibold" style={{ color: 'hsl(var(--electric-blue))' }}>
                        {ev ? formatCurrency(Number(ev.valor_calculado)) : <span className="text-muted-foreground/50">{formatCurrency(calcVslKpiBonus(entry.tipo as EntryTipo, 30))}</span>}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{entry.data}</td>
                      <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <button
                            className="text-muted-foreground hover:text-foreground transition-colors"
                            title="Editar entrada"
                            onClick={() => setEditingEntry({
                              entry,
                              eval: ev ?? null,
                              tipo: entry.tipo as EntryTipo,
                              data: entry.data,
                            })}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <button className="text-muted-foreground hover:text-destructive transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {ev ? 'Esta avaliação individual será excluída.' : 'Esta entrada e todas as avaliações associadas serão excluídas permanentemente.'}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => ev ? deleteEval(ev.id) : deleteEntry(entry.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                  Excluir
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── EDIT EVALUATION MODAL ──────────────────────────────────────── */}
      <Dialog open={!!editingRow} onOpenChange={open => { if (!open) setEditingRow(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Avaliar Editor</DialogTitle>
          </DialogHeader>
          {editingRow && (() => {
            const total = editingRow.retrabalho + editingRow.qualidade + editingRow.prazo;
            const valor = calcVslKpiBonus(editingRow.entry.tipo as EntryTipo, total);
            const handleSaveEdit = async () => {
              setSavingEdit(true);
              try {
                const payload = {
                  vsl_entry_id: editingRow.entry.id,
                  editor_id: editingRow.editorId,
                  kpi_retrabalho: editingRow.retrabalho,
                  kpi_qualidade_retrabalho: Math.min(3, editingRow.qualidade),
                  kpi_qualidade_comunicacao: Math.min(2, Math.max(0, editingRow.qualidade - 3)),
                  kpi_qualidade_material: Math.min(4, Math.max(0, editingRow.qualidade - 5)),
                  kpi_qualidade_briefing: Math.max(0, editingRow.qualidade - 9),
                  kpi_prazo: editingRow.prazo,
                  valor_calculado: valor,
                };
                if (editingRow.eval) {
                  const { error } = await db.from('vsl_editor_evaluations').update(payload).eq('id', editingRow.eval.id);
                  if (error) throw error;
                } else {
                  const { error } = await db.from('vsl_editor_evaluations').insert(payload);
                  if (error) throw error;
                }
                toast.success('Avaliação salva!');
                qc.invalidateQueries({ queryKey: ['vsl_editor_evaluations'] });
                setEditingRow(null);
              } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : 'Erro ao salvar.');
              }
              setSavingEdit(false);
            };

            return (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">{editingRow.editorName}</p>
                    <p className="text-xs text-muted-foreground">{editingRow.entry.titulo}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-xs font-semibold"
                    style={{ background: `${TIPO_COLORS[editingRow.entry.tipo]}22`, color: TIPO_COLORS[editingRow.entry.tipo] }}>
                    {editingRow.entry.tipo}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Retrabalho (0-10)</Label>
                    <NumberInput value={editingRow.retrabalho} min={0} max={10}
                      onChange={v => setEditingRow(prev => prev ? { ...prev, retrabalho: clamp(v, 0, 10) } : null)} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Qualidade (0-10)</Label>
                    <NumberInput value={editingRow.qualidade} min={0} max={10}
                      onChange={v => setEditingRow(prev => prev ? { ...prev, qualidade: clamp(v, 0, 10) } : null)} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Prazo (0-10)</Label>
                    <NumberInput value={editingRow.prazo} min={0} max={10}
                      onChange={v => setEditingRow(prev => prev ? { ...prev, prazo: clamp(v, 0, 10) } : null)} />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                  <span className="text-xs text-muted-foreground">Total: <span className="mono font-bold text-foreground">{total}/30</span></span>
                  <span className="text-sm font-bold mono" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(valor)}</span>
                </div>

                <Button onClick={handleSaveEdit} disabled={savingEdit} className="w-full"
                  style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                  {savingEdit ? <><RefreshCw className="w-4 h-4 animate-spin mr-2" />Salvando...</> : <><CheckCircle2 className="w-4 h-4 mr-2" />Salvar Avaliação</>}
                </Button>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ─── EDIT ENTRY MODAL (Tipo + Data) ─────────────────────────────── */}
      <Dialog open={!!editingEntry} onOpenChange={open => { if (!open) setEditingEntry(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Entrada</DialogTitle>
          </DialogHeader>
          {editingEntry && (() => {
            const totalPts = editingEntry.eval ? (editingEntry.eval.total_pts ?? 30) : 30;
            const previewValue = calcVslKpiBonus(editingEntry.tipo, totalPts);

            const handleSaveEntryEdit = async () => {
              setSavingEntryEdit(true);
              try {
                // 1. Update vsl_entries
                const { error: entryErr } = await db.from('vsl_entries')
                  .update({ tipo: editingEntry.tipo, data: editingEntry.data })
                  .eq('id', editingEntry.entry.id);
                if (entryErr) throw entryErr;

                // 2. Fetch all evals for this entry and recalculate
                const { data: allEvals, error: fetchErr } = await db.from('vsl_editor_evaluations')
                  .select('*')
                  .eq('vsl_entry_id', editingEntry.entry.id);
                if (fetchErr) throw fetchErr;

                if (allEvals && allEvals.length > 0) {
                  for (const ev of allEvals) {
                    const pts = ev.total_pts ?? 30;
                    const newVal = calcVslKpiBonus(editingEntry.tipo, pts);
                    await db.from('vsl_editor_evaluations')
                      .update({ valor_calculado: newVal })
                      .eq('id', ev.id);
                  }
                }

                toast.success('Entrada atualizada com sucesso');
                qc.invalidateQueries({ queryKey: ['vsl_entries'] });
                qc.invalidateQueries({ queryKey: ['vsl_editor_evaluations'] });
                setEditingEntry(null);
              } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : 'Erro ao atualizar.');
              }
              setSavingEntryEdit(false);
            };

            return (
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-semibold">{editingEntry.entry.titulo}</p>
                  <p className="text-xs text-muted-foreground">{editingEntry.entry.clickup_task_id ?? '—'}</p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Tipo</Label>
                  <div className="flex gap-2 flex-wrap">
                    {TIPOS.map(t => (
                      <button key={t} type="button"
                        onClick={() => setEditingEntry(prev => prev ? { ...prev, tipo: t } : null)}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold border transition-all"
                        style={editingEntry.tipo === t
                          ? { background: TIPO_COLORS[t] + '22', borderColor: TIPO_COLORS[t], color: TIPO_COLORS[t] }
                          : { background: 'hsl(var(--navy-600))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }
                        }>{t}</button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Data</Label>
                  <Input type="date" value={editingEntry.data}
                    onChange={e => setEditingEntry(prev => prev ? { ...prev, data: e.target.value } : null)}
                    className="bg-input border-border" />
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                  <span className="text-xs text-muted-foreground">
                    Nota: <span className="mono font-bold text-foreground">{totalPts}/30</span>
                  </span>
                  <span className="text-sm font-bold mono" style={{ color: 'hsl(var(--electric-blue))' }}>
                    {formatCurrency(previewValue)}
                  </span>
                </div>

                <Button onClick={handleSaveEntryEdit} disabled={savingEntryEdit} className="w-full"
                  style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                  {savingEntryEdit ? <><RefreshCw className="w-4 h-4 animate-spin mr-2" />Salvando...</> : <><CheckCircle2 className="w-4 h-4 mr-2" />Salvar Alterações</>}
                </Button>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
