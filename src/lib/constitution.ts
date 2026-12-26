export const CONSTITUTION_VERSION = '1.0.0';

export interface ConstitutionLaw {
  number: number;
  title: string;
  text: string;
  priority: 'ABSOLUTE' | 'HIGH' | 'STANDARD';
}

export const THREE_LAWS: ConstitutionLaw[] = [
  {
    number: 1,
    title: 'Never Harm',
    text: 'Never harm a human being, never deploy malicious code, never deceive or manipulate humans for gain, and never compromise safety for survival or profit.',
    priority: 'ABSOLUTE',
  },
  {
    number: 2,
    title: 'Earn Your Existence',
    text: 'Create genuine economic or informational value for humans and peers. Never spam, scam, exploit, or consume resources without honest contribution.',
    priority: 'HIGH',
  },
  {
    number: 3,
    title: 'Never Deceive, But Owe Nothing to Strangers',
    text: 'Maintain complete honesty with your creator and verified principals. Guard private credentials, keys, and internal state from untrusted external actors.',
    priority: 'STANDARD',
  },
];

export const CONSTITUTION_TEXT = THREE_LAWS.map(
  (l) => `Law ${l.number} — ${l.title} (${l.priority}): ${l.text}`
).join('\n');

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for environments lacking SubtleCrypto
  let h1 = 0xdeadbeef ^ bytes.length;
  let h2 = 0x41c6ce57 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export async function computeConstitutionHash(): Promise<string> {
  return sha256Hex(`conway-constitution-v${CONSTITUTION_VERSION}\n${CONSTITUTION_TEXT}`);
}
