import { describe, expect, it } from "vitest";
import { sanitizePublicReportLine } from "../src/reports/v2/public-language.js";

describe("playlist provider disclosure language", () => {
  it("preserves the explicit Spotify and Apple Music availability outcomes", () => {
    const line = "No named playlist shortlist: Spotify was not connected; no lookup attempted; Apple Music: limited metadata access.";
    expect(sanitizePublicReportLine(line)).toBe(line);
  });

  it("preserves the same outcomes when provider ordering differs", () => {
    const line = "No named playlist shortlist: Apple Music: limited metadata access; Spotify was not connected; no lookup attempted.";
    expect(sanitizePublicReportLine(line)).toBe(line);
  });
});
