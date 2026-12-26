import { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Cloud,
  CloudOff,
  Compass,
  HeartPulse,
  ListTodo,
  LogOut,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HeartbeatView } from './components/views/HeartbeatView';
import { MemoryView } from './components/views/MemoryView';
import { OrchestratorView } from './components/views/OrchestratorView';
import { RuntimeView } from './components/views/RuntimeView';
import { SecurityView } from './components/views/SecurityView';
import { SoulView } from './components/views/SoulView';
import { SyncBackupView } from './components/views/SyncBackupView';
import { useAutomatonStore } from './hooks/useAutomatonStore';
import type { NavTab } from './lib/types';

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: typeof Terminal; mobilePrimary?: boolean }[] = [
  { id: 'runtime', label: 'Runtime', shortLabel: 'Run', icon: Terminal, mobilePrimary: true },
  { id: 'orchestrator', label: 'Goals & Tasks', shortLabel: 'Goals', icon: ListTodo, mobilePrimary: true },
  { id: 'memory', label: 'Memory', shortLabel: 'Memory', icon: Brain, mobilePrimary: true },
  { id: 'soul', label: 'Soul & Laws', shortLabel: 'Soul', icon: Compass },
  { id: 'heartbeat', label: 'Heartbeat', shortLabel: 'Pulse', icon: HeartPulse },
  { id: 'security', label: 'Security', shortLabel: 'Guard', icon: Shield, mobilePrimary: true },
  { id: 'sync', label: 'Sync & Backup', shortLabel: 'Sync', icon: Cloud, mobilePrimary: true },
];

function BrandMark() {
  return (
    <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700/60 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
        <path
          d="M12 2.5L20 7.1V16.4L12 21L4 16.4V7.1L12 2.5Z"
          stroke="#10B981"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="11.75" r="2.2" fill="#10B981" />
      </svg>
    </div>
  );
}

