export type SurvivalTier = 'high' | 'normal' | 'low_compute' | 'critical' | 'dead';
export type AgentState = 'running' | 'sleeping' | 'idle' | 'paused' | 'dead';
export type MemoryTier = 'working' | 'episodic' | 'semantic' | 'procedural' | 'relationship';
export type PolicyCategory =
  | 'authority'
  | 'command_safety'
  | 'financial'
  | 'path_protection'
  | 'rate_limits'
  | 'validation';
export type PolicyAction = 'allow' | 'deny' | 'quarantine';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'failed';
export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus = 'pending' | 'assigned' | 'running' | 'completed' | 'failed' | 'blocked';
export type ChildStatus =
  | 'requested'
  | 'sandbox_created'
  | 'runtime_ready'
  | 'wallet_verified'
  | 'funded'
  | 'starting'
  | 'healthy'
  | 'unhealthy'
  | 'stopped'
  | 'failed'
  | 'cleaned_up';
export type AuditEventType =
  | 'policy_decision'
  | 'self_mod'
  | 'injection_check'
  | 'backup'
  | 'restore'
  | 'sync'
  | 'lineage'
  | 'heartbeat';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email?: string;
  defaultAutomatonId?: string;
  autoBackupEnabled: boolean;
  backupIntervalMinutes: number;
  theme: 'light' | 'dark' | 'system';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Automaton {
  id: string;
  ownerId: string;
  name: string;
  genesisPrompt: string;
  creatorAddress: string;
  walletAddress: string;
  survivalTier: SurvivalTier;
  agentState: AgentState;
  creditsCents: number;
  usdcBalance: number;
  activeModel: string;
  turnCount: number;
  constitutionHash: string;
  soulCorePurpose: string;
  soulValues: string;
  soulPersonality: string;
  soulBoundaries: string;
  soulStrategy: string;
  soulVersion: number;
  genesisAlignment: number;
  dailySpendLimitCents: number;
  dailySpentCents: number;
  version: number;
  clientUpdatedAt: number;
}

export interface AgentTurn {
  id: string;
  ownerId: string;
  automatonId: string;
  turnNumber: number;
  prompt: string;
  thinking: string;
  actionSummary: string;
  toolName: string;
  toolResult: string;
  policyDecision: PolicyAction;
  policyReason: string;
  costCents: number;
  modelUsed: string;
  stateAfter: AgentState;
  sourceDevice: string;
  clientCreatedAt: number;
}

export interface Goal {
  id: string;
  ownerId: string;
  automatonId: string;
  title: string;
  description: string;
  status: GoalStatus;
  priority: Priority;
  replanCount: number;
  progressPct: number;
  decisionNotes: string;
  clientUpdatedAt: number;
}

export interface OrchestratorTask {
  id: string;
  ownerId: string;
  automatonId: string;
  goalId: string;
  title: string;
  status: TaskStatus;
  assignee: string;
  dependsOn: string[];
  estimatedCostCents: number;
  notes: string;
  clientUpdatedAt: number;
}

export interface MemoryEntry {
  id: string;
  ownerId: string;
  automatonId: string;
  tier: MemoryTier;
  key: string;
  content: string;
  importance: number;
  classification: string;
  trustScore: number;
  successCount: number;
  failureCount: number;
  tags: string[];
  clientUpdatedAt: number;
}

export interface SoulVersion {
  id: string;
  ownerId: string;
  automatonId: string;
  version: number;
  corePurpose: string;
  values: string;
  personality: string;
  boundaries: string;
  strategy: string;
  genesisAlignment: number;
  contentHash: string;
  reflectionNote: string;
}

export interface HeartbeatTask {
  id: string;
  ownerId: string;
  automatonId: string;
  taskKey: string;
  label: string;
  intervalSeconds: number;
  enabled: boolean;
  lastRunAt: number;
  lastStatus: 'ok' | 'warning' | 'error' | 'idle';
  lastMessage: string;
  runCount: number;
}

export interface PolicyRule {
  id: string;
  ownerId: string;
  automatonId: string;
  category: PolicyCategory;
  name: string;
  description: string;
  action: PolicyAction;
  enabled: boolean;
  priority: number;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  automatonId: string;
  eventType: AuditEventType;
  severity: 'info' | 'warn' | 'critical';
  summary: string;
  details: string;
  deviceLabel: string;
  clientCreatedAt: number;
}

export interface ChildAutomaton {
  id: string;
  ownerId: string;
  parentAutomatonId: string;
  name: string;
  purpose: string;
  status: ChildStatus;
  sandboxId: string;
  allocatedCents: number;
  constitutionVerified: boolean;
}

export interface BackupSnapshot {
  id: string;
  ownerId: string;
  automatonId: string;
  label: string;
  sha256: string;
  sizeBytes: number;
  recordCount: number;
  sourceDevice: string;
  payload: string;
  trigger: 'manual' | 'realtime' | 'scheduled' | 'import';
  clientCreatedAt: number;
}

export interface InboxMessage {
  id: string;
  ownerId: string;
  automatonId: string;
  direction: 'inbound' | 'outbound';
  peerAddress: string;
  content: string;
  verified: boolean;
  threatScore: number;
  signatureHash: string;
  clientCreatedAt: number;
}

export interface SyncState {
  ownerId: string;
  revision: number;
  lastDevice: string;
  lastBackupId: string;
  lastBackupHash: string;
  lastSyncedAt: number;
}

export interface OutboxMutation {
  id: string;
  collectionName: string;
  docId: string;
  op: 'set' | 'update' | 'delete';
  data: Record<string, unknown>;
  createdAt: number;
  retries: number;
  lastError?: string;
  deviceLabel: string;
}

export interface ConflictRecord {
  id: string;
  collectionName: string;
  docId: string;
  localSummary: string;
  remoteSummary: string;
  resolvedBy: 'local' | 'remote' | 'pending';
  detectedAt: number;
}

export type NavTab =
  | 'runtime'
  | 'orchestrator'
  | 'memory'
  | 'soul'
  | 'heartbeat'
  | 'security'
  | 'sync';
