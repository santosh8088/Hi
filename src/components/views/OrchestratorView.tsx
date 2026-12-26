import { useState } from 'react';
import { CheckCircle2, Circle, Plus, Sparkles, Trash2 } from 'lucide-react';
import { formatCents } from '../../lib/survival';
import type { Goal, OrchestratorTask, Priority, TaskStatus } from '../../lib/types';

interface OrchestratorViewProps {
  goals: Goal[];
  tasks: OrchestratorTask[];
  isOnline: boolean;
  onCreateGoal: (title: string, description: string, priority: Priority, autoPlan: boolean) => Promise<void>;
  onAddTask: (goalId: string, title: string) => Promise<void>;
  onUpdateTaskStatus: (task: OrchestratorTask, status: TaskStatus) => Promise<void>;
  onDeleteGoal: (goalId: string) => Promise<void>;
}

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  pending: 'running',
  assigned: 'running',
  running: 'completed',
  completed: 'pending',
  failed: 'pending',
  blocked: 'pending',
};

export function OrchestratorView({
  goals,
  tasks,
  isOnline,
  onCreateGoal,
  onAddTask,
  onUpdateTaskStatus,
  onDeleteGoal,
}: OrchestratorViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [autoPlan, setAutoPlan] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [newTaskInputs, setNewTaskInputs] = useState<Record<string, string>>({});

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isCreating) return;
    setIsCreating(true);
    try {
      await onCreateGoal(title.trim(), description.trim(), priority, autoPlan && isOnline);
      setTitle('');
      setDescription('');
    } finally {
      setIsCreating(false);
    }
  };

  const handleAddTask = async (goalId: string) => {
    const val = (newTaskInputs[goalId] || '').trim();
    if (!val) return;
    await onAddTask(goalId, val);
    setNewTaskInputs((prev) => ({ ...prev, [goalId]: '' }));
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-4">
          <form
            onSubmit={handleCreateGoal}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                New goal
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Synced offline-first as structured goals & tasks
              </p>
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Goal title"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Success criteria, constraints, or deliverables..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm resize-none"
            />
            <div className="flex items-center gap-3">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="low">Low priority</option>
                <option value="medium">Medium priority</option>
                <option value="high">High priority</option>
                <option value="critical">Critical priority</option>
              </select>
            </div>
            <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={autoPlan}
                onChange={(e) => setAutoPlan(e.target.checked)}
                disabled={!isOnline}
                className="w-4 h-4 accent-emerald-600"
              />
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Auto-decompose into tasks {isOnline ? '' : '(online only)'}</span>
            </label>

            <button
              type="submit"
              disabled={!title.trim() || isCreating}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isCreating ? 'Planning…' : 'Create goal'}</span>
            </button>
          </form>
        </section>

        <section className="lg:col-span-8 space-y-4">
          {goals.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No orchestrator goals yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Create a goal to generate executable tasks and track progress across laptop and mobile.
              </p>
            </div>
          ) : (
            goals.map((goal) => {
              const goalTasks = tasks.filter((t) => t.goalId === goal.id);
              return (
                <div
                  key={goal.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                            {goal.priority}
                          </span>
                          <span>·</span>
                          <span className="capitalize">{goal.status}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{goal.progressPct}% complete</span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {goal.title}
                        </h3>
                        {goal.description && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {goal.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteGoal(goal.id)}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        title="Delete goal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-3 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${goal.progressPct}%` }}
                      />
                    </div>
                    {goal.decisionNotes && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 italic">
                        {goal.decisionNotes}
                      </p>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {goalTasks.map((task) => {
                      const done = task.status === 'completed';
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => void onUpdateTaskStatus(task, NEXT_STATUS[task.status])}
                          className="w-full px-5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer min-h-[48px]"
                        >
                          {done ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <Circle
                              className={`w-5 h-5 shrink-0 ${
                                task.status === 'running' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-sm ${
                                done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-200 font-medium'
                              }`}
                            >
                              {task.title}
                            </div>
                            <div className="text-xs font-mono text-slate-400 flex items-center gap-2">
                              <span>{task.status}</span>
                              <span>·</span>
                              <span>{task.assignee}</span>
                              <span>·</span>
                              <span className="tabular-nums">{formatCents(task.estimatedCostCents)}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    <div className="px-5 py-3 flex items-center gap-2 bg-slate-50/60 dark:bg-slate-950/40">
                      <input
                        type="text"
                        value={newTaskInputs[goal.id] || ''}
                        onChange={(e) =>
                          setNewTaskInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddTask(goal.id);
                          }
                        }}
                        placeholder="Add a task…"
                        className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddTask(goal.id)}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
