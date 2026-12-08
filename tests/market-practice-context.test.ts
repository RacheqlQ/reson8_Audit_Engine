import { describe, expect, it } from "vitest";
import { buildMarketPracticeContext } from "../src/strategy/market-practice-context.js";

describe("music-business practice library", () => {
  it("grounds positioning in artist, repertoire and audience evidence rather than audio metrics", () => {
    const context = buildMarketPracticeContext("positioning");
    expect(context).toContain("artist proposition");
    expect(context).toContain("observed segments from hypotheses");
    expect(context).toContain("never treat BPM, key, spectral features");
    expect(context).toContain("Youth Music");
    expect(context).toContain("Berklee");
  });

  it("provides platform-specific campaign and DSP pitching practice only to promotion", () => {
    const context = buildMarketPracticeContext("promotion");
    expect(context).toContain("DSP and playlist strategy");
    expect(context).toContain("Platform-native content");
    expect(context).toContain("release-window");
    expect(context).toContain("Spotify for Artists");
    expect(context).toContain("TikTok for Artists");
  });

  it("keeps rights diligence and partner terms in the label-fit context", () => {
    const context = buildMarketPracticeContext("label-fit");
    expect(context).toContain("master and composition ownership separately");
    expect(context).toContain("rights reversion");
    expect(context).toContain("commercial readiness");
    expect(context).not.toContain("short-form hooks");
  });

  it("does not turn general practice into invented artist-specific market evidence", () => {
    const context = buildMarketPracticeContext("timeline");
    expect(context).toContain("not artist-specific evidence");
    expect(context).toContain("Do not invent streams");
    expect(context).toContain("reporting window");
    expect(context).toContain("decision threshold");
  });
});
