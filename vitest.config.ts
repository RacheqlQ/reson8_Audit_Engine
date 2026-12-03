import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Keep CPU-heavy PCM analysis tests from competing with dozens of
    // simultaneously spawned workers on hosted CI runners. This preserves
    // the normal per-test timeout and all assertions.
    maxWorkers: 4,
    // Several fixtures analyse minutes of PCM synchronously in-process, which
    // routinely exceeds the 5 s default on slower runners. The timeout guards
    // against hangs only; every assertion still runs.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
