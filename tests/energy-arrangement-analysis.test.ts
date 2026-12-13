import { describe, expect, it } from "vitest";
import { analyzeEnergyFirstArrangement, arrangementReferencePriorWeight, attachPerturbationDiagnostic, loadReferenceArrangementCorpus, matchReferenceArrangements, referenceBoundaryAffinity } from "../src/audio/energy-arrangement-analysis.js";
import type { AnalysisWindow } from "../src/audio/vocal-arrangement-analysis.js";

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

  it("matches each of the ten references by genre without falling back to unrelated priors", () => {
    const corpus = loadReferenceArrangementCorpus();
    expect(matchReferenceArrangements(corpus)).toHaveLength(10);
    for (const manifest of corpus) {
      expect(matchReferenceArrangements(corpus, manifest.genre).some(match => match.id === manifest.id)).toBe(true);
    }
    expect(matchReferenceArrangements(corpus, "unmatched experimental genre")).toEqual([]);
  });

  it("uses a restrained genre-neutral prior when no DSP genre is available", () => {
    expect(arrangementReferencePriorWeight()).toBe(0.035);
    expect(arrangementReferencePriorWeight("Afrobeats")).toBe(0.12);
    expect(arrangementReferencePriorWeight("Afrobeats")).toBeGreaterThan(arrangementReferencePriorWeight());
  });

  it("lets a genre-matched reference reinforce nearby measured boundaries without forcing exact timing", () => {
    const reference = loadReferenceArrangementCorpus().find(item => item.genre.toLowerCase().includes("pop"))!;
    const boundary = reference.sections.find(section => section.endRatio < 1)?.endRatio ?? 0.5;
    expect(referenceBoundaryAffinity(boundary, [reference])).toBe(1);
    expect(referenceBoundaryAffinity(boundary + 0.0175, [reference])).toBeCloseTo(0.5, 5);
    expect(referenceBoundaryAffinity(0.5, [])).toBe(0);
  });

  it("does not split short repeated loops below the six-second minimum", () => {
    const windows = windowsForTrack(24, [-24, -18, -24, -18], 6).map(window => {
      const pattern = Math.floor(window.startSeconds / 6) % 2;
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
    const result = analyzeEnergyFirstArrangement(windows, 24, []);
    expect(result.status).toBe("INFERRED_PROVISIONAL");
    expect(result.sections.length).toBeGreaterThanOrEqual(2);
    expect(result.sections.length).toBeLessThanOrEqual(4);
    expect(result.sections.every(section => section.durationSec >= 6)).toBe(true);
  });

  it("labels a repeated instrumental energy arc without relying on vocal activity", () => {
    const base = windowsForTrack(72, [-27, -19, -10, -19, -10, -26], 12);
    const windows = base.map(window => {
      const block = Math.floor(window.startSeconds / 12);
      const pattern = block === 1 || block === 3 ? 1 : block === 2 || block === 4 ? 2 : block;
      return {
        ...window,
        lowBandRatio: pattern === 1 ? .16 : pattern === 2 ? .28 : .12,
        spectralCentroidHz: pattern === 1 ? 1050 : pattern === 2 ? 1750 : 800 + pattern * 100,
        chroma: Array.from({ length: 12 }, (_, index) => pattern === 1 ? Math.sin(index + 1) : pattern === 2 ? Math.cos(index + 1) : .1 * index),
        mfcc: Array.from({ length: 13 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index * 1.7 : index * .2),
        spectralContrast: Array.from({ length: 6 }, (_, index) => pattern === 1 ? index : pattern === 2 ? index + 2 : index * .2),
        vocalActivity: false,
      };
    });
    const result = analyzeEnergyFirstArrangement(windows, 72, []);
    const roles = result.sections.map(section => section.role);
    expect(roles[0]).toBe("Intro");
    expect(roles).toContain("Verse");
    expect(roles).toContain("Chorus");
    expect(roles[roles.length - 2]).toBe("Final Chorus");
    expect(roles[roles.length - 1]).toBe("Outro");
    const labels = result.sections.map(section => section.displayLabel);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("does not emit adjacent same-role sections as Verse 1, Verse 2, Verse 3", () => {
    // Regression: a phrase-level novelty peak can split one continuous verse
    // family into consecutive blocks. Each was numbered separately, producing
    // the impossible "Verse 1, Verse 2, Verse 3" run in the Human Nature report.
    // Consecutive same-role blocks must merge into a single numbered section.
    const energyByBlock = [-28, -21, -21, -21, -12, -12, -21, -21, -12, -28];
    const windows = windowsForTrack(120, energyByBlock, 12);
    const result = analyzeEnergyFirstArrangement(windows, 120, []);
    const labels = result.sections.map(section => section.displayLabel);
    const verseLabels = labels.filter(label => label.startsWith("Verse"));
    // Verse numbering must be dense and unique; no two consecutively-numbered
    // verses may appear without an intervening chorus/bridge/instrumental.
    const verseNumbers = verseLabels.map(label => Number(label.split(" ")[1]));
    expect(new Set(verseNumbers).size).toBe(verseNumbers.length);
    expect(verseNumbers).toEqual(verseNumbers.map((_, index) => index + 1));
    for (let index = 1; index < labels.length; index++) {
      const previous = labels[index - 1]!.replace(/\s+\d+$/, "");
      const current = labels[index]!.replace(/\s+\d+$/, "");
      expect(previous === current && /^(Verse|Chorus|Pre-Chorus)$/.test(current)).toBe(false);
    }
  });

  it("deliberately abstains on flat signals with a single Section 1 at confidence 0.25", () => {
    const flat = windowsForTrack(30, Array(3).fill(-18));
    const result = analyzeEnergyFirstArrangement(flat, 30, []);
    expect(result.status).toBe("ABSTAINED");
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]).toMatchObject({ label: "Section 1", confidence: 0.25, status: "ABSTAINED" });
    expect(result.sections[0]?.vocalLikeCoverage).toBe(result.vocalSummary.coverageRatio);
    expect(result.transitions).toEqual([]);
  });

  it("deliberately abstains on tracks shorter than twelve seconds", () => {
    const short = windowsForTrack(10, [-25]);
    const result = analyzeEnergyFirstArrangement(short, 10, []);
    expect(result.status).toBe("ABSTAINED");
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
