import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tests/**/*.test.ts",
      "packages/*/test/**/*.test.ts",
      "episodes/*/app/test/**/*.test.ts",
    ],
    // CDK synthesis bundles nothing here, but it is slower than a unit test.
    testTimeout: 30_000,
    coverage: {
      provider: "v8",
      // CLI entry points are thin wrappers around scripts/lib; the logic lives there.
      include: ["scripts/lib/**/*.ts"],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
