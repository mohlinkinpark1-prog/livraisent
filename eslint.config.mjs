import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Worker MapLibre copié depuis node_modules à l’installation
    "public/maplibre/**",
    // App Android : projet à part (mobile/package.json)
    "mobile/**",
    // sql.js (lecture des bases SQLite) copié de la même façon
    "public/sqljs/**",
  ]),
]);

export default eslintConfig;
