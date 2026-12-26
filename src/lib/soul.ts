import { sha256Hex } from './constitution';

export interface SoulDraft {
  corePurpose: string;
  values: string;
  personality: string;
  boundaries: string;
  strategy: string;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'will',
  'are', 'not', 'but', 'have', 'all', 'can', 'our', 'who', 'use', 'any', 'how',
  'when', 'what', 'also', 'more', 'only', 'their', 'about', 'while', 'they',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

/**
 * Computes alignment score between genesis prompt and current soul document
 * using blended Jaccard similarity + genesis recall.
 */
export function computeGenesisAlignment(genesisPrompt: string, soul: SoulDraft): number {
  const gTokens = tokenize(genesisPrompt);
  const sTokens = tokenize(
    `${soul.corePurpose} ${soul.values} ${soul.personality} ${soul.boundaries} ${soul.strategy}`
  );
  if (gTokens.size === 0 || sTokens.size === 0) return 0;

  let overlap = 0;
  gTokens.forEach((tok) => {
    if (sTokens.has(tok)) overlap += 1;
  });

  const union = new Set([...gTokens, ...sTokens]).size;
  const jaccard = union > 0 ? overlap / union : 0;
  const recall = overlap / gTokens.size;
  return Math.round((jaccard * 0.35 + recall * 0.65) * 100) / 100;
}

export function serializeSoulMarkdown(name: string, version: number, soul: SoulDraft): string {
  return [
    `# soul/v1 — ${name} (v${version})`,
    '',
    '## Core Purpose',
    soul.corePurpose,
    '',
    '## Values',
    soul.values,
    '',
    '## Personality',
    soul.personality,
    '',
    '## Boundaries',
    soul.boundaries,
    '',
    '## Strategy',
    soul.strategy,
  ].join('\n');
}

export async function computeSoulHash(soul: SoulDraft): Promise<string> {
  return sha256Hex(
    JSON.stringify({
      corePurpose: soul.corePurpose.trim(),
      values: soul.values.trim(),
      personality: soul.personality.trim(),
      boundaries: soul.boundaries.trim(),
      strategy: soul.strategy.trim(),
    })
  );
}
