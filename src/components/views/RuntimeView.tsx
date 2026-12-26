import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { formatCents, getTierMeta, tierBadgeClass } from '../../lib/survival';
import { formatRelativeTime } from '../../lib/offlineSync';
import type { AgentState, AgentTurn, Automaton } from '../../lib/types';

interface RuntimeViewProps {
  automaton: Automaton;
  turns: AgentTurn[];
  isOnline: boolean;
  isRunningTurn: boolean;
  pendingCount: number;
  lastBackupAt: number;
  onRunTurn: (prompt: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRuntime: (
    patch: Partial<Pick<Automaton, 'name' | 'genesisPrompt' | 'agentState' | 'creditsCents' | 'dailySpendLimitCents'>>
  ) => Promise<void>;
  onOpenSync: () => void;
}

export function RuntimeView({
  automaton,
  turns,
  isOnline,
  isRunningTurn,
  pendingCount,
  lastBackupAt,
  onRunTurn,
  onUpdateRuntime,
  onOpenSync,
}: RuntimeViewProps) {
  const [prompt, setPrompt] = useState('');
  const [expandedTurnId, setExpandedTurnId] = useState<string | null>(turns[0]?.id || null);
  const [showBudgetEdit, setShowBudgetEdit] = useState(false);
  const [creditsInput, setCreditsInput] = useState(String((automaton.creditsCents / 100).toFixed(2)));
  const [limitInput, setLimitInput] = useState(String((automaton.dailySpendLimitCents / 100).toFixed(2)));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tier = getTierMeta(automaton.survivalTier);
  const spendRatio =
    automaton.dailySpendLimitCents > 0
      ? Math.min(100, Math.round((automaton.dailySpentCents / automaton.dailySpendLimitCents) * 100))
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = prompt.trim();
    if (!trimmed || isRunningTurn) return;
    const res = await onRunTurn(trimmed);
    if (res.ok) {
      setPrompt('');
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleBudgetSave = async () => {
    const nextCredits = Math.max(0, Math.round(Number(creditsInput) * 100));
    const nextLimit = Math.max(10, Math.round(Number(limitInput) * 100));
    await onUpdateRuntime({
      creditsCents: Number.isFinite(nextCredits) ? nextCredits : automaton.creditsCents,
      dailySpendLimitCents: Number.isFinite(nextLimit) ? nextLimit : automaton.dailySpendLimitCents,
    });
    setShowBudgetEdit(false);
  };

  const setAgentState = async (state: AgentState) => {
    await onUpdateRuntime({ agentState: state });
  };

  return (
    <div className="space-y-6">
      {/* Top KPI strip — single hairline grid, tabular numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
        <div className="p-4 lg:p-5 border-r border-slate-200 dark:border-slate-800 lg:border-r-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Survival tier</div>
          <div className={`mt-1 text-xl font-semibold tracking-tight ${tierBadgeClass(automaton.survivalTier)}`}>
            {tier.label}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {automaton.agentState} · v{automaton.version}
          </div>
        </div>

        <div className="p-4 lg:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Compute credits</span>
            <button
              type="button"
              onClick={() => {
                setCreditsInput((automaton.creditsCents / 100).toFixed(2));
                setLimitInput((automaton.dailySpendLimitCents / 100).toFixed(2));
                setShowBudgetEdit((v) => !v);
              }}
              className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Adjust
            </button>
          </div>
          <div className="mt-1 text-xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCents(automaton.creditsCents)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatCents(automaton.dailySpentCents)} / {formatCents(automaton.dailySpendLimitCents)} today ({spendRatio}%)
          </div>
        </div>

        <div className="p-4 lg:p-5 border-r border-slate-200 dark:border-slate-800 lg:border-r-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Reasoning turns</div>
          <div className="mt-1 text-xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {automaton.turnCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            align {Math.round(automaton.genesisAlignment * 100)}% · soul v{automaton.soulVersion}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSync}
          className="p-4 lg:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Cloud backup</div>
          <div className="mt-1 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {pendingCount > 0 ? `${pendingCount} queued` : isOnline ? 'Current' : 'Local'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {lastBackupAt ? formatRelativeTime(lastBackupAt) : 'Tap to manage'}
          </div>
        </button>
      </div>

      {showBudgetEdit && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-end gap-3">
          <label className="flex-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Compute credits (USD)
            <input
              type="number"
              step="0.5"
              min="0"
              value={creditsInput}
              onChange={(e) => setCreditsInput(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums"
            />
          </label>
          <label className="flex-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Daily spend cap (USD)
            <input
              type="number"
              step="0.5"
              min="0.1"
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleBudgetSave()}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowBudgetEdit(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Main 2-column layout on laptop, stacked on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: ReAct loop runner */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Run reasoning turn
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Policy-checked before server execution · synced to all devices
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Set active"
                  onClick={() => void setAgentState('running')}
                  className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    automaton.agentState === 'running'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Play className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Sleep agent"
                  onClick={() => void setAgentState('sleeping')}
                  className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    automaton.agentState === 'sleeping'
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Give the automaton an instruction to reason through, plan, or verify..."
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-none"
              />

              {errorMsg && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isRunningTurn || !prompt.trim()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-95 disabled:opacity-50 text-white text-sm font-medium transition-opacity cursor-pointer"
              >
                {isRunningTurn ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-pulse" />
                    <span>Reasoning…</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Execute turn</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Quick prompts</div>
              <div className="flex flex-col gap-1.5">
                {[
                  'Audit our offline backup cadence and recommend improvements.',
                  'Check survival tier headroom and prioritize next compute spend.',
                  'Summarize core boundaries before enabling autonomous replication.',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setPrompt(sample)}
                    className="text-left text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Wallet className="w-3.5 h-3.5" />
              <span>Identity & genesis</span>
            </div>
            <div className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all">
              {automaton.walletAddress} · {automaton.creatorAddress}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {automaton.genesisPrompt}
            </p>
          </div>
        </section>

        {/* Right: Turn history ledger */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Turn log
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {turns.length} stored
              </span>
            </div>

            {turns.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No reasoning turns yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Run a prompt on the left to record thinking, tool calls, policy checks, and synced history.
                </p>
                <button
                  type="button"
                  onClick={() => setPrompt('Review current survival tier and outline the safest next milestone.')}
                  className="mt-4 inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Load starter prompt
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {turns.map((turn) => {
                  const open = expandedTurnId === turn.id;
                  const blocked = turn.policyDecision !== 'allow';
                  return (
                    <div key={turn.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedTurnId(open ? null : turn.id)}
                        className="w-full px-5 py-3.5 flex items-start gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        <div className="mt-0.5 text-slate-400">
                          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              #{turn.turnNumber}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className={blocked ? 'text-rose-600 dark:text-rose-400 font-medium inline-flex items-center gap-1' : 'text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1'}>
                              {blocked ? <ShieldAlert className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                              {turn.policyDecision}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">{turn.toolName}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatCents(turn.costCents)}
                            </span>
                            <span className="ml-auto text-slate-400 font-mono tabular-nums">
                              {formatRelativeTime(turn.clientCreatedAt)}
                            </span>
                          </div>
                          <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {turn.actionSummary}
                          </div>
                        </div>
                      </button>

                      {open && (
                        <div className="px-5 pb-4 pl-12 space-y-2.5 text-xs">
                          <div>
                            <div className="text-slate-500 dark:text-slate-400 font-medium">Prompt</div>
                            <div className="mt-0.5 text-slate-700 dark:text-slate-200">{turn.prompt}</div>
                          </div>
                          <div>
                            <div className="text-slate-500 dark:text-slate-400 font-medium">Thinking</div>
                            <div className="mt-0.5 text-slate-600 dark:text-slate-300 leading-relaxed">
                              {turn.thinking}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500 dark:text-slate-400 font-medium">Result</div>
                            <div className="mt-0.5 font-mono text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 rounded-lg p-2.5 border border-slate-200 dark:border-slate-800">
                              {turn.toolResult}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-400 font-mono">
                            <span>{turn.modelUsed}</span>
                            <span>·</span>
                            <span>{turn.sourceDevice}</span>
                            <span>·</span>
                            <span>state:{turn.stateAfter}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
