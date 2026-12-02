import { describe, expect, it } from "vitest";
import { humanNatureAuditInput } from "../scripts/fixtures/human-nature-audit-input.mjs";
import { buildExecutiveSummary, buildIdentityReconciliationRows, buildNextActionLine } from "../src/reports/v2/render.js";

describe("Human Nature executive-summary / identity-page consistency", () => {
  it("never upgrades source-returned or conflicting identity fields into reconciled claims", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    const rows = buildIdentityReconciliationRows(input);
    const critical = rows.filter(row => ["Artist", "Track", "Album", "Release date", "Recording code", "Label"].includes(row.field));
    expect(critical.length).toBe(6);
    expect(critical.some(row => !["Cross-checked", "DETERMINED"].includes(row.status))).toBe(true);

    const summary = buildExecutiveSummary(input);
    expect(summary).not.toMatch(/fully identified|core release details.{0,80}reconcil|reconciled across|confirming.{0,50}(?:album|release date)|release date\s*[:=]?\s*1982-11-30/i);
    expect(summary).toMatch(/identity remains unconfirmed|release-date reconciliation remains a diligence item/i);

    const nextAction = buildNextActionLine(input);
    expect(nextAction).not.toMatch(/fully identified|core release details.{0,80}reconcil|reconciled across|confirming.{0,50}(?:album|release date)|release date\\s*[:=]?\\s*1982-11-30/i);
    expect(nextAction).toMatch(/recording identity|confirm the recording identifier|rights and master-clearance/i);
  });
});
