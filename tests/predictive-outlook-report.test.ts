import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";
import { buildPage3GuideLabelContent, buildReportSectionTitles, generateAuditReportV2, PAGE4_REGIONAL_MAP_HEIGHT, projectAtlasCoordinate, regionalAtlasSubtitle } from "../src/reports/v2/render.js";
import { PDFDocument } from "@cantoo/pdf-lib";
import { CURATED_REGIONAL_CONTEXT_REFERENCES } from "../src/intelligence/regional-pocket-profiles.js";
import { externalResearchCacheMatchesGenre } from "../src/jobs/worker.js";

describe("Page 3 arrangement guide layout", () => {
  it("keeps unreviewed musical roles out of the section guide", () => {
    const guide = buildPage3GuideLabelContent({
      label: "Section 1",
      status: "PROVISIONAL",
      candidateRole: "working",
      candidateRoleStatus: "ABSTAINED",
      boundaryReviewRequired: true,
    });
    expect(guide.label).toBe("Section 1");
    expect(guide.detail).not.toContain("working");
    expect(guide.detail).not.toContain("hypothesis");
    expect(guide.detail).toContain("BOUNDARY REVIEW");
    expect(guide.label).not.toContain("working");
  });
});

describe("Page 4 A&R recommendations and regional map", () => {
  it("does not expose unreviewed Intro, Verse or Chorus hypotheses in the A&R narrative", () => {
    const sectionData = {
      inferredSections: [
        { label: "Section 1", candidateRole: "Intro", startSeconds: 0, endSeconds: 37, confidence: 0.8, status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1" },
        { label: "Section 2", candidateRole: "Verse 1", startSeconds: 37, endSeconds: 84, confidence: 0.8, status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1" },
        { label: "Section 3", candidateRole: "Chorus 1", startSeconds: 84, endSeconds: 112, confidence: 0.8, status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1" },
      ],
      detectedTransitions: [],
    };
    const input = {
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, artist: "Michael Jackson", title: "Human Nature" },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, durationSeconds: 248, vocalArrangementAnalysis: sectionData },
      vocalAndSectionPageData: sectionData,
    };
    const narrative = buildPredictiveOutlookBlocks(input).map(block => String(block.value ?? "")).join(" ");
    expect(narrative).not.toMatch(/role hypotheses|may be Intro|may be Verse|may be Chorus/i);
    expect(narrative).toMatch(/section numbers identify boundaries|musical roles remain unassigned/i);
  });
  it("filters unrelated cached same-title research from client-facing report context", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      generatedAt: "2026-12-23T12:40:00.000Z",
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false, artist: "Michael Jackson", title: "Human Nature", genre: "Pop",
        externalResearch: {
          status: "partial",
          items: [
            {
              source: "wikipedia", sourceName: "Wikipedia",
              sourceUrl: "https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)",
              title: "Human Nature (Michael Jackson song)",
              summary: "Human Nature is a song performed by Michael Jackson and appears on Thriller.",
              sourceQuality: "secondary", confidence: 0.62, use: "context_only",
            },
            {
              source: "wikipedia", sourceName: "Wikipedia",
              sourceUrl: "https://en.wikipedia.org/wiki/Human_nature",
              title: "Human nature",
              summary: "Human nature comprises fundamental dispositions and characteristics, including ways of thinking, feeling and acting.",
              sourceQuality: "secondary", confidence: 0.62, use: "context_only",
            },
          ],
        },
      },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreClassification: { primaryGenre: "Pop" } },
      marketObservations: [],
    });
    expect(blocks[0]?.value).toContain("Human Nature (Michael Jackson song)");
    expect(blocks[0]?.value).not.toContain("Human nature comprises fundamental dispositions");
  });

  it("uses genre-led scene hypotheses without presenting them as audience demand", () => {
    const genreOnly = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-15T06:00:00.000Z",
      evidence: {
        fixture: false, genre: "Afrobeats",
        externalResearch: {
          status: "partial",
          items: [{
            source: "wikipedia", sourceName: "Wikipedia",
            sourceUrl: "https://en.wikipedia.org/wiki/Afrobeats",
            title: "Afrobeats",
            summary: "Afrobeats is a music genre with roots in Nigeria and Ghana and a wider West African scene.",
            sourceQuality: "secondary", confidence: 0.62, use: "context_only",
            researchScope: "genre_scene",
          }],
        },
      },
      sonicDna: { genreClassification: { primaryGenre: "Afrobeats" } },
      assessment: {},
      marketObservations: [],
    }).find(block => block.label === "REGIONAL MARKET MAP")!;
    const genreHypotheses = genreOnly.marketVisuals?.filter(item => item.kind === "PREDICTED_CULTURAL_FIT") ?? [];
    expect(genreHypotheses.length).toBeGreaterThan(0);
    expect(genreOnly.marketVisuals?.find(item => item.territory === "Nigeria")?.basis?.join(" ")).toContain("https://en.wikipedia.org/wiki/Afrobeats");
    expect(genreHypotheses.every(item => item.basis?.some(value => /genre/i.test(value)) && item.sourceUrl?.startsWith("https://"))).toBe(true);
    expect(genreOnly.value).toMatch(/not a demand ranking|audience reach, growth and territory performance are not inferred/i);
    expect(genreOnly.marketVisuals?.some(item => item.kind === "OBSERVED")).toBe(false);

    const identityAndLanguageMatch = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-15T06:00:00.000Z",
      evidence: {
        fixture: false,
        genre: "Afrobeats",
        artistDevelopmentContext: { nationality: "Nigerian" }, language: "Yoruba",
      },
      sonicDna: { genreClassification: { primaryGenre: "Afrobeats" }, language: "Nigerian Pidgin" },
      assessment: {},
      marketObservations: [],
    }).find(block => block.label === "REGIONAL MARKET MAP")!;
    expect(identityAndLanguageMatch.marketVisuals?.some(item =>
      item.kind === "PREDICTED_CULTURAL_FIT" && item.territory === "West Africa" &&
      item.sourceUrl?.startsWith("https://")
    )).toBe(true);
    expect(identityAndLanguageMatch.value).toMatch(/track-specific scene-fit hypotheses are separately marked/i);
  });

  it("keeps specific sonic genre and subgenre cues when the supplied primary genre is broad Pop", () => {
    const block = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-23T10:00:00.000Z",
      evidence: { fixture: false, genre: "Pop" },
      sonicDna: {
        genreClassification: { primaryGenre: "Pop" },
        genreTags: ["Afrobeats"],
        subgenres: ["Afrobeats"],
      },
      assessment: {},
      marketObservations: [],
    }).find(item => item.label === "REGIONAL MARKET MAP")!;
    expect(block.marketVisuals?.some(item =>
      item.kind === "PREDICTED_CULTURAL_FIT" &&
      item.territory === "Nigeria" &&
      item.basis?.some(value => /genre/i.test(value))
    )).toBe(true);
    expect(block.marketVisuals?.some(item => item.kind === "OBSERVED")).toBe(false);
  });

  it("replaces stale creative-identity key claims with the canonical human-reviewed key", () => {
    const tonalResolution = {
      status: "PROVISIONAL",
      tonic: "E",
      mode: "minor",
      humanReview: { tonic: "D", mode: "major", source: "operator_review", reviewedAt: "2026-12-16T22:00:00.000Z" },
    };
    const block = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-20T14:12:27.000Z",
      evidence: { fixture: false },
      sonicDna: { tonalResolution, harmonicFeatures: { tonalResolution } },
      tonalResolution,
      assessment: {
        creativeIdentity: "Competing key readings: E minor. These readings are too close to assign one key. Listen for melodic resolution and bass-root movement before setting key metadata.",
        risks: ["Competing key readings: E minor and D major remain unresolved. These readings are too close to assign one key."],
      },
      marketObservations: [],
    }).find(item => item.label === "A&R RECOMMENDATIONS")!;
    expect(block.value).toContain("Human-reviewed song key: D major");
    expect((block.value.match(/Human-reviewed song key: D major/g) ?? [])).toHaveLength(1);
    expect(block.value).not.toContain("Human-reviewed key: D major");
    expect(block.value).not.toContain("signal-only estimator remains candidate");
    expect(block.value).not.toContain("E minor");
    expect(block.value).not.toContain("too close to assign one key");
    expect(block.value).not.toMatch(/DEVELOPMENT POINTS:.*Human-reviewed song key/i);
  });

  it("matches multilingual phrases with longer supplied language labels without inferring artist identity", () => {
    const outlook = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-15T06:00:00.000Z",
      evidence: { fixture: false, genre: "Afrobeats", artistDevelopmentContext: { nationality: "Nigerian" } },
      sonicDna: { genreClassification: { primaryGenre: "Afrobeats" }, language: "Nigerian Pidgin English" },
      assessment: {},
      marketObservations: [],
    }).find(block => block.label === "REGIONAL MARKET MAP")!;
    expect(outlook.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && item.territory === "West Africa")).toBe(true);
    const nameOnly = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-15T06:00:00.000Z",
      evidence: { fixture: false, genre: "Afrobeats", artistName: "Nigerian-sounding stage name" },
      sonicDna: { genreClassification: { primaryGenre: "Afrobeats" } },
      assessment: {},
      marketObservations: [],
    }).find(block => block.label === "REGIONAL MARKET MAP")!;
    expect(nameOnly.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && item.basis?.some(value => /genre/i.test(value)))).toBe(true);
  });

  it("prints dated source-attributed external research without presenting it as audience evidence", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false,
        genre: "Afrobeats",
        externalResearch: {
          status: "available",
          query: { artist: null, title: null, genre: "Afrobeats" },
          items: [{
            source: "wikipedia", sourceName: "Wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Afrobeats",
            title: "Afrobeats", summary: "A source-attributed genre context excerpt.",
            sourceQuality: "secondary", confidence: 0.62, retrievedAt: "2026-12-23T10:00:00.000Z",
            use: "context_only",
          }],
          limitations: [],
        },
      },
      marketObservations: [],
    });
    expect(blocks[1]?.value).toContain("EXTERNAL RESEARCH CONTEXT");
    expect(blocks[1]?.value).toContain("A source-attributed genre context excerpt.");
    expect(blocks[1]?.value).toContain("https://en.wikipedia.org/wiki/Afrobeats");
    expect(blocks[1]?.value).toContain("NOT AUDIENCE EVIDENCE");
  });

  it("projects visible countries onto a globe and excludes the far hemisphere", () => {
    const lagos = projectAtlasCoordinate(3.3792, 6.5244);
    const london = projectAtlasCoordinate(-0.1276, 51.5072);
    const northAmerica = projectAtlasCoordinate(-100, 40);
    const tokyo = projectAtlasCoordinate(139.6917, 35.6895);
    expect(lagos.every(Number.isFinite)).toBe(true);
    expect(london.every(Number.isFinite)).toBe(true);
    expect(northAmerica.every(Number.isFinite)).toBe(true);
    expect(northAmerica[0]).toBeGreaterThan(0.1);
    expect(northAmerica[0]).toBeLessThan(0.35);
    expect(london[0]).toBeGreaterThan(0.6);
    expect(london[0]).toBeLessThan(0.95);
    expect(tokyo.every(Number.isFinite)).toBe(false);
    expect(lagos[0]).toBeGreaterThan(0.35);
    expect(lagos[0]).toBeLessThan(0.85);
  });

  it("rejects out-of-range atlas coordinates instead of fabricating a location", () => {
    expect(() => projectAtlasCoordinate(181, 0)).toThrow(RangeError);
    expect(() => projectAtlasCoordinate(0, -91)).toThrow(RangeError);
  });

  it("balances a legible Page 4 regional map with enough room for complete A&R recommendations", () => {
    expect(PAGE4_REGIONAL_MAP_HEIGHT).toBe(240);
    expect(PAGE4_REGIONAL_MAP_HEIGHT).toBeGreaterThanOrEqual(240);
  });

  it("renders only the regional map and detailed A&R recommendations", () => {
    const blocks = buildPredictiveOutlookBlocks(fullAudioFixture as any);
    expect(blocks.map(block => block.label)).toEqual([
      "REGIONAL MARKET MAP",
      "A&R RECOMMENDATIONS",
    ]);
    const combined = blocks.map(block => block.value).join("\\n");
    expect(combined).not.toMatch(/SONIC IDENTITY & POCKET ALIGNMENT|MARKET TELEMETRY|BREAKOUT & OPPORTUNITY OUTLOOK|A&R DECISION CONTEXT/i);
  });

  it("does not present catalogue metadata as a recording strength on Page 4", () => {
    const input = {
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false },
      assessment: {
        ...(fullAudioFixture as any).assessment,
        strengths: [
          "Reconciled metadata from TIDAL and Apple Music confirms title, artist, album and ISRC, providing a solid identity foundation.",
          "The measured low-end remains controlled while the arrangement builds toward the refrain.",
        ],
      },
    };
    const recommendations = buildPredictiveOutlookBlocks(input)
      .find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).not.toMatch(/Reconciled metadata|solid identity foundation/i);
    expect(recommendations).toContain("The measured low-end remains controlled");
  });

  it("rebuilds a stale Page 4 block from supplied track evidence without inventing campaign workstreams", async () => {
    const { ensurePredictiveOutlookBlocks } = await import("../src/reports/v2/predictive-outlook.js");
    const input = {
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, genre: "Pop", artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {}, language: "", languages: [] },
      assessment: {
        ...(fullAudioFixture as any).assessment,
        creativeIdentity: "A restrained vocal-led recording with a gradual emotional build.",
      },
    };
    const stale = [
      { label: "REGIONAL MARKET MAP", value: "No market observations supplied.", provenance: "stale" },
      { label: "A&R RECOMMENDATIONS", value: "Catalogue sources return Pop as a genre tag; use it as a starting point for repertoire research.", provenance: "stale" },
    ];
    const rebuilt = ensurePredictiveOutlookBlocks(stale as any, input as any);
    const recommendations = rebuilt.find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("A&R CREATIVE READ:");
    expect(recommendations).toContain("PLAYLIST STRATEGY:");
    expect(recommendations).toContain("PITCH ANGLE: External pitching remains on hold");
    expect(recommendations).toContain("CONTENT CONCEPTS: No visual concept is approved");
    expect(recommendations).toContain("CONTENT CONCEPTS: No visual concept is approved");
    expect(recommendations).toContain("RIGHTS / DELIVERY: Confirm master and composition ownership");
    expect(recommendations).not.toMatch(/PRESS KIT \/ EPK: Prepare|VISUAL CAMPAIGN: Develop|RELEASE ROLL-OUT: Confirm/);
    expect(recommendations).not.toBe(stale[1].value);
  });

  it("shows only linked research coverage when no track-specific cultural fit or telemetry is supported", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, genre: "", artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {}, language: "", languages: [] },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: [], genre: "", primaryGenre: "", languages: [] },
      marketObservations: [],
    });
    const coverage = blocks[0]?.marketVisuals ?? [];
    expect(coverage.length).toBeGreaterThan(0);
    expect(coverage.every(item => item.kind === "RESEARCH_COVERAGE" && item.sourceUrl?.startsWith("https://"))).toBe(true);
    expect(coverage.some(item => ["North America", "United Kingdom", "South Africa", "Nigeria", "Jamaica"].includes(item.territory))).toBe(true);
    expect(blocks[0]?.value).toMatch(/No track-specific genre- or language-led scene-fit hypothesis is established/i);
    expect(blocks[0]?.value).not.toMatch(/predicted cultural fit|observed audience locations|demand ranking/i);
    expect(blocks[0]?.value).not.toMatch(/momentum|breakout|audience size|weak demand/i);
  });

  it("keeps broad Pop context unranked when no curated genre or artist-scene match exists", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, genre: "Pop", artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {}, language: "", languages: [] },
      assessment: { ...(fullAudioFixture as any).assessment, artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {} },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["K-pop"], languages: [] },
      marketObservations: [],
    });
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT")).toBe(false);
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "RESEARCH_COVERAGE" && item.sourceUrl?.startsWith("https://"))).toBe(true);
    expect(blocks[0]?.value).toMatch(/No track-specific genre- or language-led scene-fit hypothesis is established|No attributable territory or audience-performance telemetry was supplied/);
    expect(blocks[0]?.value).not.toMatch(/observed listeners|current demand confirmed|ranked market/i);
  });

  it("does not turn model-generated artist identity into regional market evidence", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false, genre: "Pop", language: "", languages: [],
        artistProfile: {}, artistDevelopmentContext: {}, artistMarketContext: {}, artistMarketPositioning: {},
        externalResearch: { status: "unavailable", items: [], limitations: [] },
      },
      assessment: {
        ...(fullAudioFixture as any).assessment,
        artistProfile: { nationality: "Nigerian", countryOfOrigin: "Nigeria" },
        artistDevelopmentContext: { nationality: "Nigerian", language: "Yoruba", careerStage: "emerging" },
        artistMarketPositioning: { country: "Nigeria", language: "Yoruba" },
        artistMarketContext: { artistIdentity: "Nigerian", languages: ["Yoruba"] },
      },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: [], languages: [] },
      marketObservations: [],
    });
    expect(blocks[0]?.marketVisuals?.some(item =>
      item.kind === "PREDICTED_CULTURAL_FIT" && /Nigeria|West Africa/i.test(item.territory)
    )).toBe(false);
    expect(blocks[0]?.marketVisuals?.some(item =>
      item.basis?.some(value => /artist identity supplied|language supplied/i.test(value))
    )).toBe(false);
    expect(blocks[1]?.value).not.toMatch(/Nigerian|Yoruba|career stage emerging/i);
  });

  it("uses Afro-soul genre alone to propose a source-backed scene hypothesis, not audience demand", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, genre: "Afro Soul", artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {}, language: "", languages: [] },
      assessment: { ...(fullAudioFixture as any).assessment, artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {} },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: [], languages: [] },
      marketObservations: [],
    });
    const markers = blocks[0]?.marketVisuals ?? [];
    expect(markers.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && item.basis?.some(value => /genre/i.test(value)))).toBe(true);
    expect(markers.some(item => item.kind === "RESEARCH_COVERAGE" && item.sourceUrl?.startsWith("https://"))).toBe(true);
    expect(blocks[0]?.value).toMatch(/not a demand ranking|audience reach, growth and territory performance are not inferred/i);
    expect(blocks[0]?.value).not.toMatch(/observed listeners|current demand confirmed|ranked market/i);
  });

  it("uses supplied language context to add cultural-fit regions even when genre is absent", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, artist: "Unspecified Artist", genre: "", language: "Yoruba" },
      sonicDna: {
        ...(fullAudioFixture as any).sonicDna,
        genreContext: [], genre: "", primaryGenre: "", genreTags: [], subgenres: [],
        languages: [], lyricLanguage: "",
      },
      marketObservations: [],
    });
    expect(blocks[0]?.marketVisuals?.some(item => /West Africa|Nigeria/i.test(item.territory))).toBe(true);
    expect(blocks[0]?.value).toMatch(/language/i);
    expect(blocks[1]?.value).toMatch(/REGIONAL RESEARCH LEADS: West Africa \/ Language-led context; match basis: language supplied: yoruba/i);
  });

  it("uses supplied artist cultural background as an artist-origin research context", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false,
        artist: "Artist with an uninformative stage name",
        genre: "",
        artistDevelopmentContext: { nationality: "Nigerian", culturalBackground: "Nigerian" },
      },
      sonicDna: {
        ...(fullAudioFixture as any).sonicDna,
        genreContext: [], genre: "", primaryGenre: "", genreTags: [], subgenres: [], languages: [],
      },
      marketObservations: [],
    });
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "RESEARCH_COVERAGE" && /Nigeria|West Africa/i.test(item.territory))).toBe(true);
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && /Nigeria|West Africa/i.test(item.territory))).toBe(false);
    expect(blocks[0]?.value).toMatch(/Artist-context markers are research anchors only/i);
    expect(blocks[1]?.value).toMatch(/Nigeria \/ Artist-context research anchor; match basis: artist identity supplied: nigerian/i);
  });

  it("uses supplied artist identity without inferring language from audio or overriding genre", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false,
        genre: "Pop",
        artistDevelopmentContext: { nationality: "Nigerian" },
        artistMarketContext: {}, artistProfile: {}, language: "", languages: [],
      },
      assessment: { ...(fullAudioFixture as any).assessment, artistMarketContext: {}, artistProfile: {}, artistDevelopmentContext: {} },
      sonicDna: {
        ...(fullAudioFixture as any).sonicDna,
        genreContext: ["K-pop"], languages: [], lyricLanguage: "",
      },
      marketObservations: [],
    });
    const originMarkers = blocks[0]?.marketVisuals?.filter(item => item.kind === "RESEARCH_COVERAGE") ?? [];
    expect(originMarkers.some(item => /Nigeria|West Africa/i.test(item.territory))).toBe(true);
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && /Nigeria|West Africa/i.test(item.territory))).toBe(false);
    expect(blocks[1]?.value).toMatch(/REGIONAL RESEARCH LEADS: West Africa \/ Artist-context research anchor; match basis: artist identity supplied: nigerian/i);
    expect(blocks[0]?.marketVisuals?.find(item => /Nigeria/i.test(item.territory))?.basis?.some(item => /artist identity supplied: nigerian/i.test(item))).toBe(true);
    expect(blocks[0]?.value).toMatch(/Artist-context markers are research anchors only/i);
  });

  it("uses a sourced artist profile as origin context without mislabelling it as regional fit or audience demand", () => {
    const blocks = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-23T12:00:00.000Z",
      evidence: {
        fixture: false,
        artist: "Michael Jackson",
        title: "Human Nature",
        genre: "Pop",
        externalResearch: {
          status: "partial",
          items: [{
            source: "wikipedia",
            sourceName: "Wikipedia",
            sourceUrl: "https://en.wikipedia.org/wiki/Michael_Jackson",
            title: "Michael Jackson",
            summary: "Michael Jackson was an American singer, songwriter and dancer.",
            sourceQuality: "secondary",
            confidence: 0.62,
            use: "context_only",
            researchScope: "artist_context",
          }],
        },
      },
      sonicDna: { genreClassification: { primaryGenre: "Pop" } },
      assessment: {},
      marketObservations: [],
    });
    const block = blocks.find(item => item.label === "REGIONAL MARKET MAP")!;
    const recommendations = blocks.find(item => item.label === "A&R RECOMMENDATIONS")!;

    const originMarker = block.marketVisuals?.find(item => item.territory === "United States");
    expect(originMarker?.kind).toBe("RESEARCH_COVERAGE");
    expect(originMarker?.basis?.join(" ")).toMatch(/Artist-context research anchor|artist identity supplied: american/i);
    expect(originMarker?.basis?.join(" ")).toContain("https://en.wikipedia.org/wiki/Michael_Jackson");
    expect(originMarker?.basis?.join(" ")).toMatch(/Artist-profile source quality: secondary/i);
    expect(block.marketVisuals?.some(item => item.territory === "United States" && item.kind === "PREDICTED_CULTURAL_FIT")).toBe(false);
    expect(block.value).toMatch(/Artist-context markers are research anchors only/i);
    expect(block.value).toMatch(/audience reach, growth and territory performance are not inferred/i);
    expect(recommendations.value).toMatch(/ARTIST-CONTEXT RESEARCH ANCHORS/i);
    expect(recommendations.value).not.toMatch(/REGIONAL SCENE-FIT HYPOTHESES:.*Kenya/i);
    expect(recommendations.value).not.toMatch(/proposed genre\/scene research leads.*Kenya/i);
  });

  it("creates a source-backed artist-context marker when no curated country profile exists", () => {
    const blocks = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-23T12:00:00.000Z",
      evidence: {
        fixture: false,
        artist: "Test Artist",
        title: "Test Recording",
        genre: "Pop",
        externalResearch: {
          status: "partial",
          items: [{
            source: "wikipedia",
            sourceName: "Wikipedia",
            sourceUrl: "https://en.wikipedia.org/wiki/Test_Artist",
            title: "Test Artist",
            summary: "Test Artist is a Kenyan singer-songwriter.",
            sourceQuality: "secondary",
            confidence: 0.62,
            use: "context_only",
            researchScope: "artist_context",
          }],
        },
      },
      sonicDna: { genreClassification: { primaryGenre: "Pop" } },
      assessment: {},
      marketObservations: [],
    });
    const block = blocks.find(item => item.label === "REGIONAL MARKET MAP")!;
    const recommendations = blocks.find(item => item.label === "A&R RECOMMENDATIONS")!;

    const marker = block.marketVisuals?.find(item => item.territory === "Kenya");
    expect(marker?.kind).toBe("RESEARCH_COVERAGE");
    expect(marker?.sourceUrl).toBe("https://en.wikipedia.org/wiki/Test_Artist");
    expect(marker?.basis?.join(" ")).toMatch(/artist identity from artist profile source: kenyan/i);
    expect(block.value).toMatch(/Artist-context markers are research anchors only/i);
    expect(block.value).toMatch(/audience reach, growth and territory performance are not inferred/i);
  });

  it("recognizes language and artist identity supplied through explicit profile fields", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false,
        genre: "",
        language: "Yoruba",
        artistProfile: { country: "Nigeria", identity: "Nigerian" },
      },
      sonicDna: {
        ...(fullAudioFixture as any).sonicDna,
        genreContext: [], genre: "", primaryGenre: "", genreTags: [], subgenres: [],
        languages: [], lyricLanguage: "",
      },
      marketObservations: [],
    });
    expect(blocks[0]?.marketVisuals?.some(item => /West Africa|Nigeria/i.test(item.territory))).toBe(true);
    expect(blocks[0]?.marketVisuals?.some(item => item.basis?.some(basis => /language \+ artist identity supplied: yoruba/i.test(basis)))).toBe(true);
    expect(blocks[1]?.value).toMatch(/REGIONAL RESEARCH LEADS: West Africa \/ Language and artist-origin context; match basis: language \+ artist identity supplied: yoruba/i);
  });

  it("keeps genre-led Amapiano scene hypotheses distinct from observed audience activity", () => {
    const blocks = buildPredictiveOutlookBlocks({
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, genre: "", artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {}, language: "", languages: [] },
      assessment: { ...(fullAudioFixture as any).assessment, artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {} },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreContext: ["Amapiano"] },
      marketObservations: [],
    });
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && item.basis?.some(value => /genre/i.test(value)))).toBe(true);
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "RESEARCH_COVERAGE" && item.sourceUrl?.startsWith("https://"))).toBe(true);
    expect(blocks[0]?.value).toMatch(/not a demand ranking|audience reach, growth and territory performance are not inferred/i);
    expect(blocks[0]?.value).not.toMatch(/observed listeners|current demand confirmed/i);
    expect(blocks[1]?.value).toMatch(/REGIONAL RESEARCH LEADS/);
  });

  it("shows only source-backed cultural-fit markers for Pop when artist identity and language match", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = { ...input.evidence, fixture: false, genre: "Pop", artist: "Michael Jackson", title: "Human Nature", language: "English", artistDevelopmentContext: undefined, artistProfile: undefined, artistMarketContext: undefined };
    input.assessment = { ...input.assessment, artistDevelopmentContext: undefined, artistProfile: undefined, artistMarketContext: undefined };
    input.sonicDna = { ...input.sonicDna, genreContext: ["K-pop"], languages: [] };
    const blocks = buildPredictiveOutlookBlocks(input);
    const predictedTerritories = blocks[0]?.marketVisuals?.filter(item => item.kind === "PREDICTED_CULTURAL_FIT").map(item => item.territory) ?? [];
    expect(predictedTerritories).not.toContain("South Korea");
    expect(blocks[0]?.value).toMatch(/audience reach, growth and territory performance are not inferred/i);
    expect(blocks[1]?.value).toContain("Pop");
  });

  it("uses reconciled Pop rather than conflicting K-pop free-form context", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = { ...input.evidence, fixture: false, artist: "Michael Jackson", title: "Human Nature", genre: "Pop", artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {}, language: "", languages: [] };
    input.assessment = { ...input.assessment, artistMarketContext: {}, artistDevelopmentContext: {}, artistProfile: {} };
    input.sonicDna = { ...input.sonicDna, genreContext: ["K-pop"], languages: ["English"] };
    const blocks = buildPredictiveOutlookBlocks(input);
    expect(blocks[0]?.marketVisuals?.some(item => item.kind === "PREDICTED_CULTURAL_FIT" && /South Korea/i.test(item.territory))).toBe(false);
    expect(blocks[1]?.value).toContain("Pop");
    expect(blocks[1]?.value).not.toContain("K-pop");
  });

  it("keeps Page 4 to the regional map and detailed recommendations when telemetry panels have no data", () => {
    const blocks = buildPredictiveOutlookBlocks(fullAudioFixture as any);
    expect(blocks.map(block => block.label)).toEqual(["REGIONAL MARKET MAP", "A&R RECOMMENDATIONS"]);
    expect(blocks[0]?.value).toMatch(/No track-specific regional observations or qualified cultural-context matches are available/i);
    expect(blocks[0]?.value).not.toMatch(/SONIC IDENTITY|POCKET ALIGNMENT|MARKET TELEMETRY|BREAKOUT|OPPORTUNITY OUTLOOK|A&R DECISION CONTEXT/i);
     expect(blocks[1]?.value).toContain("PLAYLIST STRATEGY: No named playlist target is supported");
  });

  it("withholds A&R workstreams when no track-specific recommendations were supplied", () => {
    const blocks = buildPredictiveOutlookBlocks(fullAudioFixture as any);
    const recommendations = blocks[1]?.value ?? "";
    expect(recommendations).toContain("PLAYLIST");
    expect(recommendations).toContain("PLAYLIST STRATEGY: No named playlist target is supported");
    expect(recommendations).toContain("VISUAL");
    expect(recommendations).toContain("RIGHTS");
    expect(recommendations).toContain("ROLL-OUT");
    expect(recommendations).not.toMatch(/breakout probability:\s*\d|guaranteed placement|confirmed audience/i);
  });

  it("keeps track-specific A&R recommendations actionable without market telemetry", () => {
    const input = {
      ...(fullAudioFixture as any),
      evidence: { ...(fullAudioFixture as any).evidence, fixture: false, genre: "Alternative R&B", releaseDate: "" },
      sonicDna: { ...(fullAudioFixture as any).sonicDna, genreClassification: { primaryGenre: "Alternative R&B" } },
      assessment: {
        ...(fullAudioFixture as any).assessment,
        creativeIdentity: "A restrained, nocturnal vocal-led recording with a gradual emotional build.",
        strengths: ["The restrained opening leaves clear space for the lead vocal and establishes an intimate first impression."],
        risks: ["The central refrain needs a human memorability check before it becomes the lead campaign excerpt."],
        promotionPlan: {
          playlistCategories: ["Alternative R&B discovery"],
          pitchingAngles: ["Lead with the contrast between the intimate opening and the wider refrain."],
          contentIdeas: ["Create a performance-led excerpt that preserves the opening-to-refrain contrast."],
        },
      },
      marketObservations: [],
    };
    const blocks = buildPredictiveOutlookBlocks(input);
    const recommendations = blocks.find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("restrained, nocturnal vocal-led recording");
    expect(recommendations).toContain("restrained opening leaves clear space");
    expect(recommendations).toContain("central refrain needs a human memorability check");
    expect(recommendations).toContain("PLAYLIST STRATEGY: No named playlist target is supported");
    expect(recommendations).toContain("PITCH ANGLE: External pitching remains on hold");
    expect(recommendations).toContain("CONTENT CONCEPTS: No visual concept is approved");
    expect(recommendations).toContain("ROLL-OUT: Keep activation on hold");
    expect(recommendations).toContain("COMMERCIAL EVIDENCE BOUNDARY");
    expect(recommendations).toContain("RIGHTS / DELIVERY: Confirm master and composition ownership");
    expect(recommendations).toMatch(/COMMERCIAL EVIDENCE BOUNDARY:.*No attributable commercial-performance, audience or territory telemetry was supplied/i);
    expect(recommendations).not.toMatch(/confirmed audience demand|guaranteed placement|breakout probability/i);
  });

  it("derives recording-grounded creative actions when market telemetry and A&R prose are absent", () => {
    const input = {
      generatedAt: "2026-12-14T10:00:00.000Z",
      evidence: { fixture: false, genre: "Alternative R&B", releaseDate: "" },
      sonicDna: {
        provenance: "uploaded_audio_master",
        durationSeconds: 180,
        bpm: 92,
        spectralCentroidHz: 2100,
        energyOverTime: [
          { timeSeconds: 12, value: -18 }, { timeSeconds: 24, value: -17 },
          { timeSeconds: 48, value: -16 }, { timeSeconds: 60, value: -15 },
          { timeSeconds: 84, value: -13 }, { timeSeconds: 96, value: -12 },
          { timeSeconds: 120, value: -12 }, { timeSeconds: 144, value: -11 },
        ],
        vocalArrangementAnalysis: {
          arrangementAnalysis: {
            sections: [
              { label: "Intro", startSeconds: 0, endSeconds: 18, confidence: 0.86, provenance: "MACHINE_INFERRED" },
              { label: "Verse 1", startSeconds: 18, endSeconds: 54, confidence: 0.81, provenance: "MACHINE_INFERRED" },
              { label: "Chorus 1", startSeconds: 54, endSeconds: 90, confidence: 0.79, provenance: "MACHINE_INFERRED" },
              { label: "Verse 2", startSeconds: 90, endSeconds: 126, confidence: 0.77, provenance: "MACHINE_INFERRED" },
              { label: "Chorus 2", startSeconds: 126, endSeconds: 162, confidence: 0.8, provenance: "MACHINE_INFERRED" },
              { label: "Outro", startSeconds: 162, endSeconds: 180, confidence: 0.83, provenance: "MACHINE_INFERRED" },
            ],
          },
        },
      },
      vocalAndSectionPageData: {
        arrangementAnalysis: {
          sections: [
            { label: "Section 1", startSeconds: 0, endSeconds: 18 },
            { label: "Verse 1", startSeconds: 18, endSeconds: 54 },
            { label: "Chorus 1", startSeconds: 54, endSeconds: 90 },
            { label: "Section 6", startSeconds: 162, endSeconds: 180 },
          ],
        },
      },
      assessment: {},
      marketObservations: [],
    };
    const recommendations = buildPredictiveOutlookBlocks(input)
      .find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("RECORDING-LED CREATIVE OPPORTUNITY:");
    expect(recommendations).toContain("canonical section and transition map on page 3");
    expect(recommendations).not.toMatch(/Intro\\s+00:00|Verse 1\\s+00:18|Chorus 1\\s+00:54|Outro\\s+02:42|Verse-to-Chorus|first mapped (?:Verse|Chorus)/i);
    expect(recommendations).toMatch(/musical role labels remain unassigned|role labels are withheld|human listening review/i);
    expect(recommendations).toContain("PLAYLIST STRATEGY:");
    expect(recommendations).toContain("CONTENT CONCEPTS: No visual concept is approved");
    expect(recommendations).not.toMatch(/confirmed hook|a memorable melody is established|proven audience demand|demonstrated playlist traction/i);
  });

  it("supplies non-empty evidence-aware Page 4 blocks when an upstream adapter omits them", async () => {
    const { ensurePredictiveOutlookBlocks } = await import("../src/reports/v2/predictive-outlook.js");
    const blocks = ensurePredictiveOutlookBlocks([]);
    expect(blocks.map(block => block.label)).toEqual(["REGIONAL MARKET MAP", "A&R RECOMMENDATIONS"]);
    expect(blocks[0]?.value).toMatch(/No regional evidence is available/);
    expect(blocks[1]?.value).toMatch(/Complete recording identity, human listening review and an approved artist brief/);
    expect(blocks[1]?.provenance).toBe("RESEARCH ACTION REQUIRED");
  });


  it("does not print anonymous Section N labels as meaningful song-form roles", () => {
    const input = {
      generatedAt: "2026-12-14T10:00:00.000Z",
      evidence: { fixture: false, genre: "Afro Soul" },
      sonicDna: {
        provenance: "uploaded_audio_master",
        durationSeconds: 90,
        vocalArrangementAnalysis: { arrangementAnalysis: { sections: [
          { label: "Section 1", startSeconds: 0, endSeconds: 12, provenance: "MACHINE_INFERRED" },
          { label: "Section 2", startSeconds: 12, endSeconds: 28, provenance: "MACHINE_INFERRED" },
          { label: "Section 3", startSeconds: 28, endSeconds: 48, provenance: "MACHINE_INFERRED" },
          { label: "Section 4", startSeconds: 48, endSeconds: 70, provenance: "MACHINE_INFERRED" },
          { label: "Section 5", startSeconds: 70, endSeconds: 90, provenance: "MACHINE_INFERRED" },
        ] } },
      },
      assessment: {},
      marketObservations: [],
    };
    const recommendations = buildPredictiveOutlookBlocks(input)
      .find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("5 sections across 4 measured transitions");
    expect(recommendations).toContain("00:12");
    expect(recommendations).not.toMatch(/Section [1-5] 00:/);
    expect(recommendations).toMatch(/song-form roles are not established|roles remain unclassified/i);
  });

  it("keeps partner readiness criteria grammatical when source criteria already use imperative verbs", () => {
    const input = {
      ...(fullAudioFixture as any),
      evidence: {
        ...(fullAudioFixture as any).evidence,
        fixture: false,
        artistMarketContext: {
          positioningStatement: "A performance-led independent vocalist developing a focused contemporary soul repertoire.",
          audienceSegments: ["Listeners of contemporary soul and live vocal performance"],
          goals: ["Build a credible live-performance profile"],
        },
        currentCampaignBrief: {
          objective: "Prepare an artist-approved partner introduction after repertoire and rights review.",
          targetAudience: "Independent soul labels and live-music partners",
          resources: "A&R lead, approved bio and live-performance footage",
        },
      },
      assessment: {
        ...(fullAudioFixture as any).assessment,
        labelPartnerFit: { criteriaToDemonstrate: [
          "Provide complete and source-backed metadata documentation.",
          "Show clear ownership rights and unencumbered master recordings.",
        ] },
      },
    };
    const recommendations = buildPredictiveOutlookBlocks(input)
      .find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("PARTNER READINESS CRITERIA:");
    expect(recommendations).toContain("Provide complete and source-backed metadata documentation.");
    expect(recommendations).not.toMatch(/Demonstrate Provide|Demonstrate Show/);
  });

  it("uses the same page-level canonical arrangement projection as Page 3 when nested persisted maps conflict", () => {
    const blocks = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-19T04:00:00.000Z",
      evidence: { fixture: false },
      sonicDna: {
        provenance: "uploaded_audio_master",
        durationSeconds: 180,
        vocalArrangementAnalysis: { arrangementAnalysis: { sections: [
          { label: "Verse 1", startSeconds: 10, endSeconds: 35, provenance: "MACHINE_INFERRED" },
          { label: "Chorus 1", startSeconds: 35, endSeconds: 65, provenance: "MACHINE_INFERRED" },
          { label: "Verse 4", startSeconds: 65, endSeconds: 95, provenance: "MACHINE_INFERRED" },
        ] } },
      },
      vocalAndSectionPageData: { arrangementAnalysis: {
        sections: [
          { label: "Section 1", startSeconds: 12, endSeconds: 38, provenance: "MACHINE_INFERRED" },
          { label: "Section 2", startSeconds: 38, endSeconds: 70, provenance: "MACHINE_INFERRED" },
          { label: "Section 3", startSeconds: 70, endSeconds: 100, provenance: "MACHINE_INFERRED" },
        ],
        transitions: [
          { timestampSeconds: 38, fromLabel: "Section 1", toLabel: "Section 2" },
        ],
      } },
      assessment: {},
      marketObservations: [],
    });
    const recommendations = blocks.find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";
    expect(recommendations).toContain("canonical section and transition map on page 3");
    expect(recommendations).not.toContain("Verse 4");
    expect(recommendations).toContain("00:38");
    expect(recommendations).toContain("00:38 (Section 1 → Section 2)");
  });

  it("rebuilds missing Page 4 blocks from the current report input instead of discarding track evidence", async () => {
    const { ensurePredictiveOutlookBlocks } = await import("../src/reports/v2/predictive-outlook.js");
    const input = {
      generatedAt: "2026-12-14T10:00:00.000Z",
      evidence: { fixture: false, genre: "Alternative R&B" },
      sonicDna: {
        provenance: "uploaded_audio_master",
        durationSeconds: 120,
        vocalArrangementAnalysis: { arrangementAnalysis: { sections: [
          { label: "Verse 1", startSeconds: 12, endSeconds: 42, provenance: "MACHINE_INFERRED" },
          { label: "Chorus 1", startSeconds: 42, endSeconds: 72, provenance: "MACHINE_INFERRED" },
        ] } },
      },
      assessment: {},
      marketObservations: [],
    };
    const blocks = ensurePredictiveOutlookBlocks([], input);
    expect(blocks[1]?.value).toContain("RECORDING-LED CREATIVE OPPORTUNITY:");
    expect(blocks[1]?.value).toContain("canonical section and transition map on page 3");
    expect(blocks[1]?.value).not.toMatch(/Verse 1\\s+00:42|Chorus 1\\s+01:10/i);
    expect(blocks[1]?.provenance).not.toMatch(/safe fallback/i);
  });

  it("preserves the six-page Sample and eleven-page Full report allocation", async () => {
    expect(buildReportSectionTitles(fullAudioFixture as any, "full")).toContain("A&R positioning and regional market");
    expect(buildReportSectionTitles(fullAudioFixture as any, "full")).not.toContain("Song structure and creative analysis");
    expect(buildReportSectionTitles(fullAudioFixture as any, "full")).not.toContain("Predictive A&R & Regional Micro-Trend Outlook");
    const sample = await PDFDocument.load(await generateAuditReportV2(fullAudioFixture as any, "sample"));
    const full = await PDFDocument.load(await generateAuditReportV2(fullAudioFixture as any, "full"));
    expect(sample.getPageCount()).toBe(6);
    expect(full.getPageCount()).toBe(11);
  });
});


