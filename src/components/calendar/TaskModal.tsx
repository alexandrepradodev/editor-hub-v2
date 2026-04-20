import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { CalendarIcon, Trash2, Pencil, Clock } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { db } from '@/lib/supabaseClient';
import { useQueryClient } from '@tanstack/react-query';
import { TIPO_OPTIONS, COPY_OPTIONS_CALENDAR, PLATFORM_OPTIONS, SUB_MATERIAL_OPTIONS, TIPO_COLORS, NOTA_COLORS, type CalendarTask } from './constants';
import TaskEvaluation from './TaskEvaluation';
import type { EvalState } from './TaskEvaluation';
import { calcVslKpiBonus, formatCurrency } from '@/lib/calculations';
import type { EntryTipo } from '@/lib/calculations';

interface Props {
  open: boolean;
  onClose: () => void;
  task: CalendarTask | null; // null = create mode
  editors: { id: string; nome: string; cargo: string }[];
  defaultDate?: string;
  periods: { id: string; mes: number; ano: number }[];
}


export default function TaskModal({ open, onClose, task, editors, defaultDate, periods }: Props) {
  const qc = useQueryClient();
  const isEdit = !!task;

  const [editing, setEditing] = useState(!isEdit);
  const [showEval, setShowEval] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState('CRIATIVO');
  const [selectedEditors, setSelectedEditors] = useState<string[]>([]);
  const [dataInicio, setDataInicio] = useState<Date | undefined>();
  const [dataFim, setDataFim] = useState<Date | undefined>();
  const [taskCode, setTaskCode] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [copy, setCopy] = useState('');
  const [plataforma, setPlataforma] = useState('FB');
  const [subMaterial, setSubMaterial] = useState('Vídeo');
  const [quantidade, setQuantidade] = useState(1);
  const [projeto, setProjeto] = useState('');

  // Reset form when task/open changes
  useEffect(() => {
    if (!open) return;
    if (task) {
      setNome(task.nome);
      setTipo(task.tipo);
      setSelectedEditors(task.editor_ids);
      setDataInicio(parseISO(task.data_inicio));
      setDataFim(parseISO(task.data_fim));
      setTaskCode(task.task_code || '');
      setObservacoes(task.observacoes || '');
      setCopy(task.copy || '');
      setPlataforma(task.plataforma || 'FB');
      setSubMaterial(task.sub_material || 'Vídeo');
      setQuantidade(task.quantidade || 1);
      setProjeto(task.projeto || '');
      setEditing(false);
      setShowEval(false);
    } else {
      setNome('');
      setTipo('CRIATIVO');
      setSelectedEditors([]);
      setDataInicio(defaultDate ? parseISO(defaultDate) : new Date());
      setDataFim(defaultDate ? parseISO(defaultDate) : new Date());
      setTaskCode('');
      setObservacoes('');
      setCopy('');
      setPlataforma('FB');
      setSubMaterial('Vídeo');
      setQuantidade(1);
      setProjeto('');
      setEditing(true);
      setShowEval(false);
    }
  }, [open, task, defaultDate]);

  const isCriativo = tipo === 'CRIATIVO';
  const showCopy = ['CRIATIVO', 'VSL', 'VSL AF', 'LEAD', 'ML'].includes(tipo);
  const showCriativoFields = isCriativo;

  const criativoValue = useMemo(() => {
    if (!isCriativo) return 0;
    const rate = subMaterial === 'Imagem' ? 1 : 3;
    return quantidade * rate;
  }, [isCriativo, subMaterial, quantidade]);

  const toggleEditor = (id: string) => {
    setSelectedEditors(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  // ── Save ──
  const handleSave = async () => {
    if (!nome.trim()) { toast.error('Nome da task é obrigatório'); return; }
    if (selectedEditors.length === 0) { toast.error('Selecione pelo menos um editor'); return; }
    if (!dataInicio || !dataFim) { toast.error('Datas são obrigatórias'); return; }

    const inicioStr = format(dataInicio, 'yyyy-MM-dd');
    const fimStr = format(dataFim, 'yyyy-MM-dd');
    const d = parseISO(inicioStr);
    const m = d.getMonth() + 1;
    const y = d.getFullYear();

    let period = periods.find(p => p.mes === m && p.ano === y);
    if (!period) {
      const { data, error } = await db.from('periods')
        .insert({ mes: m, ano: y, status: 'open' })
        .select()
        .single();
      if (error || !data) {
        toast.error('Erro ao criar período automaticamente');
        return;
      }
      period = data;
      qc.invalidateQueries({ queryKey: ['periods'] });
    }

    setSaving(true);
    try {
      const calendarData = {
        period_id: period.id,
        nome: nome.trim(),
        tipo,
        editor_ids: selectedEditors,
        copy: showCopy && copy ? copy : null,
        plataforma: showCriativoFields ? plataforma : null,
        sub_material: showCriativoFields ? subMaterial : null,
        quantidade: showCriativoFields ? quantidade : null,
        projeto: showCriativoFields ? projeto : null,
        data_inicio: inicioStr,
        data_fim: fimStr,
        task_code: taskCode || null,
        observacoes: observacoes || null,
        valor: isCriativo ? criativoValue : 0,
        avaliado: false,
        updated_at: new Date().toISOString(),
      };

      let calendarTaskId = task?.id;

      if (isEdit && task) {
        // Update calendar_tasks
        const { error } = await db.from('calendar_tasks').update(calendarData).eq('id', task.id);
        if (error) throw error;

        // Delete old linked entries and recreate
        if (task.ad_entry_ids.length > 0) {
          await db.from('ad_entries').delete().in('id', task.ad_entry_ids);
        }
        if (task.vsl_entry_ids.length > 0) {
          for (const vid of task.vsl_entry_ids) {
            await db.from('vsl_editor_evaluations').delete().eq('vsl_entry_id', vid);
            await db.from('vsl_entries').delete().eq('id', vid);
          }
        }
      } else {
        // Insert calendar_tasks
        const { data: inserted, error } = await db.from('calendar_tasks').insert(calendarData).select('id').single();
        if (error) throw error;
        calendarTaskId = inserted.id;
      }

      // Create linked entries
      if (isCriativo) {
        const adEntryIds = await createAdEntries(calendarTaskId!, period.id, inicioStr, fimStr);
        await db.from('calendar_tasks').update({ ad_entry_ids: adEntryIds }).eq('id', calendarTaskId!);
      } else {
        const vslEntryIds = await createVslEntries(calendarTaskId!, period.id, inicioStr, fimStr);
        await db.from('calendar_tasks').update({ vsl_entry_ids: vslEntryIds }).eq('id', calendarTaskId!);
      }

      qc.invalidateQueries({ queryKey: ['calendar_tasks'] });
      qc.invalidateQueries({ queryKey: ['ad_entries'] });
      qc.invalidateQueries({ queryKey: ['vsl_entries'] });
      toast.success(isEdit ? 'Task atualizada!' : 'Task criada!');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const createAdEntries = async (calTaskId: string, periodId: string, inicio: string, fim: string): Promise<string[]> => {
    const count = selectedEditors.length;
    const baseQty = Math.floor(quantidade / count);
    const remainder = quantidade % count;
    const rate = subMaterial === 'Imagem' ? 1 : 3;
    const entries = selectedEditors.map((editorId, i) => {
      const qty = baseQty + (i === 0 ? remainder : 0);
      return {
        period_id: periodId,
        editor_id: editorId,
        projeto: projeto || '',
        plataforma,
        material: subMaterial,
        quantidade: qty,
        valor: qty * rate,
        data: inicio,
        data_fim: fim,
        task_code: taskCode || null,
        observacoes: observacoes || null,
        copy: copy || null,
        calendar_task_id: calTaskId,
      };
    });
    const { data, error } = await db.from('ad_entries').insert(entries).select('id');
    if (error) throw error;
    return (data || []).map(d => d.id);
  };

  const createVslEntries = async (calTaskId: string, periodId: string, inicio: string, fim: string): Promise<string[]> => {
    const entries = selectedEditors.map(editorId => ({
      period_id: periodId,
      titulo: nome.trim(),
      tipo: tipo === 'TROCA DE PRODUTO' ? 'Troca' : tipo === 'VSL AF' ? 'VSL' : tipo === 'LEAD' ? 'Lead' : tipo === 'UPSELL' ? 'Upsell' : tipo,
      editor_ids: [editorId],
      copy: copy || null,
      data: inicio,
      data_fim: fim,
      clickup_task_id: taskCode || null,
      observacoes: observacoes || null,
      calendar_task_id: calTaskId,
    }));
    const { data, error } = await db.from('vsl_entries').insert(entries).select('id');
    if (error) throw error;
    return (data || []).map(d => d.id);
  };

  // ── Delete ──
  const handleDelete = async () => {
    if (!task) return;
    setSaving(true);
    try {
      if (task.ad_entry_ids.length > 0) {
        await db.from('ad_entries').delete().in('id', task.ad_entry_ids);
      }
      if (task.vsl_entry_ids.length > 0) {
        await db.from('vsl_editor_evaluations').delete().in('vsl_entry_id', task.vsl_entry_ids);
        await db.from('vsl_entries').delete().in('id', task.vsl_entry_ids);
      }
      await db.from('calendar_tasks').delete().eq('id', task.id);
      qc.invalidateQueries({ queryKey: ['calendar_tasks'] });
      toast.success('Task excluída');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir');
    } finally {
      setSaving(false);
    }
  };

  // ── Evaluate CRIATIVO (nota 0-5) ──
  const handleSaveNota = async (nota: number) => {
    if (!task) return;
    setSaving(true);
    try {
      await db.from('calendar_tasks').update({ nota, avaliado: true, updated_at: new Date().toISOString() }).eq('id', task.id);
      if (task.ad_entry_ids.length > 0) {
        await db.from('ad_entries').update({ nota }).in('id', task.ad_entry_ids);
      }
      qc.invalidateQueries({ queryKey: ['calendar_tasks'] });
      toast.success('Avaliação salva!');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao avaliar');
    } finally {
      setSaving(false);
    }
  };

  // ── Evaluate VSL/Lead/ML (KPIs) ──
  const handleSaveKpi = async (evals: Record<string, { ev: EvalState; totalPts: number; valor: number }>) => {
    if (!task) return;
    setSaving(true);
    try {
      let totalValor = 0;

      // For each editor, create vsl_editor_evaluations
      for (const [editorId, { ev, totalPts, valor }] of Object.entries(evals)) {
        totalValor += valor;
        // Find the vsl_entry for this editor
        const vslEntryId = task.vsl_entry_ids.find(async (vid) => {
          const { data } = await db.from('vsl_entries').select('editor_ids').eq('id', vid).single();
          return data?.editor_ids?.includes(editorId);
        });

        // Just use all vsl_entry_ids and match by editor
        for (const vid of task.vsl_entry_ids) {
          const { data: entry } = await db.from('vsl_entries').select('editor_ids').eq('id', vid).single();
          if (entry?.editor_ids?.includes(editorId)) {
            const qualTotal = ev.q_retrabalho + ev.q_comunicacao + ev.q_material + ev.q_briefing;
            await db.from('vsl_editor_evaluations').insert({
              vsl_entry_id: vid,
              editor_id: editorId,
              kpi_retrabalho: ev.retrabalho,
              kpi_qualidade_retrabalho: ev.q_retrabalho,
              kpi_qualidade_comunicacao: ev.q_comunicacao,
              kpi_qualidade_material: ev.q_material,
              kpi_qualidade_briefing: ev.q_briefing,
              kpi_qualidade_total: qualTotal,
              kpi_prazo: ev.prazo,
              total_pts: totalPts,
              valor_calculado: valor,
            });
            break;
          }
        }
      }

      await db.from('calendar_tasks').update({
        avaliado: true,
        valor: totalValor,
        updated_at: new Date().toISOString(),
      }).eq('id', task.id);

      qc.invalidateQueries({ queryKey: ['calendar_tasks'] });
      qc.invalidateQueries({ queryKey: ['vsl_entries'] });
      toast.success('Avaliação por KPIs salva!');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao avaliar');
    } finally {
      setSaving(false);
    }
  };

  const editorNames = useMemo(() => {
    const m: Record<string, string> = {};
    editors.forEach(e => { m[e.id] = e.nome; });
    return m;
  }, [editors]);

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEdit ? 'Detalhes da Task' : 'Nova Task'}
            {isEdit && task && !task.avaliado && (
              <Badge className="text-[10px] bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                <Clock className="w-3 h-3 mr-1" /> Pendente
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {/* Show Evaluation */}
        {isEdit && showEval && task && !task.avaliado && (
          <div className="border border-border rounded-lg p-4" style={{ borderColor: 'hsl(var(--warning))' }}>
            <TaskEvaluation
              task={task}
              editorNames={editorNames}
              onSaveNota={handleSaveNota}
              onSaveKpi={handleSaveKpi}
            />
          </div>
        )}

        {/* Action buttons for edit mode */}
        {isEdit && !showEval && (
          <div className="flex gap-2">
            {!task?.avaliado && (
              <Button size="sm" variant="outline" onClick={() => setShowEval(true)}
                className="text-xs gap-1" style={{ borderColor: 'hsl(var(--warning))', color: 'hsl(var(--warning))' }}>
                <Clock className="w-3 h-3" /> Avaliar
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setEditing(!editing)} className="text-xs gap-1">
              <Pencil className="w-3 h-3" /> {editing ? 'Cancelar' : 'Editar'}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="destructive" className="text-xs gap-1 ml-auto">
                  <Trash2 className="w-3 h-3" /> Excluir
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir task?</AlertDialogTitle>
                  <AlertDialogDescription>Tem certeza que deseja excluir esta task? Esta ação não pode ser desfeita.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>Excluir</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}

        {/* Form */}
        {(!isEdit || editing) && !showEval && (
          <div className="space-y-4">
            {/* Tipo */}
            <div className="space-y-1.5">
              <Label className="text-xs">Material (Tipo)</Label>
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className="bg-input border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPO_OPTIONS.map(t => (
                    <SelectItem key={t} value={t}>
                      <span className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: TIPO_COLORS[t] }} />
                        {t}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Nome */}
            <div className="space-y-1.5">
              <Label className="text-xs">Nome da Task</Label>
              <Input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: [AF-ND01] Leva 12"
                className="bg-input border-border" />
            </div>

            {/* Editors multi-select */}
            <div className="space-y-1.5">
              <Label className="text-xs">Editor(es)</Label>
              <div className="grid grid-cols-3 gap-2">
                {editors.map(ed => (
                  <label key={ed.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <Checkbox checked={selectedEditors.includes(ed.id)}
                      onCheckedChange={() => toggleEditor(ed.id)} />
                    {ed.nome}
                  </label>
                ))}
              </div>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Data de Início</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left text-xs", !dataInicio && "text-muted-foreground")}>
                      <CalendarIcon className="w-3 h-3 mr-1" />
                      {dataInicio ? format(dataInicio, 'dd/MM/yyyy') : 'Selecionar'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={dataInicio} onSelect={d => { setDataInicio(d); if (d && (!dataFim || d > dataFim)) setDataFim(d); }}
                      className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Data de Fim</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left text-xs", !dataFim && "text-muted-foreground")}>
                      <CalendarIcon className="w-3 h-3 mr-1" />
                      {dataFim ? format(dataFim, 'dd/MM/yyyy') : 'Selecionar'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={dataFim} onSelect={setDataFim}
                      disabled={d => !!dataInicio && d < dataInicio}
                      className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Task code */}
            <div className="space-y-1.5">
              <Label className="text-xs">ID da Task (opcional)</Label>
              <Input value={taskCode} onChange={e => setTaskCode(e.target.value)} placeholder="Ex: 86c1da55c"
                className="bg-input border-border" />
            </div>

            {/* ── Conditional: CRIATIVO fields ── */}
            {showCriativoFields && (
              <div className="space-y-3 p-3 rounded-lg border border-border" style={{ borderColor: `${TIPO_COLORS['CRIATIVO']}44` }}>
                <p className="text-xs font-semibold" style={{ color: TIPO_COLORS['CRIATIVO'] }}>Campos de Criativo</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Plataforma</Label>
                    <Select value={plataforma} onValueChange={setPlataforma}>
                      <SelectTrigger className="bg-input border-border text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PLATFORM_OPTIONS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Sub-Material</Label>
                    <Select value={subMaterial} onValueChange={setSubMaterial}>
                      <SelectTrigger className="bg-input border-border text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SUB_MATERIAL_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Quantidade de ADs</Label>
                    <Input type="number" min={1} value={quantidade}
                      onChange={e => setQuantidade(Math.max(1, Number(e.target.value)))}
                      className="bg-input border-border" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Projeto</Label>
                    <Input value={projeto} onChange={e => setProjeto(e.target.value)}
                      placeholder="Ex: DarkSpot Rx Q2" className="bg-input border-border" />
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-muted-foreground">Valor: </span>
                  <span className="font-mono font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>
                    {formatCurrency(criativoValue)}
                  </span>
                </div>
              </div>
            )}

            {/* ── Conditional: Copy field ── */}
            {showCopy && (
              <div className="space-y-1.5">
                <Label className="text-xs">Copy</Label>
                <Select value={copy || 'none'} onValueChange={v => setCopy(v === 'none' ? '' : v)}>
                  <SelectTrigger className="bg-input border-border text-xs"><SelectValue placeholder="Selecionar copy" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {COPY_OPTIONS_CALENDAR.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Observações */}
            <div className="space-y-1.5">
              <Label className="text-xs">Observações</Label>
              <Textarea value={observacoes} onChange={e => setObservacoes(e.target.value)}
                placeholder="Comentários livres..." className="bg-input border-border min-h-[60px]" />
            </div>

            {/* Non-criativo pending message */}
            {!isCriativo && (
              <div className="p-3 rounded-lg text-xs text-center" style={{ background: 'hsl(var(--warning) / 0.1)', color: 'hsl(var(--warning))' }}>
                <Clock className="w-4 h-4 inline mr-1" />
                Valor será calculado após avaliação por KPIs
              </div>
            )}

            <Button onClick={handleSave} disabled={saving} className="w-full">
              {saving ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Criar Task'}
            </Button>
          </div>
        )}

        {/* Read-only view */}
        {isEdit && !editing && !showEval && task && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Badge style={{
                backgroundColor: `${TIPO_COLORS[task.tipo] || '#6B7280'}33`,
                color: TIPO_COLORS[task.tipo] || '#6B7280',
                borderColor: TIPO_COLORS[task.tipo] || '#6B7280',
              }}>{task.tipo}</Badge>
              <span className="font-medium">{task.nome}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><span className="text-muted-foreground">Editores:</span> {task.editor_ids.map(id => editorNames[id] || id).join(', ')}</div>
              <div><span className="text-muted-foreground">Copy:</span> {task.copy || '—'}</div>
              <div><span className="text-muted-foreground">Início:</span> {task.data_inicio}</div>
              <div><span className="text-muted-foreground">Fim:</span> {task.data_fim}</div>
              {task.task_code && <div><span className="text-muted-foreground">Task ID:</span> {task.task_code}</div>}
              {task.plataforma && <div><span className="text-muted-foreground">Plataforma:</span> {task.plataforma}</div>}
              {task.sub_material && <div><span className="text-muted-foreground">Material:</span> {task.sub_material}</div>}
              {task.quantidade && <div><span className="text-muted-foreground">Quantidade:</span> {task.quantidade}</div>}
              {task.projeto && <div><span className="text-muted-foreground">Projeto:</span> {task.projeto}</div>}
            </div>
            {task.observacoes && <p className="text-xs text-muted-foreground">{task.observacoes}</p>}
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-xs text-muted-foreground">Valor</span>
              <span className="font-mono font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>
                {task.avaliado ? formatCurrency(task.valor) : 'Pendente'}
              </span>
            </div>
            {task.avaliado && task.nota !== null && task.tipo === 'CRIATIVO' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Nota:</span>
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                  style={{ backgroundColor: NOTA_COLORS[task.nota] }}>{task.nota}</span>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
