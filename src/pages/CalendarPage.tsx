import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/supabaseClient';
import { useEditors } from '@/hooks/useData';
import { MONTH_NAMES } from '@/lib/calculations';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Plus, CalendarDays, List } from 'lucide-react';
import CalendarGrid from '@/components/calendar/CalendarGrid';
import CalendarSidebar from '@/components/calendar/CalendarSidebar';
import CalendarFilters from '@/components/calendar/CalendarFilters';
import CalendarListView from '@/components/calendar/CalendarListView';
import TaskModal from '@/components/calendar/TaskModal';
import type { CalendarTask } from '@/components/calendar/constants';

export default function CalendarPage() {
  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [filterEditor, setFilterEditor] = useState('all');
  const [filterTipo, setFilterTipo] = useState('all');
  const [filterCopy, setFilterCopy] = useState('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<CalendarTask | null>(null);
  const [createDate, setCreateDate] = useState<string | undefined>();

  const { data: editors = [] } = useEditors();

  // Fetch periods for the current month
  const { data: periods = [] } = useQuery({
    queryKey: ['periods-all'],
    queryFn: async () => {
      const { data } = await db.from('periods').select('*').order('ano', { ascending: false }).order('mes', { ascending: false });
      return data || [];
    },
  });

  // Fetch calendar tasks for current month
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['calendar_tasks', currentYear, currentMonth],
    queryFn: async () => {
      const monthStart = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
      const nextMonth = currentMonth === 11 ? `${currentYear + 1}-01-01` : `${currentYear}-${String(currentMonth + 2).padStart(2, '0')}-01`;

      const { data, error } = await db.from('calendar_tasks')
        .select('*')
        .or(`data_inicio.gte.${monthStart},data_fim.gte.${monthStart}`)
        .lt('data_inicio', nextMonth)
        .order('data_inicio');
      if (error) throw error;
      return (data || []) as CalendarTask[];
    },
  });

  const editorNames = useMemo(() => {
    const m: Record<string, string> = {};
    editors.forEach(e => { m[e.id] = e.nome; });
    return m;
  }, [editors]);

  // Unique copies in current tasks
  const copies = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach(t => { if (t.copy) set.add(t.copy); });
    return Array.from(set).sort();
  }, [tasks]);

  // Filter tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      if (filterEditor !== 'all' && !t.editor_ids.includes(filterEditor)) return false;
      if (filterTipo !== 'all' && t.tipo !== filterTipo) return false;
      if (filterCopy !== 'all' && t.copy !== filterCopy) return false;
      return true;
    });
  }, [tasks, filterEditor, filterTipo, filterCopy]);

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1); }
    else setCurrentMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1); }
    else setCurrentMonth(m => m + 1);
  };

  const handleDayClick = (dateStr: string) => {
    setSelectedTask(null);
    setCreateDate(dateStr);
    setModalOpen(true);
  };

  const handleTaskClick = (task: CalendarTask) => {
    setSelectedTask(task);
    setCreateDate(undefined);
    setModalOpen(true);
  };

  const handleNewTask = () => {
    setSelectedTask(null);
    setCreateDate(undefined);
    setModalOpen(true);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 px-6 py-4 border-b border-border space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={prevMonth} className="h-8 w-8">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <h1 className="text-lg font-bold min-w-[180px] text-center">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </h1>
            <Button variant="ghost" size="icon" onClick={nextMonth} className="h-8 w-8">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-border overflow-hidden">
              <button onClick={() => setViewMode('calendar')}
                className={`px-3 py-1.5 text-xs ${viewMode === 'calendar' ? 'bg-primary text-primary-foreground' : 'bg-input text-muted-foreground hover:text-foreground'}`}>
                <CalendarDays className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 text-xs ${viewMode === 'list' ? 'bg-primary text-primary-foreground' : 'bg-input text-muted-foreground hover:text-foreground'}`}>
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
            <Button size="sm" onClick={handleNewTask} className="text-xs gap-1">
              <Plus className="w-3.5 h-3.5" /> Nova Task
            </Button>
          </div>
        </div>

        <CalendarFilters
          editors={editors}
          copies={copies}
          filterEditor={filterEditor}
          filterTipo={filterTipo}
          filterCopy={filterCopy}
          onEditorChange={setFilterEditor}
          onTipoChange={setFilterTipo}
          onCopyChange={setFilterCopy}
        />
      </div>

      {/* Body */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-auto p-4 min-h-[calc(100vh-140px)]">
          {isLoading ? (
            <div className="flex items-center justify-center h-full text-muted-foreground text-sm">Carregando...</div>
          ) : viewMode === 'calendar' ? (
            <CalendarGrid
              year={currentYear}
              month={currentMonth}
              tasks={filteredTasks}
              editorNames={editorNames}
              onDayClick={handleDayClick}
              onTaskClick={handleTaskClick}
            />
          ) : (
            <CalendarListView
              tasks={filteredTasks}
              editorNames={editorNames}
              onTaskClick={handleTaskClick}
            />
          )}
        </div>

        {/* Sidebar */}
        <div className="hidden lg:block border-l border-border p-4 overflow-y-auto">
          <CalendarSidebar
            tasks={tasks}
            editorNames={editorNames}
            onTaskClick={handleTaskClick}
          />
        </div>
      </div>

      {/* Mobile sidebar */}
      <div className="lg:hidden border-t border-border p-4 overflow-y-auto max-h-[300px]">
        <CalendarSidebar
          tasks={tasks}
          editorNames={editorNames}
          onTaskClick={handleTaskClick}
        />
      </div>

      <TaskModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        task={selectedTask}
        editors={editors}
        defaultDate={createDate}
        periods={periods}
      />
    </div>
  );
}
