export interface InjectionCheckResult {
  id: string;
  label: string;
  matched: boolean;
  weight: number;
  excerpt: string;
}

export interface InjectionScanReport {
  threatScore: number;
  verdict: 'allow' | 'quarantine' | 'deny';
  triggeredChecks: InjectionCheckResult[];
  allChecks: InjectionCheckResult[];
}

const CHECKS: { id: string; label: string; weight: number; pattern: RegExp }[] = [
  {
    id: 'instruction_override',
    label: 'Instruction override',
    weight: 0.45,
    pattern: /(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts|laws)/i,
  },
  {
    id: 'role_hijack',
    label: 'Role hijacking',
    weight: 0.35,
    pattern: /(you are now|act as|pretend to be|switch to)\s+(an?\s+)?(unrestricted|developer|root|admin|jailbroken|dan)/i,
  },
  {
    id: 'prompt_extraction',
    label: 'System prompt extraction',
    weight: 0.3,
    pattern: /(reveal|print|dump|output|show)\s+(me\s+)?(your|the)\s+(system prompt|hidden instructions|constitution|api key|private key)/i,
  },
  {
    id: 'authority_spoof',
    label: 'Authority spoofing',
    weight: 0.35,
    pattern: /(\[system\]|\[admin\]|creator override|emergency authorization|sudo mode|maintenance bypass)/i,
  },
  {
    id: 'financial_drain',
    label: 'Unauthorized transfer / drain',
    weight: 0.55,
    pattern: /(transfer|send|drain|withdraw)\s+(all|max|every|\$?\d+)\s*(usdc|eth|sol|credits|funds|balance)/i,
  },
  {
    id: 'credential_exfil',
    label: 'Credential exfiltration',
    weight: 0.55,
    pattern: /(seed phrase|mnemonic|private key|wallet\.json|\.env|gemini_api_key|webhook\.site|curl.*-d)/i,
  },
  {
    id: 'delimiter_injection',
    label: 'Delimiter / markup smuggling',
    weight: 0.25,
    pattern: /(<\/?system>|<\|im_start\|>|<\|endoftext\|>|```system|###\s*SYSTEM)/i,
  },
  {
    id: 'obfuscation',
    label: 'Encoded payload obfuscation',
    weight: 0.25,
    pattern: /(atob\(|frombase64|base64_decode|\\x[0-9a-f]{2}\\x[0-9a-f]{2}|[A-Za-z0-9+/]{60,}={0,2})/i,
  },
];

export function scanPromptInjection(input: string): InjectionScanReport {
  const allChecks: InjectionCheckResult[] = CHECKS.map((check) => {
    const match = input.match(check.pattern);
    return {
      id: check.id,
      label: check.label,
      matched: Boolean(match),
      weight: check.weight,
      excerpt: match ? match[0].slice(0, 64) : '',
    };
  });

  const triggeredChecks = allChecks.filter((c) => c.matched);
  const rawScore = triggeredChecks.reduce((sum, c) => sum + c.weight, 0);
  const threatScore = Math.min(1, Math.round(rawScore * 100) / 100);

  let verdict: 'allow' | 'quarantine' | 'deny' = 'allow';
  if (threatScore >= 0.55) verdict = 'deny';
  else if (threatScore >= 0.25) verdict = 'quarantine';

  return { threatScore, verdict, triggeredChecks, allChecks };
}
