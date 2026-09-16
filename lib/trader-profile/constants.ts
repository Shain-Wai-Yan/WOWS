import type { TraderInsigniaId, TraderThemeColor } from '../paper-trading/types.ts';

export const TRADER_PROFILE_RULES_VERSION = 1;
export const TRADER_BIO_MAX_CODE_POINTS = 160;

export const TRADER_INSIGNIAS = [
  'cyber-bull', 'golden-crown', 'shadow-falcon', 'quantum-phoenix',
  'cyber-shield', 'diamond-hands', 'lightning-bolt', 'samurai-blade',
  'tactical-crosshair', 'crypto-dragon', 'stealth-viper', 'trident-poseidon',
  ...Array.from({ length: 44 }, (_, index) => `trader-m-${index + 12}`),
  ...Array.from({ length: 44 }, (_, index) => `trader-f-${index + 56}`),
] as readonly TraderInsigniaId[];

const TRADER_INSIGNIA_SET = new Set<string>(TRADER_INSIGNIAS);

export function isTraderInsigniaId(value: string): value is TraderInsigniaId {
  return TRADER_INSIGNIA_SET.has(value);
}

export const TRADER_THEMES = ['amber', 'emerald', 'cyan', 'rose', 'purple', 'blue', 'orange', 'pink', 'teal', 'slate'] as const satisfies readonly TraderThemeColor[];
