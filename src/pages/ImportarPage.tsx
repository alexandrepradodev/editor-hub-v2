import { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useEditors, usePeriods, formatPeriodLabel } from '@/hooks/useData';
import { MONTH_NAMES, formatCurrency, calcVslKpiBonus } from '@/lib/calculations';
import type { EntryTipo } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle, RefreshCw, Trash2, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { toast } from 'sonner';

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

// ── Helpers ────────────────────────────────────────────────────────────────────

function excelDateToString(val: any): string {
  if (!val) return '';
  const num = Number(val);
  if (!isNaN(num) && num > 10000) {
    const d = new Date(Math.round((num - 25569) * 86400 * 1000));
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return String(val).trim();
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

// ── Nickname matching ──────────────────────────────────────────────────────────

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

// ── Types ──────────────────────────────────────────────────────────────────────

interface AdRow { editor_name: string; projeto: string; leva: string; plataforma: string; quantidade: number; task_code: string; data: string; }
interface VslRow { tipo: string; titulo: string; copy: string; editors: string[]; data: string; clickup_task_id: string; }

interface PagSection { title: string; rows: { editor: string; quantidade?: string; valor: string; percentual?: string }[]; }

interface ValHistRow {
  editor_name: string; tipo: string; nomenclatura: string;
  investimento: number; roas: number; valor: number;
}

interface EvalRow {
  editor_name: string;
  clickup_task_id: string;
  retrabalho: number;
  qualidade: number;
  prazo: number;
  total: number;
  valor: number;
}

type ImportMode = 'dedup' | 'wipe';

const VAL_TIPOS = ['Criativo', 'Lead-ML', 'VSL Squad', 'Troca Squad'];

// ── Parse Pagamentos into sections ─────────────────────────────────────────────

function parsePagamentos(rows: any[][]): PagSection[] {
  const sections: PagSection[] = [];
  let current: PagSection | null = null;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const firstCell = String(row[0] ?? '').trim();
    if (!firstCell) continue;

    const isHeader = firstCell.length > 2 &&
      (row.length <= 1 || !row[1] || String(row[1]).trim() === '' ||
       String(row[1]).trim().toLowerCase() === 'editor' ||
       String(row[1]).trim().toLowerCase() === 'quantidade' ||
       String(row[1]).trim().toLowerCase() === 'qtd');

    const knownSections = ['vsl', 'troca', 'lead', 'ml', 'criativos', 'validações', 'validacoes', 'qualidade', 'valores finais', 'valor final'];
    const isKnownHeader = knownSections.some(s => firstCell.toLowerCase().includes(s));

    if (isHeader || isKnownHeader) {
      current = { title: firstCell, rows: [] };
      sections.push(current);
      continue;
    }

    if (current) {
      const titleLower = current.title.toLowerCase();
      if (titleLower.includes('qualidade')) {
        current.rows.push({
          editor: firstCell,
          percentual: String(row[1] ?? '').trim(),
          valor: String(row[2] ?? row[1] ?? '').trim(),
        });
      } else if (titleLower.includes('valores finais') || titleLower.includes('valor final')) {
        current.rows.push({
          editor: firstCell,
          valor: String(row[1] ?? '').trim(),
        });
      } else {
        current.rows.push({
          editor: firstCell,
          quantidade: String(row[1] ?? '').trim(),
          valor: String(row[2] ?? row[1] ?? '').trim(),
        });
      }
    }
  }

  return sections.filter(s => s.rows.length > 0);
}

// ── Extract validation data from pagamento sections ────────────────────────────

function extractValidationData(sections: PagSection[]): ValHistRow[] {
  const result: ValHistRow[] = [];
  for (const section of sections) {
    const titleLower = section.title.toLowerCase();
    let tipo = '';
    if (titleLower.includes('validações') || titleLower.includes('validacoes')) {
      if (titleLower.includes('vsl')) tipo = 'VSL Squad';
      else if (titleLower.includes('troca')) tipo = 'Troca Squad';
      else if (titleLower.includes('criativo')) tipo = 'Criativo';
      else if (titleLower.includes('lead') || titleLower.includes('ml')) tipo = 'Lead-ML';
      else tipo = 'Criativo';
    }
    if (!tipo) continue;
    for (const row of section.rows) {
      const valNum = parseFloat(String(row.valor).replace(/[^\d.,-]/g, '').replace(',', '.')) || 0;
      if (valNum > 0) {
        result.push({
          editor_name: row.editor,
          tipo,
          nomenclatura: '',
          investimento: 0,
          roas: 0,
          valor: valNum,
        });
      }
    }
  }
  return result;
}

// ════════════════════════════════════════════════════════════════════════════════

export default function ImportarPage() {
  const qc = useQueryClient();
  const { data: editors = [] } = useEditors();
  const { data: allPeriods = [] } = usePeriods();
  const inputRef = useRef<HTMLInputElement>(null);

  // Period selection: existing period ID or "new"
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [newMes, setNewMes] = useState(new Date().getMonth() + 1);
  const [newAno, setNewAno] = useState(new Date().getFullYear());
  const [importMode, setImportMode] = useState<ImportMode>('dedup');
  const [showWipeConfirm, setShowWipeConfirm] = useState(false);
  const [pendingWipeAction, setPendingWipeAction] = useState<(() => Promise<void>) | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [adRows, setAdRows] = useState<AdRow[]>([]);
  const [vslRows, setVslRows] = useState<VslRow[]>([]);
  const [pagSections, setPagSections] = useState<PagSection[]>([]);
  const [valRows, setValRows] = useState<ValHistRow[]>([]);
  const [evalRows, setEvalRows] = useState<EvalRow[]>([]);

  const [adConfirmed, setAdConfirmed] = useState(false);
  const [vslConfirmed, setVslConfirmed] = useState(false);
  const [valConfirmed, setValConfirmed] = useState(false);
  const [evalConfirmed, setEvalConfirmed] = useState(false);
  const [adSaving, setAdSaving] = useState(false);
  const [vslSaving, setVslSaving] = useState(false);
  const [valSaving, setValSaving] = useState(false);
  const [evalSaving, setEvalSaving] = useState(false);

  const [expandedBlock, setExpandedBlock] = useState<string | null>('ads');

  const selectedExistingPeriod = allPeriods.find(p => p.id === selectedPeriodId);
  const monthCfg = selectedPeriodId === 'new'
    ? { mes: newMes, ano: newAno }
    : selectedExistingPeriod
      ? { mes: selectedExistingPeriod.mes, ano: selectedExistingPeriod.ano }
      : null;

  const periodLabel = monthCfg ? `${MONTH_NAMES[monthCfg.mes - 1]}/${monthCfg.ano}` : '';

  const handleFile = async (f: File) => {
    if (!monthCfg) { setError('Selecione o período primeiro.'); return; }
    setLoading(true); setError('');
    setAdRows([]); setVslRows([]); setPagSections([]); setValRows([]); setEvalRows([]);
    setAdConfirmed(false); setVslConfirmed(false); setValConfirmed(false); setEvalConfirmed(false);
    try {
      const XL = await loadXLSX();
      const data = await f.arrayBuffer();
      const wb = XL.read(data, { type: 'array' });

      // Block 1: Criativos ADs
      const adSheet = wb.SheetNames.find((n: string) => n.toLowerCase().includes('criativos') || n.toLowerCase().includes('dados - criativos'));
      if (adSheet) {
        const rows: any[][] = XL.utils.sheet_to_json(wb.Sheets[adSheet], { header: 1 });
        const parsed: AdRow[] = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || !row[0]) continue;
          const levaRaw = parseFloat(String(row[2] ?? ''));
          parsed.push({
            editor_name: String(row[0] ?? '').trim(),
            projeto: String(row[1] ?? '').trim(),
            leva: String(isNaN(levaRaw) ? 0 : levaRaw),
            plataforma: String(row[4] ?? 'FB').trim(),
            quantidade: parseInt(String(row[5] ?? '1')) || 1,
            task_code: String(row[6] ?? '').trim(),
            data: excelDateToString(row[7]),
          });
        }
        setAdRows(parsed);
      }

      // Block 2: VSL/Lead/ML
      const vslSheet = wb.SheetNames.find((n: string) => n.toLowerCase().includes('vsl') || n.toLowerCase().includes('dados - vsl'));
      if (vslSheet) {
        const rows: any[][] = XL.utils.sheet_to_json(wb.Sheets[vslSheet], { header: 1 });
        const parsed: VslRow[] = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || !row[0]) continue;
          const editorsStr = String(row[1] ?? '').trim();
          parsed.push({
            titulo: String(row[0] ?? '').trim(),
            editors: editorsStr.split(',').map(s => s.trim()).filter(Boolean),
            copy: String(row[2] ?? '').trim(),
            tipo: String(row[3] ?? 'VSL').trim(),
            data: excelDateToString(row[4]),
            clickup_task_id: String(row[5] ?? '').trim(),
          });
        }
        setVslRows(parsed);
      }

      // Block 5: Avaliação VSL
      const evalSheet = wb.SheetNames.find((n: string) => n.toLowerCase().includes('avalia'));
      if (evalSheet) {
        const rows: any[][] = XL.utils.sheet_to_json(wb.Sheets[evalSheet], { header: 1 });
        const parsed: EvalRow[] = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || !row[0]) continue;
          // Skip group header rows
          if (String(row[1] ?? '').trim() === 'ID do Projeto') continue;
          const taskId = String(row[1] ?? '').trim();
          if (!taskId) continue;
          parsed.push({
            editor_name: String(row[0] ?? '').trim(),
            clickup_task_id: taskId,
            retrabalho: parseFloat(String(row[2] ?? '0')) || 0,
            qualidade: parseFloat(String(row[3] ?? '0')) || 0,
            prazo: parseFloat(String(row[4] ?? '0')) || 0,
            total: parseFloat(String(row[5] ?? '0')) || 0,
            valor: parseFloat(String(row[6] ?? '0')) || 0,
          });
        }
        setEvalRows(parsed);
      }

      // Block 3: Pagamentos — parse into sections
      const pagSheet = wb.SheetNames.find((n: string) => n.toLowerCase().includes('pagamento'));
      if (pagSheet) {
        const rows: any[][] = XL.utils.sheet_to_json(wb.Sheets[pagSheet], { header: 1 });
        const sections = parsePagamentos(rows);
        setPagSections(sections);
        const valData = extractValidationData(sections);
        setValRows(valData);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao ler arquivo.');
    }
    setLoading(false);
  };

  const getOrCreatePeriod = async () => {
    if (!monthCfg) throw new Error('Período não selecionado.');
    if (selectedPeriodId && selectedPeriodId !== 'new') {
      const { data: period } = await db.from('periods').select('*').eq('id', selectedPeriodId).single();
      return period!;
    }
    let { data: period } = await db.from('periods').select('*').eq('mes', monthCfg.mes).eq('ano', monthCfg.ano).maybeSingle();
    if (!period) {
      const { data: newP, error: pErr } = await db.from('periods').insert({ mes: monthCfg.mes, ano: monthCfg.ano, status: 'closed' }).select().single();
      if (pErr) throw pErr;
      period = newP;
    }
    return period!;
  };

  const wipePeriodData = async (periodId: string) => {
    await db.from('vsl_editor_evaluations').delete().in(
      'vsl_entry_id',
      (await db.from('vsl_entries').select('id').eq('period_id', periodId)).data?.map(r => r.id) ?? []
    );
    await db.from('vsl_entries').delete().eq('period_id', periodId);
    await db.from('ad_entries').delete().eq('period_id', periodId);
    await db.from('validations').delete().eq('period_id', periodId);
    await db.from('qualidade_levas').delete().eq('period_id', periodId);
  };

  const withWipeCheck = (action: () => Promise<void>) => {
    if (importMode === 'wipe') {
      setPendingWipeAction(() => action);
      setShowWipeConfirm(true);
    } else {
      action();
    }
  };

  const executeWipe = async () => {
    setShowWipeConfirm(false);
    if (!pendingWipeAction) return;
    try {
      const period = await getOrCreatePeriod();
      await wipePeriodData(period.id);
      toast.success('Dados anteriores removidos.');
    } catch (err: unknown) {
      toast.error('Erro ao limpar dados: ' + (err instanceof Error ? err.message : ''));
      setPendingWipeAction(null);
      return;
    }
    await pendingWipeAction();
    setPendingWipeAction(null);
  };

  const confirmAds = async () => {
    if (!monthCfg || adRows.length === 0) return;
    setAdSaving(true);
    try {
      const period = await getOrCreatePeriod();
      const inserts = adRows.map(r => {
        const editor = findEditorByName(r.editor_name, editors);
        return {
          period_id: period.id, editor_id: editor?.id ?? '',
          projeto: r.projeto, leva: String(parseFloat(r.leva) || 0), plataforma: r.plataforma,
          quantidade: r.quantidade, task_code: r.task_code?.trim() || null,
          sem_task: !r.task_code,
          data: excelDateToISO(r.data, monthCfg.ano, monthCfg.mes),
        };
      }).filter(r => r.editor_id);
      const { error } = await db.from('ad_entries').insert(inserts);
      if (error) throw error;
      toast.success(`${inserts.length} ADs importados!`);
      setAdConfirmed(true);
      qc.invalidateQueries({ queryKey: ['ad_entries'] });
      qc.invalidateQueries({ queryKey: ['periods'] });
    } catch (err: any) {
      console.error('AD insert error:', err);
      toast.error(err instanceof Error ? err.message : 'Erro na importação.');
    }
    setAdSaving(false);
  };

  const confirmVsl = async () => {
    if (!monthCfg || vslRows.length === 0) return;
    setVslSaving(true);
    try {
      const period = await getOrCreatePeriod();
      const VALID_TIPOS: Record<string, string> = { vsl: 'VSL', lead: 'Lead', ml: 'ML', troca: 'Troca', upsell: 'Upsell' };
      let ok = 0; let skipped = 0; let errors = 0;
      for (const row of vslRows) {
        const editorIds = row.editors.map(name => findEditorByName(name, editors)?.id).filter(Boolean) as string[];
        console.log('VSL import row:', row.titulo, 'editors:', row.editors, 'resolved IDs:', editorIds);
        if (editorIds.length === 0) { skipped++; continue; }
        const tipoNorm = VALID_TIPOS[row.tipo.toLowerCase().trim()] ?? '';
        if (!tipoNorm) { skipped++; continue; }
        const dateISO = excelDateToISO(row.data, monthCfg.ano, monthCfg.mes);
        try {
          const { error } = await db.from('vsl_entries').insert({
            period_id: period.id, tipo: tipoNorm, titulo: row.titulo,
            copy: row.copy || null, editor_ids: editorIds, data: dateISO,
            clickup_task_id: row.clickup_task_id?.trim() || null,
          });
          if (error) { errors++; console.error('VSL insert error:', error.message, error); continue; }
          ok++;
        } catch (err: any) { errors++; console.error('VSL insert exception:', err); }
      }
      const msgs: string[] = [`${ok} entradas importadas`];
      if (skipped) msgs.push(`${skipped} ignoradas (editor/tipo não encontrado)`);
      if (errors) msgs.push(`${errors} com erro`);
      toast.success(msgs.join(', '));
      setVslConfirmed(true);
      qc.invalidateQueries({ queryKey: ['vsl_entries'] });
      qc.invalidateQueries({ queryKey: ['periods'] });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro na importação.');
    }
    setVslSaving(false);
  };

  const confirmVal = async () => {
    if (!monthCfg || valRows.length === 0) return;
    setValSaving(true);
    try {
      const period = await getOrCreatePeriod();
      const TIPO_MAP: Record<string, string> = { 'Criativo': 'criativo', 'Lead-ML': 'lead_ml', 'VSL Squad': 'vsl_squad', 'Troca Squad': 'troca_squad' };
      const inserts = valRows.filter(r => r.nomenclatura.trim()).map(r => {
        const editor = findEditorByName(r.editor_name, editors);
        return {
          period_id: period.id,
          editor_id: editor?.id ?? '',
          tipo: TIPO_MAP[r.tipo] ?? r.tipo.toLowerCase().replace(/[\s-]+/g, '_'),
          material: r.nomenclatura,
          investimento: parseFloat(String(r.investimento)) || 0,
          roas: parseFloat(String(r.roas)) || 0,
          valor_total: parseFloat(String(r.valor)) || 0,
          quantidade: 1,
        };
      }).filter(r => r.editor_id);
      if (inserts.length === 0) { toast.error('Preencha ao menos uma nomenclatura.'); setValSaving(false); return; }
      const { error } = await db.from('validations').insert(inserts);
      if (error) throw error;
      toast.success(`${inserts.length} validações históricas importadas!`);
      setValConfirmed(true);
      qc.invalidateQueries({ queryKey: ['validations'] });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro na importação.');
    }
    setValSaving(false);
  };

  const confirmEvals = async () => {
    if (!monthCfg || evalRows.length === 0) return;
    setEvalSaving(true);
    try {
      const period = await getOrCreatePeriod();
      let ok = 0; let skipped = 0; let errors = 0;

      for (const row of evalRows) {
        const editor = findEditorByName(row.editor_name, editors);
        if (!editor) { skipped++; continue; }

        // Find matching vsl_entry by clickup_task_id
        const { data: entries } = await db.from('vsl_entries')
          .select('id, tipo')
          .eq('period_id', period.id)
          .eq('clickup_task_id', row.clickup_task_id);

        if (!entries || entries.length === 0) { skipped++; continue; }
        const entry = entries[0];

        const totalPts = row.retrabalho + row.qualidade + row.prazo;
        const valorCalc = calcVslKpiBonus(entry.tipo as EntryTipo, totalPts);

        // Distribute qualidade (0-10) into sub-scores: retrabalho(3), comunicacao(2), material(4), briefing(1)
        const q = row.qualidade;
        const kpi_qualidade_retrabalho = Math.min(3, Math.round(q * 0.3));
        const kpi_qualidade_comunicacao = Math.min(2, Math.round(q * 0.2));
        const kpi_qualidade_material = Math.min(4, Math.round(q * 0.4));
        const kpi_qualidade_briefing = Math.min(1, Math.round(q * 0.1));

        const evalData = {
          editor_id: editor.id,
          vsl_entry_id: entry.id,
          kpi_retrabalho: row.retrabalho,
          kpi_qualidade_retrabalho,
          kpi_qualidade_comunicacao,
          kpi_qualidade_material,
          kpi_qualidade_briefing,
          kpi_prazo: row.prazo,
          valor_calculado: valorCalc,
        };

        try {
          // Check if record already exists
          const { data: existing } = await db.from('vsl_editor_evaluations')
            .select('id')
            .eq('vsl_entry_id', entry.id)
            .eq('editor_id', editor.id);

          if (existing && existing.length > 0) {
            // Update
            const { error: upErr } = await db.from('vsl_editor_evaluations')
              .update(evalData)
              .eq('id', existing[0].id);
            if (upErr) { errors++; continue; }
          } else {
            // Insert
            const { error: inErr } = await db.from('vsl_editor_evaluations')
              .insert(evalData);
            if (inErr) { errors++; continue; }
          }
          ok++;
        } catch { errors++; }
      }

      const msgs: string[] = [`${ok} avaliações importadas`];
      if (skipped) msgs.push(`${skipped} ignoradas`);
      if (errors) msgs.push(`${errors} com erro`);
      toast.success(msgs.join(', '));
      setEvalConfirmed(true);
      qc.invalidateQueries({ queryKey: ['vsl_editor_evaluations'] });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro na importação.');
    }
    setEvalSaving(false);
  };

  const removeAdRow = (i: number) => setAdRows(r => r.filter((_, idx) => idx !== i));
  const removeVslRow = (i: number) => setVslRows(r => r.filter((_, idx) => idx !== i));
  const removeValRow = (i: number) => setValRows(r => r.filter((_, idx) => idx !== i));
  const removeEvalRow = (i: number) => setEvalRows(r => r.filter((_, idx) => idx !== i));

  const updateValRow = (i: number, patch: Partial<ValHistRow>) => {
    setValRows(prev => prev.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  };

  const addValRow = () => {
    setValRows(prev => [...prev, { editor_name: '', tipo: 'Criativo', nomenclatura: '', investimento: 0, roas: 0, valor: 0 }]);
  };

  const hasData = adRows.length > 0 || vslRows.length > 0 || pagSections.length > 0 || evalRows.length > 0;

  const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i);

  const allConfirmed = adConfirmed && vslConfirmed && valConfirmed && (evalRows.length === 0 || evalConfirmed);

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Upload className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} /> Importar Dados
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">Importe dados de qualquer período</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">Período</label>
          <Select value={selectedPeriodId} onValueChange={setSelectedPeriodId}>
            <SelectTrigger className="bg-input border-border"><SelectValue placeholder="Selecione o período" /></SelectTrigger>
            <SelectContent>
              {allPeriods.map(p => (
                <SelectItem key={p.id} value={p.id}>
                  {formatPeriodLabel(p)} {p.status === 'open' ? '(aberto)' : ''}
                </SelectItem>
              ))}
              <SelectItem value="new">+ Novo período</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {selectedPeriodId === 'new' && (
          <>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Mês</label>
              <Select value={String(newMes)} onValueChange={v => setNewMes(Number(v))}>
                <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((m, i) => <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Ano</label>
              <Select value={String(newAno)} onValueChange={v => setNewAno(Number(v))}>
                <SelectTrigger className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {YEAR_OPTIONS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </div>

      {/* Import Mode */}
      {monthCfg && (
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Modo de importação</label>
          <RadioGroup value={importMode} onValueChange={v => setImportMode(v as ImportMode)} className="flex gap-6">
            <div className="flex items-center gap-2">
              <RadioGroupItem value="dedup" id="mode-dedup" />
              <Label htmlFor="mode-dedup" className="text-sm cursor-pointer">Importar apenas novos</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="wipe" id="mode-wipe" />
              <Label htmlFor="mode-wipe" className="text-sm cursor-pointer text-destructive">Reimportar do zero</Label>
            </div>
          </RadioGroup>
          {importMode === 'wipe' && (
            <p className="text-xs text-destructive">⚠️ Todos os dados existentes de {periodLabel} serão apagados antes da importação.</p>
          )}
        </div>
      )}

      <div className="flex items-end">
        <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={!monthCfg || loading}>
          {loading ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <FileSpreadsheet className="w-4 h-4 mr-2" />}
          Selecionar Arquivo .xlsx
        </Button>
        <input ref={inputRef} type="file" accept=".xlsx" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-destructive p-4 rounded-lg bg-destructive/10 border border-destructive/20">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      {hasData && (
        <div className="space-y-4">
          {/* ── Block 1: Criativos ADs ────────────────────────────────────── */}
          <div className="nitro-card overflow-hidden">
            <button onClick={() => setExpandedBlock(expandedBlock === 'ads' ? null : 'ads')}
              className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-3">
                {adConfirmed ? <CheckCircle className="w-4 h-4" style={{ color: 'hsl(142 71% 45%)' }} /> : <span className="text-sm font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>1</span>}
                <h2 className="text-sm font-semibold">Criativos ADs</h2>
                <span className="text-xs text-muted-foreground">{adRows.length} registros</span>
              </div>
              {expandedBlock === 'ads' ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>
            {expandedBlock === 'ads' && (
              <div className="border-t border-border p-4 space-y-3">
                {adRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum dado encontrado na aba "Dados - Criativos".</p>
                ) : (
                  <>
                    <div className="overflow-x-auto max-h-60 border rounded-lg">
                      <table className="w-full text-xs">
                        <thead><tr style={{ background: 'hsl(var(--navy-600))' }}>
                          {['Editor', 'Projeto', 'Leva', 'Plataforma', 'Qtd', 'Task', 'Data', ''].map(h => (
                            <th key={h} className="px-3 py-2 text-left font-semibold text-muted-foreground">{h}</th>
                          ))}
                        </tr></thead>
                        <tbody>
                          {adRows.map((r, i) => (
                            <tr key={i} className="border-b border-border/50">
                              <td className="px-3 py-2">{r.editor_name}</td>
                              <td className="px-3 py-2">{r.projeto}</td>
                              <td className="px-3 py-2">{r.leva}</td>
                              <td className="px-3 py-2">{r.plataforma}</td>
                              <td className="px-3 py-2 mono font-semibold">{r.quantidade}</td>
                              <td className="px-3 py-2 mono">{r.task_code || '—'}</td>
                              <td className="px-3 py-2">{r.data}</td>
                              <td className="px-3 py-2">
                                <button onClick={() => removeAdRow(i)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Button onClick={() => withWipeCheck(confirmAds)} disabled={adSaving || adConfirmed}
                      style={adConfirmed ? {} : { background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                      {adSaving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : adConfirmed ? <CheckCircle className="w-4 h-4 mr-2" /> : null}
                      {adConfirmed ? 'Bloco confirmado' : 'Confirmar este bloco'}
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* ── Block 2: VSL / Lead / ML ──────────────────────────────────── */}
          <div className="nitro-card overflow-hidden">
            <button onClick={() => setExpandedBlock(expandedBlock === 'vsl' ? null : 'vsl')}
              className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-3">
                {vslConfirmed ? <CheckCircle className="w-4 h-4" style={{ color: 'hsl(142 71% 45%)' }} /> : <span className="text-sm font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>2</span>}
                <h2 className="text-sm font-semibold">VSL / Lead / ML</h2>
                <span className="text-xs text-muted-foreground">{vslRows.length} registros</span>
              </div>
              {expandedBlock === 'vsl' ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>
            {expandedBlock === 'vsl' && (
              <div className="border-t border-border p-4 space-y-3">
                {vslRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum dado encontrado na aba "Dados - VSL, ML, Lead".</p>
                ) : (
                  <>
                    <div className="overflow-x-auto max-h-60 border rounded-lg">
                      <table className="w-full text-xs">
                        <thead><tr style={{ background: 'hsl(var(--navy-600))' }}>
                          {['Tipo', 'Título', 'Editores', 'Copy', 'Data', 'ID da Task', ''].map(h => (
                            <th key={h} className="px-3 py-2 text-left font-semibold text-muted-foreground">{h}</th>
                          ))}
                        </tr></thead>
                        <tbody>
                          {vslRows.map((r, i) => (
                            <tr key={i} className="border-b border-border/50">
                              <td className="px-3 py-2 font-semibold">{r.tipo}</td>
                              <td className="px-3 py-2">{r.titulo}</td>
                              <td className="px-3 py-2 text-muted-foreground">{r.editors.join(', ')}</td>
                              <td className="px-3 py-2">{r.copy}</td>
                              <td className="px-3 py-2">{r.data}</td>
                              <td className="px-3 py-2 font-mono text-muted-foreground">{r.clickup_task_id}</td>
                              <td className="px-3 py-2">
                                <button onClick={() => removeVslRow(i)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-muted-foreground">⚠️ Entradas históricas são importadas sem avaliações de KPI.</p>
                    <Button onClick={() => withWipeCheck(confirmVsl)} disabled={vslSaving || vslConfirmed}
                      style={vslConfirmed ? {} : { background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                      {vslSaving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : vslConfirmed ? <CheckCircle className="w-4 h-4 mr-2" /> : null}
                      {vslConfirmed ? 'Bloco confirmado' : 'Confirmar este bloco'}
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* ── Block 3: Fechamento Reference (sub-tables) ────────────────── */}
          <div className="nitro-card overflow-hidden">
            <button onClick={() => setExpandedBlock(expandedBlock === 'pag' ? null : 'pag')}
              className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-muted-foreground">3</span>
                <h2 className="text-sm font-semibold">Fechamento (Referência)</h2>
                <span className="text-xs text-muted-foreground">{pagSections.length} seções</span>
              </div>
              {expandedBlock === 'pag' ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>
            {expandedBlock === 'pag' && (
              <div className="border-t border-border p-4 space-y-4">
                {pagSections.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum dado encontrado na aba "Pagamentos".</p>
                ) : (
                  pagSections.map((section, si) => {
                    const titleLower = section.title.toLowerCase();
                    const hasPercentual = titleLower.includes('qualidade');
                    const isValoresFinais = titleLower.includes('valores finais') || titleLower.includes('valor final');
                    const hasQuantidade = !hasPercentual && !isValoresFinais;

                    return (
                      <div key={si} className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{section.title}</p>
                        <div className="overflow-x-auto border rounded-lg">
                          <table className="w-full text-xs">
                            <thead><tr style={{ background: 'hsl(var(--navy-600))' }}>
                              <th className="px-3 py-2 text-left font-semibold text-muted-foreground">Editor</th>
                              {hasPercentual && <th className="px-3 py-2 text-left font-semibold text-muted-foreground">% ou x</th>}
                              {hasQuantidade && <th className="px-3 py-2 text-left font-semibold text-muted-foreground">Quantidade</th>}
                              <th className="px-3 py-2 text-left font-semibold text-muted-foreground">Valor</th>
                            </tr></thead>
                            <tbody>
                              {section.rows.map((r, ri) => (
                                <tr key={ri} className="border-b border-border/50">
                                  <td className="px-3 py-2 font-medium">{r.editor}</td>
                                  {hasPercentual && <td className="px-3 py-2 mono">{r.percentual}</td>}
                                  {hasQuantidade && <td className="px-3 py-2 mono">{r.quantidade}</td>}
                                  <td className="px-3 py-2 mono font-semibold" style={{ color: isValoresFinais ? 'hsl(var(--electric-blue))' : undefined }}>{r.valor}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })
                )}
                <p className="text-xs text-muted-foreground">Tabela apenas para referência — cruze com os dados importados nos blocos acima.</p>
              </div>
            )}
          </div>

          {/* ── Block 4: Validações Históricas (manual entry) ─────────────── */}
          <div className="nitro-card overflow-hidden">
            <button onClick={() => setExpandedBlock(expandedBlock === 'val' ? null : 'val')}
              className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-3">
                {valConfirmed ? <CheckCircle className="w-4 h-4" style={{ color: 'hsl(142 71% 45%)' }} /> : <span className="text-sm font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>4</span>}
                <h2 className="text-sm font-semibold">Validações Históricas</h2>
                <span className="text-xs text-muted-foreground">{valRows.length} registros</span>
              </div>
              {expandedBlock === 'val' ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>
            {expandedBlock === 'val' && (
              <div className="border-t border-border p-4 space-y-3">
                <p className="text-xs text-muted-foreground">Preencha nomenclatura, investimento e ROAS para cada validação identificada no fechamento. Editores e valores são pré-preenchidos.</p>

                {valRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma validação encontrada no fechamento.</p>
                ) : (
                  <div className="space-y-3">
                    {valRows.map((r, i) => (
                      <div key={i} className="p-3 rounded-lg border border-border/50 space-y-2" style={{ background: 'hsl(var(--navy-600))' }}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold">{r.editor_name}</span>
                            <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'hsl(var(--electric-blue) / 0.15)', color: 'hsl(var(--electric-blue))' }}>{r.tipo}</span>
                          </div>
                          <button onClick={() => removeValRow(i)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                          <div className="col-span-2 md:col-span-1 space-y-1">
                            <Label className="text-xs">Editor</Label>
                            <Input value={r.editor_name} onChange={e => updateValRow(i, { editor_name: e.target.value })}
                              className="bg-input border-border text-xs h-8" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Tipo</Label>
                            <Select value={r.tipo} onValueChange={v => updateValRow(i, { tipo: v })}>
                              <SelectTrigger className="bg-input border-border text-xs h-8"><SelectValue /></SelectTrigger>
                              <SelectContent>{VAL_TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-2 md:col-span-1 space-y-1">
                            <Label className="text-xs">Nomenclatura <span className="text-destructive">*</span></Label>
                            <Input value={r.nomenclatura} onChange={e => updateValRow(i, { nomenclatura: e.target.value })}
                              placeholder="ex: [407][MG]..." className="bg-input border-border text-xs h-8 font-mono" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Investimento (US$)</Label>
                            <Input type="number" value={r.investimento || ''} onChange={e => updateValRow(i, { investimento: parseFloat(e.target.value) || 0 })}
                              className="bg-input border-border text-xs h-8 font-mono" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">ROAS</Label>
                            <Input type="number" step="0.01" value={r.roas || ''} onChange={e => updateValRow(i, { roas: parseFloat(e.target.value) || 0 })}
                              className="bg-input border-border text-xs h-8 font-mono" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Valor (R$)</Label>
                            <Input type="number" value={r.valor || ''} onChange={e => updateValRow(i, { valor: parseFloat(e.target.value) || 0 })}
                              className="bg-input border-border text-xs h-8 font-mono" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <Button variant="outline" size="sm" onClick={addValRow}>
                    <Plus className="w-3 h-3 mr-1" /> Adicionar linha
                  </Button>
                  <Button onClick={() => withWipeCheck(confirmVal)} disabled={valSaving || valConfirmed}
                    style={valConfirmed ? {} : { background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                    {valSaving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : valConfirmed ? <CheckCircle className="w-4 h-4 mr-2" /> : null}
                    {valConfirmed ? 'Bloco confirmado' : 'Confirmar este bloco'}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* ── Block 5: Avaliação VSL ────────────────────────────────────── */}
          {evalRows.length > 0 && (
            <div className="nitro-card overflow-hidden">
              <button onClick={() => setExpandedBlock(expandedBlock === 'eval' ? null : 'eval')}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-3">
                  {evalConfirmed ? <CheckCircle className="w-4 h-4" style={{ color: 'hsl(142 71% 45%)' }} /> : <span className="text-sm font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>5</span>}
                  <h2 className="text-sm font-semibold">Avaliação VSL</h2>
                  <span className="text-xs text-muted-foreground">{evalRows.length} registros</span>
                </div>
                {expandedBlock === 'eval' ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
              </button>
              {expandedBlock === 'eval' && (
                <div className="border-t border-border p-4 space-y-3">
                  <div className="overflow-x-auto max-h-60 border rounded-lg">
                    <table className="w-full text-xs">
                      <thead><tr style={{ background: 'hsl(var(--navy-600))' }}>
                        {['Editor', 'Task ID', 'Retrabalho', 'Qualidade', 'Prazo', 'Total', 'Valor', ''].map(h => (
                          <th key={h} className="px-3 py-2 text-left font-semibold text-muted-foreground">{h}</th>
                        ))}
                      </tr></thead>
                      <tbody>
                        {evalRows.map((r, i) => (
                          <tr key={i} className="border-b border-border/50">
                            <td className="px-3 py-2">{r.editor_name}</td>
                            <td className="px-3 py-2 mono">{r.clickup_task_id}</td>
                            <td className="px-3 py-2 mono">{r.retrabalho}</td>
                            <td className="px-3 py-2 mono">{r.qualidade}</td>
                            <td className="px-3 py-2 mono">{r.prazo}</td>
                            <td className="px-3 py-2 mono font-semibold">{r.total}</td>
                            <td className="px-3 py-2 mono font-semibold">{formatCurrency(r.valor)}</td>
                            <td className="px-3 py-2">
                              <button onClick={() => removeEvalRow(i)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground">⚠️ Avaliações serão vinculadas às entradas VSL pelo Task ID. Entradas não encontradas serão ignoradas.</p>
                  <Button onClick={() => withWipeCheck(confirmEvals)} disabled={evalSaving || evalConfirmed}
                    style={evalConfirmed ? {} : { background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
                    {evalSaving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : evalConfirmed ? <CheckCircle className="w-4 h-4 mr-2" /> : null}
                    {evalConfirmed ? 'Bloco confirmado' : 'Confirmar este bloco'}
                  </Button>
                </div>
              )}
            </div>
          )}

          {allConfirmed && (
            <div className="nitro-card p-6 text-center border" style={{ borderColor: 'hsl(142 71% 45% / 0.3)', background: 'hsl(142 71% 45% / 0.05)' }}>
              <CheckCircle className="w-10 h-10 mx-auto mb-3" style={{ color: 'hsl(142 71% 45%)' }} />
              <p className="font-semibold">Importação concluída!</p>
              <p className="text-sm text-muted-foreground mt-1">Todos os blocos foram confirmados. O período foi marcado como fechado.</p>
            </div>
          )}
        </div>
      )}

      <AlertDialog open={showWipeConfirm} onOpenChange={open => { if (!open) { setShowWipeConfirm(false); setPendingWipeAction(null); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reimportar do zero</AlertDialogTitle>
            <AlertDialogDescription>
              Isso irá <strong>APAGAR todos os dados</strong> de {periodLabel} (criativos, VSL, validações) e reimportar do arquivo. Esta ação não pode ser desfeita. Confirmar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={executeWipe} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Apagar e reimportar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
