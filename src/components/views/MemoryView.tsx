import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { formatRelativeTime } from '../../lib/offlineSync';
import type { MemoryEntry, MemoryTier } from '../../lib/types';

interface MemoryViewProps {
  memories: MemoryEntry[];
  onAddMemory: (entry: {
    tier: MemoryTier;
    key: string;
    content: string;
    importance: number;
    tags: string[];
  }) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
}

const TIERS: { id: 'all' | MemoryTier; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'working', label: 'Working' },
  { id: 'episodic', label: 'Episodic' },
  { id: 'semantic', label: 'Semantic' },
  { id: 'procedural', label: 'Procedural' },
  { id: 'relationship', label: 'Relationship' },
];

export function MemoryView({ memories, onAddMemory, onDeleteMemory }: MemoryViewProps) {
  const [filterTier, setFilterTier] = useState<'all' | MemoryTier>('all');
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState<MemoryTier>('semantic');
  const [keyInput, setKeyInput] = useState('');
  const [content, setContent] = useState('');
  const [importance, setImportance] = useState(0.8);
  const [tagsText, setTagsText] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((m) => {
      if (filterTier !== 'all' && m.tier !== filterTier) return false;
      if (!q) return true;
      return (
        m.key.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [memories, filterTier, query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim() || !content.trim()) return;
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    await onAddMemory({ tier, key: keyInput.trim(), content: content.trim(), importance, tags });
    setKeyInput('');
    setContent('');
    setTagsText('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-4">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Store memory
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              5-tier persistent recall replicated across devices
            </p>
          </div>
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value as MemoryTier)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          >
            <option value="working">Working (active context)</option>
            <option value="episodic">Episodic (event log)</option>
            <option value="semantic">Semantic (facts & rules)</option>
            <option value="procedural">Procedural (workflows)</option>
            <option value="relationship">Relationship (peers & trust)</option>
          </select>
          <input
            type="text"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Key or title"
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Knowledge, procedure steps, observation, or trust notes..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm resize-none"
          />
          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Importance: <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{Math.round(importance * 100)}%</span>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.1"
              value={importance}
              onChange={(e) => setImportance(Number(e.target.value))}
              className="mt-1 w-full accent-emerald-600"
            />
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags (comma-separated)"
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <button
            type="submit"
            disabled={!keyInput.trim() || !content.trim()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Save entry
          </button>
        </form>
      </section>

      <section className="lg:col-span-8 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search keys, content, or tags..."
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="flex overflow-x-auto gap-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl">
            {TIERS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTier(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  filterTier === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching memories
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add facts, procedures, or relationship notes on the left to build persistent recall.
              </p>
            </div>
          ) : (
            filtered.map((m) => (
              <div key={m.id} className="px-5 py-4 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="capitalize font-medium text-emerald-700 dark:text-emerald-400">
                      {m.tier}
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">imp {Math.round(m.importance * 100)}%</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{formatRelativeTime(m.clientUpdatedAt)}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {m.key}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {m.content}
                  </p>
                  {m.tags.length > 0 && (
                    <div className="mt-2 text-xs font-mono text-slate-400">
                      {m.tags.join(' · ')}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteMemory(m.id)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                  title="Delete memory"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
