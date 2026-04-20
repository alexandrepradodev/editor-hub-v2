import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TIPO_COLORS, type CalendarTask } from './constants';
import { formatCurrency } from '@/lib/calculations';
import { Clock } from 'lucide-react';

interface Props {
  tasks: CalendarTask[];
  editorNames: Record<string, string>;
  onTaskClick: (task: CalendarTask) => void;
}

export default function CalendarSidebar({ tasks, editorNames, onTaskClick }: Props) {
  // Value by editor (only evaluated tasks)
  const editorValues: Record<string, number> = {};
  tasks.forEach(t => {
    if (!t.avaliado) return;
    const perEditor = t.editor_ids.length > 0 ? t.valor / t.editor_ids.length : 0;
    t.editor_ids.forEach(id => {
      editorValues[id] = (editorValues[id] || 0) + perEditor;
    });
  });
  const sortedEditors = Object.entries(editorValues).sort((a, b) => b[1] - a[1]);

  // Tasks by type
  const typeCounts: Record<string, number> = {};
  tasks.forEach(t => { typeCounts[t.tipo] = (typeCounts[t.tipo] || 0) + 1; });

  // Pending
  const pending = tasks.filter(t => !t.avaliado);

  return (
    <div className="space-y-4 w-full lg:w-72 flex-shrink-0">
      {/* Value by editor */}
      <Card className="nitro-card">
        <CardHeader className="pb-3 pt-4 px-4">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Valor por Editor
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-2">
          {sortedEditors.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma task avaliada</p>}
          {sortedEditors.map(([id, val]) => (
            <div key={id} className="flex items-center justify-between text-xs">
              <span className="text-foreground">{editorNames[id] || id}</span>
              <span className="font-mono font-bold" style={{ color: 'hsl(var(--electric-blue))' }}>
                {formatCurrency(val)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Tasks by type */}
      <Card className="nitro-card">
        <CardHeader className="pb-3 pt-4 px-4">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Tasks por Tipo
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-1.5">
          {Object.entries(typeCounts).map(([tipo, count]) => (
            <div key={tipo} className="flex items-center gap-2 text-xs">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: TIPO_COLORS[tipo] || '#6B7280' }} />
              <span className="text-foreground flex-1">{tipo}</span>
              <span className="font-mono text-muted-foreground">{count}</span>
            </div>
          ))}
          {Object.keys(typeCounts).length === 0 && <p className="text-xs text-muted-foreground">Nenhuma task</p>}
        </CardContent>
      </Card>

      {/* Pending evaluation */}
      <Card className="nitro-card" style={pending.length > 0 ? { borderColor: 'hsl(var(--warning))' } : {}}>
        <CardHeader className="pb-3 pt-4 px-4">
          <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-2"
            style={pending.length > 0 ? { color: 'hsl(var(--warning))' } : { color: 'hsl(var(--muted-foreground))' }}>
            <Clock className="w-3.5 h-3.5" />
            Pendentes de Avaliação ({pending.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-1.5 max-h-48 overflow-y-auto">
          {pending.length === 0 && <p className="text-xs text-muted-foreground">Todas avaliadas ✓</p>}
          {pending.map(t => (
            <button key={t.id} onClick={() => onTaskClick(t)}
              className="w-full text-left text-xs p-2 rounded hover:bg-secondary/50 transition-colors flex items-center gap-2">
              <span className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: TIPO_COLORS[t.tipo] || '#6B7280' }} />
              <span className="truncate text-foreground">{t.nome}</span>
            </button>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
