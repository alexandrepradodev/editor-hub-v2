import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Film, Megaphone, Star, CheckSquare,
  FileText, BarChart2, Upload, Settings, Zap, ChevronRight, DollarSign, CalendarDays
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { path: '/', label: 'Calendário', icon: CalendarDays },
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/vsl', label: 'VSL / Lead / ML', icon: Film },
  { path: '/ads', label: 'Criativos ADs', icon: Megaphone },
  { path: '/qualidade', label: 'Qualidade Levas', icon: Star },
  { path: '/validacoes', label: 'Validações', icon: CheckSquare },
  { path: '/fechamento', label: 'Fechamento Mensal', icon: FileText },
  { path: '/performance', label: 'Performance', icon: BarChart2 },
  { path: '/roi', label: 'ROI por Editor', icon: DollarSign },
  { path: '/importar', label: 'Importar', icon: Upload },
  { path: '/configuracoes', label: 'Configurações', icon: Settings },
];

export default function Sidebar() {
  const { pathname } = useLocation();

  return (
    <aside className="w-56 flex-shrink-0 flex flex-col h-screen sticky top-0"
      style={{ background: 'hsl(var(--sidebar-background))', borderRight: '1px solid hsl(var(--sidebar-border))' }}>
      {/* Logo */}
      <div className="px-4 py-5 flex items-center gap-3" style={{ borderBottom: '1px solid hsl(var(--sidebar-border))' }}>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: 'hsl(var(--electric-blue))', boxShadow: 'var(--shadow-glow)' }}>
          <Zap className="w-4 h-4" style={{ color: 'hsl(var(--navy-900))' }} />
        </div>
        <div>
          <p className="text-sm font-bold leading-none">Nitro Hub</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-4 space-y-0.5">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
          const active = pathname === path;
          return (
            <Link key={path} to={path}
              className={cn('nav-item', active && 'active')}
              style={active ? { color: 'hsl(var(--electric-blue))' } : {}}>
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span className="text-xs font-medium">{label}</span>
              {active && <ChevronRight className="w-3 h-3 ml-auto" style={{ color: 'hsl(var(--electric-blue))' }} />}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
