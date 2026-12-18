import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Imports that would couple pure layers to a framework, I/O or the server.
const frameworkAndIo = [
  { group: ["react", "react-dom", "react/*", "next", "next/*"], message: "Keep this layer framework-free." },
  { group: ["server-only", "@/server", "@/server/*", "@/app", "@/app/*", "@/components", "@/components/*"], message: "Pure layers must not depend on server, app or UI code." },
  { group: ["drizzle-orm", "drizzle-orm/*", "@neondatabase/*", "openai", "@anthropic-ai/*", "@google/*", "ai", "ai/*"], message: "No DB or LLM access in pure layers." },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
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
    // Server code handles user descriptions and client IPs: no ad-hoc logging of either.
    files: ["src/server/**/*.ts", "src/app/api/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: { "no-console": "error" },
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
