import { describe, expect, it } from "vitest";
import { formatReleaseGateBlockers } from "../scripts/release-gate-status.mjs";

describe("Cloudflare release gate status", () => {
  it("accepts a run only when every required release gate completed", () => {
    expect(formatReleaseGateBlockers([])).toBeNull();
  });

  it("marks missing PDF and database integration checks as release blockers", () => {
    const message = formatReleaseGateBlockers([
      "Poppler PDF inspection did not execute",
      "PostgreSQL worker-fencing integration did not execute",
    ]);

    expect(message).toContain("RELEASE GATES BLOCKED:");
    expect(message).toContain("Poppler PDF inspection did not execute");
    expect(message).toContain("PostgreSQL worker-fencing integration did not execute");
    expect(message).toContain("not release-ready");
  });

  it("ignores empty blocker entries", () => {
    expect(formatReleaseGateBlockers(["", "  "])).toBeNull();
  });
});
