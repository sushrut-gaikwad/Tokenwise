import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Dev-only fixtures (placeholder models) must never leak into product code.
const devFixtures = {
  group: ["@/dev", "@/dev/*", "**/dev/*"],
  message: "Dev fixtures may only be imported by src/app/_catalog/load-model-options.ts.",
};

// Imports that would couple pure layers to a framework, I/O or the server.
const frameworkAndIo = [
  { group: ["react", "react-dom", "react/*", "next", "next/*"], message: "Keep this layer framework-free." },
  { group: ["server-only", "@/server", "@/server/*", "@/app", "@/app/*", "@/components", "@/components/*"], message: "Pure layers must not depend on server, app or UI code." },
  devFixtures,
  { group: ["drizzle-orm", "drizzle-orm/*", "@neondatabase/*", "openai", "@anthropic-ai/*", "@google/*", "ai", "ai/*"], message: "No DB or LLM access in pure layers." },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: [devFixtures] }] },
  },
  {
    // Domain: Zod schemas and types only.
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...frameworkAndIo,
            { group: ["@/engine", "@/engine/*", "@/data", "@/data/*", "@/lib", "@/lib/*"], message: "domain is the bottom layer." },
          ],
        },
      ],
    },
  },
  {
    // Cost engine: deterministic, pure TypeScript.
    files: ["src/engine/**/*.ts", "src/data/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: frameworkAndIo }],
      "no-restricted-globals": ["error", { name: "fetch", message: "The engine performs no I/O." }],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "The engine must be deterministic." },
        { object: "Date", property: "now", message: "The engine must be deterministic." },
      ],
    },
  },
  {
    // The one sanctioned entry point for dev fixtures (dev-only branch, dynamic import).
    files: ["src/app/_catalog/load-model-options.ts", "src/dev/**/*.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
