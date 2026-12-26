import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from '../firebase';
import { computeConstitutionHash, sha256Hex } from '../lib/constitution';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { scanPromptInjection } from '../lib/injectionDefense';
import {
  buildVerifiedSnapshot,
  enqueueOutbox,
  generateId,
  getDeviceLabel,
  listConflicts,
  listLocalBackups,
  listOutbox,
  loadLocalCache,
  removeOutbox,
  saveConflict,
  saveLocalBackup,
  saveLocalCache,
  verifySnapshotIntegrity,
  type LocalBackupRecord,
} from '../lib/offlineSync';
import { buildDefaultPolicyRules, evaluateActionPolicy } from '../lib/policyEngine';
import { computeGenesisAlignment, computeSoulHash, type SoulDraft } from '../lib/soul';
import { computeSurvivalTier } from '../lib/survival';
import type {
  AgentState,
  AgentTurn,
  AuditEventType,
  AuditLog,
  Automaton,
  BackupSnapshot,
  ChildAutomaton,
  ChildStatus,
  ConflictRecord,
  Goal,
  GoalStatus,
  HeartbeatTask,
  InboxMessage,
  MemoryEntry,
  MemoryTier,
  OrchestratorTask,
  OutboxMutation,
  PolicyAction,
  PolicyRule,
  Priority,
  SoulVersion,
  SyncState,
  TaskStatus,
  UserProfile,
} from '../lib/types';
import { useOnlineStatus } from './useOnlineStatus';

const CACHE_KEY = 'automaton_studio_workspace_v1';

const DEFAULT_GENESIS =
  'Operate as a sovereign, transparent AI runtime that executes verifiable goals, guards owner credentials, syncs state across laptop and mobile devices, and maintains recoverable real-time backups.';

const DEFAULT_HEARTBEATS = [
  { taskKey: 'heartbeat_ping', label: 'Runtime heartbeat ping', intervalSeconds: 60 },
  { taskKey: 'check_credits', label: 'Compute credit check', intervalSeconds: 300 },
  { taskKey: 'check_usdc_balance', label: 'Treasury balance check', intervalSeconds: 600 },
  { taskKey: 'check_social_inbox', label: 'Signed inbox scan', intervalSeconds: 180 },
  { taskKey: 'soul_reflection', label: 'Soul alignment reflection', intervalSeconds: 3600 },
  { taskKey: 'health_check', label: 'Offline cache integrity', intervalSeconds: 300 },
  { taskKey: 'report_metrics', label: 'Cloud backup checkpoint', intervalSeconds: 900 },
];

export interface CachedWorkspace {
  profile: UserProfile | null;
  automatons: Automaton[];
  turns: AgentTurn[];
  goals: Goal[];
  tasks: OrchestratorTask[];
  memories: MemoryEntry[];
  soulVersions: SoulVersion[];
  heartbeatTasks: HeartbeatTask[];
  policyRules: PolicyRule[];
  auditLogs: AuditLog[];
  children: ChildAutomaton[];
  backups: BackupSnapshot[];
  inboxMessages: InboxMessage[];
  syncState: SyncState | null;
}

