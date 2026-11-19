import { deriveOperatingMode } from './budget.mjs';

export function enforcedNewsMode(env: Record<string, string | undefined> = process.env): 'normal' | 'hourly' | 'off' {
  if (env.COST_CONTROL_ENFORCEMENT !== 'true') return 'normal';
  try {
    const raw = Buffer.from(env.COST_CONTROL_EVIDENCE_B64 || '', 'base64').toString('utf8');
    const decision = deriveOperatingMode(JSON.parse(raw));
    const stored = env.COST_CONTROL_STATE_B64
      ? JSON.parse(Buffer.from(env.COST_CONTROL_STATE_B64, 'base64').toString('utf8')) : null;
    const rank: Record<string, number> = { normal: 0, hourly: 1, off: 2 };
    if (stored && !Object.hasOwn(rank, stored.mode)) return 'off';
    // Runtime can degrade immediately, but recovery belongs to the reconciler.
    return (stored && rank[stored.mode] > rank[decision.mode] ? stored.mode : decision.mode) as 'normal' | 'hourly' | 'off';
  } catch { return 'off'; }
}
