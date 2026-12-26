import { CloudOff, RefreshCw } from 'lucide-react';

interface OfflineIndicatorProps {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
}

export function OfflineIndicator({
  isOnline,
  pendingCount,
  isSyncing,
  onSyncNow,
}: OfflineIndicatorProps) {
  if (isOnline && pendingCount === 0 && !isSyncing) return null;

  return (
    <div
      className={`flex items-center justify-between gap-3 px-4 py-2 text-xs font-medium border-b ${
        !isOnline
          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60'
          : 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-900/60'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {!isOnline ? (
          <CloudOff className="w-4 h-4 shrink-0" />
        ) : (
          <RefreshCw className={`w-4 h-4 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
        )}
        <span className="truncate">
          {!isOnline
            ? `Offline mode · Changes saved locally (${pendingCount} queued)`
            : isSyncing
              ? `Syncing ${pendingCount} queued change${pendingCount === 1 ? '' : 's'}…`
              : `${pendingCount} offline change${pendingCount === 1 ? '' : 's'} ready to sync`}
        </span>
      </div>
      {isOnline && pendingCount > 0 && !isSyncing && (
        <button
          type="button"
          onClick={onSyncNow}
          className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer hover:bg-sky-700"
        >
          Sync now
        </button>
      )}
    </div>
  );
}
