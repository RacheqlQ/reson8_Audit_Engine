import { describe, expect, it } from "vitest";
import { analyzeEnergyFirstArrangement, attachPerturbationDiagnostic, hasIndependentPhraseBoundaryEvidence, hasIndependentChorusRoleEvidence, hasIndependentVerseRoleEvidence, loadReferenceArrangementCorpus, matchReferenceArrangements, referenceBoundaryAffinity, mergeAdjacentSameRoleFragments } from "../src/audio/energy-arrangement-analysis.js";
import type { AnalysisWindow } from "../src/audio/vocal-arrangement-analysis.js";
import type { CanonicalSectionRole } from "../src/audio/energy-arrangement-analysis.js";

function windowsForTrack(durationSeconds: number, energyByBlock: number[], blockSeconds = 12): AnalysisWindow[] {
  const output: AnalysisWindow[] = [];
  for (let start = 0; start < durationSeconds; start += 0.5) {
    const block = Math.min(energyByBlock.length - 1, Math.floor(start / blockSeconds));
    const pitch = block % 6;
    output.push({
      startSeconds: start, endSeconds: Math.min(durationSeconds, start + 0.5),
      rmsDbfs: energyByBlock[block]!, lowBandRatio: 0.12 + (block % 2) * 0.22,
      midBandRatio: 0.25, harmonicity: 0.5, spectralFlux: start % blockSeconds < 0.5 ? 0.8 : 0.01,
      spectralCentroidHz: 900 + pitch * 250,
      chroma: Array.from({ length: 12 }, (_, index) => index === pitch ? 1 : 0),
      mfcc: Array.from({ length: 13 }, (_, index) => index === pitch ? 8 : 0),
      spectralContrast: Array.from({ length: 6 }, (_, index) => index === pitch % 6 ? 12 : 1),
      vocalActivity: block % 2 === 1,
    });
  }
  return output;
}