describe("per-audit external research cache isolation", () => {
  it("reuses artist context only when the cached genre cue matches the current audit", () => {
    expect(externalResearchCacheMatchesGenre("Afrobeats", "Afrobeats")).toBe(true);
    expect(externalResearchCacheMatchesGenre("Afrobeats", "Amapiano")).toBe(false);
    expect(externalResearchCacheMatchesGenre(undefined, "Amapiano")).toBe(false);
    expect(externalResearchCacheMatchesGenre(undefined, undefined)).toBe(true);
  });
});

describe("regional research source attribution", () => {
  it("uses a source specifically about Senegalese Mbalax rather than a Ghanaian highlife reference", () => {
    const mbalax = CURATED_REGIONAL_CONTEXT_REFERENCES.find(reference => reference.id === "senegal-mbalax");
    expect(mbalax?.sourceTitle).toMatch(/Mbalax.*Popular Music in Senegal/i);
    expect(mbalax?.sourceUrl).toBe("https://revistas.usp.br/sankofa/en/article/view/119064");
  });

  it("does not reuse unrelated regional sources or turn broad Pop into a North American market hypothesis", () => {
    const reference = (id: string) => CURATED_REGIONAL_CONTEXT_REFERENCES.find(item => item.id === id);
    expect(reference("central-africa-soukous-rumba")).toMatchObject({
      matchTerms: ["congolese rumba", "rumba congolaise"],
      genreLane: "Congolese Rumba",
      sourceUrl: "https://ich.unesco.org/en/RL/congolese-rumba-01711",
    });
    expect(reference("nigeria-juju-apala")?.sourceUrl).toBe("https://doi.org/10.1080/18125980.2018.1554980");
    expect(reference("nigeria-afrobeats")?.sourceUrl).toBe("https://doi.org/10.1080/07494467.2020.1753475");
    expect(reference("cameroon-makossa-bikutsi")?.sourceUrl).toBe("https://doi.org/10.1093/afraf/adi007");
    expect(reference("north-africa-rai")?.sourceUrl).toBe("https://ich.unesco.org/en/RL/rai-popular-folk-song-of-algeria-01894");
    expect(reference("north-africa-rai")?.context).toMatch(/Algeria-specific/i);
    expect(reference("zimbabwe-chimurenga")?.sourceUrl).toBe("https://iupress.org/9780253018038/african-music-power-and-being-in-colonial-zimbabwe/");
    expect(reference("cote-divoire-zouglou-coupe-decale")?.sourceUrl).toContain("journals.codesria.org");
    expect(reference("north-america-mainstream-pop-lineage")).toBeUndefined();
  });
});

