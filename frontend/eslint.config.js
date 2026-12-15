// Lint rules for the shared UI library. `npm run lint` runs them; so does CI.
//
// The TypeScript compiler already refuses unused locals and parameters
// (tsconfig.json), so this adds what it cannot see: misuse of React hooks,
// leftover console output, and the usual correctness rules.
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2020, globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      // A leading underscore says "deliberately unused" (a value dropped while destructuring).
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // A caught error is turned into a sentence fit to show; attaching the
      // original as `cause` needs ES2022, and this library is built for ES2020.
      "preserve-caught-error": "off",
      eqeqeq: ["error", "always", { null: "ignore" }],
      complexity: ["warn", 20],
      "max-lines-per-function": ["warn", { max: 150, skipBlankLines: true, skipComments: true }],
      "max-lines": ["warn", { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
  // A test may reach into a value without spelling out its type.
  { files: ["src/**/*.test.{ts,tsx}"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
);