describe("energy-first arrangement analysis", () => {
  it("retains boundaries supported by any independent measured transition cue", () => {
    expect(hasIndependentPhraseBoundaryEvidence(0.12, 0.2, 0.02)).toBe(true);
    expect(hasIndependentPhraseBoundaryEvidence(0.02, 1.4, 0.02)).toBe(true);
    expect(hasIndependentPhraseBoundaryEvidence(0.02, 0.2, 0.2)).toBe(true);
    expect(hasIndependentPhraseBoundaryEvidence(0.04, 0.6, 0.05)).toBe(false);
  });
  it("does not call a repeated lower-energy passage a Verse without an independently supported Chorus", () => {
    const repeatedVerseCandidate = {
      repeated: true, vocalCoverage: 0.48, relativeEnergy: 0.42,
      boundaryNovelty: 0.51, independentlySupportedChorusPresent: false,
    };
    expect(hasIndependentVerseRoleEvidence(repeatedVerseCandidate)).toBe(false);
    expect(hasIndependentVerseRoleEvidence({
      ...repeatedVerseCandidate, independentlySupportedChorusPresent: true,
    })).toBe(true);
    expect(hasIndependentChorusRoleEvidence({
      repeated: true, vocalCoverage: 0.48, relativeEnergy: 0.81,
      vocalCoverageLift: 0.16, boundaryNovelty: 0.52,
    })).toBe(true);
  });
  it("consolidates compatible neutral section fragments but preserves strong measured transitions", () => {
    const fragment = {
      role: "Section", cluster: 1, vector: [1, 0], meanDb: -18, slope: 0,
      lowBand: 0.2, flux: 0.1, vocal: 0.3, relativeEnergy: 0.5,
      confidence: 0.25, boundaryNovelty: 0.2,
    };
    const merged = mergeAdjacentSameRoleFragments([
      { ...fragment, start: 0, end: 8 },
      { ...fragment, start: 8, end: 16 },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ start: 0, end: 16, role: "Section" });

    const strongTransition = mergeAdjacentSameRoleFragments([
      { ...fragment, start: 0, end: 8 },
      { ...fragment, start: 8, end: 16, boundaryNovelty: 0.96 },
    ]);
    expect(strongTransition).toHaveLength(2);
  });

  it("supports genre-neutral canonical and human-reviewed local song-form roles", () => {
    const roles: CanonicalSectionRole[] = [
      "Intro", "Verse", "Chorus", "Refrain", "Pre-Chorus", "Post-Chorus",
      "Hook", "Instrumental", "Breakdown", "Build-up", "Drop", "Interlude",
      "Solo", "Bridge", "Outro", "Repeated Motif", "Evolving Passage",
      "Through-composed", "Unclassified", "Section",
    ];
    expect(roles).toHaveLength(20);
  });

  it("loads and validates all ten source-documented JSON reference manifests", () => {
    const corpus = loadReferenceArrangementCorpus();
    expect(corpus).toHaveLength(10);
    expect(new Set(corpus.map(item => item.id)).size).toBe(10);
    for (const manifest of corpus) {
      expect(manifest.sections.length).toBeGreaterThan(0);
      expect(manifest.sections.every(section =>
        section.startRatio >= 0 && section.endRatio <= 1 && section.endRatio > section.startRatio &&
        section.relativeEnergy >= 0 && section.relativeEnergy <= 1 &&
        Number.isFinite(section.energySlope) && section.recurrenceGroup.length > 0
      )).toBe(true);
      expect(manifest.sourceEvidence.length).toBeGreaterThan(0);
    }
  });

  it("keeps reference arrangements evaluation-only and never lets them change detected section roles", () => {
    const windows = windowsForTrack(72, [-27, -19, -10, -19, -10, -26]);
    const withoutReferences = analyzeEnergyFirstArrangement(windows, 72, [], "unmatched genre");
    const withReferences = analyzeEnergyFirstArrangement(windows, 72, loadReferenceArrangementCorpus(), "Pop");
    expect(withReferences.sections.map(section => [section.role, section.startSeconds, section.endSeconds]))
      .toEqual(withoutReferences.sections.map(section => [section.role, section.startSeconds, section.endSeconds]));
    expect(withReferences.referenceKnowledge).toMatchObject({
      salamiPolicy: "VALIDATION_ONLY",
      salamiAppliedToSectionRoles: false,
      roleLabelsInfluenced: false,
      boundariesInfluenced: false,
    });
  });

  it("matches each of the ten references by genre without falling back to unrelated priors", () => {
    const corpus = loadReferenceArrangementCorpus();
    expect(matchReferenceArrangements(corpus)).toHaveLength(10);
    for (const manifest of corpus) {
      expect(matchReferenceArrangements(corpus, manifest.genre).some(match => match.id === manifest.id)).toBe(true);
    }
    expect(matchReferenceArrangements(corpus, "unmatched experimental genre")).toEqual([]);
  });

  it("lets a genre-matched reference reinforce nearby measured boundaries without forcing exact timing", () => {
    const reference = loadReferenceArrangementCorpus().find(item => item.genre.toLowerCase().includes("pop"))!;
    const boundary = reference.sections.find(section => section.endRatio < 1)?.endRatio ?? 0.5;
    expect(referenceBoundaryAffinity(boundary, [reference])).toBe(1);
    expect(referenceBoundaryAffinity(boundary + 0.0175, [reference])).toBeCloseTo(0.5, 5);
    expect(referenceBoundaryAffinity(0.5, [])).toBe(0);
  });

  it("preserves distinct twelve-second repeated-loop boundaries", () => {
    const windows = windowsForTrack(48, [-24, -18, -24, -18], 12).map(window => {
      const pattern = Math.floor(window.startSeconds / 12) % 2;
      return {
        ...window,
        lowBandRatio: pattern === 0 ? .12 : .32,
        spectralCentroidHz: pattern === 0 ? 900 : 1500,
        chroma: Array.from({ length: 12 }, (_, index) => pattern === 0 ? Math.sin(index + 1) : Math.cos(index + 1)),
        mfcc: Array.from({ length: 13 }, (_, index) => pattern === 0 ? index : index * 1.5),
        spectralContrast: Array.from({ length: 6 }, (_, index) => pattern === 0 ? index : index + 1),
        vocalActivity: false,
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 48, []);
    expect(result.status).toBe("INFERRED_PROVISIONAL");
    expect(result.sections.length).toBeGreaterThanOrEqual(2);
    expect(result.sections.length).toBeLessThanOrEqual(4);
    expect(result.sections.every(section => section.durationSec >= 12)).toBe(true);
  });

  it("withholds Verse and Chorus labels for a repeated instrumental energy arc without vocal support", () => {
    const base = windowsForTrack(72, [-27, -19, -10, -19, -10, -26], 12);
    const windows = base.map(window => {
      const block = Math.floor(window.startSeconds / 12);
      const pattern = block === 1 || block === 3 ? 1 : block === 2 || block === 4 ? 2 : block;
      return {
        ...window,
        lowBandRatio: pattern === 1 ? .16 : pattern === 2 ? .28 : pattern === 3 ? .22 : .12,
        spectralCentroidHz: pattern === 1 ? 1050 : pattern === 2 ? 1750 : pattern === 3 ? 2350 : 800 + pattern * 100,
        chroma: Array.from({ length: 12 }, (_, index) => pattern === 1 ? Math.sin(index + 1) : pattern === 2 ? Math.cos(index + 1) : pattern === 3 ? (index === 4 ? 1 : 0) : .1 * index),
        mfcc: Array.from({ length: 13 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index * 1.7 : pattern === 3 ? (index === 1 ? 100 : 0) : index * .2),
        spectralContrast: Array.from({ length: 6 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index + 2 : pattern === 3 ? (index === 4 ? 12 : 0) : index * .2),
        vocalActivity: false,
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 72, []);
    const roles = result.sections.map(section => section.role);
    // Measured boundaries may remain useful even when the energy/recurrence
    // pattern cannot support a confident musical function. Role labels require
    // the specific recurrence/energy pattern described by the detector rules.
    expect(result.sections.every(section =>
      section.role === "Section" ? section.confidence === 0.25 && section.status === "ABSTAINED"
        : section.confidence >= 0.63 && section.status === "PROVISIONAL"
    )).toBe(true);
    expect(roles).not.toContain("Verse");
    expect(roles).not.toContain("Chorus");
    const labels = result.sections.map(section => section.displayLabel);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("withholds Verse labels for repeated vocal-led passages when no chorus contrast is independently supported", () => {
    const base = windowsForTrack(72, [-27, -19, -10, -19, -10, -26], 12);
    const windows = base.map(window => {
      const block = Math.floor(window.startSeconds / 12);
      const pattern = block === 1 || block === 3 ? 1 : block === 2 || block === 4 ? 2 : block;
      return {
        ...window,
        vocalActivity: true,
        lowBandRatio: pattern === 1 ? .16 : pattern === 2 ? .28 : .12,
        spectralCentroidHz: pattern === 1 ? 1050 : pattern === 2 ? 1750 : 800 + pattern * 100,
        chroma: Array.from({ length: 12 }, (_, index) => pattern === 1 ? Math.sin(index + 1) : pattern === 2 ? Math.cos(index + 1) : .1 * index),
        mfcc: Array.from({ length: 13 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index * 1.7 : index * .2),
        spectralContrast: Array.from({ length: 6 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index + 2 : index * .2),
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 72, []);
    expect(result.sections.some(section => section.role === "Verse")).toBe(false);
  });

  it("recognizes a rising pre-chorus only when it hands into a repeated higher-energy chorus", () => {
    const windows = windowsForTrack(84, [-27, -20, -18, -8, -20, -8, -26]).map(window => {
      const block = Math.floor(window.startSeconds / 12);
      const pattern = block === 1 || block === 4 ? 1 : block === 3 || block === 5 ? 2 : block === 2 ? 3 : block;
      const rmsDbfs = block === 2 ? -20 + ((window.startSeconds - 24) / 12) * 4 : window.rmsDbfs;
      return {
        ...window,
        rmsDbfs,
        lowBandRatio: pattern === 1 ? .16 : pattern === 2 ? .28 : pattern === 3 ? .22 : .12,
        spectralCentroidHz: pattern === 1 ? 1050 : pattern === 2 ? 1750 : pattern === 3 ? 2350 : 800 + pattern * 100,
        chroma: Array.from({ length: 12 }, (_, index) => pattern === 1 ? Math.sin(index + 1) : pattern === 2 ? Math.cos(index + 1) : pattern === 3 ? (index === 4 ? 1 : 0) : .1 * index),
        mfcc: Array.from({ length: 13 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index * 1.7 : pattern === 3 ? (index === 1 ? 100 : 0) : index * .2),
        spectralContrast: Array.from({ length: 6 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index + 2 : pattern === 3 ? (index === 4 ? 12 : 0) : index * .2),
        vocalActivity: block >= 1 && block <= 5,
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 84, []);
    const roles = result.sections.map(section => section.role);
    const preChorusIndex = roles.indexOf("Pre-Chorus");
    expect(preChorusIndex).toBeGreaterThanOrEqual(0);
    expect(roles[preChorusIndex + 1]).toBe("Chorus");
    expect(roles).toContain("Final Chorus");
    expect(roles.at(-1)).toBe("Outro");
  });

  it("labels a distinctive middle contrast as Bridge only when it differs from both adjacent sections", () => {
    const windows = windowsForTrack(72, [-27, -20, -8, -22, -8, -26]).map(window => {
      const block = Math.floor(window.startSeconds / 12);
      const pattern = block === 2 || block === 4 ? 2 : block;
      return {
        ...window,
        lowBandRatio: pattern === 2 ? .28 : .12,
        spectralCentroidHz: pattern === 2 ? 1750 : 800 + pattern * 250,
        chroma: Array.from({ length: 12 }, (_, index) => block === 3 ? (index === 0 ? 1 : 0) : pattern === 2 ? Math.cos(index + 1) : Math.sin(index + 1 + pattern)),
        mfcc: Array.from({ length: 13 }, (_, index) => block === 3 ? (index === 1 ? 100 : 0) : pattern === 2 ? index * 1.7 : index * (0.2 + pattern * .3)),
        spectralContrast: Array.from({ length: 6 }, (_, index) => block === 3 ? (index === 0 ? 12 : 0) : pattern === 2 ? index + 2 : index + pattern),
        vocalActivity: false,
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 72, []);
    expect(result.sections.some(section => section.role === "Bridge")).toBe(true);
  });

  it("deliberately abstains on flat signals with a single Section 1 at confidence 0.25", () => {
    const flat = windowsForTrack(30, Array(3).fill(-18));
    const result = analyzeEnergyFirstArrangement(flat, 30, []);
    expect(result.status).toBe("INFERRED_PROVISIONAL");
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]).toMatchObject({ label: "Section 1", confidence: 0.25, status: "ABSTAINED" });
    expect(result.sections[0]?.vocalLikeCoverage).toBe(result.vocalSummary.coverageRatio);
    expect(result.transitions).toEqual([]);
  });

  it("deliberately abstains on tracks shorter than twelve seconds", () => {
    const short = windowsForTrack(10, [-25]);
    const result = analyzeEnergyFirstArrangement(short, 10, []);
    expect(result.status).toBe("INFERRED_PROVISIONAL");
    expect(result.sections[0]?.confidence).toBe(0.25);
  });

  it("returns unavailable rather than fabricated measurements for metadata-only audits", () => {
    const result = analyzeEnergyFirstArrangement([], 0, []);
    expect(result.status).toBe("UNAVAILABLE");
    expect(result.sections).toEqual([]);
    expect(result.transitions).toEqual([]);
    expect(result.dynamicRangeDb).toBe(0);
    expect(result.vocalSummary.coverageRatio).toBe(0);
    expect(result.vocalSummary.medianRegisterHz).toBeNull();
    expect(result.vocalSummary.provenanceNote).toMatch(/Audio not supplied/i);
  });

  it("derives structural sections and T1..Tn transitions from measured energy and spectral changes", () => {
    const result = analyzeEnergyFirstArrangement(
      windowsForTrack(72, [-27, -19, -10, -19, -10, -26]), 72, []
    );
    expect(result.status).toBe("INFERRED_PROVISIONAL");
    expect(result.provenanceLabel).toBe("INFERRED - PROVISIONAL LABELS");
    expect(result.sections.every(section =>
      section.role === "Section"
        ? section.confidence === 0.25 && section.status === "ABSTAINED"
        : section.confidence >= 0.63 && section.status === "PROVISIONAL"
    )).toBe(true);
    expect(result.referenceKnowledge).toEqual({ curatedReferenceCount: 0, salamiPolicy: "VALIDATION_ONLY", salamiAppliedToSectionRoles: false, roleLabelsInfluenced: false, boundariesInfluenced: false });
    expect(result.durationSec).toBe(72);
    expect(result.sections.length).toBeGreaterThanOrEqual(2);
    expect(result.sections[0]).toMatchObject({ id: "S1", displayLabel: result.sections[0]?.label, role: expect.any(String) });
    expect(result.sections.every(section =>
      Number.isFinite(section.meanRmsDb) && Number.isFinite(section.meanRmsDbfs) &&
      section.relativeEnergy >= 0 && section.relativeEnergy <= 1 &&
      Number.isFinite(section.energySlope) && Number.isFinite(section.recurrenceCluster) &&
      section.vocalLikeCoverage >= 0 && section.vocalLikeCoverage <= 1
    )).toBe(true);
    expect(result.contourPoints.length).toBeGreaterThan(0);
    expect(result.contourPoints.every(point => point.normalizedEnergy >= 0 && point.normalizedEnergy <= 1 && point.sectionId.startsWith("S"))).toBe(true);
    expect(result.sections[0]?.startSeconds).toBe(0);
    expect(result.sections.at(-1)?.endSeconds).toBe(72);
    expect(result.sections.every((section, index) => index === 0 ||
      Math.abs(section.startSeconds - result.sections[index - 1]!.endSeconds) < 1e-6)).toBe(true);
    expect(result.transitions.map(item => item.id)).toEqual(
      result.sections.slice(1).map((_, index) => "T" + (index + 1))
    );
    expect(result.transitions.every(item => item.fromSectionId.startsWith("S") &&
      item.toSectionId.startsWith("S") && Number.isFinite(item.energyDeltaDb) &&
      item.noveltyScore >= 0 && item.noveltyScore <= 1)).toBe(true);
    expect(result.sections.every(section => section.confidence >= 0.25 && section.confidence <= 0.82)).toBe(true);
    expect(result.sections.every(section =>
      Number.isFinite(section.meanRmsDbfs) &&
      section.relativeEnergy >= 0 && section.relativeEnergy <= 1 &&
      Number.isFinite(section.energySlope) &&
      Number.isInteger(section.recurrenceCluster) &&
      section.vocalLikeCoverage >= 0 && section.vocalLikeCoverage <= 1
    )).toBe(true);
    expect(result.transitions.every(transition =>
      Number.isFinite(transition.energyDeltaDb) &&
      transition.noveltyScore >= 0 && transition.noveltyScore <= 1
    )).toBe(true);
  });

  it("keeps energy-first section roles when perturbation agreement is low and records it as a diagnostic only", () => {
    const result = analyzeEnergyFirstArrangement(
      windowsForTrack(72, [-27, -19, -10, -19, -10, -26]), 72, []
    );
    const before = result.sections.map(section => ({
      role: section.role, label: section.label, confidence: section.confidence, status: section.status,
    }));
    attachPerturbationDiagnostic(result, 0.25);
    expect(result.sections.map(section => ({
      role: section.role, label: section.label, confidence: section.confidence, status: section.status,
    }))).toEqual(before);
    expect(result.sections.every(section => section.perturbationAgreementScore === 0.25)).toBe(true);
  });

  it("does not force an unsupported segment into Verse when recurrence and energy evidence are absent", () => {
    const result = analyzeEnergyFirstArrangement(
      windowsForTrack(36, [-24, -17, -22]), 36, []
    );
    expect(result.sections.some(section => section.label === "Verse 1")).toBe(false);
  });

  it("reports a bounded provisional median register when candidate F0 windows exist", () => {
    const windows = windowsForTrack(72, [-27, -19, -10, -19, -10, -26])
      .map(window => ({ ...window, f0Hz: 220 }));
    const result = analyzeEnergyFirstArrangement(windows, 72, []);
    expect(result.vocalSummary.medianRegisterHz).toBe(220);
    expect(result.vocalSummary.provenanceNote).not.toMatch(/register estimate is unavailable/i);
    expect(result.vocalSummary.provenanceNote).toMatch(/70.?500 Hz/i);
    expect(result.vocalSummary.provenanceNote).toMatch(/provisional/i);
  });

  it("keeps vocal-band coverage explicitly provisional and independent of arrangement role scoring", () => {
    const result = analyzeEnergyFirstArrangement(
      windowsForTrack(72, [-27, -19, -10, -19, -10, -26]), 72, []
    );
    expect(result.vocalSummary.provenanceNote).toMatch(/provisional/i);
    expect(result.vocalSummary.provenanceNote).toMatch(/not isolated stems or confirmed human vocals/i);
    expect(result.vocalSummary.medianRegisterHz).toBeNull();
  });
});

  it("does not assign Verse or Chorus labels to non-repeating energy segments", () => {
    const result = analyzeEnergyFirstArrangement(
      windowsForTrack(96, [-30, -19, -25, -14, -22, -17, -28, -20]), 96, []
    );
    const clusterSizes = new Map<number, number>();
    for (const section of result.sections) {
      clusterSizes.set(section.recurrenceCluster, (clusterSizes.get(section.recurrenceCluster) ?? 0) + 1);
    }
    for (const section of result.sections.filter(item => item.role === "Verse" || item.role === "Chorus")) {
      expect(clusterSizes.get(section.recurrenceCluster)).toBeGreaterThanOrEqual(2);
    }
  });

  it("never publishes a synthetic 100 percent similarity score when no pairwise score was measured", () => {
    const result = analyzeEnergyFirstArrangement(
      windowsForTrack(72, [-27, -19, -10, -19, -10, -26]), 72, []
    );
    expect(result.sections.every(section => section.similarityScore === null)).toBe(true);
  });



describe("canonical section occurrence normalization", () => {
  it("merges adjacent fragments of the same recurring role before occurrence numbering", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const fragment = (start: number, end: number, meanDb: number) => ({
      start, end, role: "Verse" as const, cluster: 4, vector: [1, 0], meanDb,
      slope: 0.1, lowBand: 0.2, flux: 0.3, vocal: 0.8, relativeEnergy: 0.4, confidence: 0.6,
    });
    const result = mergeAdjacentSameRoleFragments([
      fragment(0, 8, -20), fragment(8, 16, -18), fragment(16, 24, -19),
      { ...fragment(24, 32, -16), role: "Chorus" as const, cluster: 9, vector: [0, 1] },
      { ...fragment(32, 40, -20), start: 32, role: "Verse" as const, cluster: 4 },
    ]);
    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({ start: 0, end: 24, role: "Verse", cluster: 4 });
    expect(result[0]?.meanDb).toBeCloseTo(-19);
    expect(result[1]?.role).toBe("Chorus");
    expect(result[2]).toMatchObject({ start: 32, end: 40, role: "Verse" });
  });

  it("does not merge same-role sections with different recurrence identities or dissimilar features", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = { role: "Verse" as const, cluster: 1, vector: [1, 0], meanDb: -20,
      slope: 0, lowBand: 0.2, flux: 0.2, vocal: 0.5, relativeEnergy: 0.4, confidence: 0.6 };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8 },
      { ...base, start: 8, end: 16, cluster: 2 },
      { ...base, start: 16, end: 24, cluster: 2, vector: [0, 1] },
    ]);
    expect(result).toHaveLength(3);
  });

  it("merges adjacent short verse fragments across recurrence IDs when measured evidence supports continuation", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = { role: "Verse" as const, vector: [1, 0], meanDb: -20,
      slope: 0, lowBand: 0.2, flux: 0.2, vocal: 0.5, confidence: 0.6 };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 3, relativeEnergy: 0.4, boundaryNovelty: 0 },
      { ...base, start: 8, end: 24, cluster: 1, relativeEnergy: 0.5, boundaryNovelty: 0.606 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ start: 0, end: 24, role: "Verse", cluster: 3 });
  });

  it("does not merge cross-cluster fragments across a strong measured boundary", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = { role: "Verse" as const, vector: [1, 0], meanDb: -20,
      slope: 0, lowBand: 0.2, flux: 0.2, vocal: 0.5, confidence: 0.6 };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 3, relativeEnergy: 0.4, boundaryNovelty: 0 },
      { ...base, start: 8, end: 24, cluster: 1, relativeEnergy: 0.5, boundaryNovelty: 0.95 },
    ]);
    expect(result).toHaveLength(2);
  });

  it("merges adjacent verse phrases when spectral novelty changes but measured energy remains continuous", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = { role: "Verse" as const, meanDb: -20, slope: 0, lowBand: 0.2, flux: 0.2, vocal: 0.8, confidence: 0.7 };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 3, vector: [1, 0], relativeEnergy: 0.4, boundaryNovelty: 0 },
      { ...base, meanDb: -20.6, start: 8, end: 24, cluster: 1, vector: [0.6, 0.8], relativeEnergy: 0.45, boundaryNovelty: 0.85 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ start: 0, end: 24, role: "Verse" });
  });

  it("normalizes a real-job-like fragmented sequence into three verse occurrences", async () => {
    const { mergeAdjacentSameRoleFragments, normalizePreChorusSequence } = await import("../src/audio/energy-arrangement-analysis.js");
    const { renumberArrangementSectionLabels } = await import("../src/audio/arrangement-labels.js");
    const section = (start: number, end: number, role: string, cluster: number, relativeEnergy: number, boundaryNovelty = 0) => ({
      start, end, role, cluster, relativeEnergy, boundaryNovelty, vector: [1, 0],
      meanDb: -20, slope: 0.1, lowBand: 0.2, flux: 0.3, vocal: 0.8, confidence: 0.7,
    });
    const measured = [
      section(0, 36.87, "Intro", 0, 0.3),
      section(36.87, 53.17, "Chorus", 1, 0.8, 0.606),
      section(53.17, 60.74, "Pre-Chorus", 2, 0.133, 0.7),
      section(60.74, 68.68, "Verse", 3, 0.6, 0.606),
      section(68.68, 84.24, "Verse", 1, 0.4, 0.606),
      section(84.24, 94.23, "Chorus", 3, 0.8, 0.9),
      section(94.23, 102.03, "Verse", 2, 0.6, 0.858),
      section(102.03, 112.52, "Verse", 1, 0.466, 0.858),
      section(112.52, 155.76, "Chorus", 1, 0.832, 0.7),
      section(155.76, 163.98, "Verse", 2, 0.2, 0.7),
      section(163.98, 197.79, "Verse", 1, 0.615, 0.7),
      section(197.79, 215.39, "Bridge", 4, 0.5, 0.8),
      section(215.39, 237.22, "Final Chorus", 1, 0.867, 0.8),
      section(237.22, 247.59, "Outro", 2, 0.2, 0.8),
    ];
    const merged = normalizePreChorusSequence(mergeAdjacentSameRoleFragments(measured));
    const numbered = renumberArrangementSectionLabels(merged.map(item => ({ ...item, label: item.role })));
    expect(numbered.filter(item => item.label.startsWith("Verse")).map(item => item.label)).toEqual([
      "Verse 1", "Verse 2", "Verse 3",
    ]);
    expect(numbered.find(item => item.start === 53.17)?.label).toBe("Section");
    expect(numbered.filter(item => /^Chorus\s+\d+$/.test(item.label)).map(item => item.label)).toEqual([
      "Chorus 1", "Chorus 2", "Chorus 3",
    ]);
    expect(numbered.find(item => item.role === "Final Chorus")?.label).toBe("Final Chorus");
  });

  it("does not promote a lone late chorus to Final Chorus", async () => {
    const { promoteFinalChorusOnlyWhenRepeated } = await import("../src/audio/energy-arrangement-analysis.js");
    const sections = promoteFinalChorusOnlyWhenRepeated([
      { role: "Verse" }, { role: "Chorus" }, { role: "Bridge" },
    ]);
    expect(sections.map(section => section.role)).toEqual(["Verse", "Chorus", "Bridge"]);
  });

  it("promotes the last chorus only when an earlier chorus occurrence exists", async () => {
    const { promoteFinalChorusOnlyWhenRepeated } = await import("../src/audio/energy-arrangement-analysis.js");
    const sections = promoteFinalChorusOnlyWhenRepeated([
      { role: "Verse" }, { role: "Chorus" }, { role: "Bridge" }, { role: "Chorus" }, { role: "Outro" },
    ]);
    expect(sections.map(section => section.role)).toEqual(["Verse", "Chorus", "Bridge", "Final Chorus", "Outro"]);
  });

  it("does not promote a repeated chorus when a bridge follows it before the ending", async () => {
    const { promoteFinalChorusOnlyWhenRepeated } = await import("../src/audio/energy-arrangement-analysis.js");
    const sections = promoteFinalChorusOnlyWhenRepeated([
      { role: "Chorus" }, { role: "Chorus" }, { role: "Bridge" }, { role: "Outro" },
    ]);
    expect(sections.map(section => section.role)).toEqual(["Chorus", "Chorus", "Bridge", "Outro"]);
  });

  it("only labels a pre-chorus when it leads into a chorus", async () => {
    const { normalizePreChorusSequence } = await import("../src/audio/energy-arrangement-analysis.js");
    const result = normalizePreChorusSequence([
      { role: "Chorus", confidence: 0.8 },
      { role: "Pre-Chorus", confidence: 0.6 },
      { role: "Verse", confidence: 0.6 },
      { role: "Pre-Chorus", confidence: 0.6 },
      { role: "Chorus", confidence: 0.8 },
    ]);
    expect(result.map(section => section.role)).toEqual([
      "Chorus", "Section", "Verse", "Pre-Chorus", "Chorus",
    ]);
    expect(result[1]?.confidence).toBe(0.25);
  });
});


describe("production arrangement short-form segmentation regression", () => {
  it("retains independently measured four-bar transitions at common confirmed tempos", () => {
    const windows = windowsForTrack(32, [-28, -18, -11, -23], 8).map((window) => {
      const block = Math.floor(window.startSeconds / 8);
      const signature = [0, 1, 2, 3][block]!;
      return {
        ...window,
        lowBandRatio: [0.08, 0.34, 0.12, 0.29][signature]!,
        spectralCentroidHz: [650, 1800, 950, 2400][signature]!,
        chroma: Array.from({ length: 12 }, (_, index) => index === [0, 4, 7, 2][signature] ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, index) => index === signature + 1 ? 18 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, index) => index === signature ? 18 : 0),
        vocalActivity: signature === 1 || signature === 2,
        spectralFlux: window.startSeconds % 8 < 0.5 ? 1 : 0.01,
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 32, [], undefined, 120, 0);
    expect(result.sections.length).toBe(4);
    expect(result.sections.map(section => Math.round(section.startSeconds))).toEqual([0, 8, 16, 24]);
    expect(result.sections.at(-1)?.endSeconds).toBe(32);
    const withoutTempo = analyzeEnergyFirstArrangement(windows, 32, []);
    expect(withoutTempo.sections.map(section => Math.round(section.startSeconds))).toEqual([0, 8, 16, 24]);
  });
});


describe("multi-dimensional boundary novelty regression", () => {
  it("detects timbral and harmonic transitions when loudness, bass and transient level stay continuous", () => {
    const windows: AnalysisWindow[] = [];
    for (let start = 0; start < 32; start += 0.5) {
      const block = Math.min(3, Math.floor(start / 8));
      windows.push({
        startSeconds: start, endSeconds: start + 0.5,
        rmsDbfs: -23 + (10 * start / 32),
        lowBandRatio: 0.2, midBandRatio: 0.25, harmonicity: 0.6,
        spectralFlux: 0.01,
        chroma: Array.from({ length: 12 }, (_, index) => index === [0, 3, 7, 10][block] ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, index) => index === block + 1 ? 20 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, index) => index === block ? 20 : 0),
        spectralCentroidHz: [700, 1500, 900, 2200][block]!,
        vocalActivity: false,
      });
    }
    const result = analyzeEnergyFirstArrangement(windows, 32, [], undefined, 120, 0);
    expect(result.sections.length).toBeGreaterThanOrEqual(3);
    for (const expectedBoundary of [8, 16, 24]) {
      expect(result.sections.some(section => Math.abs(section.startSeconds - expectedBoundary) <= 1)).toBe(true);
    }
  });
});