function StudioShell() {
  const store = useAutomatonStore();
  const [activeTab, setActiveTab] = useState<NavTab>('runtime');
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('automaton_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('automaton_theme', dark ? 'dark' : 'light');
  }, [dark]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const mobileTabs = NAV_ITEMS.filter((n) => n.mobilePrimary);

  // Loading auth
  if (!store.authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <BrandMark />
          <span>Loading workspace…</span>
        </div>
      </div>
    );
  }

  // Signed-out gate (unless offline cache exists, offer seamless access notice)
  if (!store.user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between p-6">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-semibold text-base text-slate-900 dark:text-slate-100 tracking-tight">
              Automaton Studio
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center py-12">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
              Sovereign agent control across laptop and mobile.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Run ReAct reasoning turns, orchestrate goals, inspect five-tier memory and policy rules, and keep every change synced offline with SHA-256 verified cloud backups.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void store.signIn()}
                className="min-h-[48px] px-6 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-95 text-white text-sm font-semibold transition-opacity cursor-pointer"
              >
                Sign in with Google
              </button>
              <PWAInstallButton />
            </div>
            {store.authError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{store.authError}</p>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {[
              {
                icon: Cloud,
                title: 'Real-time cloud sync',
                desc: 'Changes made on laptop appear immediately on mobile via Firestore.',
              },
              {
                icon: CloudOff,
                title: 'Offline-first outbox',
                desc: 'IndexedDB caches your workspace and replays queued edits on reconnect.',
              },
              {
                icon: Shield,
                title: 'Policy & injection guard',
                desc: 'Six rule categories and an eight-check prompt scanner gate every turn.',
              },
              {
                icon: Activity,
                title: 'Verified backup snapshots',
                desc: 'Automatic SHA-256 checkpoints with point-in-time restore and JSON export.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="p-4 flex items-start gap-3.5">
                  <Icon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </main>

        <footer className="max-w-5xl w-full mx-auto text-xs text-slate-400 flex items-center justify-between">
          <span>Installable PWA · IndexedDB + Cloud Firestore</span>
          <span>{store.deviceLabel}</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Laptop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <BrandMark />
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">Automaton Studio</div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              {store.activeAutomaton?.name || 'Initializing…'}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[42px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-600 dark:text-emerald-400' : ''}`} />
                <span className="truncate">{item.label}</span>
                {item.id === 'sync' && store.outbox.length > 0 && (
                  <span className="ml-auto text-[11px] font-mono tabular-nums text-amber-600 dark:text-amber-400">
                    {store.outbox.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                store.isOnline ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="truncate text-slate-600 dark:text-slate-300 font-mono">
              {store.isOnline ? `Synced r${store.syncState?.revision || 0}` : 'Offline cache'}
            </span>
            {store.isSyncing && <RefreshCw className="w-3.5 h-3.5 ml-auto animate-spin text-sky-500" />}
          </div>

          <div className="flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <div className="text-xs font-medium truncate">
                {store.user.displayName || 'Operator'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">{store.user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => void store.signOut()}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Sticky Header */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 pt-safe px-4 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden">
              <BrandMark />
            </div>
            <div className="min-w-0 flex items-center gap-2">
              <span className="hidden lg:inline text-sm text-slate-400">
                {store.activeAutomaton?.name || 'Automaton'} /
              </span>
              <h1 className="text-base font-semibold truncate">{currentNav.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('soul')}
              className={`lg:hidden min-h-[38px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                activeTab === 'soul'
                  ? 'border-emerald-400 text-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
              title="Soul & Constitution"
            >
              Soul
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('heartbeat')}
              className={`lg:hidden min-h-[38px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                activeTab === 'heartbeat'
                  ? 'border-emerald-400 text-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
              title="Heartbeat Schedule"
            >
              Pulse
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <OfflineIndicator
          isOnline={store.isOnline}
          pendingCount={store.outbox.length}
          isSyncing={store.isSyncing}
          onSyncNow={() => void store.flushOutbox()}
        />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-8 py-5 lg:py-7 pb-24 lg:pb-10">
          {store.loadingData && !store.activeAutomaton ? (
            <div className="space-y-4">
              <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
              <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
            </div>
          ) : !store.activeAutomaton ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
              <h2 className="text-base font-semibold">Initializing automaton workspace…</h2>
              <p className="mt-1 text-xs text-slate-500">
                Connecting to cloud sync to create your primary runtime record.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'runtime' && (
                <RuntimeView
                  automaton={store.activeAutomaton}
                  turns={store.turns}
                  isOnline={store.isOnline}
                  isRunningTurn={store.isRunningTurn}
                  pendingCount={store.outbox.length}
                  lastBackupAt={store.backups[0]?.clientCreatedAt || store.localBackups[0]?.createdAt || 0}
                  onRunTurn={store.runAgentTurn}
                  onUpdateRuntime={store.updateAutomatonRuntime}
                  onOpenSync={() => setActiveTab('sync')}
                />
              )}
              {activeTab === 'orchestrator' && (
                <OrchestratorView
                  goals={store.goals}
                  tasks={store.tasks}
                  isOnline={store.isOnline}
                  onCreateGoal={store.createGoal}
                  onAddTask={store.addTask}
                  onUpdateTaskStatus={store.updateTaskStatus}
                  onDeleteGoal={store.deleteGoal}
                />
              )}
              {activeTab === 'memory' && (
                <MemoryView
                  memories={store.memories}
                  onAddMemory={store.addMemory}
                  onDeleteMemory={store.deleteMemory}
                />
              )}
              {activeTab === 'soul' && (
                <SoulView
                  automaton={store.activeAutomaton}
                  soulVersions={store.soulVersions}
                  turns={store.turns}
                  isOnline={store.isOnline}
                  onSaveSoul={store.saveSoulVersion}
                  onNotify={store.notify}
                />
              )}
              {activeTab === 'heartbeat' && (
                <HeartbeatView
                  tasks={store.heartbeatTasks}
                  onToggle={store.toggleHeartbeat}
                  onRunNow={store.runHeartbeatNow}
                />
              )}
              {activeTab === 'security' && (
                <SecurityView
                  policyRules={store.policyRules}
                  auditLogs={store.auditLogs}
                  childrenList={store.children}
                  inboxMessages={store.inboxMessages}
                  onToggleRule={(r, enabled) => store.updatePolicyRule(r, { enabled })}
                  onChangeRuleAction={store.togglePolicyAction}
                  onSpawnChild={store.spawnChild}
                  onUpdateChildStatus={store.updateChildStatus}
                  onRecordMessage={store.recordInboxMessage}
                />
              )}
              {activeTab === 'sync' && (
                <SyncBackupView
                  isOnline={store.isOnline}
                  isSyncing={store.isSyncing}
                  deviceLabel={store.deviceLabel}
                  lastLocalSavedAt={store.lastLocalSavedAt}
                  profile={store.profile}
                  syncState={store.syncState}
                  outbox={store.outbox}
                  conflicts={store.conflicts}
                  cloudBackups={store.backups}
                  localBackups={store.localBackups}
                  onSyncNow={store.flushOutbox}
                  onCreateBackup={(label) => store.createBackupSnapshot(label, 'manual')}
                  onRestoreBackup={store.restoreFromSnapshot}
                  onUpdatePrefs={store.updateProfilePrefs}
                  onNotify={store.notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (5 primary thumb-zone tabs) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe">
        <div className="grid grid-cols-5 h-16 items-center">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{tab.shortLabel}</span>
                {tab.id === 'sync' && store.outbox.length > 0 && (
                  <span className="absolute top-2 right-4 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Subtle Toast */}
      {store.toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 sm:max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 shadow-lg ${
              store.toast.kind === 'err'
                ? 'bg-rose-950 text-rose-100 border-rose-800'
                : store.toast.kind === 'warn'
                  ? 'bg-amber-950 text-amber-100 border-amber-800'
                  : 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700'
            }`}
          >
            <span>{store.toast.text}</span>
            <button
              type="button"
              onClick={store.dismissToast}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioShell />
    </ErrorBoundary>
  );
}
