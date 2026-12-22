import { describe, expect, it } from "vitest";
import { AUDIT_QUEUE_POLL_INTERVAL_MS } from "../src/jobs/queue-timing.js";

describe("audit queue responsiveness", () => {
  it("preserves the established 15-second embedded-worker polling interval", () => {
    expect(AUDIT_QUEUE_POLL_INTERVAL_MS).toBe(15_000);
  });
});