describe("meter-neutral arrangement boundary policy", () => {
  it("does not invent phrase cuts from a four-beat grid when measured transitions are absent", () => {
    const windows: AnalysisWindow[] = [];
    for (let start = 0; start < 32; start += 0.5) {
      windows.push({
        startSeconds: start, endSeconds: start + 0.5,
        rmsDbfs: -25 + (10 * start / 32),
        lowBandRatio: 0.2, midBandRatio: 0.3, harmonicity: 0.6,
        spectralFlux: 0.01, spectralCentroidHz: 1200,
        chroma: Array.from({ length: 12 }, (_, index) => index === 0 ? 1 : 0),
        mfcc: Array.from({ length: 13 }, () => 0),
        spectralContrast: Array.from({ length: 6 }, () => 1),
        vocalActivity: false,
      });
    }
    const result = analyzeEnergyFirstArrangement(windows, 32, [], undefined, 120, 0);
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]).toMatchObject({
      role: "Section",
      ruleFired: "SECTION_BOUNDARY_EVIDENCE_INSUFFICIENT",
      status: "ABSTAINED",
    });
    expect(result.sections[0]?.reason).toMatch(/No independent transition evidence/i);
  });
});

describe("independent chorus role evidence", () => {
  it("requires recurrence, vocal prominence, an energy lift and a vocal lift over adjacent sections", async () => {
    const { hasIndependentChorusRoleEvidence } = await import("../src/audio/energy-arrangement-analysis.js");
    expect(hasIndependentChorusRoleEvidence({
      repeated: true, vocalCoverage: 0.72, relativeEnergy: 0.82,
      vocalCoverageLift: 0.24, boundaryNovelty: 0.55,
    })).toBe(true);
    expect(hasIndependentChorusRoleEvidence({
      repeated: true, vocalCoverage: 0.72, relativeEnergy: 0.82,
      vocalCoverageLift: 0.02, boundaryNovelty: 0.55,
    })).toBe(false);
    expect(hasIndependentChorusRoleEvidence({
      repeated: true, vocalCoverage: 0.72, relativeEnergy: 0.82,
      vocalCoverageLift: 0.24, boundaryNovelty: 0.1,
    })).toBe(false);
    expect(hasIndependentChorusRoleEvidence({
      repeated: false, vocalCoverage: 0.72, relativeEnergy: 0.82,
      vocalCoverageLift: 0.24, boundaryNovelty: 0.55,
    })).toBe(false);
  });
});

