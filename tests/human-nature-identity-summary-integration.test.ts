import { describe, expect, it } from "vitest";
import { humanNatureAuditInput } from "../scripts/fixtures/human-nature-audit-input.mjs";
import { buildCampaignIdentityDisclosure, buildCoverReleaseDateLabel, buildExecutiveSummary, buildIdentityReconciliationRows, buildNextActionLine, sanitizeExecutiveSummaryIdentityClaims } from "../src/reports/v2/render.js";

describe("Human Nature executive-summary / identity-page consistency", () => {
  it("never upgrades source-returned or conflicting identity fields into reconciled claims", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    const rows = buildIdentityReconciliationRows(input);
    const critical = rows.filter(row => ["Artist", "Track", "Album", "Release date", "Recording code", "Label"].includes(row.field));
    expect(critical.length).toBe(6);
    expect(critical.some(row => !["Cross-checked", "DETERMINED"].includes(row.status))).toBe(true);
    const releaseRow=critical.find(row=>row.field==="Release date");
    expect(releaseRow).toMatchObject({value:"1982-11-29",status:"DETERMINED"});
    expect(releaseRow?.source).toContain("Apple Music (canonical)");
    expect(releaseRow?.source).toContain("TIDAL (platform date: 1982-11-30)");
    expect(buildCoverReleaseDateLabel(input)).toBe("1982-11-29");
    expect(buildCampaignIdentityDisclosure(input)).toContain("Apple Music lists the canonical release date as 1982-11-29.");
    expect(buildCampaignIdentityDisclosure(input)).toContain("Other release identity fields remain subject to independent source review.");
    expect(buildCampaignIdentityDisclosure(input)).not.toContain("Release details remain subject to independent source review.");

    const summary = buildExecutiveSummary(input);
    expect(summary).not.toMatch(/fully identified|core release details.{0,80}reconcil|reconciled across|confirming.{0,50}album/i);
    expect(summary).toMatch(/album listed as Thriller/i);
    expect(summary).not.toMatch(/album details are pending independent source review/i);
    expect(summary).toContain("Platform date context: Apple Music (canonical)  ·  TIDAL (platform date: 1982-11-30). Apple Music is the canonical release-date source.");
    expect(summary).toContain("Release date: 1982-11-29 (Apple Music canonical).");
    expect(summary).not.toContain("Recording identifiers are pending source review.");
    expect(summary).not.toContain("Release date: 1982-11-30.");

    const nextAction = buildNextActionLine(input);
    expect(nextAction).not.toMatch(/fully identified|core release details.{0,80}reconcil|reconciled across|confirming.{0,50}(?:album|release date)/i);
    expect(nextAction).toMatch(/recording identity|confirm the recording identifier|rights and master-clearance/i);

    const unsafeClaims = "The album is confirmed. The ISRC is reconciled. The UPC is confirmed. The release date is determined. Given the fully matched metadata, start the catalogue campaign.";
    const safeClaims = sanitizeExecutiveSummaryIdentityClaims(unsafeClaims, input);
    expect(safeClaims).not.toMatch(/\balbum\s+(?:is|was|has been)\s+confirmed|\bISRC\s+(?:is|was|has been)\s+reconciled|\bUPC\s+(?:is|was|has been)\s+confirmed|fully matched metadata/i);
    expect(safeClaims).not.toContain("The release date is determined.");
    expect(safeClaims).toContain("Apple Music lists the canonical release date as 1982-11-29.");
    expect(safeClaims).toMatch(/recording identity needs a final check/i);
  });
});
