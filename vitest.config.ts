import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Cloudflare Workers Builds has a smaller memory/CPU envelope than a
    // typical local 4-core runner. Two workers prevent abrupt runner
    // termination during the full audio/PDF suite without skipping tests.
    maxWorkers: 2,
    // Several fixtures analyse minutes of PCM synchronously in-process and
    // render multi-page PDFs. On a 4-CPU local runner the two heaviest files
    // need up to ~25 s each when isolated and exceeded the 30 s guard under
    // full-suite worker contention. This guard only prevents hangs; every
    // assertion still runs unchanged.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
