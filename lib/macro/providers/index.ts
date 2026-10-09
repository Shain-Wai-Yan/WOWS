export * from "./types.ts";
export * from "./engine.ts";
export * from "./fred.ts";
export * from "./central-banks.ts";
export * from "./world-bank.ts";
export * from "./imf.ts";
export * from "./dbnomics-backfill.ts";

import { MacroEngine, macroEngine } from "./engine.ts";
import { FredProvider } from "./fred.ts";
import { CentralBankProvider } from "./central-banks.ts";
import { WorldBankProvider } from "./world-bank.ts";
import { ImfProvider } from "./imf.ts";
import { DbnomicsBackfillProvider } from "./dbnomics-backfill.ts";

/**
 * Creates and initializes a fully wired MacroEngine with all 5 institutional provider adapters.
 */
export function createDefaultMacroEngine(): MacroEngine {
  const engine = new MacroEngine();
  engine.registerProvider(new FredProvider());
  engine.registerProvider(new CentralBankProvider());
  engine.registerProvider(new WorldBankProvider());
  engine.registerProvider(new ImfProvider());
  engine.registerProvider(new DbnomicsBackfillProvider());
  return engine;
}

// Auto-wire default providers into the shared singleton
macroEngine.registerProvider(new FredProvider());
macroEngine.registerProvider(new CentralBankProvider());
macroEngine.registerProvider(new WorldBankProvider());
macroEngine.registerProvider(new ImfProvider());
macroEngine.registerProvider(new DbnomicsBackfillProvider());
