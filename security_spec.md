# Security Specification — Automaton Studio

## 1. Data Invariants
1. Every document lives under `/users/{userId}/...` and carries `ownerId == userId == request.auth.uid`.
2. Unauthenticated or unverified-email requests (`request.auth.token.email_verified != true`) are rejected on all reads and writes.
3. No blanket cross-user reads or client-delegated `allow list` rules exist; every `allow list` validates `userId == request.auth.uid && resource.data.ownerId == request.auth.uid`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` chars on single-doc ops (`get`, `create`, `update`, `delete`).
5. Every string field enforces `.size() <= MAX`; arrays (`dependsOn`, `tags`) enforce `.size() <= 10` and element 0 type check when non-empty.
6. Immutable records (`AgentTurn`, `SoulVersion`, `AuditLog`, `InboxMessage`) forbid client `update` and only allow owner `delete` where cleanup makes sense (strictly append-only for `AuditLog` and `SoulVersion`).
7. Temporal integrity: `createdAt == request.time` on `create` and `updatedAt == request.time` on `update`.
8. Shadow fields are blocked on `create` via `keys().hasAll(...) && keys().hasOnly(...)` and on `update` via action-based `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user profile read**: User B calls `get('/users/userA/profile/main')`.
2. **Unverified email write**: User A with `email_verified: false` calls `setDoc('/users/userA/automatons/auto_1', ...)`.
3. **Owner spoofing**: User A creates `/users/userA/goals/g_1` with `ownerId: 'userB'`.
4. **Shadow field injection**: User A creates `/users/userA/policyRules/r_1` with extra field `isAdmin: true`.
5. **ID poisoning**: User A creates `/users/userA/memories/' + 'a'.repeat(300)` or ID containing spaces/`$`.
6. **Timestamp spoofing**: User A creates `/users/userA/turns/t_1` with `createdAt: Timestamp.fromMillis(0)`.
7. **Immutable audit overwrite**: User A attempts `updateDoc('/users/userA/auditLogs/l_1', { summary: 'tampered' })`.
8. **Audit log deletion**: User A attempts `deleteDoc('/users/userA/auditLogs/l_1')`.
9. **Array overflow**: User A creates `/users/userA/memories/m_1` with 25 elements in `tags`.
10. **Value poisoning on update**: User A updates `/users/userA/automatons/a_1` setting `survivalTier: 'god_mode'`.
11. **Owner mutation on update**: User A updates `/users/userA/goals/g_1` changing `ownerId: 'userB'`.
12. **Blanket collection read**: User B attempts `getDocs('/users/userA/backups')`.
