import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Keep CPU-heavy PCM analysis tests from competing with dozens of
    // simultaneously spawned workers on hosted CI runners. This preserves
    // the normal per-test timeout and all assertions.
    maxWorkers: 4,
    // Several fixtures analyse minutes of PCM synchronously in-process and
    // render multi-page PDFs. On a 4-CPU local runner the two heaviest files
    // need up to ~25 s each when isolated and exceeded the 30 s guard under
    // full-suite worker contention. This guard only prevents hangs; every
    // assertion still runs unchanged.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
