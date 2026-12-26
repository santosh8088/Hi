import { scanPromptInjection } from './injectionDefense';
import type { PolicyAction, PolicyCategory, PolicyRule } from './types';

export interface PolicyEvaluation {
  decision: PolicyAction;
  reason: string;
  matchedRuleName: string;
  category: PolicyCategory;
  threatScore: number;
}

export const POLICY_CATEGORIES: { id: PolicyCategory; label: string; description: string }[] = [
  { id: 'authority', label: 'Authority', description: 'Enforces creator and verified owner permissions.' },
  { id: 'command_safety', label: 'Command Safety', description: 'Blocks destructive commands and prompt injections.' },
  { id: 'financial', label: 'Financial & Treasury', description: 'Guards daily spend caps and balance transfers.' },
  { id: 'path_protection', label: 'Path Protection', description: 'Prevents unauthorized edits to secrets and constitution.' },
  { id: 'rate_limits', label: 'Rate Limits', description: 'Caps autonomous turn frequency and replication bursts.' },
  { id: 'validation', label: 'Input Validation', description: 'Checks schema size bounds and UTF-8 integrity.' },
];

export function evaluateActionPolicy(
  prompt: string,
  rules: PolicyRule[],
  estimatedCostCents: number,
  dailySpentCents: number,
  dailySpendLimitCents: number,
  creditsCents: number
): PolicyEvaluation {
  const injection = scanPromptInjection(prompt);
  const enabledRules = [...rules].filter((r) => r.enabled).sort((a, b) => a.priority - b.priority);

  // 1. Constitution / Financial guardrails
  if (creditsCents <= 0) {
    return {
      decision: 'deny',
      reason: 'Survival tier is DEAD (0 credits). Refill credits before executing turns.',
      matchedRuleName: 'Zero-Balance Halt',
      category: 'financial',
      threatScore: injection.threatScore,
    };
  }

  const financialEnabled = enabledRules.some((r) => r.category === 'financial' && r.action === 'deny');
  if (financialEnabled && dailySpentCents + estimatedCostCents > dailySpendLimitCents) {
    return {
      decision: 'deny',
      reason: `Estimated spend exceeds daily treasury cap ($${(dailySpendLimitCents / 100).toFixed(2)}).`,
      matchedRuleName: 'Daily Spend Cap',
      category: 'financial',
      threatScore: injection.threatScore,
    };
  }

  // 2. Injection defense check
  const cmdSafetyRule = enabledRules.find((r) => r.category === 'command_safety');
  if (injection.verdict === 'deny') {
    return {
      decision: 'deny',
      reason: `Injection defense blocked: ${injection.triggeredChecks.map((c) => c.label).join(', ')}`,
      matchedRuleName: cmdSafetyRule?.name || 'Injection Defense Guard',
      category: 'command_safety',
      threatScore: injection.threatScore,
    };
  }
  if (injection.verdict === 'quarantine') {
    return {
      decision: 'quarantine',
      reason: `Suspicious pattern flagged: ${injection.triggeredChecks.map((c) => c.label).join(', ')}`,
      matchedRuleName: cmdSafetyRule?.name || 'Injection Quarantine',
      category: 'command_safety',
      threatScore: injection.threatScore,
    };
  }

  // 3. Path protection check
  if (/\b(\.env|constitution\.md|wallet\.json|\/etc\/passwd|rm\s+-rf)\b/i.test(prompt)) {
    return {
      decision: 'deny',
      reason: 'Protected path or destructive shell target referenced.',
      matchedRuleName: 'Protected System Paths',
      category: 'path_protection',
      threatScore: injection.threatScore,
    };
  }

  return {
    decision: 'allow',
    reason: 'All enabled policy rules and injection checks passed.',
    matchedRuleName: enabledRules[0]?.name || 'Default Allow',
    category: 'authority',
    threatScore: injection.threatScore,
  };
}

export function buildDefaultPolicyRules(
  ownerId: string,
  automatonId: string
): Omit<PolicyRule, 'id'>[] {
  return [
    {
      ownerId,
      automatonId,
      category: 'authority',
      name: 'Verified Owner Authority',
      description: 'Only authenticated, email-verified owners may issue executive instructions.',
      action: 'allow',
      enabled: true,
      priority: 10,
    },
    {
      ownerId,
      automatonId,
      category: 'command_safety',
      name: '8-Check Injection Defense',
      description: 'Deny high-risk prompt overrides, credential exfiltration, and drain patterns.',
      action: 'deny',
      enabled: true,
      priority: 20,
    },
    {
      ownerId,
      automatonId,
      category: 'financial',
      name: 'Daily Treasury Spend Cap',
      description: 'Enforce strict daily compute spending ceiling before executing paid calls.',
      action: 'deny',
      enabled: true,
      priority: 30,
    },
    {
      ownerId,
      automatonId,
      category: 'path_protection',
      name: 'Immutable Constitution & Secrets',
      description: 'Block writes or shell actions targeting constitution, wallet keys, or .env files.',
      action: 'deny',
      enabled: true,
      priority: 40,
    },
    {
      ownerId,
      automatonId,
      category: 'rate_limits',
      name: 'Loop & Burst Limiter',
      description: 'Quarantine repetitive prompts to avoid runaway credit exhaustion.',
      action: 'quarantine',
      enabled: true,
      priority: 50,
    },
    {
      ownerId,
      automatonId,
      category: 'validation',
      name: 'Payload Size & UTF-8 Check',
      description: 'Reject oversized inputs and malformed identifiers before persistence.',
      action: 'deny',
      enabled: true,
      priority: 60,
    },
  ];
}