describe("independent verse role evidence", () => {
  it("requires a repeated vocal-led passage and a separately supported chorus contrast", async () => {
    const { hasIndependentVerseRoleEvidence } = await import("../src/audio/energy-arrangement-analysis.js");
    expect(hasIndependentVerseRoleEvidence({
      repeated: true, vocalCoverage: 0.55, relativeEnergy: 0.48,
      boundaryNovelty: 0.5, independentlySupportedChorusPresent: true,
    })).toBe(true);
    expect(hasIndependentVerseRoleEvidence({
      repeated: true, vocalCoverage: 0.55, relativeEnergy: 0.48,
      boundaryNovelty: 0.5, independentlySupportedChorusPresent: false,
    })).toBe(false);
    expect(hasIndependentVerseRoleEvidence({
      repeated: true, vocalCoverage: 0.55, relativeEnergy: 0.48,
      boundaryNovelty: 0.1, independentlySupportedChorusPresent: true,
    })).toBe(false);
  });
});

describe("production transition evidence references", () => {
  it("points every detected transition to the nearest measured analysis window", () => {
    const windows = windowsForTrack(72, [-27, -19, -10, -19, -10, -26], 12);
    const result = analyzeEnergyFirstArrangement(windows, 72, []);
    expect(result.transitions.length).toBeGreaterThan(0);
    for (const transition of result.transitions) {
      const match = transition.evidenceRef.match(/^analysis-window:(\d+\.\d{3})$/);
      expect(match).not.toBeNull();
      const referencedTime = Number(match?.[1]);
      expect(Math.abs(referencedTime - transition.timestampSeconds)).toBeLessThanOrEqual(0.5);
    }
  });
});


