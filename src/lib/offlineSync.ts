import { sha256Hex } from './constitution';
import type { ConflictRecord, OutboxMutation } from './types';

const DB_NAME = 'automaton_studio_offline_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'cache';
const STORE_OUTBOX = 'outbox';
const STORE_CONFLICTS = 'conflicts';
const STORE_LOCAL_BACKUPS = 'local_backups';

export interface LocalBackupRecord {
  id: string;
  label: string;
  sha256: string;
  sizeBytes: number;
  recordCount: number;
  createdAt: number;
  payload: string;
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) db.createObjectStore(STORE_CACHE);
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_CONFLICTS)) db.createObjectStore(STORE_CONFLICTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_LOCAL_BACKUPS)) {
        db.createObjectStore(STORE_LOCAL_BACKUPS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Device';
  const ua = navigator.userAgent;
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(ua);
  const platform = isMobile ? 'Mobile' : 'Laptop';
  let browser = 'Browser';
  if (/edg/i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';
  else if (/firefox/i.test(ua)) browser = 'Firefox';
  return `${platform} · ${browser}`;
}

export function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
  return `${prefix}_${rand}`;
}

export async function saveLocalCache<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('IndexedDB cache write skipped:', err);
  }
}

export async function loadLocalCache<T>(key: string): Promise<T | null> {
  try {
    const db = await openIDB();
    const res = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function enqueueOutbox(mutation: OutboxMutation): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).put(mutation);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOutbox(): Promise<OutboxMutation[]> {
  try {
    const db = await openIDB();
    const items = await new Promise<OutboxMutation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, 'readonly');
      const req = tx.objectStore(STORE_OUTBOX).getAll();
      req.onsuccess = () => resolve((req.result as OutboxMutation[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function removeOutbox(id: string): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function saveConflict(conflict: ConflictRecord): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CONFLICTS, 'readwrite');
    tx.objectStore(STORE_CONFLICTS).put(conflict);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listConflicts(): Promise<ConflictRecord[]> {
  try {
    const db = await openIDB();
    const items = await new Promise<ConflictRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CONFLICTS, 'readonly');
      const req = tx.objectStore(STORE_CONFLICTS).getAll();
      req.onsuccess = () => resolve((req.result as ConflictRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.detectedAt - a.detectedAt);
  } catch {
    return [];
  }
}

export async function saveLocalBackup(record: LocalBackupRecord): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_LOCAL_BACKUPS, 'readwrite');
    tx.objectStore(STORE_LOCAL_BACKUPS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listLocalBackups(): Promise<LocalBackupRecord[]> {
  try {
    const db = await openIDB();
    const items = await new Promise<LocalBackupRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_LOCAL_BACKUPS, 'readonly');
      const req = tx.objectStore(STORE_LOCAL_BACKUPS).getAll();
      req.onsuccess = () => resolve((req.result as LocalBackupRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function buildVerifiedSnapshot(
  bundle: Record<string, unknown>
): Promise<{ payload: string; sha256: string; sizeBytes: number; recordCount: number }> {
  const payload = JSON.stringify(bundle);
  const sha256 = await sha256Hex(payload);
  const sizeBytes = new TextEncoder().encode(payload).length;
  let recordCount = 0;
  for (const val of Object.values(bundle)) {
    if (Array.isArray(val)) recordCount += val.length;
    else if (val && typeof val === 'object') recordCount += 1;
  }
  return { payload, sha256, sizeBytes, recordCount };
}

export async function verifySnapshotIntegrity(payload: string, expectedSha256: string): Promise<boolean> {
  const computed = await sha256Hex(payload);
  return computed === expectedSha256;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(ts: number): string {
  if (!ts) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}
