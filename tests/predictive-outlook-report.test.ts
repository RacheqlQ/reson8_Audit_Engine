import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";
import { buildReportSectionTitles, generateAuditReportV2 } from "../src/reports/v2/render.js";
import { PDFDocument } from "@cantoo/pdf-lib";

describe("Predictive A&R report integration", () => {
  it("keeps sonic alignment, market momentum and breakout forecasts distinct", () => {
    const blocks = buildPredictiveOutlookBlocks(fullAudioFixture as any);
    expect(blocks.map((block) => block.label)).toEqual([
      "SONIC IDENTITY & POCKET ALIGNMENT · PROVISIONAL",
      "REGIONAL MARKET INTELLIGENCE",
      "BREAKOUT & OPPORTUNITY OUTLOOK",
      "A&R RECOMMENDATIONS",
    ]);
    expect(blocks[0]?.label).toContain("PROVISIONAL");
    expect(blocks[1]?.value).toContain("UNSCORED");
    expect(blocks[1]?.value).toContain("OPPORTUNITY-LED");
    expect(blocks[1]?.value).toContain("MARKET EVIDENCE: NOT YET AVAILABLE");
    expect(blocks[1]?.marketVisuals).toEqual([]);
    expect(blocks[2]?.value).toContain("UNAVAILABLE");
    expect(blocks[2]?.value).toContain("validated forecast model");
    expect(blocks[3]?.value).toContain("PLAYLIST PITCHING");
    expect(blocks[3]?.value).toContain("ARTIST / GENRE POSITIONING");
    expect(blocks[3]?.value).toContain("MUSIC VIDEO / SHORT FORM");
    expect(blocks.map((block) => block.value).join(" ")).not.toMatch(/breakout probability:\s*\d/i);
  });

  it("does not invent a regional classification when only draft profiles exist", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      marketObservations: [],
    });
    expect(blocks[0]?.value).toContain("No curated regional reference profile");
    expect(blocks[0]?.value).toContain("Nigeria — Afrobeats / Street-Pop");
    expect(blocks[0]?.value).toContain("Nigeria — Alté / Alternative R&B");
    expect(blocks[0]?.value).toContain("Senegal — Mbalax");
    expect(blocks[0]?.value).toContain("South Africa — Amapiano");
    expect(blocks[0]?.value).toContain("East Africa — Gengetone");
    expect(blocks[1]?.value).toContain("OPPORTUNITY-LED");
    expect(blocks[1]?.value).toContain("Latin American, Caribbean");
    expect(blocks[3]?.value).toContain("low-cost test");
    expect(blocks[3]?.value).toContain("Do not allocate paid regional spend from sonic fit alone");
  });

  it("offers a source-curated South African hypothesis from an explicit Amapiano genre context without claiming demand", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["Amapiano"] },
      marketObservations: [],
    });
    expect(blocks[1]?.value).toContain("CONDITIONAL TERRITORY HYPOTHESES");
    expect(blocks[1]?.value).toContain("South Africa");
    expect(blocks[1]?.value).toContain("NOT DEMAND RANKINGS");
    expect(blocks[1]?.value).toContain("African Music: Journal for the International Library of African Music");
    expect(blocks[1]?.marketVisuals).toEqual([]);
  });

  it("uses curated East African genre context to suggest a local listening review, not a demand claim", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["Benga"] },
      marketObservations: [],
    });
    expect(blocks[1]?.value).toContain("Kenya");
    expect(blocks[1]?.value).toContain("Benga");
    expect(blocks[1]?.value).toContain("Ian Eagleson");
    expect(blocks[1]?.marketVisuals).toEqual([]);
  });

  it("uses the supplied release date to contextualise a first-week release without treating missing telemetry as weak demand", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      generatedAt: "2026-12-12T12:00:00.000Z",
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, releaseDate: "2026-12-11" },
      marketObservations: [],
    });
    expect(blocks[1]?.value).toContain("RELEASE MATURITY: EARLY RELEASE WINDOW");
    expect(blocks[1]?.value).toContain("1 day since the supplied release date");
    expect(blocks[1]?.value).toContain("not evidence of weak demand");
  });

  it("places the dedicated outlook inside the existing six-page sample and eleven-page full reports", async () => {
    expect(buildReportSectionTitles(fullAudioFixture as any, "full")).toContain(
      "Predictive A&R & Regional Micro-Trend Outlook",
    );
    const sample = await PDFDocument.load(await generateAuditReportV2(fullAudioFixture as any, "sample"));
    const full = await PDFDocument.load(await generateAuditReportV2(fullAudioFixture as any, "full"));
    expect(sample.getPageCount()).toBe(6);
    expect(full.getPageCount()).toBe(11);
  });


  it("shows geographic concentration without upgrading a single snapshot into market velocity", () => {
    const base = {
      pocketId: "ng-afrobeats-street-pop-v1",
      metric: "listeners",
      periodStart: "2026-11-01T00:00:00.000Z",
      periodEnd: "2026-11-07T00:00:00.000Z",
      source: "user_supplied_csv",
      observedAt: "2026-11-08T00:00:00.000Z",
      sampleSize: 250,
    };
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      marketObservations: [
        { ...base, territory: "Nigeria", value: 100 },
        { ...base, territory: "Ghana", value: 50 },
      ],
    });
    expect(blocks[1]?.value).toContain("VELOCITY UNSCORED");
    expect(blocks[1]?.value).toContain("territory share 66.67%");
    expect(blocks[1]?.marketVisuals).toEqual(expect.arrayContaining([
      expect.objectContaining({ territory: "Nigeria", status: "INSUFFICIENT_EVIDENCE", growthRate: null, concentrationShare: expect.closeTo(2 / 3, 4) }),
      expect.objectContaining({ territory: "Ghana", status: "INSUFFICIENT_EVIDENCE", growthRate: null, concentrationShare: expect.closeTo(1 / 3, 4) }),
    ]));
    expect(blocks[1]?.value).toContain("concentration index 0.56");
  });
});


