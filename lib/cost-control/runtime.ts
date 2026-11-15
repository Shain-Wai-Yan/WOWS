import { deriveOperatingMode } from './budget.mjs';

export function enforcedNewsMode(env: Record<string, string | undefined> = process.env): 'normal' | 'hourly' | 'off' {
  if (env.COST_CONTROL_ENFORCEMENT !== 'true') return 'normal';
  try {
    const raw = Buffer.from(env.COST_CONTROL_EVIDENCE_B64 || '', 'base64').toString('utf8');
    return deriveOperatingMode(JSON.parse(raw)).mode as 'normal' | 'hourly' | 'off';
  } catch { return 'off'; }
}
