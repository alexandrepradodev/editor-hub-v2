import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NOTA_COLORS, type CalendarTask } from './constants';
import { calcVslKpiBonus, formatCurrency } from '@/lib/calculations';
import type { EntryTipo } from '@/lib/calculations';
import { HelpCircle, ChevronUp } from 'lucide-react';

interface EvalState {
  retrabalho: number;
  q_retrabalho: number;
  q_comunicacao: number;
  q_material: number;
  q_briefing: number;
  prazo: number;
}

const defaultEval = (): EvalState => ({
  retrabalho: 8, q_retrabalho: 3, q_comunicacao: 2, q_material: 4, q_briefing: 1, prazo: 8,
});

function clamp(v: number, min: number, max: number) { return Math.min(max, Math.max(min, v)); }

function NumInput({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <Input type="number" value={value} min={min} max={max}
      onChange={e => onChange(Number(e.target.value))}
      onBlur={e => onChange(clamp(Number(e.target.value), min, max))}
      className="bg-input border-border font-mono w-20 text-center" />
  );
}

// ── Criativo: Nota 0-5 ──
function CriativoEval({ onSave }: { onSave: (nota: number) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Nota do Criativo</p>
      <div className="flex gap-2">
        {[0, 1, 2, 3, 4, 5].map(n => (
          <button key={n} onClick={() => setSelected(n)}
            className="w-9 h-9 rounded-full text-sm font-bold transition-all border-2"
            style={{
              backgroundColor: selected === n ? NOTA_COLORS[n] : 'transparent',
              borderColor: NOTA_COLORS[n],
              color: selected === n ? '#fff' : NOTA_COLORS[n],
              transform: selected === n ? 'scale(1.15)' : 'scale(1)',
            }}>
            {n}
          </button>
        ))}
      </div>
      <Button size="sm" disabled={selected === null} onClick={() => selected !== null && onSave(selected)}>
        Confirmar Avaliação
      </Button>
    </div>
  );
}

// ── VSL/Lead/ML: KPI System ──
function KpiEval({ tipo, editorNames, editorIds, onSave }: {
  tipo: string;
  editorNames: Record<string, string>;
  editorIds: string[];
  onSave: (evals: Record<string, { ev: EvalState; totalPts: number; valor: number }>) => void;
}) {
  const [evStates, setEvStates] = useState<Record<string, EvalState>>(() => {
    const init: Record<string, EvalState> = {};
    editorIds.forEach(id => { init[id] = defaultEval(); });
    return init;
  });
  const [showRetrabalho, setShowRetrabalho] = useState(false);
  const [showPrazo, setShowPrazo] = useState(false);

  const mapTipo = (t: string): EntryTipo => {
    const map: Record<string, EntryTipo> = {
      'VSL': 'VSL', 'VSL AF': 'VSL', 'LEAD': 'Lead', 'ML': 'ML',
      'UPSELL': 'Upsell', 'TROCA DE PRODUTO': 'Troca',
    };
    return map[t] || 'VSL';
  };

  const handleSave = () => {
    const results: Record<string, { ev: EvalState; totalPts: number; valor: number }> = {};
    Object.entries(evStates).forEach(([editorId, ev]) => {
      const qualTotal = ev.q_retrabalho + ev.q_comunicacao + ev.q_material + ev.q_briefing;
      const totalPts = ev.retrabalho + qualTotal + ev.prazo;
      const valor = calcVslKpiBonus(mapTipo(tipo), totalPts);
      results[editorId] = { ev, totalPts, valor };
    });
    onSave(results);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Avaliação por KPIs</p>
      {editorIds.map(editorId => {
        const ev = evStates[editorId];
        if (!ev) return null;
        const qualTotal = ev.q_retrabalho + ev.q_comunicacao + ev.q_material + ev.q_briefing;
        const totalPts = ev.retrabalho + qualTotal + ev.prazo;
        const valor = calcVslKpiBonus(mapTipo(tipo), totalPts);

        const patch = (p: Partial<EvalState>) => {
          setEvStates(prev => ({ ...prev, [editorId]: { ...prev[editorId], ...p } }));
        };

        return (
          <div key={editorId} className="nitro-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-bold text-sm">{editorNames[editorId] || editorId}</p>
              <div className="flex items-center gap-3">
                <span className="text-xs mono px-2 py-1 rounded" style={{ background: 'hsl(var(--navy-600))' }}>
                  {totalPts}/30
                </span>
                <span className="text-sm font-bold mono" style={{ color: 'hsl(var(--electric-blue))' }}>
                  {formatCurrency(valor)}
                </span>
              </div>
            </div>

            {/* Retrabalho */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Retrabalho</span>
                  <button type="button" onClick={() => setShowRetrabalho(!showRetrabalho)}
                    className="text-muted-foreground hover:text-foreground transition-colors">
                    {showRetrabalho ? <ChevronUp className="w-3.5 h-3.5" /> : <HelpCircle className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <NumInput value={ev.retrabalho} min={0} max={10} onChange={v => patch({ retrabalho: clamp(v, 0, 10) })} />
              </div>
            </div>

            {/* Qualidade */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Qualidade</span>
                <span className="text-xs mono font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>{qualTotal}/10</span>
              </div>
              <div className="space-y-2 pl-2 border-l-2" style={{ borderColor: 'hsl(var(--electric-blue) / 0.3)' }}>
                {[
                  { label: 'Pouco retrabalho (70%+)', field: 'q_retrabalho' as const, max: 3 },
                  { label: 'Comunicação clara e eficiente', field: 'q_comunicacao' as const, max: 2 },
                  { label: 'Qualidade do material entregue', field: 'q_material' as const, max: 4 },
                  { label: 'De acordo com o briefing', field: 'q_briefing' as const, max: 1 },
                ].map(({ label, field, max }) => (
                  <div key={field} className="flex items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground flex-1">{label} <span className="opacity-60">(máx {max})</span></span>
                    <NumInput value={ev[field]} min={0} max={max} onChange={v => patch({ [field]: clamp(v, 0, max) })} />
                  </div>
                ))}
              </div>
            </div>

            {/* Prazo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Prazo</span>
                  <button type="button" onClick={() => setShowPrazo(!showPrazo)}
                    className="text-muted-foreground hover:text-foreground transition-colors">
                    {showPrazo ? <ChevronUp className="w-3.5 h-3.5" /> : <HelpCircle className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <NumInput value={ev.prazo} min={0} max={10} onChange={v => patch({ prazo: clamp(v, 0, 10) })} />
              </div>
              <p className="text-xs text-muted-foreground italic">Atraso = erro do editor. Motivos externos não contam.</p>
            </div>
          </div>
        );
      })}
      <Button size="sm" onClick={handleSave}>Confirmar Avaliação</Button>
    </div>
  );
}

interface Props {
  task: CalendarTask;
  editorNames: Record<string, string>;
  onSaveNota: (nota: number) => Promise<void>;
  onSaveKpi: (evals: Record<string, { ev: EvalState; totalPts: number; valor: number }>) => Promise<void>;
}

export default function TaskEvaluation({ task, editorNames, onSaveNota, onSaveKpi }: Props) {
  if (task.tipo === 'CRIATIVO') {
    return <CriativoEval onSave={onSaveNota} />;
  }
  return (
    <KpiEval
      tipo={task.tipo}
      editorNames={editorNames}
      editorIds={task.editor_ids}
      onSave={onSaveKpi}
    />
  );
}

export type { EvalState };