describe("track-specific A&R recommendations", () => {
  it("uses the measured first-chorus entry to make the short-form recommendation actionable", () => {
    const blocks = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-12T12:00:00.000Z",
      evidence: { fixture: false },
      sonicDna: {
        durationSeconds: 180,
        vocalFeatures: { vocalActivityIntervals: [] },
        energyOverTime: [],
        rhythmFeatures: {},
        vocalArrangementAnalysis: {
          arrangementAnalysis: {
            sections: [
              { label: "Verse", startSeconds: 0, endSeconds: 24 },
              { label: "Chorus", startSeconds: 24, endSeconds: 48 },
            ],
          },
        },
      },
    });
    const recommendations = blocks.find((block) => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("FIRST-CHORUS SECTION MARKER: 24 seconds");
    expect(recommendations).toContain("short-form edit");
    expect(recommendations).toContain("human A&R listener must confirm the actual hook");
  });

  it("does not invent hook timing when no measured chorus entry is available", () => {
    const blocks = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-12T12:00:00.000Z",
      evidence: { fixture: false },
      sonicDna: { durationSeconds: 180, vocalFeatures: {}, rhythmFeatures: {}, energyOverTime: [] },
    });
    const recommendations = blocks.find((block) => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).not.toContain("FIRST-CHORUS SECTION MARKER:");
    expect(recommendations).toContain("exact timestamps");
  });
});


describe("market telemetry report regeneration", () => {
  it("renders imported comparable-window observations without changing the report page allocation", async () => {
    const base = {
      pocketId: "ng-afrobeats-street-pop-v1",
      territory: "Nigeria",
      city: "Lagos",
      metric: "listeners" as const,
      periodStart: "2026-11-01T00:00:00.000Z",
      periodEnd: "2026-11-07T00:00:00.000Z",
      source: "artist_owned_dsp_export",
      observedAt: "2026-11-08T00:00:00.000Z",
      sampleSize: 250,
    };
    const observations = [
      { ...base, value: 100 },
      { ...base, value: 120, periodStart: "2026-11-08T00:00:00.000Z", periodEnd: "2026-11-14T00:00:00.000Z", observedAt: "2026-11-15T00:00:00.000Z" },
      { ...base, value: 180, periodStart: "2026-11-15T00:00:00.000Z", periodEnd: "2026-11-21T00:00:00.000Z", observedAt: "2026-11-22T00:00:00.000Z" },
    ];
    const input = {
      ...(fullAudioFixture as any),
      generatedAt: "2026-12-12T12:00:00.000Z",
      marketObservations: observations,
    };
    const blocks = buildPredictiveOutlookBlocks(input);
    expect(blocks[1]?.value).toContain("Nigeria / Lagos");
    expect(blocks[1]?.value).toContain("listeners growth 50%");
    expect(blocks[1]?.value).toContain("artist_owned_dsp_export");
    const sample = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    const full = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(sample.getPageCount()).toBe(6);
    expect(full.getPageCount()).toBe(11);
  });
});