describe("regional atlas evidence legend", () => {
  it("does not let broad research coverage hide source-backed hypotheses or observed activity", () => {
    expect(regionalAtlasSubtitle({ coverage: 8, proposed: 1, observed: 0 }))
      .toMatch(/SOURCE-BACKED TEST-MARKET HYPOTHESES.*GLOBAL RESEARCH COVERAGE.*NOT OBSERVED AUDIENCE ACTIVITY/i);
    expect(regionalAtlasSubtitle({ coverage: 8, proposed: 0, observed: 0 }))
      .toMatch(/NO TRACK-SPECIFIC TARGET MARKETS ESTABLISHED.*GLOBAL RESEARCH COVERAGE ONLY/i);
    expect(regionalAtlasSubtitle({ coverage: 0, proposed: 0, observed: 2 }))
      .toMatch(/OBSERVED MARKET RECORDS/i);
    expect(regionalAtlasSubtitle({ coverage: 2, proposed: 1, observed: 2 }))
      .toMatch(/SOURCE-BACKED TEST-MARKET HYPOTHESES.*OBSERVED ACTIVITY SHOWN SEPARATELY.*RESEARCH COVERAGE/i);
  });
});

describe("orthographic globe atlas projection", () => {
  it("centres the shaded globe and clips markets on the far hemisphere", () => {
    expect(projectAtlasCoordinate(-30, 0)).toEqual([0.5, 0.5]);
    const [lagosX, lagosY] = projectAtlasCoordinate(3.3792, 6.5244);
    expect(lagosX).toBeGreaterThan(0.35);
    expect(lagosX).toBeGreaterThan(0.5);
    expect(lagosX).toBeLessThan(0.85);
    expect(lagosY).toBeGreaterThan(0.35);
    expect(lagosY).toBeLessThan(0.5);
    const london = projectAtlasCoordinate(-0.1276, 51.5072);
    expect(london.every(Number.isFinite)).toBe(true);
    const tokyo = projectAtlasCoordinate(139.6917, 35.6895);
    expect(tokyo.every(Number.isNaN)).toBe(true);
    expect(() => projectAtlasCoordinate(181, 0)).toThrow(RangeError);
  });
});
