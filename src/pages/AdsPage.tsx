import { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useOpenPeriod, useEditors, formatPeriodLabel } from '@/hooks/useData';
import { formatCurrency } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertCircle, Plus, RefreshCw, TrendingUp, Megaphone, Trash2, Upload, CheckCircle, AlertTriangle, Search } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Tables } from '@/integrations/supabase/types';

type AdEntry = Tables<'ad_entries'>;

const PLATFORMS = ['FB', 'YT', 'TK', 'Taboola'] as const;
const MATERIALS = ['Vídeo', 'Imagem'] as const;
const MATERIAL_RATES: Record<string, number> = { 'Vídeo': 3, 'Imagem': 1 };

// ── Nickname matching ──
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

function findEditorByName(name: string, editorsList: any[]): any | undefined {
  const nameLower = name.toLowerCase().trim();
  const exact = editorsList.find(e => e.nome.toLowerCase() === nameLower);
  if (exact) return exact;
  const nameAliases = NICKNAME_MAP[nameLower] ?? [nameLower];
  return editorsList.find(e => {
    const nomeAliases = NICKNAME_MAP[e.nome.toLowerCase()] ?? [e.nome.toLowerCase()];
    return nameAliases.some(a => nomeAliases.includes(a));
  });
}

function excelDateToISO(val: any, fallbackYear: number, fallbackMonth: number): string {
  if (!val) return `${fallbackYear}-${String(fallbackMonth).padStart(2, '0')}-01`;
  const num = Number(val);
  if (!isNaN(num) && num > 10000) {
    const d = new Date(Math.round((num - 25569) * 86400 * 1000));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return `${fallbackYear}-${String(fallbackMonth).padStart(2, '0')}-01`;
}

// SheetJS CDN loader
declare const XLSX: any;
async function loadXLSX() {
  if (typeof XLSX !== 'undefined') return XLSX;
  return new Promise<any>((resolve, reject) => {
    if (document.querySelector('script[data-xlsx]')) {
      const check = setInterval(() => {
        if (typeof (window as any).XLSX !== 'undefined') { clearInterval(check); resolve((window as any).XLSX); }
      }, 100);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    script.setAttribute('data-xlsx', 'true');
    script.onload = () => resolve((window as any).XLSX);
    script.onerror = () => reject(new Error('Falha ao carregar SheetJS.'));
    document.head.appendChild(script);
  });
}

interface ImportRow {
  editor_name: string;
  editor_id: string;
  projeto: string;
  leva: string;
  material: string;
  plataforma: string;
  quantidade: number;
  valor: number;
  task_code: string | null;
  data: string;
  observacoes: string;
  isDuplicate: boolean;
  hasEmptyFields: boolean;
}

export default function AdsPage() {
  const qc = useQueryClient();
  const { data: openPeriod, isLoading: periodLoading } = useOpenPeriod();
  const { data: editors = [] } = useEditors();

  const [form, setForm] = useState({
    editor_id: '', projeto: '', leva: '', plataforma: 'FB' as string,
    material: 'Vídeo' as string,
    quantidade: 1, task_code: '', data: new Date().toISOString().split('T')[0], observacoes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importDone, setImportDone] = useState(false);
  const [skippedEditors, setSkippedEditors] = useState<string[]>([]);
  const importRef = useRef<HTMLInputElement>(null);

  // Filter state
  const [filterTask, setFilterTask] = useState('');
  const [filterEditor, setFilterEditor] = useState('all');
  const [filterProjeto, setFilterProjeto] = useState('all');
  const [filterMaterial, setFilterMaterial] = useState('all');

  const { data: entries = [], isLoading: entriesLoading } = useQuery({
    queryKey: ['ad_entries', openPeriod?.id],
    enabled: !!openPeriod?.id,
    queryFn: async () => {
      const { data, error } = await db.from('ad_entries').select('*').eq('period_id', openPeriod!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data as AdEntry[];
    },
  });

  const editorTotals = editors.map(ed => {
    const edEntries = entries.filter(e => e.editor_id === ed.id);
    const totalQtd = edEntries.reduce((sum, e) => sum + (e.quantidade ?? 0), 0);
    const totalValor = edEntries.reduce((sum, e) => sum + (Number(e.valor) || 0), 0);
    return { editor: ed, total: totalQtd, bonus: totalValor };
  }).filter(x => x.total > 0);

  const uniqueProjects = [...new Set(entries.map(e => e.projeto).filter(Boolean))].sort();

  const filteredEntries = entries.filter(entry => {
    if (filterTask && !(entry.task_code ?? '').toLowerCase().includes(filterTask.toLowerCase())) return false;
    if (filterEditor !== 'all' && entry.editor_id !== filterEditor) return false;
    if (filterProjeto !== 'all' && entry.projeto !== filterProjeto) return false;
    if (filterMaterial !== 'all' && entry.material !== filterMaterial) return false;
    return true;
  });

  const selectedEditorTotal = form.editor_id ? (editorTotals.find(x => x.editor.id === form.editor_id)?.total ?? 0) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!openPeriod) { setError('Nenhum período aberto.'); return; }
    if (!form.editor_id) { setError('Selecione um editor.'); return; }
    setSaving(true);
    try {
      const valor = form.quantidade * (MATERIAL_RATES[form.material] || 3);
      const { error } = await db.from('ad_entries').insert({
        period_id: openPeriod.id, editor_id: form.editor_id, projeto: form.projeto, leva: form.leva,
        plataforma: form.plataforma, material: form.material, quantidade: form.quantidade, valor,
        task_code: form.task_code || null,
        data: form.data, observacoes: form.observacoes || null,
      });
      if (error) throw error;
      toast.success('AD registrado com sucesso!');
      qc.invalidateQueries({ queryKey: ['ad_entries'] });
      setForm(f => ({ ...f, projeto: '', leva: '', quantidade: 1, task_code: '', observacoes: '' }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    }
    setSaving(false);
  };

  const deleteEntry = async (id: string) => {
    const { error } = await db.from('ad_entries').delete().eq('id', id);
    if (error) { toast.error('Erro: ' + error.message); return; }
    toast.success('AD excluído!');
    qc.invalidateQueries({ queryKey: ['ad_entries'] });
  };

  // ── Import Logic ──
  const handleImportFile = async (f: File) => {
    if (!openPeriod) return;
    setImportLoading(true);
    setImportRows([]);
    setImportDone(false);
    setSkippedEditors([]);
    try {
      const XL = await loadXLSX();
      const data = await f.arrayBuffer();
      const wb = XL.read(data, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const rows: any[][] = XL.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1 });
      if (rows.length < 2) throw new Error('Planilha vazia.');

      const headers = (rows[0] as string[]).map(h => String(h ?? '').trim().toUpperCase());
      const colMap = {
        editor: headers.findIndex(h => h.includes('EDITOR')),
        projeto: headers.findIndex(h => h.includes('PROJETO')),
        leva: headers.findIndex(h => h.includes('LEVA')),
        material: headers.findIndex(h => h.includes('MATERIAL')),
        plataforma: headers.findIndex(h => h.includes('PLATAFORMA')),
        quantidade: headers.findIndex(h => h.includes('QUANTIDADE')),
        task_code: headers.findIndex(h => h.includes('TAREFA') || h.includes('CÓDIGO') || h.includes('TASK')),
        data: headers.findIndex(h => h.includes('DATA')),
      };

      // Find observações: first unmapped column or "Coluna 1"
      const mappedIndices = new Set(Object.values(colMap).filter(i => i >= 0));
      const obsIdx = headers.findIndex((h, i) => !mappedIndices.has(i) && (h.includes('COLUNA') || h.includes('OBS')));

      const parsed: ImportRow[] = [];
      const skipped: string[] = [];

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        const editorName = String(row[colMap.editor] ?? '').trim();
        if (!editorName) continue;
        const editor = findEditorByName(editorName, editors);
        if (!editor) {
          if (!skipped.includes(editorName)) skipped.push(editorName);
          continue;
        }

        // Material mapping: contains "PNG" → Imagem, else → Vídeo
        let material = 'Vídeo';
        if (colMap.material >= 0) {
          const rawMat = String(row[colMap.material] ?? '').trim();
          if (rawMat.toUpperCase().includes('PNG')) material = 'Imagem';
        }

        const taskCode = colMap.task_code >= 0 ? String(row[colMap.task_code] ?? '').trim() : '';
        const validTask = taskCode && taskCode !== '-' && taskCode.toLowerCase() !== 'nan';
        const projeto = String(row[colMap.projeto] ?? '').trim();
        const leva = String(row[colMap.leva] ?? '').trim();
        const plataforma = colMap.plataforma >= 0 ? String(row[colMap.plataforma] ?? '').trim() : '';
        const quantidade = colMap.quantidade >= 0 ? (parseInt(String(row[colMap.quantidade])) || 1) : 1;
        const valor = quantidade * (MATERIAL_RATES[material] || 3);
        const observacoes = obsIdx >= 0 ? String(row[obsIdx] ?? '').trim() : '';
        const cleanObs = observacoes.toLowerCase() === 'nan' ? '' : observacoes;

        let dataStr = '';
        if (colMap.data >= 0) {
          dataStr = excelDateToISO(row[colMap.data], openPeriod.ano, openPeriod.mes);
        }

        const hasEmptyFields = !projeto || !leva || !plataforma;

        // Dedup check
        let isDuplicate = false;
        if (validTask) {
          isDuplicate = entries.some(e => e.editor_id === editor.id && e.task_code === taskCode);
        } else {
          isDuplicate = entries.some(e => e.editor_id === editor.id && e.projeto === projeto && e.leva === leva && e.data === dataStr);
        }

        parsed.push({
          editor_name: editor.nome, editor_id: editor.id, projeto, leva,
          material, plataforma: plataforma || 'FB',
          quantidade, valor,
          task_code: validTask ? taskCode : null,
          data: dataStr || new Date().toISOString().split('T')[0],
          observacoes: cleanObs,
          isDuplicate, hasEmptyFields,
        });
      }
      setImportRows(parsed);
      setSkippedEditors(skipped);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao ler arquivo.');
    }
    setImportLoading(false);
  };

  const confirmImport = async () => {
    if (!openPeriod) return;
    const newRows = importRows.filter(r => !r.isDuplicate);
    if (newRows.length === 0) { toast.error('Nenhum registro novo para importar.'); return; }
    setImportLoading(true);
    try {
      const inserts = newRows.map(r => ({
        period_id: openPeriod.id, editor_id: r.editor_id, projeto: r.projeto,
        leva: r.leva, plataforma: r.plataforma, material: r.material,
        quantidade: r.quantidade, valor: r.valor,
        task_code: r.task_code, data: r.data,
        observacoes: r.observacoes || null,
      }));
      const { error } = await db.from('ad_entries').insert(inserts);
      if (error) throw error;
      const msg = `${newRows.length} registros importados, ${dupCount} duplicatas ignoradas` +
        (skippedEditors.length > 0 ? `, ${skippedEditors.length} editores não encontrados` : '');
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ['ad_entries'] });
      setImportDone(true);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro na importação.');
    }
    setImportLoading(false);
  };

  const newCount = importRows.filter(r => !r.isDuplicate).length;
  const dupCount = importRows.filter(r => r.isDuplicate).length;

  if (periodLoading) return <div className="flex-1 flex items-center justify-center text-muted-foreground">Carregando...</div>;

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Megaphone className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} />
            Criativos ADs
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {openPeriod ? `Período: ${formatPeriodLabel(openPeriod)}` : 'Nenhum período aberto'}
          </p>
        </div>
        {openPeriod && (
          <Button variant="outline" onClick={() => { setImportOpen(true); setImportRows([]); setImportDone(false); setSkippedEditors([]); }}>
            <Upload className="w-4 h-4 mr-2" /> Importar
          </Button>
        )}
      </div>

      {!openPeriod && (
        <div className="nitro-card p-4 border-warning/30 bg-warning/5 flex items-center gap-3 text-sm">
          <AlertCircle className="w-4 h-4 text-warning flex-shrink-0" />
          Nenhum período aberto. Crie um período no Dashboard antes de registrar entradas.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 nitro-card p-6">
          <h2 className="text-sm font-semibold mb-4">Novo Registro de AD</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5 col-span-2">
                <Label>Editor</Label>
                <Select value={form.editor_id} onValueChange={v => setForm(f => ({ ...f, editor_id: v }))}>
                  <SelectTrigger className="bg-input border-border"><SelectValue placeholder="Selecione um editor" /></SelectTrigger>
                  <SelectContent>{editors.map(ed => <SelectItem key={ed.id} value={ed.id}>{ed.nome}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Projeto</Label>
                <Input value={form.projeto} onChange={e => setForm(f => ({ ...f, projeto: e.target.value }))}
                  placeholder="Nome do projeto" className="bg-input border-border" required />
              </div>
              <div className="space-y-1.5">
                <Label>Leva</Label>
                <Input value={form.leva} onChange={e => setForm(f => ({ ...f, leva: e.target.value }))}
                  placeholder="Nome da leva" className="bg-input border-border" required />
              </div>
              <div className="space-y-1.5">
                <Label>Plataforma</Label>
                <Select value={form.plataforma} onValueChange={v => setForm(f => ({ ...f, plataforma: v }))}>
                  <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                  <SelectContent>{PLATFORMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Material</Label>
                <Select value={form.material} onValueChange={v => setForm(f => ({ ...f, material: v }))}>
                  <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                  <SelectContent>{MATERIALS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Quantidade</Label>
                <Input type="number" min={1} value={form.quantidade}
                  onChange={e => setForm(f => ({ ...f, quantidade: parseInt(e.target.value) || 1 }))}
                  className="bg-input border-border" required />
              </div>
              <div className="space-y-1.5">
                <Label>Task Code</Label>
                <Input value={form.task_code} onChange={e => setForm(f => ({ ...f, task_code: e.target.value }))}
                  placeholder="ex: TSK-123" className="bg-input border-border" />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Data de produção pelo setor de edição</Label>
                <Input type="date" value={form.data} onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
                  className="bg-input border-border" required />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Observações</Label>
                <Textarea value={form.observacoes} onChange={e => setForm(f => ({ ...f, observacoes: e.target.value }))}
                  placeholder="Opcional..." className="bg-input border-border resize-none h-20" />
              </div>
            </div>
            {/* Value preview */}
            <div className="text-xs text-muted-foreground">
              Valor: <span className="font-semibold" style={{ color: 'hsl(var(--electric-blue))' }}>
                {formatCurrency(form.quantidade * (MATERIAL_RATES[form.material] || 3))}
              </span>
              {' '}({form.material} × {form.quantidade} = {form.quantidade * (MATERIAL_RATES[form.material] || 3)})
            </div>
            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive p-3 rounded-md bg-destructive/10">
                <AlertCircle className="w-4 h-4" /> {error}
              </div>
            )}
            <Button type="submit" disabled={saving || !openPeriod}
              style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
              {saving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
              Registrar AD
            </Button>
          </form>
        </div>

        <div className="space-y-4">
          <div className="nitro-card p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5" /> Acumulado por Editor
            </h3>
            {editorTotals.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhum AD registrado ainda.</p>
            ) : (
              <div className="space-y-2">
                {editorTotals.map(({ editor, total, bonus }) => (
                  <div key={editor.id} className={`p-3 rounded-lg text-xs ${form.editor_id === editor.id ? 'border' : ''}`}
                    style={form.editor_id === editor.id
                      ? { background: 'hsl(var(--electric-blue) / 0.1)', borderColor: 'hsl(var(--electric-blue) / 0.4)' }
                      : { background: 'hsl(var(--navy-600))' }}>
                    <div className="font-semibold">{editor.nome}</div>
                    <div className="flex justify-between mt-1">
                      <span className="text-muted-foreground">{total} ADs</span>
                      <span className="font-mono font-medium" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(bonus)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {form.editor_id && (
            <div className="nitro-card p-4 border"
              style={{ borderColor: 'hsl(var(--electric-blue) / 0.3)', background: 'hsl(var(--electric-blue) / 0.05)' }}>
              <p className="text-xs text-muted-foreground">Se registrar +{form.quantidade} ({form.material})</p>
              <p className="text-lg font-bold mono mt-1" style={{ color: 'hsl(var(--electric-blue))' }}>
                {formatCurrency((editorTotals.find(x => x.editor.id === form.editor_id)?.bonus ?? 0) + form.quantidade * (MATERIAL_RATES[form.material] || 3))}
              </p>
              <p className="text-xs text-muted-foreground">{selectedEditorTotal + form.quantidade} ADs totais</p>
            </div>
          )}
        </div>
      </div>

      {/* History table */}
      <div className="nitro-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold">Histórico do Período</h2>
          <span className="text-xs text-muted-foreground">{filteredEntries.length} registros</span>
        </div>
        {/* Filter bar */}
        <div className="px-6 py-3 border-b border-border flex flex-wrap items-center gap-3" style={{ background: 'hsl(var(--navy-600) / 0.5)' }}>
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={filterTask}
              onChange={e => setFilterTask(e.target.value)}
              placeholder="Buscar código tarefa..."
              className="pl-8 h-8 text-xs bg-input border-border"
            />
          </div>
          <Select value={filterEditor} onValueChange={setFilterEditor}>
            <SelectTrigger className="w-[160px] h-8 text-xs bg-input border-border"><SelectValue placeholder="Editor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos editores</SelectItem>
              {editors.map(ed => <SelectItem key={ed.id} value={ed.id}>{ed.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterProjeto} onValueChange={setFilterProjeto}>
            <SelectTrigger className="w-[160px] h-8 text-xs bg-input border-border"><SelectValue placeholder="Projeto" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos projetos</SelectItem>
              {uniqueProjects.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterMaterial} onValueChange={setFilterMaterial}>
            <SelectTrigger className="w-[140px] h-8 text-xs bg-input border-border"><SelectValue placeholder="Material" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos materiais</SelectItem>
              <SelectItem value="Vídeo">Vídeo</SelectItem>
              <SelectItem value="Imagem">Imagem</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border" style={{ background: 'hsl(var(--navy-600))' }}>
                {['Editor', 'Projeto', 'Leva', 'Plataforma', 'Material', 'Qtd', 'Valor', 'Task', 'Data', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entriesLoading ? (
                <tr><td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">Carregando...</td></tr>
              ) : filteredEntries.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">Nenhum registro encontrado.</td></tr>
              ) : (
                filteredEntries.map(entry => {
                  const ed = editors.find(e => e.id === entry.editor_id);
                  return (
                    <tr key={entry.id} className="border-b border-border/50 table-row-hover">
                      <td className="px-4 py-3 font-medium">{ed?.nome ?? '-'}</td>
                      <td className="px-4 py-3">{entry.projeto}</td>
                      <td className="px-4 py-3">{entry.leva}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-xs font-mono" style={{ background: 'hsl(var(--navy-500))' }}>{entry.plataforma}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${(entry as any).material === 'Imagem' ? 'bg-amber-500/20 text-amber-300' : 'bg-sky-500/20 text-sky-300'}`}>
                          {(entry as any).material || 'Vídeo'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">{entry.quantidade}</td>
                      <td className="px-4 py-3 font-mono" style={{ color: 'hsl(var(--electric-blue))' }}>
                        {formatCurrency(Number((entry as any).valor) || 0)}
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{entry.task_code || '—'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{entry.data}</td>
                      <td className="px-4 py-3">
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button className="text-muted-foreground hover:text-destructive transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                              <AlertDialogDescription>Este registro de AD será excluído permanentemente.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteEntry(entry.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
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

      {/* Import Modal */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} /> Importar ADs
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {!importDone && (
              <>
                <div className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all"
                  onClick={() => importRef.current?.click()}
                  style={{ borderColor: 'hsl(var(--border))', background: 'hsl(var(--navy-700))' }}>
                  <input ref={importRef} type="file" accept=".xlsx" className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; if (f) handleImportFile(f); }} />
                  {importLoading ? (
                    <RefreshCw className="w-8 h-8 mx-auto animate-spin text-muted-foreground" />
                  ) : (
                    <>
                      <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                      <p className="text-sm text-muted-foreground">Selecione o arquivo .xlsx</p>
                    </>
                  )}
                </div>

                {importRows.length > 0 && (
                  <>
                    <div className="flex gap-4">
                      <div className="flex items-center gap-2 p-3 rounded-lg flex-1" style={{ background: 'hsl(142 71% 45% / 0.1)' }}>
                        <CheckCircle className="w-4 h-4" style={{ color: 'hsl(142 71% 45%)' }} />
                        <span className="text-sm font-semibold" style={{ color: 'hsl(142 71% 45%)' }}>NOVOS: {newCount}</span>
                      </div>
                      <div className="flex items-center gap-2 p-3 rounded-lg flex-1" style={{ background: 'hsl(38 92% 50% / 0.1)' }}>
                        <AlertTriangle className="w-4 h-4" style={{ color: 'hsl(38 92% 50%)' }} />
                        <span className="text-sm font-semibold" style={{ color: 'hsl(38 92% 50%)' }}>JÁ EXISTEM: {dupCount}</span>
                      </div>
                    </div>

                    {skippedEditors.length > 0 && (
                      <div className="p-3 rounded-lg text-xs flex items-center gap-2" style={{ background: 'hsl(0 84% 60% / 0.1)' }}>
                        <AlertCircle className="w-4 h-4" style={{ color: 'hsl(0 84% 60%)' }} />
                        <span style={{ color: 'hsl(0 84% 60%)' }}>
                          Editores não encontrados ({skippedEditors.length}): {skippedEditors.join(', ')}
                        </span>
                      </div>
                    )}

                    <div className="overflow-x-auto max-h-60 border rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr style={{ background: 'hsl(var(--navy-600))' }}>
                            {['Status', 'Editor', 'Projeto', 'Material', 'Qtd', 'Valor', 'Task'].map(h => (
                              <th key={h} className="px-3 py-2 text-left font-semibold text-muted-foreground">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {importRows.map((r, i) => (
                            <tr key={i} className="border-b border-border/50"
                              style={{
                                opacity: r.isDuplicate ? 0.5 : 1,
                                background: r.hasEmptyFields && !r.isDuplicate ? 'hsl(38 92% 50% / 0.08)' : undefined,
                              }}>
                              <td className="px-3 py-2">
                                {r.isDuplicate
                                  ? <span className="text-warning">⚠️</span>
                                  : <span style={{ color: 'hsl(142 71% 45%)' }}>✅</span>}
                              </td>
                              <td className="px-3 py-2">{r.editor_name}</td>
                              <td className="px-3 py-2">{r.projeto || <span className="text-muted-foreground italic">—</span>}</td>
                              <td className="px-3 py-2">
                                <span className={`px-1.5 py-0.5 rounded text-xs ${r.material === 'Imagem' ? 'bg-amber-500/20 text-amber-300' : 'bg-sky-500/20 text-sky-300'}`}>
                                  {r.material}
                                </span>
                              </td>
                              <td className="px-3 py-2 mono">{r.quantidade}</td>
                              <td className="px-3 py-2 mono" style={{ color: 'hsl(var(--electric-blue))' }}>{formatCurrency(r.valor)}</td>
                              <td className="px-3 py-2 mono text-muted-foreground">{r.task_code || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <Button onClick={confirmImport} disabled={importLoading || newCount === 0}
                      style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                      {importLoading ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                      Confirmar Importação ({newCount} registros)
                    </Button>
                  </>
                )}
              </>
            )}
            {importDone && (
              <div className="text-center py-8 space-y-3">
                <CheckCircle className="w-12 h-12 mx-auto" style={{ color: 'hsl(142 71% 45%)' }} />
                <p className="font-semibold">Importação concluída!</p>
                <p className="text-sm text-muted-foreground">{newCount} registros importados com sucesso.</p>
                <Button variant="outline" onClick={() => setImportOpen(false)}>Fechar</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
