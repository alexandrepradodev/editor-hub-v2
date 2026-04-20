import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import {
  formatCurrency,
  CARGO_SALARY_VSL,
  CARGO_SALARY_CRIATIVOS,
  CARGO_OPTIONS_VSL,
  CARGO_OPTIONS_CRIATIVOS,
  getSalaryByTipoAndCargo,
} from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AlertCircle, Plus, RefreshCw, Settings, Pencil, X, Check } from 'lucide-react';
import { toast } from 'sonner';
import type { Tables } from '@/integrations/supabase/types';

type Editor = Tables<'editors'> & { tipo?: string };

const TIPO_OPTIONS = ['Criativos', 'VSL'];

export default function ConfiguracoesPage() {
  const qc = useQueryClient();
  const { data: editors = [], isLoading, isError, error: fetchError } = useQuery({
    queryKey: ['editors', 'all'],
    queryFn: async () => {
      const { data, error } = await db.from('editors').select('*').order('nome');
      if (error) throw error;
      return data as Editor[];
    },
  });

  const [form, setForm] = useState({ nome: '', tipo: '', cargo: '', salario_fixo: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<Editor>>({});

  const cargoOptions = form.tipo === 'VSL' ? CARGO_OPTIONS_VSL : CARGO_OPTIONS_CRIATIVOS;
  const editCargoOptions = editForm.tipo === 'VSL' ? CARGO_OPTIONS_VSL : CARGO_OPTIONS_CRIATIVOS;

  const handleTipoChange = (tipo: string) => {
    setForm(f => ({ ...f, tipo, cargo: '', salario_fixo: 0 }));
  };

  const handleCargoChange = (cargo: string) => {
    const salario = getSalaryByTipoAndCargo(form.tipo, cargo);
    setForm(f => ({ ...f, cargo, salario_fixo: salario }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.nome || !form.tipo || !form.cargo) {
      setError('Preencha nome, tipo e cargo.');
      return;
    }
    setSaving(true);
    try {
      const { error: insertError } = await db.from('editors').insert({
        nome: form.nome,
        tipo: form.tipo,
        cargo: form.cargo,
        salario_fixo: form.salario_fixo,
        status: 'active',
      });
      if (insertError) {
        setError(insertError.message);
        toast.error('Erro ao cadastrar: ' + insertError.message);
      } else {
        toast.success('Editor cadastrado!');
        qc.invalidateQueries({ queryKey: ['editors'] });
        setForm({ nome: '', tipo: '', cargo: '', salario_fixo: 0 });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado ao salvar.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (ed: Editor) => {
    setEditingId(ed.id);
    setEditForm({
      nome: ed.nome,
      tipo: (ed as any).tipo ?? 'Criativos',
      cargo: ed.cargo,
      salario_fixo: ed.salario_fixo,
      status: ed.status,
    });
  };

  const saveEdit = async (id: string) => {
    try {
      const { error: updateError } = await db.from('editors').update({
        nome: editForm.nome,
        tipo: editForm.tipo,
        cargo: editForm.cargo,
        salario_fixo: editForm.salario_fixo,
        status: editForm.status,
      } as any).eq('id', id);
      if (updateError) {
        toast.error('Erro ao atualizar: ' + updateError.message);
      } else {
        toast.success('Editor atualizado!');
        qc.invalidateQueries({ queryKey: ['editors'] });
        setEditingId(null);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar.');
    }
  };

  const toggleStatus = async (ed: Editor) => {
    try {
      const newStatus = ed.status === 'active' ? 'inactive' : 'active';
      const { error: updateError } = await db.from('editors').update({ status: newStatus }).eq('id', ed.id);
      if (updateError) {
        toast.error('Erro ao atualizar status: ' + updateError.message);
      } else {
        qc.invalidateQueries({ queryKey: ['editors'] });
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar status.');
    }
  };

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Settings className="w-5 h-5" style={{ color: 'hsl(var(--electric-blue))' }} />
          Configurações
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">Gestão de editores e tabela salarial</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add Editor Form */}
        <div className="nitro-card p-6 space-y-4">
          <h2 className="text-sm font-semibold">Novo Editor</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input
                value={form.nome}
                onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
                placeholder="Nome completo"
                className="bg-input border-border"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={handleTipoChange}>
                <SelectTrigger className="bg-input border-border">
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {TIPO_OPTIONS.map(t => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Cargo</Label>
              <Select value={form.cargo} onValueChange={handleCargoChange} disabled={!form.tipo}>
                <SelectTrigger className="bg-input border-border">
                  <SelectValue placeholder={form.tipo ? 'Selecione o cargo' : 'Selecione o tipo primeiro'} />
                </SelectTrigger>
                <SelectContent>
                  {cargoOptions.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Salário Fixo</Label>
              <Input
                type="number"
                value={form.salario_fixo}
                onChange={e => setForm(f => ({ ...f, salario_fixo: parseFloat(e.target.value) || 0 }))}
                className="bg-input border-border font-mono"
              />
              <p className="text-xs text-muted-foreground">Auto-preenchido pelo cargo — editável para exceções</p>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive p-3 rounded-md bg-destructive/10">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={saving}
              className="w-full"
              style={{ background: 'hsl(var(--electric-blue))', color: 'hsl(var(--navy-900))' }}
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
              Cadastrar Editor
            </Button>
          </form>
        </div>

        {/* Salary Tables */}
        <div className="nitro-card p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold mb-4">Tabelas Salariais</h2>
          <div className="grid grid-cols-2 gap-6">
            {/* Criativos */}
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                Editor de Criativos
              </h3>
              <div className="space-y-1.5">
                {Object.entries(CARGO_SALARY_CRIATIVOS).map(([cargo, salary]) => (
                  <div key={cargo} className="flex justify-between items-center py-1.5 border-b border-border/40 text-sm">
                    <span className="text-muted-foreground text-xs">{cargo}</span>
                    <span className="font-mono font-semibold text-xs">{formatCurrency(salary)}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* VSL */}
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'hsl(var(--electric-blue))' }} />
                Editor de VSL
              </h3>
              <div className="space-y-1.5">
                {Object.entries(CARGO_SALARY_VSL).map(([cargo, salary]) => (
                  <div key={cargo} className="flex justify-between items-center py-1.5 border-b border-border/40 text-sm">
                    <span className="text-muted-foreground text-xs">{cargo}</span>
                    <span className="font-mono font-semibold text-xs">{formatCurrency(salary)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="nitro-card p-4 flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Total de editores</span>
          <span className="font-semibold">{editors.length}</span>
        </div>
        <div className="nitro-card p-4 flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Ativos</span>
          <span className="font-semibold" style={{ color: 'hsl(var(--success))' }}>
            {editors.filter(e => e.status === 'active').length}
          </span>
        </div>
        <div className="nitro-card p-4 flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Inativos</span>
          <span className="font-semibold text-muted-foreground">
            {editors.filter(e => e.status === 'inactive').length}
          </span>
        </div>
      </div>

      {/* Editors table */}
      <div className="nitro-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">Editores Cadastrados</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border" style={{ background: 'hsl(var(--navy-600))' }}>
                {['Nome', 'Tipo', 'Cargo', 'Salário Fixo', 'Status', 'Ações'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground text-sm">Carregando...</td></tr>
              ) : isError ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-destructive">
                  Erro ao carregar editores: {fetchError instanceof Error ? fetchError.message : 'Falha na conexão com o banco de dados.'}
                </td></tr>
              ) : editors.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground text-sm">Nenhum editor cadastrado.</td></tr>
              ) : (
                editors.map(ed => (
                  <tr key={ed.id} className="border-b border-border/50 table-row-hover">
                    <td className="px-4 py-3 font-medium">
                      {editingId === ed.id
                        ? <Input value={editForm.nome ?? ''} onChange={e => setEditForm(f => ({ ...f, nome: e.target.value }))}
                            className="bg-input border-border h-8 text-sm" />
                        : ed.nome}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {editingId === ed.id
                        ? <Select value={(editForm as any).tipo ?? 'Criativos'} onValueChange={v => setEditForm(f => ({ ...f, tipo: v, cargo: '', salario_fixo: 0 }))}>
                            <SelectTrigger className="bg-input border-border h-8 text-xs w-28"><SelectValue /></SelectTrigger>
                            <SelectContent>{TIPO_OPTIONS.map(t => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}</SelectContent>
                          </Select>
                        : (ed as any).tipo ?? 'Criativos'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {editingId === ed.id
                        ? <Select value={editForm.cargo ?? ''} onValueChange={v => setEditForm(f => ({ ...f, cargo: v, salario_fixo: getSalaryByTipoAndCargo((f as any).tipo ?? 'Criativos', v) }))}>
                            <SelectTrigger className="bg-input border-border h-8 text-xs w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>{editCargoOptions.map(c => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}</SelectContent>
                          </Select>
                        : ed.cargo}
                    </td>
                    <td className="px-4 py-3 font-mono text-sm">
                      {editingId === ed.id
                        ? <Input type="number" value={editForm.salario_fixo ?? 0} onChange={e => setEditForm(f => ({ ...f, salario_fixo: parseFloat(e.target.value) || 0 }))}
                            className="bg-input border-border h-8 text-sm w-28 font-mono" />
                        : formatCurrency(Number(ed.salario_fixo))}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Switch checked={ed.status === 'active'} onCheckedChange={() => toggleStatus(ed)} className="scale-75" />
                        <span className={`text-xs ${ed.status === 'active' ? '' : 'text-muted-foreground'}`}
                          style={ed.status === 'active' ? { color: 'hsl(var(--success))' } : {}}>
                          {ed.status === 'active' ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {editingId === ed.id ? (
                        <div className="flex gap-2">
                          <button onClick={() => saveEdit(ed.id)} className="hover:opacity-80">
                            <Check className="w-4 h-4" style={{ color: 'hsl(var(--success))' }} />
                          </button>
                          <button onClick={() => setEditingId(null)} className="text-muted-foreground hover:text-foreground">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => startEdit(ed)} className="text-muted-foreground hover:text-foreground">
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
