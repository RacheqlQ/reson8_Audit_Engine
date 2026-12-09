import { describe, expect, it } from "vitest";
import { AUDIT_QUEUE_POLL_INTERVAL_MS } from "../src/jobs/queue-timing.js";

describe("audit queue responsiveness", () => {
  it("starts newly queued audits within a short polling interval", () => {
    expect(AUDIT_QUEUE_POLL_INTERVAL_MS).toBe(2_000);
    expect(AUDIT_QUEUE_POLL_INTERVAL_MS).toBeLessThanOrEqual(2_000);
  });
});
