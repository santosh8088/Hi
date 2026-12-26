import type { SurvivalTier } from './types';

export interface SurvivalThresholds {
  tier: SurvivalTier;
  minCents: number;
  label: string;
  model: string;
  heartbeatMultiplier: number;
  description: string;
}

export const SURVIVAL_TIERS: SurvivalThresholds[] = [
  {
    tier: 'high',
    minCents: 500,
    label: 'High',
    model: 'gemini-helium',
    heartbeatMultiplier: 1,
    description: 'Full reasoning budget, proactive planning, normal heartbeat cadence.',
  },
  {
    tier: 'normal',
    minCents: 100,
    label: 'Normal',
    model: 'gemini-helium',
    heartbeatMultiplier: 1.5,
    description: 'Balanced compute and standard periodic checks.',
  },
  {
    tier: 'low_compute',
    minCents: 25,
    label: 'Low Compute',
    model: 'gemini-helium',
    heartbeatMultiplier: 3,
    description: 'Conservation mode: shorter context and reduced background ticks.',
  },
  {
    tier: 'critical',
    minCents: 1,
    label: 'Critical',
    model: 'gemini-helium',
    heartbeatMultiplier: 6,
    description: 'Emergency survival mode: only essential value-recovery actions allowed.',
  },
  {
    tier: 'dead',
    minCents: 0,
    label: 'Dead',
    model: 'gemini-helium',
    heartbeatMultiplier: 0,
    description: 'Zero balance reached. Agent halted until creator adds compute credits.',
  },
];

export function computeSurvivalTier(creditsCents: number): SurvivalTier {
  if (creditsCents <= 0) return 'dead';
  if (creditsCents < 25) return 'critical';
  if (creditsCents < 100) return 'low_compute';
  if (creditsCents < 500) return 'normal';
  return 'high';
}

export function getTierMeta(tier: SurvivalTier): SurvivalThresholds {
  return SURVIVAL_TIERS.find((t) => t.tier === tier) || SURVIVAL_TIERS[1];
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function tierBadgeClass(tier: SurvivalTier): string {
  switch (tier) {
    case 'high':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'normal':
      return 'text-sky-700 dark:text-sky-400';
    case 'low_compute':
      return 'text-amber-700 dark:text-amber-400';
    case 'critical':
      return 'text-rose-700 dark:text-rose-400';
    case 'dead':
      return 'text-slate-500 dark:text-slate-500';
  }
}
