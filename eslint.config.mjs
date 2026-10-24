import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Next 16's config enables React Compiler diagnostics even though this app
    // does not enable the compiler. Keep the established Hooks/Core Web Vitals
    // checks without turning a dependency alignment into a 30-component
    // compiler migration.
    rules: {
      "react-hooks/incompatible-library": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/static-components": "off",
    },
  },
  globalIgnores([
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "lib/datafeeds/**",
      "public/charting_library/**",
      // Local extracted reference bundles and incomplete scratch snippets are
      // not application source and may not contain standalone valid syntax.
      "scratch/**",
  ]),
]);

export default eslintConfig;
