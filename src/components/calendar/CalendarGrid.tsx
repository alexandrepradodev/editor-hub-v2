import { useMemo, useState } from 'react';
import { type CalendarTask, TIPO_COLORS } from './constants';
import TaskMiniCard from './TaskMiniCard';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Clock } from 'lucide-react';
import { formatCurrency } from '@/lib/calculations';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface Props {
  year: number;
  month: number; // 0-indexed
  tasks: CalendarTask[];
  editorNames: Record<string, string>;
  onDayClick: (date: string) => void;
  onTaskClick: (task: CalendarTask) => void;
}

interface BarSegment {
  task: CalendarTask;
  weekRow: number;
  colStart: number;
  colSpan: number;
}

export default function CalendarGrid({ year, month, tasks, editorNames, onDayClick, onTaskClick }: Props) {
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  const { days, weekRows, barSegments, singleDayTasks } = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = firstDay.getDay();
    const totalDays = lastDay.getDate();
    const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7;

    const days: (number | null)[] = [];
    for (let i = 0; i < totalCells; i++) {
      const d = i - startOffset + 1;
      days.push(d >= 1 && d <= totalDays ? d : null);
    }
    const weekRows = Math.ceil(totalCells / 7);

    // Separate multi-day and single-day tasks
    const multiDay: CalendarTask[] = [];
    const singleMap: Record<string, CalendarTask[]> = {};

    tasks.forEach(t => {
      if (t.data_inicio !== t.data_fim) {
        multiDay.push(t);
      } else {
        if (!singleMap[t.data_inicio]) singleMap[t.data_inicio] = [];
        singleMap[t.data_inicio].push(t);
      }
    });

    // Compute bar segments for multi-day tasks
    const barSegments: BarSegment[] = [];
    multiDay.forEach(t => {
      const startDate = new Date(t.data_inicio + 'T00:00:00');
      const endDate = new Date(t.data_fim + 'T00:00:00');

      for (let week = 0; week < weekRows; week++) {
        const weekStart = new Date(year, month, 1 - startOffset + week * 7);
        const weekEnd = new Date(year, month, 1 - startOffset + week * 7 + 6);

        if (startDate > weekEnd || endDate < weekStart) continue;

        const segStart = startDate > weekStart ? startDate : weekStart;
        const segEnd = endDate < weekEnd ? endDate : weekEnd;

        const colStart = segStart.getDay();
        const colSpan = Math.round((segEnd.getTime() - segStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;

        barSegments.push({ task: t, weekRow: week, colStart, colSpan });
      }
    });

    return { days, weekRows, barSegments, singleDayTasks: singleMap };
  }, [year, month, tasks]);

  const MAX_VISIBLE = 3;

  return (
    <div className="flex-1">
      {/* Weekday headers */}
      <div className="grid grid-cols-7 border-b border-border">
        {WEEKDAYS.map(w => (
          <div key={w} className="text-center text-xs font-semibold text-muted-foreground py-2">{w}</div>
        ))}
      </div>

      {/* Week rows */}
      {Array.from({ length: weekRows }).map((_, weekIdx) => {
        const weekDays = days.slice(weekIdx * 7, (weekIdx + 1) * 7);
        const weekBars = barSegments.filter(b => b.weekRow === weekIdx);

        return (
          <div key={weekIdx} className="relative">
            {/* Multi-day bars */}
            {weekBars.length > 0 && (
              <div className="grid grid-cols-7 relative" style={{ minHeight: weekBars.length * 20 + 4 }}>
                {weekBars.map((seg, i) => {
                  const color = TIPO_COLORS[seg.task.tipo] || '#6B7280';
                  const editors = seg.task.editor_ids.map(id => editorNames[id] || '?').join(', ');
                  return (
                    <Tooltip key={`${seg.task.id}-${weekIdx}`}>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => onTaskClick(seg.task)}
                          className="text-left text-[10px] leading-tight px-2 py-0.5 rounded-md truncate font-medium transition-opacity hover:opacity-80"
                          style={{
                            backgroundColor: `${color}cc`,
                            color: '#fff',
                            borderStyle: seg.task.avaliado ? 'solid' : 'dashed',
                            borderWidth: '1px',
                            borderColor: color,
                            gridColumnStart: seg.colStart + 1,
                            gridColumnEnd: `span ${seg.colSpan}`,
                            position: 'relative',
                            marginTop: i > 0 ? 2 : 0,
                          }}
                        >
                          <span className="flex items-center gap-0.5">
                            {!seg.task.avaliado && <Clock className="w-2.5 h-2.5 flex-shrink-0 opacity-70" />}
                            <span className="truncate">{editors} - {seg.task.nome}</span>
                          </span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs text-xs">
                        <p className="font-bold">{seg.task.nome}</p>
                        <p>{seg.task.tipo} · {editors}</p>
                        <p>{seg.task.data_inicio} → {seg.task.data_fim}</p>
                        <p>{seg.task.avaliado ? formatCurrency(seg.task.valor) : 'Pendente'}</p>
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            )}

            {/* Day cells */}
            <div className="grid grid-cols-7 border-b border-border">
              {weekDays.map((day, colIdx) => {
                if (day === null) {
                  return <div key={colIdx} className="min-h-[120px] border-r border-border last:border-r-0 bg-background/30" />;
                }
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayTasks = singleDayTasks[dateStr] || [];
                const isToday = (() => {
                  const now = new Date();
                  return now.getFullYear() === year && now.getMonth() === month && now.getDate() === day;
                })();
                const isExpanded = expandedDay === dateStr;
                const visibleTasks = isExpanded ? dayTasks : dayTasks.slice(0, MAX_VISIBLE);
                const overflowCount = dayTasks.length - MAX_VISIBLE;

                return (
                  <div key={colIdx}
                    className="min-h-[120px] border-r border-border last:border-r-0 p-1.5 cursor-pointer hover:bg-secondary/20 transition-colors"
                    onClick={() => onDayClick(dateStr)}>
                    <div className={`text-xs font-mono mb-1 ${isToday
                      ? 'w-5 h-5 rounded-full flex items-center justify-center text-primary-foreground'
                      : 'text-muted-foreground'}`}
                      style={isToday ? { background: 'hsl(var(--electric-blue))' } : {}}>
                      {day}
                    </div>
                    <div className="space-y-0.5">
                      {visibleTasks.map(t => (
                        <TaskMiniCard key={t.id} task={t} editorNames={editorNames}
                          onClick={() => { onTaskClick(t); }} />
                      ))}
                      {!isExpanded && overflowCount > 0 && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setExpandedDay(dateStr); }}
                          className="text-[10px] text-muted-foreground hover:text-foreground w-full text-left px-1">
                          mais {overflowCount}...
                        </button>
                      )}
                      {isExpanded && overflowCount > 0 && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setExpandedDay(null); }}
                          className="text-[10px] text-muted-foreground hover:text-foreground w-full text-left px-1">
                          mostrar menos
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
