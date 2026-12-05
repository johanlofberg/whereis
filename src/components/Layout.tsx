import React from 'react';
import {
  AlertTriangle,
  Camera,
  FolderKanban,
  Loader2,
  MapPin,
  Package,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavTab } from '../types/inventory';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'search', label: 'Var är...', icon: Search },
  { id: 'capture', label: 'Inventera', icon: Camera },
  { id: 'locations', label: 'Platser', icon: FolderKanban },
  { id: 'catalog', label: 'Katalog', icon: Package },
  { id: 'settings', label: 'Konto', icon: Settings },
];

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  const { mode, user, household, observations, uploadQueue, errorBanner, clearError } = useApp();

  const activeJobs = uploadQueue.filter(
    (q) =>
      q.status === 'queued' ||
      q.status === 'compressing' ||
      q.status === 'uploading' ||
      q.status === 'analyzing'
  );

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-slate-900/50 p-4 md:flex">
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/30">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold tracking-tight text-white">Where Is</div>
            <div className="truncate text-[11px] text-slate-400">
              {household?.name || 'AI-inventering'}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.id === 'capture' && activeJobs.length > 0 && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    {activeJobs.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 space-y-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>Registrerade fynd</span>
            <span className="font-semibold text-white">{observations.length}</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Lagring</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                mode === 'firebase'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {mode === 'firebase' ? 'Google Moln' : 'Lokalt läge'}
            </span>
          </div>
          {user && (
            <div className="truncate border-t border-slate-800 pt-2 text-[11px] text-slate-400">
              {user.email}
            </div>
          )}
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight text-white">Where Is</div>
              <div className="text-[11px] text-slate-400">
                {observations.length} fynd · {mode === 'firebase' ? 'Moln' : 'Lokalt'}
              </div>
            </div>
          </div>

          {activeJobs.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectTab('capture')}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/30"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analyserar {activeJobs.length}...
            </button>
          )}
        </header>

        {errorBanner && (
          <div className="mx-auto mt-3 flex w-full max-w-5xl items-center justify-between gap-3 px-4">
            <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="rounded p-1 hover:bg-rose-500/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 md:px-8 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-800/90 bg-slate-950/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-medium transition ${
                  active ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.25]' : ''}`} />
                <span className="mt-0.5">{item.label}</span>
                {item.id === 'capture' && activeJobs.length > 0 && (
                  <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
