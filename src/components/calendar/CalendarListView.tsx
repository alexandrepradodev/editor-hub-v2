import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { TIPO_COLORS, type CalendarTask } from './constants';
import { formatCurrency } from '@/lib/calculations';

interface Props {
  tasks: CalendarTask[];
  editorNames: Record<string, string>;
  onTaskClick: (task: CalendarTask) => void;
}

export default function CalendarListView({ tasks, editorNames, onTaskClick }: Props) {
  const sorted = [...tasks].sort((a, b) => a.data_inicio.localeCompare(b.data_inicio));

  return (
    <div className="flex-1 overflow-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">Nome</TableHead>
            <TableHead className="text-xs">Tipo</TableHead>
            <TableHead className="text-xs">Editor(es)</TableHead>
            <TableHead className="text-xs">Copy</TableHead>
            <TableHead className="text-xs">Início</TableHead>
            <TableHead className="text-xs">Fim</TableHead>
            <TableHead className="text-xs">Status</TableHead>
            <TableHead className="text-xs text-right">Valor</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map(t => (
            <TableRow key={t.id} className="cursor-pointer hover:bg-secondary/30" onClick={() => onTaskClick(t)}>
              <TableCell className="text-xs font-medium max-w-[200px] truncate">{t.nome}</TableCell>
              <TableCell>
                <Badge className="text-[10px] px-1.5 py-0" style={{
                  backgroundColor: `${TIPO_COLORS[t.tipo] || '#6B7280'}33`,
                  color: TIPO_COLORS[t.tipo] || '#6B7280',
                  borderColor: TIPO_COLORS[t.tipo] || '#6B7280',
                }}>{t.tipo}</Badge>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {t.editor_ids.map(id => editorNames[id] || '?').join(', ')}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{t.copy || '—'}</TableCell>
              <TableCell className="text-xs font-mono">{t.data_inicio}</TableCell>
              <TableCell className="text-xs font-mono">{t.data_fim}</TableCell>
              <TableCell>
                {t.avaliado
                  ? <Badge className="text-[10px] bg-green-500/20 text-green-400 border-green-500/30">Avaliado</Badge>
                  : <Badge className="text-[10px] bg-yellow-500/20 text-yellow-400 border-yellow-500/30">Pendente</Badge>
                }
              </TableCell>
              <TableCell className="text-xs font-mono text-right">
                {t.avaliado ? formatCurrency(t.valor) : '—'}
              </TableCell>
            </TableRow>
          ))}
          {sorted.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="text-center text-xs text-muted-foreground py-8">
                Nenhuma task neste período
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
