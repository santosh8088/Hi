import { useEffect, useState } from 'react';
import { Lock, Save, Sparkles } from 'lucide-react';
import { THREE_LAWS } from '../../lib/constitution';
import { computeGenesisAlignment, type SoulDraft } from '../../lib/soul';
import type { AgentTurn, Automaton, SoulVersion } from '../../lib/types';

interface SoulViewProps {
  automaton: Automaton;
  soulVersions: SoulVersion[];
  turns: AgentTurn[];
  isOnline: boolean;
  onSaveSoul: (draft: SoulDraft, reflectionNote: string) => Promise<void>;
  onNotify: (kind: 'ok' | 'warn' | 'err', text: string) => void;
}

export function SoulView({
  automaton,
  soulVersions,
  turns,
  isOnline,
  onSaveSoul,
  onNotify,
}: SoulViewProps) {
  const [draft, setDraft] = useState<SoulDraft>({
    corePurpose: automaton.soulCorePurpose,
    values: automaton.soulValues,
    personality: automaton.soulPersonality,
    boundaries: automaton.soulBoundaries,
    strategy: automaton.soulStrategy,
  });
  const [note, setNote] = useState('');
  const [isReflecting, setIsReflecting] = useState(false);

  useEffect(() => {
    setDraft({
      corePurpose: automaton.soulCorePurpose,
      values: automaton.soulValues,
      personality: automaton.soulPersonality,
      boundaries: automaton.soulBoundaries,
      strategy: automaton.soulStrategy,
    });
  }, [automaton.soulVersion, automaton.soulCorePurpose, automaton.soulValues, automaton.soulPersonality, automaton.soulBoundaries, automaton.soulStrategy]);

  const liveAlignment = computeGenesisAlignment(automaton.genesisPrompt, draft);

  const handleReflect = async () => {
    if (!isOnline) {
      onNotify('warn', 'Reflection needs a connection. You can still edit and save offline.');
      return;
    }
    setIsReflecting(true);
    try {
      const res = await fetch('/api/soul/reflect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genesisPrompt: automaton.genesisPrompt,
          corePurpose: draft.corePurpose,
          values: draft.values,
          strategy: draft.strategy,
          recentTurns: turns.slice(0, 5).map((t) => `#${t.turnNumber}: ${t.actionSummary}`),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('err', data.error || 'Reflection failed.');
        return;
      }
      setDraft((prev) => ({
        ...prev,
        strategy: data.suggestedStrategy || prev.strategy,
        values: data.suggestedValues || prev.values,
      }));
      setNote(data.reflectionNote || 'AI reflection applied.');
      onNotify('ok', 'Reflection suggestion loaded — review and save to create new version.');
    } catch {
      onNotify('err', 'Could not reach reflection endpoint.');
    } finally {
      setIsReflecting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSoul(draft, note.trim() || `Manual soul/v1 revision from operator.`);
    setNote('');
  };

  return (
    <div className="space-y-6">
      {/* Immutable Constitution */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Immutable Constitution
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            sha256:{automaton.constitutionHash.slice(0, 16)}…
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
          {THREE_LAWS.map((law) => (
            <div key={law.number} className="py-3 md:py-0 md:px-4 first:pt-0 first:md:pl-0 last:pb-0 last:md:pr-0">
              <div className="text-xs font-mono text-slate-400">
                Law {law.number} · {law.priority}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {law.title}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {law.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editable Soul */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                SOUL document (v{automaton.soulVersion})
              </h2>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Genesis alignment: {Math.round(liveAlignment * 100)}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleReflect()}
              disabled={isReflecting}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {isReflecting ? 'Reflecting…' : 'Run reflection'}
            </button>
          </div>

          {(
            [
              ['corePurpose', 'Core Purpose', 2],
              ['values', 'Values', 2],
              ['personality', 'Personality', 2],
              ['boundaries', 'Boundaries', 2],
              ['strategy', 'Strategy', 3],
            ] as const
          ).map(([field, label, rows]) => (
            <label key={field} className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {label}
              <textarea
                rows={rows}
                value={draft[field]}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field]: e.target.value }))}
                className="mt-1.5 w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 resize-none"
              />
            </label>
          ))}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Revision note (saved immutably to version history)"
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />

          <button
            type="submit"
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Commit soul v{automaton.soulVersion + 1}
          </button>
        </form>

        {/* Version History */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Version history
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Append-only snapshots secured by Firestore rules
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {soulVersions.map((ver) => (
              <div key={ver.id} className="px-5 py-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    v{ver.version}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    align {Math.round(ver.genesisAlignment * 100)}%
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{ver.reflectionNote}</p>
                <div className="text-[11px] font-mono text-slate-400">
                  sha256:{ver.contentHash.slice(0, 18)}…
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
