import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useOpenPeriod, usePeriods, useEditors, formatPeriodLabel } from '@/hooks/useData';
import { formatCurrency, formatUSD, calcAdsValue, MONTH_NAMES } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Link } from 'react-router-dom';
import { Zap, Film, Megaphone, Star, CheckSquare, FileText, BarChart2, Plus, CalendarDays, Clock, AlertCircle, X, RotateCcw, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from 'sonner';

type SheetType = 'ads' | 'vsl' | 'validacoes' | 'editores' | null;

export default function DashboardPage() {
  const qc = useQueryClient();
  const { data: openPeriod, isLoading: periodLoading } = useOpenPeriod();
  const { data: periods = [] } = usePeriods();
  const { data: editors = [] } = useEditors();
  const [creating, setCreating] = useState(false);
  const [showPeriodPicker, setShowPeriodPicker] = useState(false);
  const [selectedViewPeriod, setSelectedViewPeriod] = useState<string>('');
  const [expandedEditor, setExpandedEditor] = useState<string | null>(null);
  const [activeSheet, setActiveSheet] = useState<SheetType>(null);

  const now = new Date();
  const [pickerMes, setPickerMes] = useState(now.getMonth() + 1);
  const [pickerAno, setPickerAno] = useState(now.getFullYear());

  // Default view period to open period
  useEffect(() => {
    if (periods.length > 0 && !selectedViewPeriod) {
      const open = periods.find(p => p.status === 'open');
      setSelectedViewPeriod(open ? open.id : periods[0].id);
    }
  }, [periods, selectedViewPeriod]);

  const viewPeriod = periods.find(p => p.id === selectedViewPeriod);

  const daysLeft = openPeriod
    ? Math.max(0, openPeriod.prazo - now.getDate())
    : null;

  // Fetch data for selected view period
  const { data: adEntries = [] } = useQuery({
    queryKey: ['ad_entries', selectedViewPeriod, 'dash'],
    enabled: !!selectedViewPeriod,
    queryFn: async () => {
      const { data } = await db.from('ad_entries').select('*').eq('period_id', selectedViewPeriod);
      return data ?? [];
    },
  });

  const { data: vslEntries = [] } = useQuery({
    queryKey: ['vsl_entries', selectedViewPeriod, 'dash'],
    enabled: !!selectedViewPeriod,
    queryFn: async () => {
      const { data } = await db.from('vsl_entries').select('*').eq('period_id', selectedViewPeriod);
      return data ?? [];
    },
  });

  // Two-step query: fetch vsl_entry IDs for period, then get evals — no dependency on vslEntries state
  const { data: vslEvals = [] } = useQuery({
    queryKey: ['vsl_editor_evaluations', selectedViewPeriod, 'dash_full'],
    enabled: !!selectedViewPeriod,
    queryFn: async () => {
      // Step 1: get vsl_entry IDs and tipos for this period
      const { data: entries } = await db.from('vsl_entries').select('id,tipo').eq('period_id', selectedViewPeriod);
      if (!entries || entries.length === 0) return [];
      const ids = entries.map(v => v.id);
      const tipoMap = Object.fromEntries(entries.map(v => [v.id, v.tipo]));
      // Step 2: get evaluations
      const { data } = await db.from('vsl_editor_evaluations').select('*').in('vsl_entry_id', ids);
      return (data ?? []).map((ev: any) => ({
        ...ev,
        editor_id: ev.editor_id,
        tipo: tipoMap[ev.vsl_entry_id] ?? '',
        valor_calculado: Number(ev.valor_calculado),
      }));
    },
  });

  const { data: valEntries = [] } = useQuery({
    queryKey: ['validations', selectedViewPeriod, 'dash'],
    enabled: !!selectedViewPeriod,
    queryFn: async () => {
      const { data } = await db.from('validations').select('*').eq('period_id', selectedViewPeriod);
      return data ?? [];
    },
  });

  const { data: qualEntries = [] } = useQuery({
    queryKey: ['qualidade_levas', selectedViewPeriod, 'dash'],
    enabled: !!selectedViewPeriod,
    queryFn: async () => {
      const { data } = await db.from('qualidade_levas').select('*').eq('period_id', selectedViewPeriod);
      return data ?? [];
    },
  });

  const { data: adjEntries = [] } = useQuery({
    queryKey: ['manual_adjustments', selectedViewPeriod, 'dash'],
    enabled: !!selectedViewPeriod,
    queryFn: async () => {
      const { data } = await db.from('manual_adjustments').select('*').eq('period_id', selectedViewPeriod);
      return data ?? [];
    },
  });

  // Summary stats
  const totalAds = adEntries.reduce((s: number, a: any) => s + (a.quantidade ?? 0), 0);
  const totalVsl = vslEntries.filter((v: any) => v.tipo === 'VSL').length;
  const totalTroca = vslEntries.filter((v: any) => ['Troca','Upsell'].includes(v.tipo)).length;
  const totalLead = vslEntries.filter((v: any) => v.tipo === 'Lead').length;
  const totalMl = vslEntries.filter((v: any) => v.tipo === 'ML').length;
  const totalValValue = valEntries.reduce((s: number, v: any) => s + Number(v.valor_total ?? 0), 0);

  // Editor name lookup helper
  const editorName = (id: string) => editors.find(e => e.id === id)?.nome ?? '—';

  // Debug: check editor_ids format
  console.log('vslEntries sample:', vslEntries.slice(0, 3).map((v: any) => ({ id: v.id, tipo: v.tipo, editor_ids: v.editor_ids })));
  console.log('Editors list:', editors.map((ed: any) => ({ id: ed.id, nome: ed.nome })));

  // Nickname map for matching editor names/aliases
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

  const isEditorMatch = (eid: string, editor: any) => {
    if (eid === editor.id) return true;
    const eidLower = eid?.toLowerCase();
    const nomeLower = editor.nome?.toLowerCase();
    if (eidLower === nomeLower) return true;
    const eidAliases = NICKNAME_MAP[eidLower] ?? [eidLower];
    const nomeAliases = NICKNAME_MAP[nomeLower] ?? [nomeLower];
    return eidAliases.some((a: string) => nomeAliases.includes(a));
  };

  // Per-editor production breakdown
  const editorProduction = editors.map(ed => {
    const edAdsValor = adEntries.filter((a: any) => a.editor_id === ed.id).reduce((s: number, a: any) => s + (Number(a.valor) || 0), 0);
    const adsBonus = calcAdsValue(edAdsValor);
    // Counts from vsl_entries (always available even without evaluations)
    const myVslEntries = vslEntries.filter((v: any) => {
      const eids = v.editor_ids ?? [];
      return eids.some((eid: string) => isEditorMatch(eid, ed));
    });
    const vslCount = myVslEntries.filter((v: any) => ['VSL','Troca','Upsell'].includes(v.tipo)).length;
    const leadCount = myVslEntries.filter((v: any) => v.tipo === 'Lead').length;
    const mlCount = myVslEntries.filter((v: any) => v.tipo === 'ML').length;

    // Bonus values: use evaluations when available, fallback rates otherwise
    const FALLBACK_RATES: Record<string, number> = { VSL: 330, Troca: 180, Lead: 190, ML: 160, Upsell: 140 };
    let vslBonus = 0, leadBonus = 0, mlBonus = 0;
    myVslEntries.forEach((v: any) => {
      const evalRecord = vslEvals.find((ev: any) => ev.vsl_entry_id === v.id && ev.editor_id === ed.id);
      const value = evalRecord ? evalRecord.valor_calculado : (FALLBACK_RATES[v.tipo] ?? 0);
      if (['VSL','Troca','Upsell'].includes(v.tipo)) vslBonus += value;
      else if (v.tipo === 'Lead') leadBonus += value;
      else if (v.tipo === 'ML') mlBonus += value;
    });
    const myQual = qualEntries.find((q: any) => q.editor_id === ed.id);
    const qualBonus = myQual ? Number((myQual as any).valor_bonus) : 0;
    const valTotal = valEntries.filter((v: any) => v.editor_id === ed.id).reduce((s: number, v: any) => s + Number(v.valor_total), 0);
    const valCount = valEntries.filter((v: any) => v.editor_id === ed.id).length;
    const adjTotal = adjEntries.filter((a: any) => a.editor_id === ed.id).reduce((s: number, a: any) => s + (Number(a.valor_ajustado) - Number(a.valor_original)), 0);
    const totalBonif = adsBonus + vslBonus + leadBonus + mlBonus + qualBonus + valTotal + adjTotal;
    return { editor: ed, edAds: edAdsValor, adsBonus, vslCount, vslBonus, leadCount, leadBonus, mlCount, mlBonus, qualBonus, valCount, valTotal, adjTotal, totalBonif };
  }).filter(x => x.edAds > 0 || x.vslCount > 0 || x.leadCount > 0 || x.mlCount > 0 || x.valCount > 0 || x.qualBonus > 0);

  const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  const createPeriod = async () => {
    setCreating(true);
    const { error } = await db.from('periods').insert({ mes: pickerMes, ano: pickerAno, status: 'open', prazo: 11 });
    if (error) {
      if (error.code === '23505') toast.error('Período deste mês já existe!');
      else toast.error('Erro ao criar período: ' + error.message);
    } else {
      toast.success(`Período ${MONTH_NAMES[pickerMes - 1]}/${pickerAno} criado!`);
      qc.invalidateQueries({ queryKey: ['periods'] });
      setShowPeriodPicker(false);
    }
    setCreating(false);
  };

  const closePeriod = async () => {
    if (!openPeriod) return;
    await db.from('periods').update({ status: 'closed' }).eq('id', openPeriod.id);
    qc.invalidateQueries({ queryKey: ['periods'] });
    toast.success('Período fechado!');
  };

  const [reopenTarget, setReopenTarget] = useState<typeof periods[0] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<typeof periods[0] | null>(null);

  const handleReopenClick = (p: typeof periods[0]) => {
    if (openPeriod) { toast.warning('Feche o período atual antes de reabrir outro.'); return; }
    setReopenTarget(p);
  };

  const confirmReopen = async () => {
    if (!reopenTarget) return;
    await db.from('periods').update({ status: 'open' }).eq('id', reopenTarget.id);
    qc.invalidateQueries({ queryKey: ['periods'] });
    toast.success(`${formatPeriodLabel(reopenTarget)} reaberto!`);
    setReopenTarget(null);
  };

  const handleDeleteClick = (p: typeof periods[0]) => {
    if (p.status === 'open') { toast.warning('Feche o período antes de deletar.'); return; }
    setDeleteTarget(p);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { data: vslIds } = await db.from('vsl_entries').select('id').eq('period_id', deleteTarget.id);
      if (vslIds && vslIds.length > 0) {
        await db.from('vsl_editor_evaluations').delete().in('vsl_entry_id', vslIds.map(v => v.id));
      }
      await db.from('vsl_entries').delete().eq('period_id', deleteTarget.id);
      await db.from('ad_entries').delete().eq('period_id', deleteTarget.id);
      await db.from('validations').delete().eq('period_id', deleteTarget.id);
      await db.from('qualidade_levas').delete().eq('period_id', deleteTarget.id);
      await db.from('manual_adjustments').delete().eq('period_id', deleteTarget.id);
      await db.from('monthly_closings').delete().eq('period_id', deleteTarget.id);
      await db.from('periods').delete().eq('id', deleteTarget.id);
      qc.invalidateQueries();
      toast.success(`Período ${formatPeriodLabel(deleteTarget)} deletado com sucesso.`);
    } catch (err: any) {
      toast.error('Erro ao deletar período: ' + (err?.message ?? 'desconhecido'));
    }
    setDeleteTarget(null);
  };

  const QUICK_ACTIONS = [
    { path: '/vsl', label: 'Nova Entrada VSL', icon: Film, color: 'hsl(217 91% 60%)' },
    { path: '/ads', label: 'Registrar AD', icon: Megaphone, color: 'hsl(142 71% 45%)' },
    { path: '/qualidade', label: 'Qualidade Levas', icon: Star, color: 'hsl(38 92% 50%)' },
    { path: '/validacoes', label: 'Validação', icon: CheckSquare, color: 'hsl(280 70% 60%)' },
    { path: '/fechamento', label: 'Fechamento', icon: FileText, color: 'hsl(199 89% 48%)' },
    { path: '/performance', label: 'Performance', icon: BarChart2, color: 'hsl(217 91% 60%)' },
  ];

  // Sheet rendering helpers
  const renderAdsSheet = () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Editor</TableHead>
          <TableHead>Projeto</TableHead>
          <TableHead>Leva</TableHead>
          <TableHead>Plataforma</TableHead>
          <TableHead className="text-right">Qtd</TableHead>
          <TableHead>Task Code</TableHead>
          <TableHead>Data</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {adEntries.length === 0 ? (
          <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Nenhum AD neste período</TableCell></TableRow>
        ) : adEntries.map((a: any) => (
          <TableRow key={a.id}>
            <TableCell className="font-medium">{editorName(a.editor_id)}</TableCell>
            <TableCell>{a.projeto}</TableCell>
            <TableCell>{a.leva}</TableCell>
            <TableCell>{a.plataforma}</TableCell>
            <TableCell className="text-right mono">{a.quantidade}</TableCell>
            <TableCell className="mono text-xs">{a.task_code || (a.sem_task ? 'Sem task' : '—')}</TableCell>
            <TableCell className="text-xs">{a.data}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const renderVslSheet = () => {
    const grouped = ['VSL', 'Lead', 'ML', 'Troca', 'Upsell'];
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tipo</TableHead>
            <TableHead>Título</TableHead>
            <TableHead>Editores</TableHead>
            <TableHead>Copy</TableHead>
            <TableHead className="text-right">KPI Total</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead>Data</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vslEntries.length === 0 ? (
            <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Nenhuma entrada neste período</TableCell></TableRow>
          ) : grouped.flatMap(tipo =>
            vslEntries.filter((v: any) => v.tipo === tipo).map((v: any) => {
              const SHEET_FALLBACK: Record<string, number> = { VSL: 330, Troca: 180, Lead: 190, ML: 160, Upsell: 140 };
              const editorIds = v.editor_ids ?? [];
              const totalValor = editorIds.reduce((s: number, eid: string) => {
                const resolvedId = editors.find((e: any) => e.id === eid)?.id
                  ?? editors.find((e: any) => isEditorMatch(eid, e))?.id;
                const evalRecord = resolvedId
                  ? vslEvals.find((ev: any) => ev.vsl_entry_id === v.id && ev.editor_id === resolvedId)
                  : null;
                return s + (evalRecord ? evalRecord.valor_calculado : (SHEET_FALLBACK[v.tipo] ?? 0));
              }, 0);
              const entryEvals = vslEvals.filter((ev: any) => ev.vsl_entry_id === v.id);
              const avgKpi = entryEvals.length > 0 ? Math.round(entryEvals.reduce((s: number, ev: any) => s + Number(ev.total_pts ?? 0), 0) / entryEvals.length) : 0;
              const editorNames = (v.editor_ids ?? []).map((eid: string) => {
                const byId = editors.find((e: any) => e.id === eid);
                if (byId) return byId.nome;
                const byName = editors.find((e: any) => isEditorMatch(eid, e));
                return byName ? byName.nome : eid;
              }).join(', ');
              return (
                <TableRow key={v.id}>
                  <TableCell>
                    <span className="px-2 py-0.5 rounded text-xs font-medium" style={{
                      background: tipo === 'VSL' ? 'hsl(217 91% 60% / 0.15)' : tipo === 'Lead' ? 'hsl(142 71% 45% / 0.15)' : tipo === 'ML' ? 'hsl(38 92% 50% / 0.15)' : 'hsl(280 70% 60% / 0.15)',
                      color: tipo === 'VSL' ? 'hsl(217 91% 60%)' : tipo === 'Lead' ? 'hsl(142 71% 45%)' : tipo === 'ML' ? 'hsl(38 92% 50%)' : 'hsl(280 70% 60%)',
                    }}>{tipo}</span>
                  </TableCell>
                  <TableCell className="font-medium">{v.titulo}</TableCell>
                  <TableCell className="text-xs">{editorNames || '—'}</TableCell>
                  <TableCell className="text-xs">{v.copy || '—'}</TableCell>
                  <TableCell className="text-right mono">{avgKpi}</TableCell>
                  <TableCell className="text-right mono">{formatCurrency(totalValor)}</TableCell>
                  <TableCell className="text-xs">{v.data}</TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    );
  };

  const renderValidacoesSheet = () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Editor</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Nomenclatura</TableHead>
          <TableHead className="text-right">Investimento (US$)</TableHead>
          <TableHead className="text-right">ROAS</TableHead>
          <TableHead className="text-right">Valor</TableHead>
          <TableHead>Data</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {valEntries.length === 0 ? (
          <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Nenhuma validação neste período</TableCell></TableRow>
        ) : valEntries.map((v: any) => (
          <TableRow key={v.id}>
            <TableCell className="font-medium">{editorName(v.editor_id)}</TableCell>
            <TableCell>{v.tipo}</TableCell>
            <TableCell>{v.material}</TableCell>
            <TableCell className="text-right mono">{v.investimento ? formatUSD(Number(v.investimento)) : '—'}</TableCell>
            <TableCell className="text-right mono">{v.roas ? Number(v.roas).toFixed(2) : '—'}</TableCell>
            <TableCell className="text-right mono">{formatCurrency(Number(v.valor_total))}</TableCell>
            <TableCell className="text-xs">{v.created_at?.slice(0, 10)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const renderEditoresSheet = () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nome</TableHead>
          <TableHead>Cargo</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {editors.map(ed => (
          <TableRow key={ed.id}>
            <TableCell className="font-medium">{ed.nome}</TableCell>
            <TableCell>{ed.cargo}</TableCell>
            <TableCell>{ed.tipo}</TableCell>
            <TableCell>
              <span className={ed.status === 'active' ? 'badge-status-open' : 'badge-status-closed'}>
                {ed.status === 'active' ? 'Ativo' : 'Inativo'}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const sheetConfig: Record<string, { title: string; render: () => JSX.Element }> = {
    ads: { title: `Total ADs — ${viewPeriod ? formatPeriodLabel(viewPeriod) : ''}`, render: renderAdsSheet },
    vsl: { title: `VSL / Lead / ML — ${viewPeriod ? formatPeriodLabel(viewPeriod) : ''}`, render: renderVslSheet },
    validacoes: { title: `Validações — ${viewPeriod ? formatPeriodLabel(viewPeriod) : ''}`, render: renderValidacoesSheet },
    editores: { title: 'Editores Ativos', render: renderEditoresSheet },
  };

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold gradient-text">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex gap-2">
          {!openPeriod && !periodLoading && !showPeriodPicker && (
            <Button onClick={() => setShowPeriodPicker(true)}
              style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
              <Plus className="w-4 h-4 mr-2" /> Criar Período
            </Button>
          )}
          {openPeriod && (
            <Button onClick={closePeriod} variant="outline" size="sm">Fechar Período</Button>
          )}
        </div>
      </div>

      {/* Period Picker */}
      {showPeriodPicker && (
        <div className="nitro-card p-5 border"
          style={{ borderColor: 'hsl(var(--electric-blue) / 0.4)', background: 'hsl(var(--electric-blue) / 0.05)' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Criar Novo Período</h2>
            <button onClick={() => setShowPeriodPicker(false)} className="text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-end gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Mês</label>
              <Select value={String(pickerMes)} onValueChange={v => setPickerMes(Number(v))}>
                <SelectTrigger className="bg-input border-border w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((m, i) => <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Ano</label>
              <Select value={String(pickerAno)} onValueChange={v => setPickerAno(Number(v))}>
                <SelectTrigger className="bg-input border-border w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {YEAR_OPTIONS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={createPeriod} disabled={creating}
              style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}>
              {creating ? 'Criando...' : `Criar ${MONTH_NAMES[pickerMes - 1]}/${pickerAno}`}
            </Button>
          </div>
        </div>
      )}

      {/* Period Status */}
      {periodLoading ? null : openPeriod ? (
        <div className="nitro-card p-5 border flex items-center justify-between"
          style={{ borderColor: 'hsl(var(--electric-blue) / 0.3)', background: 'hsl(var(--electric-blue) / 0.05)' }}>
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: 'hsl(142 71% 45%)' }} />
            <div>
              <p className="font-semibold">{formatPeriodLabel(openPeriod)}</p>
              <p className="text-xs text-muted-foreground">Período aberto</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <span className={daysLeft === 0 ? 'text-destructive font-bold' : daysLeft && daysLeft <= 3 ? 'text-warning font-semibold' : 'text-muted-foreground'}>
              {daysLeft === 0 ? 'Prazo hoje!' : `${daysLeft} dias para o prazo`}
            </span>
          </div>
        </div>
      ) : (
        !showPeriodPicker && (
          <div className="nitro-card p-4 border border-warning/30 bg-warning/5 flex items-center gap-3 text-sm">
            <AlertCircle className="w-4 h-4 text-warning" /> Nenhum período aberto. Clique em "Criar Período" para começar.
          </div>
        )
      )}

      {/* Period View Selector + Stats */}
      {periods.length > 0 && (
        <>
          <div className="flex items-center gap-3">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Visualizando:</p>
            <Select value={selectedViewPeriod} onValueChange={setSelectedViewPeriod}>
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
          </div>

          {/* Stats — Clickable */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {([
              { key: 'ads' as const, label: 'Total ADs', value: totalAds, sub: 'produzidos', color: 'hsl(217 91% 60%)' },
              { key: 'vsl' as const, label: 'VSL / Troca / Lead / ML', value: `${totalVsl} / ${totalTroca} / ${totalLead} / ${totalMl}`, sub: 'entregas', color: 'hsl(142 71% 45%)' },
              { key: 'validacoes' as const, label: 'Total Validações', value: formatCurrency(totalValValue), sub: `${valEntries.length} validações`, color: 'hsl(38 92% 50%)' },
              { key: 'editores' as const, label: 'Editores Ativos', value: editors.length, sub: 'no time', color: 'hsl(280 70% 60%)' },
            ] as const).map(s => (
              <button
                key={s.key}
                onClick={() => setActiveSheet(s.key)}
                className="stat-card text-left cursor-pointer hover:ring-1 hover:ring-primary/30 transition-all"
              >
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className="text-2xl font-black mono mt-1" style={{ color: s.color }}>{s.value}</p>
                <p className="text-xs text-muted-foreground">{s.sub}</p>
              </button>
            ))}
          </div>

          {/* Production Details per Editor */}
          {editorProduction.length > 0 && (
            <div className="nitro-card overflow-hidden">
              <div className="px-6 py-4 border-b border-border">
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <Zap className="w-4 h-4" style={{ color: 'hsl(var(--electric-blue))' }} />
                  Produção por Editor — {viewPeriod ? formatPeriodLabel(viewPeriod) : ''}
                </h2>
              </div>
              <div className="divide-y divide-border/50">
                {editorProduction.map(ep => (
                  <div key={ep.editor.id}>
                    <button
                      onClick={() => setExpandedEditor(expandedEditor === ep.editor.id ? null : ep.editor.id)}
                      className="w-full px-6 py-3 flex items-center justify-between hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-sm font-medium">{ep.editor.nome}</p>
                          <p className="text-xs text-muted-foreground">{ep.editor.cargo}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="mono font-bold text-sm" style={{ color: 'hsl(var(--electric-blue))' }}>
                          {formatCurrency(ep.totalBonif)}
                        </span>
                        {expandedEditor === ep.editor.id
                          ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                          : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                      </div>
                    </button>
                    {expandedEditor === ep.editor.id && (
                      <div className="px-6 pb-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                        <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <p className="text-xs text-muted-foreground">ADs</p>
                          <p className="mono font-bold text-sm">{ep.edAds}</p>
                          <p className="text-xs mono" style={{ color: 'hsl(217 91% 60%)' }}>{formatCurrency(ep.adsBonus)}</p>
                        </div>
                        <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <p className="text-xs text-muted-foreground">VSL/Troca/Up</p>
                          <p className="mono font-bold text-sm">{ep.vslCount}</p>
                          <p className="text-xs mono" style={{ color: 'hsl(217 91% 60%)' }}>{formatCurrency(ep.vslBonus)}</p>
                        </div>
                        <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <p className="text-xs text-muted-foreground">Lead</p>
                          <p className="mono font-bold text-sm">{ep.leadCount}</p>
                          <p className="text-xs mono" style={{ color: 'hsl(142 71% 45%)' }}>{formatCurrency(ep.leadBonus)}</p>
                        </div>
                        <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <p className="text-xs text-muted-foreground">ML</p>
                          <p className="mono font-bold text-sm">{ep.mlCount}</p>
                          <p className="text-xs mono" style={{ color: 'hsl(38 92% 50%)' }}>{formatCurrency(ep.mlBonus)}</p>
                        </div>
                        <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <p className="text-xs text-muted-foreground">Validações</p>
                          <p className="mono font-bold text-sm">{ep.valCount}</p>
                          <p className="text-xs mono" style={{ color: 'hsl(280 70% 60%)' }}>{formatCurrency(ep.valTotal)}</p>
                        </div>
                        <div className="p-3 rounded-lg" style={{ background: 'hsl(var(--navy-600))' }}>
                          <p className="text-xs text-muted-foreground">Qualidade</p>
                          <p className="mono font-bold text-sm" style={{ color: 'hsl(199 89% 48%)' }}>{formatCurrency(ep.qualBonus)}</p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Quick Actions */}
      <div>
        <p className="section-header">Ações Rápidas</p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {QUICK_ACTIONS.map(({ path, label, icon: Icon, color }) => (
            <Link key={path} to={path}
              className="nitro-card p-4 flex flex-col items-center gap-2 text-center hover:border-primary/40 transition-all group">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
                style={{ background: `${color}22` }}>
                <Icon className="w-5 h-5" style={{ color }} />
              </div>
              <span className="text-xs font-medium">{label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Periods */}
      {periods.length > 0 && (
        <div className="nitro-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <CalendarDays className="w-4 h-4" style={{ color: 'hsl(var(--electric-blue))' }} />
              Histórico de Períodos
            </h2>
          </div>
          <div className="divide-y divide-border/50">
            {periods.slice(0, 6).map(p => (
              <div key={p.id} className="px-6 py-3 flex items-center justify-between text-sm">
                <span className="font-medium">{formatPeriodLabel(p)}</span>
                <div className="flex items-center gap-2">
                  {p.status === 'closed' && (
                    <>
                      <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                        onClick={() => handleReopenClick(p)}>
                        <RotateCcw className="w-3 h-3" /> Reabrir
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => handleDeleteClick(p)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </>
                  )}
                  <span className={p.status === 'open' ? 'badge-status-open' : 'badge-status-closed'}>
                    {p.status === 'open' ? 'Aberto' : 'Fechado'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detail Sheet */}
      <Sheet open={!!activeSheet} onOpenChange={open => !open && setActiveSheet(null)}>
        <SheetContent side="right" className="w-full sm:max-w-2xl lg:max-w-4xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{activeSheet ? sheetConfig[activeSheet].title : ''}</SheetTitle>
          </SheetHeader>
          <div className="mt-4">
            {activeSheet && sheetConfig[activeSheet].render()}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!reopenTarget} onOpenChange={open => !open && setReopenTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir período</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja reabrir {reopenTarget ? formatPeriodLabel(reopenTarget) : ''}? O período voltará para status "aberto" e poderá ser editado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmReopen}>Reabrir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deletar período</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja DELETAR {deleteTarget ? formatPeriodLabel(deleteTarget) : ''}? Isso irá apagar TODOS os dados deste período: criativos, VSL/Lead/ML, avaliações, validações, qualidade de levas e ajustes manuais. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Deletar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
