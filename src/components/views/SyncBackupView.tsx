import { useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { formatBytes, formatRelativeTime, type LocalBackupRecord } from '../../lib/offlineSync';
import type { BackupSnapshot, ConflictRecord, OutboxMutation, SyncState, UserProfile } from '../../lib/types';
import { PWAInstallButton } from '../PWAInstallButton';

interface SyncBackupViewProps {
  isOnline: boolean;
  isSyncing: boolean;
  deviceLabel: string;
  lastLocalSavedAt: number;
  profile: UserProfile | null;
  syncState: SyncState | null;
  outbox: OutboxMutation[];
  conflicts: ConflictRecord[];
  cloudBackups: BackupSnapshot[];
  localBackups: LocalBackupRecord[];
  onSyncNow: () => Promise<void>;
  onCreateBackup: (label: string) => Promise<LocalBackupRecord | null>;
  onRestoreBackup: (payload: string, expectedSha256?: string) => Promise<boolean>;
  onUpdatePrefs: (patch: Partial<Pick<UserProfile, 'autoBackupEnabled' | 'backupIntervalMinutes'>>) => Promise<void>;
  onNotify: (kind: 'ok' | 'warn' | 'err', text: string) => void;
}

export function SyncBackupView({
  isOnline,
  isSyncing,
  deviceLabel,
  lastLocalSavedAt,
  profile,
  syncState,
  outbox,
  conflicts,
  cloudBackups,
  localBackups,
  onSyncNow,
  onCreateBackup,
  onRestoreBackup,
  onUpdatePrefs,
  onNotify,
}: SyncBackupViewProps) {
  const [labelInput, setLabelInput] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleBackup = async () => {
    setBusy(true);
    try {
      await onCreateBackup(labelInput.trim() || `Manual snapshot · ${deviceLabel}`);
      setLabelInput('');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSnapshot = (name: string, payload: string, sha256: string) => {
    const wrapped = JSON.stringify({ sha256, data: JSON.parse(payload) }, null, 2);
    const blob = new Blob([wrapped], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { sha256?: string; data?: unknown };
      const payload = parsed.data ? JSON.stringify(parsed.data) : text;
      await onRestoreBackup(payload, parsed.sha256);
    } catch {
      onNotify('err', 'Could not import JSON backup file.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Live sync summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
        <div className="p-4 lg:p-5 border-r border-slate-200 dark:border-slate-800 lg:border-r-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Connection</div>
          <div className={`mt-1 text-lg font-semibold flex items-center gap-1.5 ${isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
            {isOnline ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            {deviceLabel}
          </div>
        </div>

        <div className="p-4 lg:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Sync revision</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            r{syncState?.revision || 0}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {syncState?.lastSyncedAt ? formatRelativeTime(syncState.lastSyncedAt) : 'Not synced'}
          </div>
        </div>

        <div className="p-4 lg:p-5 border-r border-slate-200 dark:border-slate-800 lg:border-r-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Offline outbox</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {outbox.length} queued
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            cache {formatRelativeTime(lastLocalSavedAt)}
          </div>
        </div>

        <div className="p-4 lg:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Verified backups</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {cloudBackups.length} cloud · {localBackups.length} local
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            {syncState?.lastBackupHash ? `sha:${syncState.lastBackupHash.slice(0, 10)}` : 'No hash yet'}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Real-time backup settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SHA-256 verified snapshots stored in both IndexedDB and Firestore
              </p>
            </div>
            <PWAInstallButton compact />
          </div>

          <div className="flex items-center justify-between gap-3 py-3 border-y border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Auto-checkpoint on changes
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Automatically uploads snapshots when data changes
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void onUpdatePrefs({ autoBackupEnabled: !profile?.autoBackupEnabled })
              }
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium cursor-pointer shrink-0 ${
                profile?.autoBackupEnabled
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              {profile?.autoBackupEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Checkpoint interval
            <select
              value={profile?.backupIntervalMinutes || 5}
              onChange={(e) =>
                void onUpdatePrefs({ backupIntervalMinutes: Number(e.target.value) })
              }
              className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
            >
              <option value={1}>Every 1 minute</option>
              <option value={5}>Every 5 minutes</option>
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
            </select>
          </label>

          <div className="pt-2 space-y-2.5">
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Snapshot label (optional)"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBackup()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                <span>{busy ? 'Saving…' : 'Back up now'}</span>
              </button>
              <button
                type="button"
                disabled={!isOnline || isSyncing}
                onClick={() => void onSyncNow()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sync queue</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              {localBackups[0] ? (
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadSnapshot(
                      localBackups[0].label,
                      localBackups[0].payload,
                      localBackups[0].sha256
                    )
                  }
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export latest
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-400"
                >
                  <Download className="w-3.5 h-3.5" />
                  No export yet
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Snapshots list */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Cloud snapshots
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {cloudBackups.length} stored
              </span>
            </div>
            {cloudBackups.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No cloud backups yet. Tap <strong>Back up now</strong> to create your first verified snapshot.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {cloudBackups.map((snap) => (
                  <div key={snap.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-slate-500">
                        <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {snap.trigger}
                        </span>
                        <span>·</span>
                        <span>{snap.sourceDevice}</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatRelativeTime(snap.clientCreatedAt)}</span>
                      </div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {snap.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {snap.recordCount} records · {formatBytes(snap.sizeBytes)} · sha256:{snap.sha256.slice(0, 14)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadSnapshot(snap.label, snap.payload, snap.sha256)}
                        className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Download JSON"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRestoreBackup(snap.payload, snap.sha256)}
                        className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outbox & Conflicts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Offline queue ({outbox.length})
              </div>
              {outbox.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">All local edits are synced to cloud.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {outbox.map((item) => (
                    <div key={item.id} className="px-4 py-2.5 text-xs">
                      <div className="font-mono text-slate-800 dark:text-slate-200">
                        {item.op.toUpperCase()} {item.collectionName}/{item.docId}
                      </div>
                      <div className="text-slate-400 font-mono">
                        {item.deviceLabel} · retries {item.retries}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Conflict log ({conflicts.length})
              </div>
              {conflicts.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">No multi-device conflicts detected.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {conflicts.map((c) => (
                    <div key={c.id} className="px-4 py-2.5 text-xs space-y-0.5">
                      <div className="font-mono text-slate-800 dark:text-slate-200">
                        {c.collectionName}/{c.docId}
                      </div>
                      <div className="text-slate-500">{c.localSummary}</div>
                      <div className="text-slate-400">Resolved: {c.resolvedBy}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
