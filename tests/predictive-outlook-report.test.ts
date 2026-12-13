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
    expect(blocks[1]?.value).toContain("not ranked demand markets");
    expect(blocks[1]?.value).toContain("Wits University — The musical that moved the world to SA’s beat");
    expect(blocks[1]?.marketVisuals).toEqual(expect.arrayContaining([expect.objectContaining({ territory: "South Africa", status: "PREDICTED_CULTURAL_FIT", metric: "cultural_context" })]));
    expect(blocks[1]?.value).toContain("PREDICTED CULTURAL-FIT MARKETS");
    expect(blocks[1]?.value).toContain("NOT OBSERVED AUDIENCE ACTIVITY");
  });

  it("turns a source-backed cultural-fit hypothesis into a practical local campaign test without inventing demand or city reach", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["Amapiano"] },
      marketObservations: [],
    });
    expect(blocks[3]?.value).toContain("TEST MARKET — South Africa / Amapiano (Genre context supplied: amapiano)");
    expect(blocks[3]?.value).not.toMatch(/TEST MARKET — South Africa \/ (?:Johannesburg|Pretoria)/);
    expect(blocks[3]?.value).toContain("obtain local listener / curator review");
    expect(blocks[3]?.value).toContain("Set numeric targets only after establishing the artist baseline");
    expect(blocks[3]?.value).toContain("GO on positive local review plus comparable response");
    expect(blocks[3]?.value).not.toMatch(/guaranteed|viral probability|\d+ streams|\d+ listeners/i);
    expect(blocks[1]?.marketVisuals?.filter(item => item.territory === "South Africa").every(item => !item.city && !item.cityPoint)).toBe(true);
    expect(blocks[1]?.marketVisuals?.filter(item => item.territory === "South Africa")).toHaveLength(1);
    expect(blocks[3]?.value.match(/TEST MARKET — South Africa/g)).toHaveLength(1);
  });

  it("uses explicitly supplied language context as a separate, source-backed research lead", () => {
    const swahili = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: [], languages: ["Swahili"] },
      marketObservations: [],
    });
    expect(swahili[1]?.value).toContain("Tanzania — Bongo Flava");
    expect(swahili[1]?.value).toContain("Language context supplied: swahili");
    expect(swahili[1]?.marketVisuals).toEqual(expect.arrayContaining([
      expect.objectContaining({ territory: "Tanzania", kind: "PREDICTED_CULTURAL_FIT" }),
    ]));
    expect(swahili[1]?.marketVisuals?.find(item => item.territory === "Tanzania")).not.toHaveProperty("city");
    expect(swahili[1]?.marketVisuals?.find(item => item.territory === "Tanzania")).not.toHaveProperty("cityPoint");
    const yoruba = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: [], languages: ["Yoruba"] },
      marketObservations: [],
    });
    expect(yoruba[1]?.value).toContain("West Africa — Contemporary Afrobeats");
    expect(yoruba[1]?.value).toContain("Language context supplied: yoruba");
  });

  it("accepts explicit canonical genre and lyric-language fields as cultural-fit inputs", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: {
        ...(fullAudioFixture as any).sonicDna,
        genreContext: [],
        primaryGenre: "Bongo Flava",
        lyricLanguage: "Swahili",
      },
      marketObservations: [],
    });
    expect(blocks[1]?.marketVisuals).toEqual(expect.arrayContaining([
      expect.objectContaining({ territory: "Tanzania", kind: "PREDICTED_CULTURAL_FIT" }),
    ]));
    expect(blocks[1]?.value).toContain("Genre context supplied: bongo flava");
    expect(blocks[1]?.value).toContain("language context also supplied");
    expect(blocks[1]?.value).not.toMatch(/streams increased|audience size (?:is|was|reached)\s+\d|viral probability:\s*\d/i);
  });


  it("maps explicitly supplied Afrobeats context to country-level Nigerian and West African hypotheses", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["Afrobeats"], languages: [] },
      marketObservations: [],
    });
    expect(blocks[1]?.marketVisuals).toEqual(expect.arrayContaining([
      expect.objectContaining({ territory: "Nigeria", kind: "PREDICTED_CULTURAL_FIT" }),
      expect.objectContaining({ territory: "West Africa", kind: "PREDICTED_CULTURAL_FIT" }),
    ]));
    const predicted = blocks[1]?.marketVisuals?.filter(item => item.kind === "PREDICTED_CULTURAL_FIT") ?? [];
    expect(predicted).toEqual(expect.arrayContaining([
      expect.objectContaining({ territory: "Nigeria", kind: "PREDICTED_CULTURAL_FIT" }),
      expect.objectContaining({ territory: "West Africa", kind: "PREDICTED_CULTURAL_FIT" }),
    ]));
    expect(predicted.every(item => !item.city && !item.cityPoint)).toBe(true);
    expect(predicted.filter(item => item.territory === "Nigeria")).toHaveLength(1);
    expect(blocks[1]?.value).toContain("Nigeria");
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
    expect(blocks[1]?.marketVisuals).toEqual(expect.arrayContaining([expect.objectContaining({ territory: "Kenya", status: "PREDICTED_CULTURAL_FIT" })]));
  });


  it("keeps even source-backed genre hypotheses at country level when city resonance is ambiguous", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["Hiplife"] },
      marketObservations: [],
    });
    const predicted = blocks[1]?.marketVisuals?.filter(item => item.kind === "PREDICTED_CULTURAL_FIT") ?? [];
    expect(predicted.length).toBeGreaterThan(0);
    expect(predicted).toEqual(expect.arrayContaining([
      expect.objectContaining({ territory: "Ghana", kind: "PREDICTED_CULTURAL_FIT" }),
    ]));
    expect(predicted.every(item => !item.city && !item.cityPoint)).toBe(true);
    expect(blocks[1]?.value).toContain("Duke University Press");
    expect(blocks[1]?.value).toContain("not evidence of current demand");
    expect(blocks[3]?.value).toContain("TEST MARKET — Ghana / Hiplife");
    expect(blocks[3]?.value).not.toMatch(/TEST MARKET — Ghana \/ Accra/);
  });

  it("does not invent city anchors for language-only context without city-level source support", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: [], languages: ["Yoruba"] },
      marketObservations: [],
    });
    expect(blocks[1]?.marketVisuals?.every(item => !item.city)).toBe(true);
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