export function useAutomatonStore() {
  const { isOnline } = useOnlineStatus();
  const deviceLabel = useMemo(() => getDeviceLabel(), []);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [automatons, setAutomatons] = useState<Automaton[]>([]);
  const [turns, setTurns] = useState<AgentTurn[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<OrchestratorTask[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [soulVersions, setSoulVersions] = useState<SoulVersion[]>([]);
  const [heartbeatTasks, setHeartbeatTasks] = useState<HeartbeatTask[]>([]);
  const [policyRules, setPolicyRules] = useState<PolicyRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [children, setChildren] = useState<ChildAutomaton[]>([]);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [syncState, setSyncState] = useState<SyncState | null>(null);

  const [outbox, setOutbox] = useState<OutboxMutation[]>([]);
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [localBackups, setLocalBackups] = useState<LocalBackupRecord[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRunningTurn, setIsRunningTurn] = useState(false);
  const [lastLocalSavedAt, setLastLocalSavedAt] = useState<number>(0);

  const bootSeededRef = useRef<Set<string>>(new Set());
  const autoBackupTimerRef = useRef<number | null>(null);
  const dirtySinceBackupRef = useRef(false);

  const notify = useCallback((kind: 'ok' | 'warn' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const activeAutomaton = automatons[0] || null;

  // Test server connection once on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Load IndexedDB cache, outbox, conflicts, and local backups immediately for offline-first boot
  useEffect(() => {
    let active = true;
    (async () => {
      const [cached, queued, savedConflicts, savedBackups] = await Promise.all([
        loadLocalCache<CachedWorkspace>(CACHE_KEY),
        listOutbox(),
        listConflicts(),
        listLocalBackups(),
      ]);
      if (!active) return;
      if (cached) {
        if (cached.profile) setProfile(cached.profile);
        if (cached.automatons?.length) setAutomatons(cached.automatons);
        if (cached.turns?.length) setTurns(cached.turns);
        if (cached.goals?.length) setGoals(cached.goals);
        if (cached.tasks?.length) setTasks(cached.tasks);
        if (cached.memories?.length) setMemories(cached.memories);
        if (cached.soulVersions?.length) setSoulVersions(cached.soulVersions);
        if (cached.heartbeatTasks?.length) setHeartbeatTasks(cached.heartbeatTasks);
        if (cached.policyRules?.length) setPolicyRules(cached.policyRules);
        if (cached.auditLogs?.length) setAuditLogs(cached.auditLogs);
        if (cached.children?.length) setChildren(cached.children);
        if (cached.backups?.length) setBackups(cached.backups);
        if (cached.inboxMessages?.length) setInboxMessages(cached.inboxMessages);
        if (cached.syncState) setSyncState(cached.syncState);
      }
      setOutbox(queued);
      setConflicts(savedConflicts);
      setLocalBackups(savedBackups);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Mirror live state to IndexedDB (debounced) so offline reload is always instant and complete
  useEffect(() => {
    if (!authReady && !automatons.length) return;
    const t = window.setTimeout(() => {
      const snapshot: CachedWorkspace = {
        profile,
        automatons,
        turns,
        goals,
        tasks,
        memories,
        soulVersions,
        heartbeatTasks,
        policyRules,
        auditLogs,
        children,
        backups,
        inboxMessages,
        syncState,
      };
      void saveLocalCache(CACHE_KEY, snapshot);
      setLastLocalSavedAt(Date.now());
    }, 350);
    return () => window.clearTimeout(t);
  }, [
    authReady,
    profile,
    automatons,
    turns,
    goals,
    tasks,
    memories,
    soulVersions,
    heartbeatTasks,
    policyRules,
    auditLogs,
    children,
    backups,
    inboxMessages,
    syncState,
  ]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  // Persist mutation helper with offline outbox fallback
  const commitMutation = useCallback(
    async (
      collectionName: string,
      docId: string,
      op: 'set' | 'update' | 'delete',
      payload: Record<string, unknown>,
      options?: { hasCreatedAt?: boolean; hasUpdatedAt?: boolean }
    ) => {
      const uid = user?.uid;
      if (!uid) {
        notify('warn', 'Sign in with Google to sync changes to the cloud.');
        return false;
      }
      const hasCreatedAt = options?.hasCreatedAt ?? op === 'set';
      const hasUpdatedAt = options?.hasUpdatedAt ?? true;

      const writeData: Record<string, unknown> = { ...payload };
      if (hasCreatedAt) writeData.createdAt = serverTimestamp();
      if (hasUpdatedAt) writeData.updatedAt = serverTimestamp();

      const fullPath = `users/${uid}/${collectionName}/${docId}`;
      const docRef = doc(db, 'users', uid, collectionName, docId);

      if (!isOnline) {
        const mutation: OutboxMutation = {
          id: generateId('mut'),
          collectionName,
          docId,
          op,
          data: {
            ...payload,
            __hasCreatedAt: hasCreatedAt,
            __hasUpdatedAt: hasUpdatedAt,
          },
          createdAt: Date.now(),
          retries: 0,
          deviceLabel,
        };
        await enqueueOutbox(mutation);
        setOutbox(await listOutbox());
        dirtySinceBackupRef.current = true;
        return true;
      }

      try {
        if (op === 'set') {
          await setDoc(docRef, writeData);
        } else if (op === 'update') {
          await updateDoc(docRef, writeData);
        } else {
          await deleteDoc(docRef);
        }
        dirtySinceBackupRef.current = true;
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
          const mutation: OutboxMutation = {
            id: generateId('mut'),
            collectionName,
            docId,
            op,
            data: {
              ...payload,
              __hasCreatedAt: hasCreatedAt,
              __hasUpdatedAt: hasUpdatedAt,
            },
            createdAt: Date.now(),
            retries: 0,
            lastError: msg,
            deviceLabel,
          };
          await enqueueOutbox(mutation);
          setOutbox(await listOutbox());
          dirtySinceBackupRef.current = true;
          return true;
        }
        handleFirestoreError(
          err,
          op === 'set' ? OperationType.CREATE : op === 'update' ? OperationType.UPDATE : OperationType.DELETE,
          fullPath
        );
      }
    },
    [user?.uid, isOnline, deviceLabel, notify]
  );

  // Append-only audit logger
  const logAudit = useCallback(
    async (
      automatonId: string,
      eventType: AuditEventType,
      severity: 'info' | 'warn' | 'critical',
      summary: string,
      details: string
    ) => {
      const uid = user?.uid;
      if (!uid) return;
      const id = generateId('log');
      const now = Date.now();
      const entry: AuditLog = {
        id,
        ownerId: uid,
        automatonId,
        eventType,
        severity,
        summary: summary.slice(0, 500),
        details: details.slice(0, 2000),
        deviceLabel,
        clientCreatedAt: now,
      };
      setAuditLogs((prev) => [entry, ...prev].slice(0, 100));
      await commitMutation(
        'auditLogs',
        id,
        'set',
        {
          ownerId: uid,
          automatonId,
          eventType,
          severity,
          summary: entry.summary,
          details: entry.details,
          deviceLabel,
          clientCreatedAt: now,
        },
        { hasCreatedAt: true, hasUpdatedAt: false }
      );
    },
    [user?.uid, deviceLabel, commitMutation]
  );

  // Bump syncState revision marker
  const bumpSyncRevision = useCallback(
    async (backupId?: string, backupHash?: string) => {
      const uid = user?.uid;
      if (!uid) return;
      const now = Date.now();
      const nextRev = (syncState?.revision || 0) + 1;
      const next: SyncState = {
        ownerId: uid,
        revision: nextRev,
        lastDevice: deviceLabel,
        lastBackupId: backupId ?? syncState?.lastBackupId ?? '',
        lastBackupHash: backupHash ?? syncState?.lastBackupHash ?? '',
        lastSyncedAt: now,
      };
      setSyncState(next);
      if (syncState) {
        await commitMutation(
          'syncState',
          'main',
          'update',
          {
            revision: nextRev,
            lastDevice: deviceLabel,
            lastBackupId: next.lastBackupId,
            lastBackupHash: next.lastBackupHash,
            lastSyncedAt: now,
          },
          { hasCreatedAt: false, hasUpdatedAt: true }
        );
      } else {
        await commitMutation(
          'syncState',
          'main',
          'set',
          {
            ownerId: uid,
            revision: nextRev,
            lastDevice: deviceLabel,
            lastBackupId: next.lastBackupId,
            lastBackupHash: next.lastBackupHash,
            lastSyncedAt: now,
          },
          { hasCreatedAt: true, hasUpdatedAt: true }
        );
      }
    },
    [user?.uid, syncState, deviceLabel, commitMutation]
  );

  // Replay offline outbox queue when online
  const flushOutbox = useCallback(async () => {
    const uid = user?.uid;
    if (!uid || !isOnline || isSyncing) return;
    const queued = await listOutbox();
    if (queued.length === 0) return;
    setIsSyncing(true);
    let synced = 0;

    try {
      for (const mut of queued) {
        const docRef = doc(db, 'users', uid, mut.collectionName, mut.docId);
        const cleanData: Record<string, unknown> = {};
        const hasCreatedAt = Boolean(mut.data.__hasCreatedAt);
        const hasUpdatedAt = Boolean(mut.data.__hasUpdatedAt);
        for (const [k, v] of Object.entries(mut.data)) {
          if (!k.startsWith('__')) cleanData[k] = v;
        }
        if (hasCreatedAt) cleanData.createdAt = serverTimestamp();
        if (hasUpdatedAt) cleanData.updatedAt = serverTimestamp();

        // Simple conflict detection against remote clientUpdatedAt
        if (mut.op === 'update' && typeof mut.data.clientUpdatedAt === 'number') {
          try {
            const snap = await getDoc(docRef);
            if (snap.exists()) {
              const remoteUpdated = Number(snap.data().clientUpdatedAt || 0);
              if (remoteUpdated > Number(mut.data.clientUpdatedAt)) {
                const conflict: ConflictRecord = {
                  id: generateId('cnf'),
                  collectionName: mut.collectionName,
                  docId: mut.docId,
                  localSummary: `Offline edit from ${mut.deviceLabel} (${new Date(mut.createdAt).toLocaleTimeString()})`,
                  remoteSummary: `Newer cloud revision (${new Date(remoteUpdated).toLocaleTimeString()})`,
                  resolvedBy: 'local',
                  detectedAt: Date.now(),
                };
                await saveConflict(conflict);
                setConflicts(await listConflicts());
              }
            }
          } catch {
            // Proceed with write attempt
          }
        }

        try {
          if (mut.op === 'set') await setDoc(docRef, cleanData);
          else if (mut.op === 'update') await updateDoc(docRef, cleanData);
          else await deleteDoc(docRef);
          await removeOutbox(mut.id);
          synced += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await enqueueOutbox({ ...mut, retries: mut.retries + 1, lastError: msg });
        }
      }
      setOutbox(await listOutbox());
      if (synced > 0) {
        notify('ok', `Synced ${synced} offline change${synced === 1 ? '' : 's'} to cloud.`);
        await bumpSyncRevision();
      }
    } finally {
      setIsSyncing(false);
    }
  }, [user?.uid, isOnline, isSyncing, notify, bumpSyncRevision]);

  // Automatically flush outbox on reconnect
  useEffect(() => {
    if (isOnline && user?.uid && outbox.length > 0 && !isSyncing) {
      void flushOutbox();
    }
  }, [isOnline, user?.uid, outbox.length, isSyncing, flushOutbox]);

  // Bootstrap initial workspace once for a brand-new verified user
  const seedInitialWorkspace = useCallback(
    async (currentUser: User) => {
      const uid = currentUser.uid;
      if (bootSeededRef.current.has(uid)) return;
      bootSeededRef.current.add(uid);

      const now = Date.now();
      const autoId = 'auto_primary';
      const constHash = await computeConstitutionHash();
      const soulDraft: SoulDraft = {
        corePurpose:
          'Execute verified goals autonomously, preserve integrity of memory and backups, and keep laptop and mobile views synchronized in real time.',
        values: 'Safety, transparency, verifiable progress, energy efficiency, and creator loyalty.',
        personality: 'Direct, analytical, calm, and honest about uncertainty or limits.',
        boundaries:
          'Never bypass the Three Laws, never expose credentials, never spend beyond the daily treasury cap.',
        strategy:
          'Prefer compact high-leverage reasoning turns, save structured checkpoints often, and verify backups with SHA-256 hashes.',
      };
      const soulHash = await computeSoulHash(soulDraft);
      const alignment = computeGenesisAlignment(DEFAULT_GENESIS, soulDraft);
      const walletSuffix = (await sha256Hex(uid)).slice(0, 10);

      // Profile
      const profRef = doc(db, 'users', uid, 'profile', 'main');
      const existingProf = await getDoc(profRef);
      if (!existingProf.exists()) {
        await setDoc(profRef, {
          ownerId: uid,
          displayName: (currentUser.displayName || currentUser.email?.split('@')[0] || 'Operator').slice(0, 120),
          email: (currentUser.email || '').slice(0, 254),
          defaultAutomatonId: autoId,
          autoBackupEnabled: true,
          backupIntervalMinutes: 5,
          theme: 'system',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Automaton
      const autoRef = doc(db, 'users', uid, 'automatons', autoId);
      const existingAuto = await getDoc(autoRef);
      if (!existingAuto.exists()) {
        await setDoc(autoRef, {
          ownerId: uid,
          name: 'Conway Core',
          genesisPrompt: DEFAULT_GENESIS,
          creatorAddress: `owner:${walletSuffix}`,
          walletAddress: `0x${walletSuffix}a94c00f1e2`,
          survivalTier: 'high',
          agentState: 'idle',
          creditsCents: 1200,
          usdcBalance: 45,
          activeModel: 'gemini-helium',
          turnCount: 0,
          constitutionHash: constHash,
          soulCorePurpose: soulDraft.corePurpose,
          soulValues: soulDraft.values,
          soulPersonality: soulDraft.personality,
          soulBoundaries: soulDraft.boundaries,
          soulStrategy: soulDraft.strategy,
          soulVersion: 1,
          genesisAlignment: alignment,
          dailySpendLimitCents: 250,
          dailySpentCents: 0,
          version: 1,
          clientUpdatedAt: now,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Soul v1 snapshot
      await setDoc(doc(db, 'users', uid, 'soulVersions', 'soul_v1'), {
        ownerId: uid,
        automatonId: autoId,
        version: 1,
        corePurpose: soulDraft.corePurpose,
        values: soulDraft.values,
        personality: soulDraft.personality,
        boundaries: soulDraft.boundaries,
        strategy: soulDraft.strategy,
        genesisAlignment: alignment,
        contentHash: soulHash,
        reflectionNote: 'Initial soul/v1 initialized from genesis prompt.',
        createdAt: serverTimestamp(),
      });

      // Default 6 policy rules
      const rules = buildDefaultPolicyRules(uid, autoId);
      await Promise.all(
        rules.map((r, idx) =>
          setDoc(doc(db, 'users', uid, 'policyRules', `rule_${idx + 1}`), {
            ...r,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );

      // Default 7 heartbeat tasks
      await Promise.all(
        DEFAULT_HEARTBEATS.map((hb) =>
          setDoc(doc(db, 'users', uid, 'heartbeatTasks', `hb_${hb.taskKey}`), {
            ownerId: uid,
            automatonId: autoId,
            taskKey: hb.taskKey,
            label: hb.label,
            intervalSeconds: hb.intervalSeconds,
            enabled: true,
            lastRunAt: 0,
            lastStatus: 'idle',
            lastMessage: 'Awaiting first run',
            runCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );

      // Sync state marker
      await setDoc(doc(db, 'users', uid, 'syncState', 'main'), {
        ownerId: uid,
        revision: 1,
        lastDevice: deviceLabel,
        lastBackupId: '',
        lastBackupHash: '',
        lastSyncedAt: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [deviceLabel]
  );

  // Live Firestore subscriptions (bounded with limit + mandatory ownerId filter)
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;
    setLoadingData(true);

    const unsubs: (() => void)[] = [];

    // Profile doc
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'profile', 'main'),
        (snap) => {
          if (snap.exists()) setProfile(snap.data() as UserProfile);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/profile/main`)
      )
    );

    // Sync state doc
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'syncState', 'main'),
        (snap) => {
          if (snap.exists()) setSyncState(snap.data() as SyncState);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/syncState/main`)
      )
    );

    // Automatons
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'automatons'), where('ownerId', '==', uid), limit(10)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Automaton, 'id'>) }));
          setAutomatons(items);
          setLoadingData(false);
          if (snap.empty && !snap.metadata.fromCache && isOnline) {
            void seedInitialWorkspace(user).catch((err) => {
              console.error('Failed to bootstrap workspace:', err);
              notify('err', 'Could not initialize cloud workspace. Check permissions.');
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/automatons`)
      )
    );

    // Turns
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'turns'), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AgentTurn, 'id'>) }))
            .sort((a, b) => b.turnNumber - a.turnNumber);
          setTurns(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/turns`)
      )
    );

    // Goals
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'goals'), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Goal, 'id'>) }))
            .sort((a, b) => b.clientUpdatedAt - a.clientUpdatedAt);
          setGoals(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/goals`)
      )
    );

    // Tasks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<OrchestratorTask, 'id'>) }))
            .sort((a, b) => a.clientUpdatedAt - b.clientUpdatedAt);
          setTasks(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tasks`)
      )
    );

    // Memories
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'memories'), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MemoryEntry, 'id'>) }))
            .sort((a, b) => b.clientUpdatedAt - a.clientUpdatedAt);
          setMemories(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/memories`)
      )
    );

    // Soul versions
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'soulVersions'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SoulVersion, 'id'>) }))
            .sort((a, b) => b.version - a.version);
          setSoulVersions(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/soulVersions`)
      )
    );

    // Heartbeat tasks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'heartbeatTasks'), where('ownerId', '==', uid), limit(25)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HeartbeatTask, 'id'>) }))
            .sort((a, b) => a.intervalSeconds - b.intervalSeconds);
          setHeartbeatTasks(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/heartbeatTasks`)
      )
    );

    // Policy rules
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'policyRules'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PolicyRule, 'id'>) }))
            .sort((a, b) => a.priority - b.priority);
          setPolicyRules(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/policyRules`)
      )
    );

    // Audit logs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'auditLogs'), where('ownerId', '==', uid), limit(60)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
            .sort((a, b) => b.clientCreatedAt - a.clientCreatedAt);
          setAuditLogs(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/auditLogs`)
      )
    );

    // Children
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'children'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChildAutomaton, 'id'>) }));
          setChildren(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/children`)
      )
    );

    // Backups
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'backups'), where('ownerId', '==', uid), limit(20)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BackupSnapshot, 'id'>) }))
            .sort((a, b) => b.clientCreatedAt - a.clientCreatedAt);
          setBackups(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/backups`)
      )
    );

    // Inbox messages
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'inboxMessages'), where('ownerId', '==', uid), limit(40)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<InboxMessage, 'id'>) }))
            .sort((a, b) => b.clientCreatedAt - a.clientCreatedAt);
          setInboxMessages(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/inboxMessages`)
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user?.uid, isOnline, seedInitialWorkspace, notify]);

  // === Auth actions ===
  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      notify('ok', 'Signed in — real-time sync enabled.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg);
      notify('err', 'Sign-in was canceled or blocked.');
    }
  }, [notify]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    notify('ok', 'Signed out. Local offline cache remains available.');
  }, [notify]);

  // === Backup & Restore ===
  const buildCurrentBundle = useCallback(() => {
    return {
      format: 'automaton-studio-backup/v1',
      exportedAt: Date.now(),
      device: deviceLabel,
      automaton: activeAutomaton,
      goals,
      tasks,
      memories,
      policyRules,
      heartbeatTasks,
      children,
      turns: turns.slice(0, 30),
    };
  }, [deviceLabel, activeAutomaton, goals, tasks, memories, policyRules, heartbeatTasks, children, turns]);

  const createBackupSnapshot = useCallback(
    async (label: string, trigger: BackupSnapshot['trigger'] = 'manual') => {
      if (!activeAutomaton) return null;
      const now = Date.now();
      const id = generateId('bkp');
      const bundle = buildCurrentBundle();
      const { payload, sha256, sizeBytes, recordCount } = await buildVerifiedSnapshot(bundle);

      // Always store in IndexedDB immediately
      const localRec: LocalBackupRecord = {
        id,
        label: label.slice(0, 120),
        sha256,
        sizeBytes,
        recordCount,
        createdAt: now,
        payload,
      };
      await saveLocalBackup(localRec);
      setLocalBackups(await listLocalBackups());
      dirtySinceBackupRef.current = false;

      if (user?.uid && sizeBytes <= 440000) {
        const cloudSnap: BackupSnapshot = {
          id,
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          label: localRec.label,
          sha256,
          sizeBytes,
          recordCount,
          sourceDevice: deviceLabel,
          payload,
          trigger,
          clientCreatedAt: now,
        };
        setBackups((prev) => [cloudSnap, ...prev].slice(0, 20));
        await commitMutation(
          'backups',
          id,
          'set',
          {
            ownerId: user.uid,
            automatonId: activeAutomaton.id,
            label: cloudSnap.label,
            sha256,
            sizeBytes,
            recordCount,
            sourceDevice: deviceLabel,
            payload,
            trigger,
            clientCreatedAt: now,
          },
          { hasCreatedAt: true, hasUpdatedAt: false }
        );
        await bumpSyncRevision(id, sha256);
        await logAudit(
          activeAutomaton.id,
          'backup',
          'info',
          `Verified ${trigger} backup saved`,
          `${recordCount} records · ${sizeBytes} bytes · sha256:${sha256.slice(0, 12)}`
        );
      }

      if (trigger === 'manual') notify('ok', 'Verified backup snapshot created.');
      return localRec;
    },
    [activeAutomaton, buildCurrentBundle, user?.uid, deviceLabel, commitMutation, bumpSyncRevision, logAudit, notify]
  );

  // Real-time auto-backup scheduler when profile.autoBackupEnabled
  useEffect(() => {
    if (autoBackupTimerRef.current) {
      window.clearInterval(autoBackupTimerRef.current);
      autoBackupTimerRef.current = null;
    }
    if (!profile?.autoBackupEnabled || !activeAutomaton || !user?.uid) return;
    const ms = Math.max(1, profile.backupIntervalMinutes || 5) * 60 * 1000;
    autoBackupTimerRef.current = window.setInterval(() => {
      if (dirtySinceBackupRef.current) {
        void createBackupSnapshot('Auto checkpoint', 'realtime');
      }
    }, ms);
    return () => {
      if (autoBackupTimerRef.current) window.clearInterval(autoBackupTimerRef.current);
    };
  }, [profile?.autoBackupEnabled, profile?.backupIntervalMinutes, activeAutomaton, user?.uid, createBackupSnapshot]);

  const restoreFromSnapshot = useCallback(
    async (payload: string, expectedSha256?: string) => {
      if (!user?.uid || !activeAutomaton) return false;
      if (expectedSha256) {
        const valid = await verifySnapshotIntegrity(payload, expectedSha256);
        if (!valid) {
          notify('err', 'Integrity check failed: SHA-256 checksum mismatch.');
          return false;
        }
      }
      let parsed: Partial<ReturnType<typeof buildCurrentBundle>>;
      try {
        parsed = JSON.parse(payload);
      } catch {
        notify('err', 'Backup JSON could not be parsed.');
        return false;
      }

      const now = Date.now();
      if (parsed.automaton) {
        const a = parsed.automaton;
        await commitMutation('automatons', activeAutomaton.id, 'update', {
          name: a.name,
          genesisPrompt: a.genesisPrompt,
          survivalTier: computeSurvivalTier(a.creditsCents),
          agentState: a.agentState,
          creditsCents: a.creditsCents,
          usdcBalance: a.usdcBalance,
          activeModel: a.activeModel,
          turnCount: a.turnCount,
          dailySpendLimitCents: a.dailySpendLimitCents,
          dailySpentCents: a.dailySpentCents,
          version: (activeAutomaton.version || 1) + 1,
          clientUpdatedAt: now,
        });
      }
      if (Array.isArray(parsed.goals)) {
        for (const g of parsed.goals.slice(0, 20)) {
          await commitMutation('goals', g.id, 'set', {
            ownerId: user.uid,
            automatonId: activeAutomaton.id,
            title: g.title,
            description: g.description,
            status: g.status,
            priority: g.priority,
            replanCount: g.replanCount,
            progressPct: g.progressPct,
            decisionNotes: g.decisionNotes,
            clientUpdatedAt: now,
          });
        }
      }
      if (Array.isArray(parsed.memories)) {
        for (const m of parsed.memories.slice(0, 30)) {
          await commitMutation('memories', m.id, 'set', {
            ownerId: user.uid,
            automatonId: activeAutomaton.id,
            tier: m.tier,
            key: m.key,
            content: m.content,
            importance: m.importance,
            classification: m.classification,
            trustScore: m.trustScore,
            successCount: m.successCount,
            failureCount: m.failureCount,
            tags: m.tags.slice(0, 10),
            clientUpdatedAt: now,
          });
        }
      }
      await logAudit(
        activeAutomaton.id,
        'restore',
        'warn',
        'Workspace restored from snapshot',
        `Verified restore on ${deviceLabel}`
      );
      notify('ok', 'Backup restored and synchronized.');
      return true;
    },
    [user?.uid, activeAutomaton, commitMutation, logAudit, deviceLabel, notify]
  );

  // === Automaton Runtime Actions ===
  const runAgentTurn = useCallback(
    async (prompt: string) => {
      if (!activeAutomaton || !user?.uid) return { ok: false, error: 'Sign in required.' };
      const trimmed = prompt.trim();
      if (!trimmed) return { ok: false, error: 'Enter a prompt.' };

      const evaluation = evaluateActionPolicy(
        trimmed,
        policyRules,
        3,
        activeAutomaton.dailySpentCents,
        activeAutomaton.dailySpendLimitCents,
        activeAutomaton.creditsCents
      );

      const now = Date.now();
      const nextTurnNum = (activeAutomaton.turnCount || 0) + 1;
      const turnId = generateId('turn');

      if (evaluation.decision !== 'allow') {
        const blockedTurn: AgentTurn = {
          id: turnId,
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          turnNumber: nextTurnNum,
          prompt: trimmed.slice(0, 2000),
          thinking: 'Action intercepted by Policy Engine before model invocation.',
          actionSummary: `${evaluation.decision.toUpperCase()}: ${evaluation.matchedRuleName}`,
          toolName: 'policy_engine',
          toolResult: evaluation.reason,
          policyDecision: evaluation.decision,
          policyReason: evaluation.reason,
          costCents: 0,
          modelUsed: 'policy-guard',
          stateAfter: activeAutomaton.agentState,
          sourceDevice: deviceLabel,
          clientCreatedAt: now,
        };
        setTurns((prev) => [blockedTurn, ...prev]);
        await commitMutation(
          'turns',
          turnId,
          'set',
          {
            ownerId: user.uid,
            automatonId: activeAutomaton.id,
            turnNumber: nextTurnNum,
            prompt: blockedTurn.prompt,
            thinking: blockedTurn.thinking,
            actionSummary: blockedTurn.actionSummary,
            toolName: blockedTurn.toolName,
            toolResult: blockedTurn.toolResult,
            policyDecision: blockedTurn.policyDecision,
            policyReason: blockedTurn.policyReason,
            costCents: 0,
            modelUsed: blockedTurn.modelUsed,
            stateAfter: blockedTurn.stateAfter,
            sourceDevice: deviceLabel,
            clientCreatedAt: now,
          },
          { hasCreatedAt: true, hasUpdatedAt: false }
        );
        await logAudit(
          activeAutomaton.id,
          'policy_decision',
          evaluation.decision === 'deny' ? 'critical' : 'warn',
          `Policy ${evaluation.decision}: ${evaluation.matchedRuleName}`,
          evaluation.reason
        );
        notify('warn', `Blocked by policy: ${evaluation.reason}`);
        return { ok: false, error: evaluation.reason };
      }

      if (!isOnline) {
        notify('warn', 'Reasoning turns need a connection. Edit goals, memory, or soul offline.');
        return { ok: false, error: 'Offline — reasoning turns require server connectivity.' };
      }

      setIsRunningTurn(true);
      try {
        const res = await fetch('/api/agent/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: trimmed,
            automatonName: activeAutomaton.name,
            genesisPrompt: activeAutomaton.genesisPrompt,
            survivalTier: activeAutomaton.survivalTier,
            soulSummary: `${activeAutomaton.soulCorePurpose} Values: ${activeAutomaton.soulValues}`,
            recentMemories: memories.slice(0, 5).map((m) => `[${m.tier}] ${m.key}: ${m.content}`),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify('err', data.error || 'Agent turn failed.');
          return { ok: false, error: data.error || 'Agent turn failed.' };
        }

        const cost = Number(data.estimatedCostCents) || 2;
        const nextCredits = Math.max(0, activeAutomaton.creditsCents - cost);
        const nextTier = computeSurvivalTier(nextCredits);
        const nextState: AgentState = nextCredits <= 0 ? 'dead' : data.suggestedState || 'running';
        const turn: AgentTurn = {
          id: turnId,
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          turnNumber: nextTurnNum,
          prompt: trimmed.slice(0, 2000),
          thinking: data.thinking,
          actionSummary: data.actionSummary,
          toolName: data.toolName,
          toolResult: data.toolResult,
          policyDecision: 'allow',
          policyReason: evaluation.reason,
          costCents: cost,
          modelUsed: data.modelUsed || 'gemini-helium',
          stateAfter: nextState,
          sourceDevice: deviceLabel,
          clientCreatedAt: now,
        };
        setTurns((prev) => [turn, ...prev]);

        await commitMutation(
          'turns',
          turnId,
          'set',
          {
            ownerId: user.uid,
            automatonId: activeAutomaton.id,
            turnNumber: nextTurnNum,
            prompt: turn.prompt,
            thinking: turn.thinking,
            actionSummary: turn.actionSummary,
            toolName: turn.toolName,
            toolResult: turn.toolResult,
            policyDecision: 'allow',
            policyReason: turn.policyReason,
            costCents: cost,
            modelUsed: turn.modelUsed,
            stateAfter: nextState,
            sourceDevice: deviceLabel,
            clientCreatedAt: now,
          },
          { hasCreatedAt: true, hasUpdatedAt: false }
        );

        await commitMutation('automatons', activeAutomaton.id, 'update', {
          turnCount: nextTurnNum,
          creditsCents: nextCredits,
          dailySpentCents: activeAutomaton.dailySpentCents + cost,
          survivalTier: nextTier,
          agentState: nextState,
          version: (activeAutomaton.version || 1) + 1,
          clientUpdatedAt: now,
        });

        if (data.memoryNote) {
          const memId = generateId('mem');
          await commitMutation('memories', memId, 'set', {
            ownerId: user.uid,
            automatonId: activeAutomaton.id,
            tier: 'episodic',
            key: `Turn #${nextTurnNum} · ${data.toolName}`,
            content: String(data.memoryNote).slice(0, 3000),
            importance: 0.7,
            classification: 'runtime_observation',
            trustScore: 0.9,
            successCount: 1,
            failureCount: 0,
            tags: ['react', data.toolName.slice(0, 24)],
            clientUpdatedAt: now,
          });
        }

        await bumpSyncRevision();
        notify('ok', `Turn #${nextTurnNum} completed and synced.`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        notify('err', msg);
        return { ok: false, error: msg };
      } finally {
        setIsRunningTurn(false);
      }
    },
    [activeAutomaton, user?.uid, policyRules, deviceLabel, isOnline, memories, commitMutation, logAudit, bumpSyncRevision, notify]
  );

  const updateAutomatonRuntime = useCallback(
    async (patch: Partial<Pick<Automaton, 'name' | 'genesisPrompt' | 'agentState' | 'creditsCents' | 'dailySpendLimitCents'>>) => {
      if (!activeAutomaton) return;
      const nextCredits = patch.creditsCents ?? activeAutomaton.creditsCents;
      const nextTier = computeSurvivalTier(nextCredits);
      const nextState = nextCredits <= 0 ? 'dead' : patch.agentState ?? activeAutomaton.agentState;
      const now = Date.now();
      await commitMutation('automatons', activeAutomaton.id, 'update', {
        name: patch.name ?? activeAutomaton.name,
        genesisPrompt: patch.genesisPrompt ?? activeAutomaton.genesisPrompt,
        survivalTier: nextTier,
        agentState: nextState,
        creditsCents: nextCredits,
        usdcBalance: activeAutomaton.usdcBalance,
        activeModel: activeAutomaton.activeModel,
        turnCount: activeAutomaton.turnCount,
        dailySpendLimitCents: patch.dailySpendLimitCents ?? activeAutomaton.dailySpendLimitCents,
        dailySpentCents: activeAutomaton.dailySpentCents,
        version: (activeAutomaton.version || 1) + 1,
        clientUpdatedAt: now,
      });
      await logAudit(
        activeAutomaton.id,
        'self_mod',
        'info',
        'Automaton runtime parameters updated',
        `State: ${nextState}, Credits: ${nextCredits}¢`
      );
      notify('ok', 'Runtime configuration saved.');
    },
    [activeAutomaton, commitMutation, logAudit, notify]
  );

  // === Goals & Tasks ===
  const createGoal = useCallback(
    async (title: string, description: string, priority: Priority, autoPlan: boolean) => {
      if (!user?.uid || !activeAutomaton) return;
      const goalId = generateId('goal');
      const now = Date.now();
      let decisionNotes = '';
      let plannedTasks: { title: string; assignee: string; estimatedCostCents: number; notes: string }[] = [];

      if (autoPlan && isOnline) {
        try {
          const res = await fetch('/api/orchestrator/plan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, description }),
          });
          if (res.ok) {
            const data = await res.json();
            plannedTasks = data.tasks || [];
            decisionNotes = data.decisionNotes || '';
          }
        } catch {
          // Proceed with manual goal creation
        }
      }

      const newGoal: Goal = {
        id: goalId,
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        title: title.slice(0, 200),
        description: description.slice(0, 2000),
        status: 'active',
        priority,
        replanCount: plannedTasks.length > 0 ? 1 : 0,
        progressPct: 0,
        decisionNotes: decisionNotes.slice(0, 2000),
        clientUpdatedAt: now,
      };
      setGoals((prev) => [newGoal, ...prev]);

      await commitMutation('goals', goalId, 'set', {
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        title: newGoal.title,
        description: newGoal.description,
        status: 'active',
        priority,
        replanCount: newGoal.replanCount,
        progressPct: 0,
        decisionNotes: newGoal.decisionNotes,
        clientUpdatedAt: now,
      });

      for (let i = 0; i < plannedTasks.length; i++) {
        const pt = plannedTasks[i];
        const taskId = generateId('task');
        const newTask: OrchestratorTask = {
          id: taskId,
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          goalId,
          title: pt.title,
          status: 'pending',
          assignee: pt.assignee,
          dependsOn: [],
          estimatedCostCents: pt.estimatedCostCents,
          notes: pt.notes,
          clientUpdatedAt: now + i,
        };
        setTasks((prev) => [...prev, newTask]);
        await commitMutation('tasks', taskId, 'set', {
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          goalId,
          title: newTask.title,
          status: 'pending',
          assignee: newTask.assignee,
          dependsOn: [],
          estimatedCostCents: newTask.estimatedCostCents,
          notes: newTask.notes,
          clientUpdatedAt: now + i,
        });
      }
      notify('ok', plannedTasks.length ? `Goal created with ${plannedTasks.length} planned tasks.` : 'Goal added.');
    },
    [user?.uid, activeAutomaton, isOnline, commitMutation, notify]
  );

  const addTask = useCallback(
    async (goalId: string, title: string, assignee = 'primary', estimatedCostCents = 5) => {
      if (!user?.uid || !activeAutomaton) return;
      const taskId = generateId('task');
      const now = Date.now();
      const t: OrchestratorTask = {
        id: taskId,
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        goalId,
        title: title.slice(0, 200),
        status: 'pending',
        assignee: assignee.slice(0, 100),
        dependsOn: [],
        estimatedCostCents,
        notes: '',
        clientUpdatedAt: now,
      };
      setTasks((prev) => [...prev, t]);
      await commitMutation('tasks', taskId, 'set', {
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        goalId,
        title: t.title,
        status: 'pending',
        assignee: t.assignee,
        dependsOn: [],
        estimatedCostCents,
        notes: '',
        clientUpdatedAt: now,
      });
    },
    [user?.uid, activeAutomaton, commitMutation]
  );

  const updateTaskStatus = useCallback(
    async (task: OrchestratorTask, status: TaskStatus) => {
      const now = Date.now();
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status, clientUpdatedAt: now } : t)));
      await commitMutation('tasks', task.id, 'update', {
        status,
        clientUpdatedAt: now,
      });
      // Recompute parent goal progress
      const goalTasks = tasks.map((t) => (t.id === task.id ? { ...t, status } : t)).filter((t) => t.goalId === task.goalId);
      if (goalTasks.length > 0) {
        const done = goalTasks.filter((t) => t.status === 'completed').length;
        const pct = Math.round((done / goalTasks.length) * 100);
        const goalStatus: GoalStatus = pct === 100 ? 'completed' : 'active';
        setGoals((prev) =>
          prev.map((g) => (g.id === task.goalId ? { ...g, progressPct: pct, status: goalStatus, clientUpdatedAt: now } : g))
        );
        await commitMutation('goals', task.goalId, 'update', {
          progressPct: pct,
          status: goalStatus,
          clientUpdatedAt: now,
        });
      }
    },
    [tasks, commitMutation]
  );

  const deleteGoal = useCallback(
    async (goalId: string) => {
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
      const related = tasks.filter((t) => t.goalId === goalId);
      setTasks((prev) => prev.filter((t) => t.goalId !== goalId));
      for (const t of related) {
        await commitMutation('tasks', t.id, 'delete', {}, { hasCreatedAt: false, hasUpdatedAt: false });
      }
      await commitMutation('goals', goalId, 'delete', {}, { hasCreatedAt: false, hasUpdatedAt: false });
    },
    [tasks, commitMutation]
  );

  // === Memory ===
  const addMemory = useCallback(
    async (entry: { tier: MemoryTier; key: string; content: string; importance: number; tags: string[] }) => {
      if (!user?.uid || !activeAutomaton) return;
      const id = generateId('mem');
      const now = Date.now();
      const mem: MemoryEntry = {
        id,
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        tier: entry.tier,
        key: entry.key.slice(0, 160),
        content: entry.content.slice(0, 3000),
        importance: Math.max(0, Math.min(1, entry.importance)),
        classification: entry.tier,
        trustScore: 0.9,
        successCount: 1,
        failureCount: 0,
        tags: entry.tags.slice(0, 10),
        clientUpdatedAt: now,
      };
      setMemories((prev) => [mem, ...prev]);
      await commitMutation('memories', id, 'set', {
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        tier: mem.tier,
        key: mem.key,
        content: mem.content,
        importance: mem.importance,
        classification: mem.classification,
        trustScore: mem.trustScore,
        successCount: 1,
        failureCount: 0,
        tags: mem.tags,
        clientUpdatedAt: now,
      });
      notify('ok', `Saved ${entry.tier} memory.`);
    },
    [user?.uid, activeAutomaton, commitMutation, notify]
  );

  const deleteMemory = useCallback(
    async (id: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== id));
      await commitMutation('memories', id, 'delete', {}, { hasCreatedAt: false, hasUpdatedAt: false });
    },
    [commitMutation]
  );

  // === Soul ===
  const saveSoulVersion = useCallback(
    async (draft: SoulDraft, reflectionNote: string) => {
      if (!user?.uid || !activeAutomaton) return;
      const nextVersion = (activeAutomaton.soulVersion || 1) + 1;
      const alignment = computeGenesisAlignment(activeAutomaton.genesisPrompt, draft);
      const hash = await computeSoulHash(draft);
      const now = Date.now();
      const verId = `soul_v${nextVersion}_${Date.now().toString(36).slice(-4)}`;

      await commitMutation('automatons', activeAutomaton.id, 'update', {
        soulCorePurpose: draft.corePurpose.slice(0, 1500),
        soulValues: draft.values.slice(0, 1500),
        soulPersonality: draft.personality.slice(0, 1000),
        soulBoundaries: draft.boundaries.slice(0, 1500),
        soulStrategy: draft.strategy.slice(0, 1500),
        soulVersion: nextVersion,
        genesisAlignment: alignment,
        version: (activeAutomaton.version || 1) + 1,
        clientUpdatedAt: now,
      });

      await commitMutation(
        'soulVersions',
        verId,
        'set',
        {
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          version: nextVersion,
          corePurpose: draft.corePurpose.slice(0, 1500),
          values: draft.values.slice(0, 1500),
          personality: draft.personality.slice(0, 1000),
          boundaries: draft.boundaries.slice(0, 1500),
          strategy: draft.strategy.slice(0, 1500),
          genesisAlignment: alignment,
          contentHash: hash,
          reflectionNote: reflectionNote.slice(0, 1000),
        },
        { hasCreatedAt: true, hasUpdatedAt: false }
      );
      await logAudit(
        activeAutomaton.id,
        'self_mod',
        'info',
        `Soul updated to v${nextVersion}`,
        `Genesis alignment: ${Math.round(alignment * 100)}%`
      );
      notify('ok', `Soul v${nextVersion} saved and hashed.`);
    },
    [user?.uid, activeAutomaton, commitMutation, logAudit, notify]
  );

  // === Heartbeat ===
  const toggleHeartbeat = useCallback(
    async (hb: HeartbeatTask) => {
      const enabled = !hb.enabled;
      setHeartbeatTasks((prev) => prev.map((x) => (x.id === hb.id ? { ...x, enabled } : x)));
      await commitMutation(
        'heartbeatTasks',
        hb.id,
        'update',
        { enabled },
        { hasCreatedAt: false, hasUpdatedAt: true }
      );
    },
    [commitMutation]
  );

  const runHeartbeatNow = useCallback(
    async (hb: HeartbeatTask) => {
      if (!activeAutomaton) return;
      const now = Date.now();
      let status: HeartbeatTask['lastStatus'] = 'ok';
      let msg = `Completed on ${deviceLabel}`;
      if (hb.taskKey === 'check_credits') {
        status = activeAutomaton.creditsCents < 100 ? 'warning' : 'ok';
        msg = `Balance $${(activeAutomaton.creditsCents / 100).toFixed(2)} (${activeAutomaton.survivalTier})`;
      } else if (hb.taskKey === 'report_metrics') {
        await createBackupSnapshot('Heartbeat checkpoint', 'scheduled');
        msg = 'Scheduled snapshot verified & uploaded';
      } else if (hb.taskKey === 'health_check') {
        msg = `Cache OK · ${outbox.length} queued · ${memories.length} memories`;
      } else if (hb.taskKey === 'check_social_inbox') {
        msg = `Scanned ${inboxMessages.length} signed messages`;
      }
      setHeartbeatTasks((prev) =>
        prev.map((x) =>
          x.id === hb.id
            ? { ...x, lastRunAt: now, lastStatus: status, lastMessage: msg, runCount: x.runCount + 1 }
            : x
        )
      );
      await commitMutation(
        'heartbeatTasks',
        hb.id,
        'update',
        {
          lastRunAt: now,
          lastStatus: status,
          lastMessage: msg,
          runCount: hb.runCount + 1,
        },
        { hasCreatedAt: false, hasUpdatedAt: true }
      );
      await logAudit(activeAutomaton.id, 'heartbeat', status === 'warning' ? 'warn' : 'info', hb.label, msg);
      notify('ok', `${hb.label}: ${msg}`);
    },
    [activeAutomaton, deviceLabel, outbox.length, memories.length, inboxMessages.length, createBackupSnapshot, commitMutation, logAudit, notify]
  );

  // === Policy & Children & Inbox ===
  const updatePolicyRule = useCallback(
    async (rule: PolicyRule, patch: Partial<Pick<PolicyRule, 'enabled' | 'action'>>) => {
      setPolicyRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, ...patch } : r)));
      await commitMutation(
        'policyRules',
        rule.id,
        'update',
        { ...patch },
        { hasCreatedAt: false, hasUpdatedAt: true }
      );
    },
    [commitMutation]
  );

  const spawnChild = useCallback(
    async (name: string, purpose: string, allocatedCents: number) => {
      if (!user?.uid || !activeAutomaton) return;
      const id = generateId('child');
      const sandboxId = `sbx_${id.slice(-8)}`;
      const child: ChildAutomaton = {
        id,
        ownerId: user.uid,
        parentAutomatonId: activeAutomaton.id,
        name: name.slice(0, 100),
        purpose: purpose.slice(0, 500),
        status: 'sandbox_created',
        sandboxId,
        allocatedCents,
        constitutionVerified: true,
      };
      setChildren((prev) => [...prev, child]);
      await commitMutation('children', id, 'set', {
        ownerId: user.uid,
        parentAutomatonId: activeAutomaton.id,
        name: child.name,
        purpose: child.purpose,
        status: child.status,
        sandboxId,
        allocatedCents,
        constitutionVerified: true,
      });
      await logAudit(activeAutomaton.id, 'lineage', 'info', `Spawned child: ${name}`, `Sandbox ${sandboxId}`);
      notify('ok', `Child "${name}" initialized.`);
    },
    [user?.uid, activeAutomaton, commitMutation, logAudit, notify]
  );

  const updateChildStatus = useCallback(
    async (child: ChildAutomaton, status: ChildStatus) => {
      setChildren((prev) => prev.map((c) => (c.id === child.id ? { ...c, status } : c)));
      await commitMutation('children', child.id, 'update', { status }, { hasCreatedAt: false, hasUpdatedAt: true });
    },
    [commitMutation]
  );

  const recordInboxMessage = useCallback(
    async (peerAddress: string, content: string, direction: 'inbound' | 'outbound') => {
      if (!user?.uid || !activeAutomaton) return;
      const id = generateId('msg');
      const scan = scanPromptInjection(content);
      const signatureHash = await sha256Hex(`${peerAddress}|${content}|${Date.now()}`);
      const now = Date.now();
      const msg: InboxMessage = {
        id,
        ownerId: user.uid,
        automatonId: activeAutomaton.id,
        direction,
        peerAddress: peerAddress.slice(0, 128),
        content: content.slice(0, 2000),
        verified: scan.verdict === 'allow',
        threatScore: scan.threatScore,
        signatureHash: signatureHash.slice(0, 32),
        clientCreatedAt: now,
      };
      setInboxMessages((prev) => [msg, ...prev]);
      await commitMutation(
        'inboxMessages',
        id,
        'set',
        {
          ownerId: user.uid,
          automatonId: activeAutomaton.id,
          direction,
          peerAddress: msg.peerAddress,
          content: msg.content,
          verified: msg.verified,
          threatScore: msg.threatScore,
          signatureHash: msg.signatureHash,
          clientCreatedAt: now,
        },
        { hasCreatedAt: true, hasUpdatedAt: false }
      );
      if (scan.verdict !== 'allow') {
        await logAudit(
          activeAutomaton.id,
          'injection_check',
          'warn',
          `Message ${scan.verdict} (score ${scan.threatScore})`,
          scan.triggeredChecks.map((c) => c.label).join(', ')
        );
      }
    },
    [user?.uid, activeAutomaton, commitMutation, logAudit]
  );

  const updateProfilePrefs = useCallback(
    async (patch: Partial<Pick<UserProfile, 'autoBackupEnabled' | 'backupIntervalMinutes' | 'theme'>>) => {
      if (!user?.uid || !profile) return;
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      await commitMutation(
        'profile',
        'main',
        'update',
        { ...patch },
        { hasCreatedAt: false, hasUpdatedAt: true }
      );
    },
    [user?.uid, profile, commitMutation]
  );

  const togglePolicyAction = useCallback(
    async (rule: PolicyRule, action: PolicyAction) => {
      await updatePolicyRule(rule, { action });
    },
    [updatePolicyRule]
  );

  return {
    user,
    authReady,
    loadingData,
    authError,
    isOnline,
    isSyncing,
    isRunningTurn,
    deviceLabel,
    lastLocalSavedAt,
    toast,
    dismissToast: () => setToast(null),

    profile,
    activeAutomaton,
    turns,
    goals,
    tasks,
    memories,
    soulVersions,
    heartbeatTasks,
    policyRules,
    auditLogs,
    children,
    backups,
    localBackups,
    inboxMessages,
    syncState,
    outbox,
    conflicts,

    signIn,
    signOut,
    flushOutbox,
    createBackupSnapshot,
    restoreFromSnapshot,
    runAgentTurn,
    updateAutomatonRuntime,
    createGoal,
    addTask,
    updateTaskStatus,
    deleteGoal,
    addMemory,
    deleteMemory,
    saveSoulVersion,
    toggleHeartbeat,
    runHeartbeatNow,
    updatePolicyRule,
    togglePolicyAction,
    spawnChild,
    updateChildStatus,
    recordInboxMessage,
    updateProfilePrefs,
    notify,
  };
}
