import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { logout, useAuth } from 'zitejs/auth';
import {
  LayoutDashboard, FilePlus2, BookOpenText, Receipt, Wallet, History, BarChart3, AlertCircle, Settings, Users, LogOut, ShoppingBag, Layers, Menu, X,
} from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { useBranding } from '../lib/branding';

const NAV = [
  { group: 'Admissions', items: [{ to: '/admissions', label: 'Students & Admissions', icon: Users }] },
  {
    group: 'Fee Management',
    items: [
      { to: '/', label: 'Fee Dashboard', icon: LayoutDashboard },
      { to: '/generate', label: 'Generate Fee Bills', icon: FilePlus2 },
      { to: '/ledger', label: 'Student Fee Ledger', icon: BookOpenText },
      { to: '/bills', label: 'All Fee Bills', icon: Receipt },
      { to: '/payments/new', label: 'Record Payments', icon: Wallet },
      { to: '/payments', label: 'Payment History', icon: History },
      { to: '/reports/collection', label: 'Monthly Collection Report', icon: BarChart3 },
      { to: '/reports/pending', label: 'Pending Fee Report', icon: AlertCircle },
      { to: '/settings', label: 'Fee Settings', icon: Settings },
      { to: '/external-fees', label: 'External Fees', icon: ShoppingBag },
      { to: '/combined-bill', label: 'Combined Fee Bill', icon: Layers },
    ],
  },
];

const MOBILE_TABS = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/admissions', label: 'Students', icon: Users },
  { to: '/bills', label: 'Bills', icon: Receipt },
  { to: '/payments/new', label: 'Pay', icon: Wallet },
];

function Nav({ onNav, onClose }: { onNav: () => void; onClose?: () => void }) {
  const { user } = useAuth();
  const { logoUrl } = useBranding();
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between gap-2 border-b border-sidebar-border px-4 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <img src={logoUrl} alt="KGN" className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5 sm:h-11 sm:w-11" />
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold tracking-wide text-white">KGN ACADEMY</div>
            <div className="text-[11px] text-sidebar-foreground/70">Admin Dashboard</div>
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-white lg:hidden">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((g) => (
          <div key={g.group} className="mb-5">
            <div className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/50">{g.group}</div>
            {g.items.map((i) => (
              <NavLink key={i.to} to={i.to} end onClick={onNav}
                className={({ isActive }) => cn('mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm transition-colors lg:py-2',
                  isActive ? 'bg-sidebar-primary font-semibold text-white' : 'hover:bg-sidebar-accent hover:text-white')}>
                <i.icon className="h-4 w-4 shrink-0" /><span className="truncate">{i.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-sidebar-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="truncate px-2 pb-2 text-xs text-sidebar-foreground/70">{user?.email}</div>
        <button type="button" onClick={() => logout()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2.5 text-sm hover:bg-sidebar-accent hover:text-white lg:py-2">
          <LogOut className="h-4 w-4 shrink-0" />Sign out
        </button>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  const { logoUrl } = useBranding();
  const loc = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [loc.pathname]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="flex min-h-[100dvh] w-full overflow-x-clip">
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 lg:block"><Nav onNav={() => {}} /></aside>
      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[1px]" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 h-[100dvh] w-[min(17.5rem,86vw)] shadow-2xl">
            <Nav onNav={() => setOpen(false)} onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-2 border-b bg-card/95 px-3 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <button type="button" onClick={() => setOpen(!open)} aria-label="Menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-secondary">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <img src={logoUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-contain" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-extrabold tracking-wide text-primary">KGN Academy</div>
            <div className="truncate text-[10px] text-muted-foreground">Fee Admin Portal</div>
          </div>
        </header>
        <main key={loc.pathname} className="print-main mx-auto w-full max-w-7xl flex-1 p-3 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:p-6 lg:p-8 lg:pb-8">
          <Outlet />
        </main>
        <nav aria-label="Quick navigation" className="no-print fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
          <div className="grid grid-cols-5">
            {MOBILE_TABS.map((t) => (
              <NavLink key={t.to} to={t.to} end
                className={({ isActive }) => cn('flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors',
                  isActive ? 'text-primary font-semibold' : 'text-muted-foreground hover:text-foreground')}>
                <t.icon className="h-5 w-5" />
                <span>{t.label}</span>
              </NavLink>
            ))}
            <button type="button" onClick={() => setOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground hover:text-foreground">
              <Menu className="h-5 w-5" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
