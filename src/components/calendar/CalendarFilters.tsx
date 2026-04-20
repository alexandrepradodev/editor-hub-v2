import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import { TIPO_OPTIONS } from './constants';

interface Props {
  editors: { id: string; nome: string }[];
  copies: string[];
  filterEditor: string;
  filterTipo: string;
  filterCopy: string;
  onEditorChange: (v: string) => void;
  onTipoChange: (v: string) => void;
  onCopyChange: (v: string) => void;
}

export default function CalendarFilters({
  editors, copies,
  filterEditor, filterTipo, filterCopy,
  onEditorChange, onTipoChange, onCopyChange,
}: Props) {
  const hasFilters = filterEditor !== 'all' || filterTipo !== 'all' || filterCopy !== 'all';

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Select value={filterEditor} onValueChange={onEditorChange}>
        <SelectTrigger className="w-[160px] h-8 text-xs bg-input border-border">
          <SelectValue placeholder="Editor" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos Editores</SelectItem>
          {editors.map(e => (
            <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filterTipo} onValueChange={onTipoChange}>
        <SelectTrigger className="w-[160px] h-8 text-xs bg-input border-border">
          <SelectValue placeholder="Tipo" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos Tipos</SelectItem>
          {TIPO_OPTIONS.map(t => (
            <SelectItem key={t} value={t}>{t}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filterCopy} onValueChange={onCopyChange}>
        <SelectTrigger className="w-[140px] h-8 text-xs bg-input border-border">
          <SelectValue placeholder="Copy" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos Copys</SelectItem>
          {copies.map(c => (
            <SelectItem key={c} value={c}>{c}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters && (
        <Button variant="ghost" size="sm" className="h-8 text-xs gap-1"
          onClick={() => { onEditorChange('all'); onTipoChange('all'); onCopyChange('all'); }}>
          <X className="w-3 h-3" /> Limpar
        </Button>
      )}
    </div>
  );
}