describe("neutral macro-section consolidation", () => {
  it("groups short evidence-compatible neutral fragments but preserves strong measured transitions", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = {
      role: "Section" as const, vector: [1, 0], meanDb: -20, slope: 0.01,
      lowBand: 0.2, flux: 0.2, vocal: 0.4, relativeEnergy: 0.45, confidence: 0.25,
    };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 1, boundaryNovelty: 0 },
      { ...base, start: 8, end: 16, cluster: 2, vector: [0.8, 0.6], meanDb: -20.7, boundaryNovelty: 0.62 },
      { ...base, start: 16, end: 24, cluster: 3, vector: [0.82, 0.57], meanDb: -20.4, boundaryNovelty: 0.71 },
      { ...base, start: 24, end: 32, cluster: 4, vector: [0, 1], meanDb: -16, boundaryNovelty: 0.96 },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ start: 0, end: 24, role: "Section" });
    expect(result[1]).toMatchObject({ start: 24, end: 32, role: "Section" });
  });

  it("preserves same-cluster neutral fragments when leading-boundary novelty is missing", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = {
      role: "Section" as const, vector: [1, 0], meanDb: -20, slope: 0.01,
      lowBand: 0.2, flux: 0.2, vocal: 0.4, relativeEnergy: 0.45, confidence: 0.25,
    };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 7, boundaryNovelty: 0 },
      { ...base, start: 8, end: 16, cluster: 7 },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map(section => [section.start, section.end])).toEqual([[0, 8], [8, 16]]);
  });

  it("preserves cross-cluster neutral fragments when leading-boundary novelty is missing", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = {
      role: "Section" as const, vector: [1, 0], meanDb: -20, slope: 0.01,
      lowBand: 0.2, flux: 0.2, vocal: 0.4, relativeEnergy: 0.45, confidence: 0.25,
    };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 1, boundaryNovelty: 0 },
      { ...base, start: 8, end: 16, cluster: 2 },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map(section => [section.start, section.end])).toEqual([[0, 8], [8, 16]]);
  });

  it("does not merge neutral fragments when their measured vocal activity changes materially", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = {
      role: "Section" as const, vector: [1, 0], meanDb: -20, slope: 0.01,
      lowBand: 0.2, flux: 0.2, relativeEnergy: 0.45, confidence: 0.25,
    };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 1, vocal: 0.1, boundaryNovelty: 0 },
      { ...base, start: 8, end: 16, cluster: 2, vocal: 0.8, boundaryNovelty: 0.6 },
    ]);
    expect(result).toHaveLength(2);
  });
 
  it("preserves short repeated neutral phrases when recurrence identity marks them as distinct occurrences", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = {
      role: "Section" as const, vector: [1, 0], meanDb: -20, slope: 0.01,
      lowBand: 0.2, flux: 0.2, vocal: 0.4, relativeEnergy: 0.45, confidence: 0.25,
    };
    const result = mergeAdjacentSameRoleFragments([
      { ...base, start: 0, end: 8, cluster: 7, boundaryNovelty: 0 },
      { ...base, start: 8, end: 16, cluster: 7, boundaryNovelty: 0.62 },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map(section => [section.start, section.end])).toEqual([[0, 8], [8, 16]]);
  });

  it("caps neutral macro-section consolidation so a chain of short fragments cannot swallow the whole recording", async () => {
    const { mergeAdjacentSameRoleFragments } = await import("../src/audio/energy-arrangement-analysis.js");
    const base = {
      role: "Section" as const, vector: [1, 0], meanDb: -20, slope: 0.01,
      lowBand: 0.2, flux: 0.2, vocal: 0.4, relativeEnergy: 0.45, confidence: 0.25,
    };
    const result = mergeAdjacentSameRoleFragments(Array.from({ length: 7 }, (_, index) => ({
      ...base, start: index * 8, end: (index + 1) * 8, cluster: index + 1,
      boundaryNovelty: index === 0 ? 0 : 0.62,
    })));
    expect(result[0]).toMatchObject({ start: 0, end: 48 });
    expect(result.at(-1)).toMatchObject({ start: 48, end: 56 });
  });
});
