import { Play } from 'lucide-react';
import { formatRelativeTime } from '../../lib/offlineSync';
import type { HeartbeatTask } from '../../lib/types';

interface HeartbeatViewProps {
  tasks: HeartbeatTask[];
  onToggle: (hb: HeartbeatTask) => Promise<void>;
  onRunNow: (hb: HeartbeatTask) => Promise<void>;
}

function statusClass(status: HeartbeatTask['lastStatus']): string {
  switch (status) {
    case 'ok':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'warning':
      return 'text-amber-700 dark:text-amber-400';
    case 'error':
      return 'text-rose-700 dark:text-rose-400';
    default:
      return 'text-slate-400';
  }
}

export function HeartbeatView({ tasks, onToggle, onRunNow }: HeartbeatViewProps) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Durable heartbeat schedule
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Toggle checks or execute on demand; runs persist across reloads and devices
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {tasks.filter((t) => t.enabled).length}/{tasks.length} active
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {tasks.map((hb) => (
            <div
              key={hb.id}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">{hb.taskKey}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    every {hb.intervalSeconds >= 60 ? `${Math.round(hb.intervalSeconds / 60)}m` : `${hb.intervalSeconds}s`}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className={`font-medium capitalize ${statusClass(hb.lastStatus)}`}>
                    {hb.lastStatus}
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {hb.label}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {hb.lastMessage} · {hb.runCount} runs · last {formatRelativeTime(hb.lastRunAt)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void onToggle(hb)}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    hb.enabled
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {hb.enabled ? 'Enabled' : 'Paused'}
                </button>
                <button
                  type="button"
                  onClick={() => void onRunNow(hb)}
                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
