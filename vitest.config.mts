import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  oxc: { jsx: { runtime: "automatic" } },
  // DOM tests assert interactions; Next owns the production Tailwind pipeline.
  css: { postcss: { plugins: [] } },
  // Keep DOM-heavy tests from saturating the same machine as the live terminal.
  test: { maxWorkers: 2 },
});
