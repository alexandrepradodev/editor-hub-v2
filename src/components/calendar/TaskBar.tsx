import { TIPO_COLORS, type CalendarTask } from './constants';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Clock } from 'lucide-react';
import { formatCurrency } from '@/lib/calculations';

interface Props {
  task: CalendarTask;
  editorNames: Record<string, string>;
  colStart: number;
  colSpan: number;
  onClick: () => void;
}

export default function TaskBar({ task, editorNames, colStart, colSpan, onClick }: Props) {
  const color = TIPO_COLORS[task.tipo] || '#6B7280';
  const editors = task.editor_ids.map(id => editorNames[id] || '?').join(', ');
  const label = `${editors} - ${task.nome}`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          className="text-left text-[10px] leading-tight px-2 py-0.5 rounded-md truncate font-medium transition-opacity hover:opacity-80 absolute"
          style={{
            backgroundColor: `${color}cc`,
            color: '#fff',
            borderStyle: task.avaliado ? 'solid' : 'dashed',
            borderWidth: '1px',
            borderColor: color,
            gridColumnStart: colStart,
            gridColumnEnd: `span ${colSpan}`,
            left: 0,
            right: 0,
          }}
        >
          <span className="flex items-center gap-0.5">
            {!task.avaliado && <Clock className="w-2.5 h-2.5 flex-shrink-0 opacity-70" />}
            <span className="truncate">{label}</span>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-xs">
        <p className="font-bold">{task.nome}</p>
        <p>{task.tipo} · {editors}</p>
        <p>{task.data_inicio} → {task.data_fim}</p>
        <p>{task.avaliado ? formatCurrency(task.valor) : 'Pendente de avaliação'}</p>
      </TooltipContent>
    </Tooltip>
  );
}
